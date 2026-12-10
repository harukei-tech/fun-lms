import { describe, expect, it } from "vitest";
import { d1Store } from "../../server/d1Store";
import { isAllowed, parseAllowList, parseIp } from "../../server/ipAllow";
import worker, { type WorkerEnv } from "../../server/worker";
import { fakeD1 } from "./helpers/fakeD1";

describe("IPの許可リスト", () => {
  it("IPv4・IPv6・範囲（CIDR）を読める", () => {
    const list = parseAllowList("203.0.113.45, 198.51.100.0/24\n2001:db8:1234:5678::/64");
    expect(list.invalid).toEqual([]);
    expect(isAllowed("203.0.113.45", list)).toBe(true);
    expect(isAllowed("203.0.113.46", list)).toBe(false);
    expect(isAllowed("198.51.100.200", list)).toBe(true);
    expect(isAllowed("198.51.101.1", list)).toBe(false);
    // 家庭の IPv6 は末尾（端末ごと・時間ごと）が変わる。/64 の中ならどれでも通る
    expect(isAllowed("2001:db8:1234:5678:abcd:ef01:2345:6789", list)).toBe(true);
    expect(isAllowed("2001:DB8:1234:5678::1", list)).toBe(true);
    expect(isAllowed("2001:db8:1234:5679::1", list)).toBe(false);
  });

  it("IPv4 射影アドレスは IPv4 として扱う", () => {
    const list = parseAllowList("203.0.113.45");
    expect(isAllowed("::ffff:203.0.113.45", list)).toBe(true);
    expect(isAllowed("::ffff:cb00:712d", list)).toBe(true);
    expect(isAllowed("::ffff:203.0.113.46", list)).toBe(false);
  });

  it("IPv6 の省略表記を正しく読む", () => {
    expect(parseIp("::")?.value).toBe(0n);
    expect(parseIp("::1")?.value).toBe(1n);
    expect(parseIp("1::")?.value).toBe(1n << 112n);
    expect(parseIp("1:2:3:4:5:6:7:8")?.value).toBe(0x00010002000300040005000600070008n);
    for (const bad of ["1:::2", "1::2::3", ":1:2:3:4:5:6:7", "1:2:3:4:5:6:7", "1:2:3:4:5:6:7:8:9", "fe80::1%eth0", "12345::", "1.2.3.4::"]) {
      expect(parseIp(bad), bad).toBeNull();
    }
  });

  it("未設定・空・書き間違い・広すぎる範囲があれば、だれも通さない", () => {
    expect(isAllowed("203.0.113.45", parseAllowList(undefined))).toBe(false);
    expect(isAllowed("203.0.113.45", parseAllowList(" , "))).toBe(false);
    for (const bad of ["203.0.113.256", "203.0.113.45/33", "203.0.113.45/x", "0.0.0.0/0", "::/0", "2001:db8::/16", "example.com", "1.2.3.4/24/1", "01.2.3.4"]) {
      const list = parseAllowList(`203.0.113.45, ${bad}`);
      expect(list.invalid, bad).toEqual([bad]);
      expect(isAllowed("203.0.113.45", list), bad).toBe(false);
    }
  });

  it("IPが分からない・壊れているリクエストは通さない", () => {
    const list = parseAllowList("203.0.113.45");
    expect(isAllowed(null, list)).toBe(false);
    expect(isAllowed("", list)).toBe(false);
    expect(isAllowed("not-an-ip", list)).toBe(false);
  });
});

describe("公開用の Worker", () => {
  const assets = { fetch: async (r: Request) => new Response(`asset:${new URL(r.url).pathname}`, { headers: { "content-type": "text/html" } }) };
  const env = (extra: Partial<WorkerEnv> = {}): WorkerEnv => ({ DB: fakeD1(), ASSETS: assets, ALLOWED_IPS: "203.0.113.45", ...extra });
  const req = (path: string, ip?: string, init: RequestInit = {}) =>
    new Request(`https://fun-lms.example.workers.dev${path}`, { ...init, headers: { ...(ip ? { "cf-connecting-ip": ip } : {}), ...(init.headers ?? {}) } });

  it("子ども用の画面と進捗APIは、どのIPからでも使える", async () => {
    const e = env();
    for (const ip of ["198.51.100.1", undefined]) {
      const page = await worker.fetch(req("/", ip), e);
      expect(page.status).toBe(200);
      expect(await page.text()).toBe("asset:/");
      expect(page.headers.get("x-robots-tag")).toBe("noindex, nofollow");
      expect((await worker.fetch(req("/api/me", ip), e)).status).toBe(200);
    }
  });

  it("親ページ用のAPI（進捗以外の /api）は、許可していないIPには 403 で相手のIPを返す", async () => {
    const e = env();
    for (const path of ["/api/parent/access", "/api/unknown", "/api", "/api/meta", "/api/parent/access/"]) {
      const res = await worker.fetch(req(path, "198.51.100.1"), e);
      expect(res.status, path).toBe(403);
      expect(await res.json(), path).toEqual({ error: "この場所からは使えません", ip: "198.51.100.1" });
    }
    // ヘッダーが無い（Cloudflare を通っていない）ときも拒否
    expect((await worker.fetch(req("/api/parent/access"), e)).status).toBe(403);
  });

  it("ALLOWED_IPS が未設定・書き間違いなら、だれも親ページ用のAPIを使えない", async () => {
    expect((await worker.fetch(req("/api/parent/access", "203.0.113.45"), env({ ALLOWED_IPS: undefined }))).status).toBe(403);
    expect((await worker.fetch(req("/api/parent/access", "203.0.113.45"), env({ ALLOWED_IPS: "203.0.113.45, 203.0.113.999" }))).status).toBe(403);
  });

  it("許可したIPなら親ページ用のAPIも使える", async () => {
    const e = env();
    const access = await worker.fetch(req("/api/parent/access", "203.0.113.45"), e);
    expect(access.status).toBe(200);
    expect(await access.json()).toEqual({ ok: true });
    // 問題の生成は公開版には無い（自分の PC の生成サービスが受け持つ）
    expect((await worker.fetch(req("/api/generate", "203.0.113.45", { method: "POST", body: "{}" }), e)).status).toBe(404);
  });

  it("進捗は D1 に保存され、HTTPS なので Secure なクッキーになる", async () => {
    const e = env();
    const first = await worker.fetch(req("/api/me", "203.0.113.45"), e);
    expect(first.headers.get("set-cookie")).toMatch(/Secure/);
    const cookie = first.headers.get("set-cookie")!.split(";")[0];
    const records = Array.from({ length: 30 }, (_, i) => ({ qid: `k-${i}`, firstTry: i % 2 === 0, attempts: 1 + (i % 3), at: i, ...(i === 3 ? { fever: true } : {}) }));
    const post = await worker.fetch(
      req("/api/me/answers", "203.0.113.45", { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ mode: "kid", records }) }),
      e,
    );
    expect(post.status).toBe(200);
    const again = await (await worker.fetch(req("/api/me", "203.0.113.45", { headers: { cookie } }), e)).json();
    expect(again.history.kid).toEqual(records);
    expect(again.empty).toBe(false);
  });
});

describe("D1 の保存先", () => {
  const ans = (qid: string, at: number) => ({ qid, firstTry: true, attempts: 1, at });

  it("利用者・回答・値を保存して読み出せる。同じ回答は二重に入らない", async () => {
    const store = d1Store(fakeD1());
    expect(await store.touchUser("u1", 1)).toBe(false);
    await store.createUser("u1", 1);
    expect(await store.touchUser("u1", 2)).toBe(true);
    expect(await store.isEmpty("u1")).toBe(true);

    await store.appendAnswers("u1", "adult", [ans("a-1", 10), ans("a-2", 5)]);
    await store.appendAnswers("u1", "adult", [ans("a-1", 10)]);
    await store.putValue("u1", "mastery-best:adult", { NW: 1 }, 3);
    await store.putValue("u1", "mastery-best:adult", { NW: 2 }, 4);

    expect(await store.isEmpty("u1")).toBe(false);
    expect(await store.load("u1")).toEqual({
      history: { kid: [], adult: [ans("a-2", 5), ans("a-1", 10)] },
      kv: { "mastery-best:adult": { NW: 2 } },
    });
  });

  it("値だけでも空ではない", async () => {
    const store = d1Store(fakeD1());
    await store.createUser("u1", 1);
    await store.putValue("u1", "k", 1, 1);
    expect(await store.isEmpty("u1")).toBe(false);
  });
});

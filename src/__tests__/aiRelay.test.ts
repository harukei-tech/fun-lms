import { afterEach, describe, expect, it, vi } from "vitest";
import { handle } from "../../server/handler";
import { GENERATOR_URL_KEY, REGISTRATION_TTL_MS } from "../../server/aiRelay";
import { d1Store } from "../../server/d1Store";
import worker, { type WorkerEnv } from "../../server/worker";
import { fakeD1 } from "./helpers/fakeD1";

const TOKEN = "s".repeat(43);
const PARENT_IP = "203.0.113.45";
const OTHER_IP = "198.51.100.1";
const TUNNEL = "https://abc-def.trycloudflare.com";

const wreq = (path: string, init: { ip?: string; method?: string; auth?: string; body?: unknown } = {}) =>
  new Request(`https://fun-lms.example.workers.dev${path}`, {
    method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
    headers: {
      "cf-connecting-ip": init.ip ?? PARENT_IP,
      ...(init.auth ? { authorization: init.auth } : {}),
      ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

const assets = { fetch: async () => new Response("asset") };
const env = (extra: Partial<WorkerEnv> = {}): WorkerEnv => ({ DB: fakeD1(), ASSETS: assets, ALLOWED_IPS: PARENT_IP, GENERATOR_TOKEN: TOKEN, ...extra });
const register = (e: WorkerEnv, url: unknown, init: { ip?: string; auth?: string } = {}) =>
  worker.fetch(wreq("/api/generator/register", { ip: init.ip ?? OTHER_IP, auth: init.auth ?? `Bearer ${TOKEN}`, body: { url } }), e);

/** PC の生成サービスの代わり。届いた呼び出しを記録する */
function fakeTunnel(reply: (req: Request) => Response | Promise<Response> = () => Response.json({ ready: true, mock: false })) {
  const seen: Request[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const r = new Request(input, init);
      seen.push(r.clone());
      return reply(r);
    }),
  );
  return seen;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("トンネルの URL の登録（PC → Worker）", () => {
  it("合言葉が合えば、どのIPからでも登録できる", async () => {
    const e = env();
    expect((await register(e, TUNNEL)).status).toBe(200);
    expect((await d1Store(e.DB).getSetting(GENERATOR_URL_KEY))?.value).toBe(TUNNEL);
  });

  it("合言葉がちがう・ないなら 401。Worker に合言葉が設定されていなければ 404", async () => {
    expect((await register(env(), TUNNEL, { auth: "Bearer nope" })).status).toBe(401);
    expect((await worker.fetch(wreq("/api/generator/register", { ip: OTHER_IP, body: { url: TUNNEL } }), env())).status).toBe(401);
    expect((await register(env({ GENERATOR_TOKEN: undefined }), TUNNEL)).status).toBe(404);
    expect((await register(env({ GENERATOR_TOKEN: "short" }), TUNNEL, { auth: "Bearer short" })).status).toBe(404);
  });

  it("登録できるのは https://….trycloudflare.com だけ（ほかの場所へ中継させない）", async () => {
    for (const url of [
      "http://abc.trycloudflare.com",
      "https://abc.trycloudflare.com/",
      "https://abc.trycloudflare.com.evil.example",
      "https://evil.example",
      "https://a.b.trycloudflare.com",
      "https://abc.trycloudflare.com@evil.example",
      123,
    ]) {
      expect((await register(env(), url)).status).toBe(400);
    }
  });

  it("url: null で登録を消す。GET では登録できない（許可したIP以外は 403）", async () => {
    const e = env();
    await register(e, TUNNEL);
    expect((await register(e, null)).status).toBe(200);
    expect((await d1Store(e.DB).getSetting(GENERATOR_URL_KEY))?.value).toBe("");
    expect((await worker.fetch(wreq("/api/generator/register", { ip: OTHER_IP, auth: `Bearer ${TOKEN}` }), e)).status).toBe(403);
  });
});

describe("AIで作るの中継（ブラウザ → Worker → PC）", () => {
  it("許可したIPからだけ使える", async () => {
    fakeTunnel();
    const e = env();
    await register(e, TUNNEL);
    expect((await worker.fetch(wreq("/api/ai/status", { ip: OTHER_IP }), e)).status).toBe(403);
    expect((await worker.fetch(wreq("/api/ai/status"), e)).status).toBe(200);
  });

  it("登録された URL へ、合言葉を付けて中継する（ブラウザの合言葉やクッキーは送らない）", async () => {
    const seen = fakeTunnel((r) => (r.method === "POST" ? Response.json({ id: "job-1" }, { status: 202 }) : Response.json({ state: "running" })));
    const e = env();
    await register(e, TUNNEL);
    const started = await worker.fetch(wreq("/api/ai/jobs", { body: { mode: "kid" } }), e);
    expect(started.status).toBe(202);
    expect(await started.json()).toEqual({ id: "job-1" });
    const polled = await worker.fetch(wreq("/api/ai/jobs/job-1", { auth: "Bearer from-browser" }), e);
    expect(await polled.json()).toEqual({ state: "running" });

    expect(seen.map((r) => [r.method, r.url])).toEqual([
      ["POST", `${TUNNEL}/jobs`],
      ["GET", `${TUNNEL}/jobs/job-1`],
    ]);
    for (const r of seen) {
      expect(r.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
      expect(r.headers.get("cookie")).toBeNull();
    }
    expect(await seen[0].json()).toEqual({ mode: "kid" });
  });

  it("決まった道だけ中継する", async () => {
    const seen = fakeTunnel();
    const e = env();
    await register(e, TUNNEL);
    for (const [path, method] of [
      ["/api/ai/generate", "POST"],
      ["/api/ai/jobs", "GET"],
      ["/api/ai/status", "POST"],
      ["/api/ai/jobs/a/b", "GET"],
      ["/api/ai/jobs/a%2Fb", "GET"],
      ["/api/ai", "GET"],
    ]) {
      const r = await worker.fetch(wreq(path, { method, ...(method === "POST" ? { body: {} } : {}) }), e);
      expect(r.status, `${method} ${path}`).toBe(404);
    }
    expect(seen).toHaveLength(0);
  });

  it("PC が登録していない・登録が古い・トンネルの先が止まっているときは 503（offline）", async () => {
    // 登録なし
    fakeTunnel();
    const e = env();
    const none = await worker.fetch(wreq("/api/ai/status"), e);
    expect(none.status).toBe(503);
    expect(await none.json()).toMatchObject({ offline: true });

    // 古い登録
    await d1Store(e.DB).setSetting(GENERATOR_URL_KEY, TUNNEL, Date.now() - REGISTRATION_TTL_MS - 1000);
    expect((await worker.fetch(wreq("/api/ai/status"), e)).status).toBe(503);

    // Cloudflare のエラーページ（HTML）が返る
    await register(e, TUNNEL);
    fakeTunnel(() => new Response("<html>530</html>", { status: 530, headers: { "content-type": "text/html" } }));
    expect((await worker.fetch(wreq("/api/ai/status"), e)).status).toBe(503);

    // つながらない
    fakeTunnel(() => {
      throw new TypeError("fetch failed");
    });
    expect((await worker.fetch(wreq("/api/ai/status"), e)).status).toBe(503);
  });

  it("Worker に合言葉が設定されていなければ中継しない", async () => {
    const seen = fakeTunnel();
    const r = await worker.fetch(wreq("/api/ai/status"), env({ GENERATOR_TOKEN: undefined }));
    expect(r.status).toBe(503);
    expect(seen).toHaveLength(0);
  });

  it("JSON 以外・大きすぎる依頼は送らない", async () => {
    const seen = fakeTunnel();
    const e = env();
    await register(e, TUNNEL);
    const text = new Request("https://fun-lms.example.workers.dev/api/ai/jobs", {
      method: "POST",
      headers: { "cf-connecting-ip": PARENT_IP, "content-type": "text/plain" },
      body: "{}",
    });
    expect((await worker.fetch(text, e)).status).toBe(415);
    expect((await worker.fetch(wreq("/api/ai/jobs", { body: { x: "あ".repeat(400_000) } }), e)).status).toBe(413);
    expect(seen).toHaveLength(0);
  });

  it("ローカルの開発サーバー（合言葉なし）では中継しない", async () => {
    const { openSqliteStore } = await import("../../server/sqliteStore");
    const r = await handle(new Request("http://localhost/api/ai/status"), { store: openSqliteStore(":memory:") });
    expect(r.status).toBe(503);
  });
});

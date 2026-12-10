import { describe, expect, it } from "vitest";
import samples from "../../data/questions/sample-questions.json";
import { handle, type Env } from "../../server/handler";
import { d1Store } from "../../server/d1Store";
import { openSqliteStore } from "../../server/sqliteStore";
import type { Store } from "../../server/store";
import worker, { type WorkerEnv } from "../../server/worker";
import { buildBank } from "../data/questionBank";
import type { SharedCache, SharedEntry } from "../storage/shared";
import { fakeD1 } from "./helpers/fakeD1";

/** リポジトリと重ならない、公開済みの問題 */
const q = (id: string, extra: Record<string, unknown> = {}) => ({ ...samples[1], id, status: "published", ...extra });

const req = (path: string, init: { method?: string; cookie?: string; body?: unknown } = {}) =>
  new Request(`https://x.example${path}`, {
    method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
    headers: { ...(init.cookie ? { cookie: init.cookie } : {}), ...(init.body !== undefined ? { "content-type": "application/json" } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

/** 新しい利用者（クッキー）を作る */
async function user(env: Env): Promise<string> {
  const res = await handle(req("/api/me"), env);
  return res.headers.get("set-cookie")!.split(";")[0];
}

const list = async (env: Env, cookie?: string) =>
  (await (await handle(req("/api/questions", { cookie }), env)).json()) as { questions: SharedEntry[]; usedIds: string[] };

describe.each<[string, () => Store]>([
  ["SQLite", () => openSqliteStore(":memory:")],
  ["D1", () => d1Store(fakeD1())],
])("共有の問題API（%s）", (_name, makeStore) => {
  const newEnv = (): Env => ({ store: makeStore() });

  it("公開すると作成者が記録され、だれでも一覧で見られる。作成者かどうかと、作成者ごとの見分けがつく", async () => {
    const env = newEnv();
    const taro = await user(env);
    const hana = await user(env);

    const created = await handle(req("/api/questions", { cookie: taro, body: { question: q("k-0900"), author: " たろう " } }), env);
    expect(created.status).toBe(201);
    await handle(req("/api/questions", { cookie: hana, body: { question: q("k-0901"), author: "はな" } }), env);

    const asTaro = await list(env, taro);
    expect(asTaro.questions.map((e) => [(e.question as { id: string }).id, e.authorName, e.mine])).toEqual([
      ["k-0900", "たろう", true],
      ["k-0901", "はな", false],
    ]);
    // 子どもの画面（クッキーなしでも）一覧は見られる。だれのものでもない
    const anon = await list(env);
    expect(anon.questions.every((e) => !e.mine)).toBe(true);
    // 作成者ごとの見分け用の値：同じ人は同じ、ちがう人はちがう。利用者IDそのものは出さない
    const keys = asTaro.questions.map((e) => e.authorKey);
    expect(keys[0]).not.toBe(keys[1]);
    expect(anon.questions.map((e) => e.authorKey)).toEqual(keys);
    expect(JSON.stringify(anon)).not.toMatch(/author_?id/i);
  });

  it("ほかの人が直すと、作成者はそのままで「最後に更新した人」が記録される", async () => {
    const env = newEnv();
    const taro = await user(env);
    const hana = await user(env);
    await handle(req("/api/questions", { cookie: taro, body: { question: q("k-0900"), author: "たろう" } }), env);
    const put = await handle(req("/api/questions/k-0900", { method: "PUT", cookie: hana, body: { question: q("k-0900", { hint: "なおした" }), author: "はな" } }), env);
    expect(put.status).toBe(200);
    const [e] = (await list(env, taro)).questions;
    expect(e).toMatchObject({ authorName: "たろう", updatedByName: "はな", mine: true });
    expect((e.question as { hint: string }).hint).toBe("なおした");
  });

  it("公開をやめると一覧から消えるが、id は使われたまま（同じ id では公開できない）", async () => {
    const env = newEnv();
    const taro = await user(env);
    await handle(req("/api/questions", { cookie: taro, body: { question: q("k-0900"), author: "たろう" } }), env);
    const del = await handle(req("/api/questions/k-0900", { method: "DELETE", cookie: taro, body: { author: "たろう" } }), env);
    expect(del.status).toBe(200);
    const after = await list(env);
    expect(after.questions).toEqual([]);
    expect(after.usedIds).toEqual(["k-0900"]);
    expect((await handle(req("/api/questions", { cookie: taro, body: { question: q("k-0900"), author: "たろう" } }), env)).status).toBe(409);
    expect((await handle(req("/api/questions/k-0900", { method: "PUT", cookie: taro, body: { question: q("k-0900"), author: "たろう" } }), env)).status).toBe(404);
    expect((await handle(req("/api/questions/k-0900", { method: "DELETE", cookie: taro, body: { author: "たろう" } }), env)).status).toBe(404);
  });

  it("書きこみにはクッキーと作成者の名前が要る。問題はアプリと同じ検証をする", async () => {
    const env = newEnv();
    const taro = await user(env);
    const post = (body: unknown, cookie: string | null = taro) => handle(req("/api/questions", { cookie: cookie ?? undefined, body }), env);
    expect((await post({ question: q("k-0900"), author: "たろう" }, null)).status).toBe(401);
    expect((await post({ question: q("k-0900"), author: "  " })).status).toBe(400);
    expect((await post({ question: q("k-0900"), author: "あ".repeat(21) })).status).toBe(400);
    expect((await post({ question: q("k-0900", { status: "draft" }), author: "たろう" })).status).toBe(400);
    expect((await post({ question: q("tmp-001"), author: "たろう" })).status).toBe(400);
    expect((await post({ question: q("a-0900"), author: "たろう" })).status).toBe(400); // mode と接頭辞が合わない
    expect((await post({ question: q("k-0900", { answer: "ない答え" }), author: "たろう" })).status).toBe(400);
    expect((await post({ question: q("k-0900"), author: "たろう" })).status).toBe(201);
    expect((await post({ question: q("k-0900"), author: "たろう" })).status).toBe(409);
    // id を変える更新はできない
    const put = await handle(req("/api/questions/k-0900", { method: "PUT", cookie: taro, body: { question: q("k-0901"), author: "たろう" } }), env);
    expect(put.status).toBe(400);
  });
});

describe("公開版の Worker：共有の問題", () => {
  const assets = { fetch: async () => new Response("asset") };
  const env = (): WorkerEnv => ({ DB: fakeD1(), ASSETS: assets, ALLOWED_IPS: "203.0.113.45" });
  const wreq = (path: string, ip: string, init: { method?: string; cookie?: string; body?: unknown } = {}) =>
    new Request(`https://fun-lms.example.workers.dev${path}`, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers: { "cf-connecting-ip": ip, ...(init.cookie ? { cookie: init.cookie } : {}), ...(init.body !== undefined ? { "content-type": "application/json" } : {}) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });

  it("一覧はどこからでも見られる。公開・更新・取り消しは許可したIPからだけ", async () => {
    const e = env();
    const kid = "198.51.100.1";
    const parent = "203.0.113.45";
    const cookie = (await worker.fetch(wreq("/api/me", kid), e)).headers.get("set-cookie")!.split(";")[0];

    expect((await worker.fetch(wreq("/api/questions", kid), e)).status).toBe(200);
    const body = { question: q("k-0900"), author: "たろう" };
    expect((await worker.fetch(wreq("/api/questions", kid, { cookie, body }), e)).status).toBe(403);
    expect((await worker.fetch(wreq("/api/questions/k-0900", kid, { method: "PUT", cookie, body }), e)).status).toBe(403);
    expect((await worker.fetch(wreq("/api/questions/k-0900", kid, { method: "DELETE", cookie, body: { author: "たろう" } }), e)).status).toBe(403);
    // 一覧の下の道（/api/questions/xxx の GET）も公開しない
    expect((await worker.fetch(wreq("/api/questions/k-0900", kid), e)).status).toBe(403);

    expect((await worker.fetch(wreq("/api/questions", parent, { cookie, body }), e)).status).toBe(201);
    const seen = (await (await worker.fetch(wreq("/api/questions", kid), e)).json()) as { questions: SharedEntry[] };
    expect(seen.questions.map((x) => (x.question as { id: string }).id)).toEqual(["k-0900"]);
  });
});

describe("問題バンク：共有の問題", () => {
  const shared = (question: unknown, extra: Partial<SharedEntry> = {}): SharedEntry => ({
    question,
    authorName: "たろう",
    authorKey: "aaaa",
    mine: false,
    createdAt: 1,
    updatedByName: "たろう",
    updatedAt: 1,
    ...extra,
  });
  const cache = (questions: SharedEntry[], usedIds: string[] = []): SharedCache => ({ questions, usedIds });

  it("共有の問題は出題に使われ、作成者がわかる", () => {
    const b = buildBank([], cache([shared(q("k-0900"), { mine: true })]));
    const e = b.entries.find((x) => x.key === "shared:k-0900")!;
    expect(e).toMatchObject({ source: "shared", state: "active", shared: { authorName: "たろう", mine: true } });
    expect(b.questions.some((x) => x.id === "k-0900" && x.status === "published")).toBe(true);
  });

  it("リポジトリに同じ id の公開済み問題があれば、リポジトリを使う", () => {
    const b = buildBank([], cache([shared(q("k-0001", { hint: "共有の版" }))]));
    expect(b.entries.find((x) => x.key === "shared:k-0001")?.state).toBe("superseded");
    expect(b.questions.filter((x) => x.id === "k-0001")).toHaveLength(1);
    expect(b.questions.find((x) => x.id === "k-0001")?.hint).not.toBe("共有の版");
  });

  it("以前この端末だけで公開した問題と同じ id が共有にあれば、共有を使う", () => {
    const local = [{ key: "x", raw: q("k-0900", { hint: "端末の版" }), createdAt: 0, updatedAt: 0 }];
    const b = buildBank(local, cache([shared(q("k-0900"))]));
    expect(b.entries.find((x) => x.key === "x")?.state).toBe("superseded");
    expect(b.questions.filter((x) => x.id === "k-0900")).toHaveLength(1);
  });

  it("公開をやめた id も、使われた id として覚えておく", () => {
    const b = buildBank([], cache([], ["k-0950"]));
    expect(b.sharedUsedIds.has("k-0950")).toBe(true);
    expect(b.usedIds.has("k-0950")).toBe(true);
  });
});

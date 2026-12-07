import { describe, expect, it } from "vitest";
import { handle, type Env } from "../../server/handler";
import { openSqliteStore } from "../../server/sqliteStore";
import { COOKIE_NAME } from "../../server/session";

const newEnv = (): Env => ({ store: openSqliteStore(":memory:") });
const req = (path: string, init: RequestInit & { cookie?: string } = {}) =>
  new Request(`http://localhost${path}`, {
    method: init.method ?? "GET",
    headers: { ...(init.cookie ? { cookie: init.cookie } : {}), ...(init.body ? { "content-type": "application/json" } : {}) },
    body: init.body,
  });
const cookieOf = (res: Response) => res.headers.get("set-cookie")!.split(";")[0];
const ans = (qid: string, at: number, extra = {}) => ({ qid, firstTry: true, attempts: 1, at, ...extra });

async function start(env: Env) {
  const res = await handle(req("/api/me"), env);
  return { res, cookie: cookieOf(res), body: await res.json() };
}

describe("進捗API（クッキー＋DB）", () => {
  it("初めてのブラウザには HttpOnly のクッキーを発行し、空の進捗を返す", async () => {
    const { res, cookie, body } = await start(newEnv());
    expect(res.status).toBe(200);
    expect(cookie.startsWith(`${COOKIE_NAME}=`)).toBe(true);
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/);
    expect(res.headers.get("set-cookie")).toMatch(/SameSite=Lax/);
    expect(body).toEqual({ history: { kid: [], adult: [] }, kv: {}, empty: true });
  });

  it("回答と値を保存し、同じクッキーなら次回も読める。別のクッキーには見えない", async () => {
    const env = newEnv();
    const a = await start(env);
    const post = (cookie: string, records: unknown[]) =>
      handle(req("/api/me/answers", { method: "POST", cookie, body: JSON.stringify({ mode: "kid", records }) }), env);
    expect((await post(a.cookie, [ans("k-0001", 1), ans("k-0002", 2, { fever: true })])).status).toBe(200);
    // 同じ回答を送り直しても二重にならない
    await post(a.cookie, [ans("k-0002", 2, { fever: true })]);
    const put = await handle(req("/api/me/kv/mastery-best%3Akid", { method: "PUT", cookie: a.cookie, body: JSON.stringify({ value: { 図形: 40 } }) }), env);
    expect(put.status).toBe(200);

    const again = await (await handle(req("/api/me", { cookie: a.cookie }), env)).json();
    expect(again.empty).toBe(false);
    expect(again.history.kid).toEqual([ans("k-0001", 1), ans("k-0002", 2, { fever: true })]);
    expect(again.kv).toEqual({ "mastery-best:kid": { 図形: 40 } });

    const b = await start(env);
    expect(b.body.history.kid).toEqual([]);
  });

  it("クッキーがない・知らない書き込みは 401。決められたキー以外は保存しない", async () => {
    const env = newEnv();
    const none = await handle(req("/api/me/answers", { method: "POST", body: JSON.stringify({ mode: "kid", records: [ans("x", 1)] }) }), env);
    expect(none.status).toBe(401);
    const fake = await handle(req("/api/me/answers", { method: "POST", cookie: `${COOKIE_NAME}=${"a".repeat(43)}`, body: "{}" }), env);
    expect(fake.status).toBe(401);
    const { cookie } = await start(env);
    const pin = await handle(req("/api/me/kv/parent-pin", { method: "PUT", cookie, body: JSON.stringify({ value: "x" }) }), env);
    expect(pin.status).toBe(400);
    const bad = await handle(req("/api/me/answers", { method: "POST", cookie, body: JSON.stringify({ mode: "kid", records: [{ qid: "x" }] }) }), env);
    expect(bad.status).toBe(400);
  });

  it("端末に残っていた進捗は、空の利用者にだけ取り込める", async () => {
    const env = newEnv();
    const { cookie } = await start(env);
    const body = JSON.stringify({ history: { adult: [ans("a-0001", 5)] }, kv: { "mastery-best:adult": { NW: 10 }, sound: false } });
    const first = await handle(req("/api/me/import", { method: "POST", cookie, body }), env);
    expect(first.status).toBe(200);
    const data = await first.json();
    expect(data.history.adult).toHaveLength(1);
    expect(data.kv).toEqual({ "mastery-best:adult": { NW: 10 } });
    const second = await handle(req("/api/me/import", { method: "POST", cookie, body }), env);
    expect(second.status).toBe(409);
  });

  it("保存先がなければ 503（画面は端末だけで動く）", async () => {
    expect((await handle(req("/api/me"), {})).status).toBe(503);
  });
});

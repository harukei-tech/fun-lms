/**
 * 進捗API（/api/me/...）。クッキーで利用者を見分け、DB に保存する。
 *   GET  /api/me              進捗をまとめて返す（初めてならクッキーを発行）
 *   POST /api/me/answers      回答を追加 { mode, records: [...] }
 *   PUT  /api/me/kv/:key      値を保存 { value }
 *   POST /api/me/import       この端末に残っていた進捗を、空の利用者に取り込む（DB導入前のデータの引っ越し）
 */
import { z } from "zod";
import { AnswerSchema, MAX_VALUE_BYTES, ModeSchema, SYNC_KEY_RE, type Store } from "./store";
import { cookieHeader, newToken, readToken, userIdOf } from "./session";

type Reply = (body: unknown, status: number, extraHeaders?: Record<string, string>) => Response;

const AnswersBody = z.object({ mode: ModeSchema, records: z.array(AnswerSchema).min(1).max(5000) });
const ValueBody = z.object({ value: z.unknown() });
const ImportBody = z.object({
  history: z.object({ kid: z.array(AnswerSchema).max(5000), adult: z.array(AnswerSchema).max(5000) }).partial(),
  kv: z.record(z.string(), z.unknown()),
});

const tooBig = (v: unknown) => new TextEncoder().encode(JSON.stringify(v) ?? "").length > MAX_VALUE_BYTES;

export async function handleProgress(request: Request, store: Store, reply: Reply, now = Date.now()): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/me/, "") || "/";
  const secure = url.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";

  const token = readToken(request);
  const known = token ? await userIdOf(token).then(async (id) => ((await store.touchUser(id, now)) ? id : null)) : null;

  if (path === "/" && request.method === "GET") {
    if (known) {
      return reply({ ...(await store.load(known)), empty: await store.isEmpty(known) }, 200, { "set-cookie": cookieHeader(token!, secure) });
    }
    // 初めてのブラウザ（またはクッキーが消えた）：新しい利用者を作る
    const fresh = newToken();
    await store.createUser(await userIdOf(fresh), now);
    return reply({ history: { kid: [], adult: [] }, kv: {}, empty: true }, 200, { "set-cookie": cookieHeader(fresh, secure) });
  }

  if (!known) return reply({ error: "セッションがありません。ページを読みこみ直してください。" }, 401);
  const body = await request.json().catch(() => undefined);

  if (path === "/answers" && request.method === "POST") {
    const p = AnswersBody.safeParse(body);
    if (!p.success) return reply({ error: "回答の形が正しくありません" }, 400);
    await store.appendAnswers(known, p.data.mode, p.data.records);
    return reply({ ok: true }, 200);
  }

  const kvMatch = path.match(/^\/kv\/([^/]+)$/);
  if (kvMatch && request.method === "PUT") {
    const key = decodeURIComponent(kvMatch[1]);
    const p = ValueBody.safeParse(body);
    if (!SYNC_KEY_RE.test(key) || !p.success || p.data.value === undefined) return reply({ error: "保存できない値です" }, 400);
    if (tooBig(p.data.value)) return reply({ error: "データが大きすぎます" }, 413);
    await store.putValue(known, key, p.data.value, now);
    return reply({ ok: true }, 200);
  }

  if (path === "/import" && request.method === "POST") {
    const p = ImportBody.safeParse(body);
    if (!p.success) return reply({ error: "取り込むデータの形が正しくありません" }, 400);
    // すでに進捗がある利用者には上書きしない（別の端末の古いデータで消さないため）
    if (!(await store.isEmpty(known))) return reply({ error: "すでに進捗があります" }, 409);
    for (const mode of ["kid", "adult"] as const) {
      const recs = p.data.history[mode];
      if (recs?.length) await store.appendAnswers(known, mode, recs);
    }
    for (const [key, value] of Object.entries(p.data.kv)) {
      if (SYNC_KEY_RE.test(key) && value !== undefined && !tooBig(value)) await store.putValue(known, key, value, now);
    }
    return reply({ ...(await store.load(known)), empty: await store.isEmpty(known) }, 200);
  }

  return reply({ error: "not found" }, 404);
}

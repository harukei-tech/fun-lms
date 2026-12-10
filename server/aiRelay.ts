/**
 * スマホなど、PC 以外の端末から「AIで作る」を使うための中継（公開版の Worker で動く）。
 *
 *   ブラウザ ──/api/ai/*──▶ Worker ──https://xxxx.trycloudflare.com──▶ PC の問題生成サービス（generator/）
 *
 * - PC は Cloudflare Quick Tunnel（compose の tunnel サービス）で外とつながる。URL は起動のたびに変わるので、
 *   PC の generator が POST /api/generator/register で今の URL を登録する（合言葉 GENERATOR_TOKEN 付き）
 * - /api/ai/* は親ページの API なので、Worker が許可したIPからだけ通す（server/worker.ts）
 * - Worker から PC へは合言葉を付けて送る。PC はトンネル用の口では合言葉のない呼び出しを断る
 * - 登録できる URL は *.trycloudflare.com だけ（ほかの場所へ中継させない）
 */
import { bearerToken, sameSecret, tokenUsable } from "./secret";
import type { Store } from "./store";

export const GENERATOR_URL_KEY = "generator-url";
const TUNNEL_URL_RE = /^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com$/;
/** PC は数分おきに登録し直す。これより古い登録は、PC が止まったとみなす */
export const REGISTRATION_TTL_MS = 15 * 60_000;
/** 依頼の大きさの上限（既存の問題の一覧も送るので、少し大きめ） */
const MAX_BODY_BYTES = 1_000_000;
/** PC まで届かないときに長く待たせない（生成そのものは /jobs で待つので、1回の呼び出しは短い） */
const UPSTREAM_TIMEOUT_MS = 20_000;

export interface RelayEnv {
  store: Store;
  /** Worker と PC の合言葉。未設定なら中継は使わない */
  token?: string;
  fetch?: typeof fetch;
  now?: () => number;
}

type Json = (body: unknown, status: number) => Response;

const OFFLINE = "PCの問題生成サービスが動いていません（PCで docker compose --profile tunnel up -d generator tunnel を動かしてください）";

/** POST /api/generator/register { url }（url が null なら登録を消す）。PC の generator から呼ぶ */
export async function handleRegister(request: Request, env: RelayEnv, json: Json): Promise<Response> {
  if (!tokenUsable(env.token)) return json({ error: "not found" }, 404);
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (!(await sameSecret(bearerToken(request), env.token))) return json({ error: "合言葉がちがいます" }, 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "JSONで送ってください" }, 400);
  }
  const url = (body as { url?: unknown } | null)?.url;
  const now = (env.now ?? Date.now)();
  if (url === null) {
    await env.store.setSetting(GENERATOR_URL_KEY, "", now);
    return json({ ok: true }, 200);
  }
  if (typeof url !== "string" || !TUNNEL_URL_RE.test(url)) return json({ error: "登録できるのは https://….trycloudflare.com だけです" }, 400);
  await env.store.setSetting(GENERATOR_URL_KEY, url, now);
  return json({ ok: true }, 200);
}

/** 中継してよい道（generator/service.ts と同じ） */
function upstreamPath(path: string, method: string): string | null {
  if (path === "/status" && method === "GET") return path;
  if (path === "/jobs" && method === "POST") return path;
  if (/^\/jobs\/[A-Za-z0-9-]{1,64}$/.test(path) && method === "GET") return path;
  return null;
}

/** /api/ai/*（status・jobs）を PC の問題生成サービスへ中継する */
export async function handleAiRelay(request: Request, env: RelayEnv, json: Json): Promise<Response> {
  const path = upstreamPath(new URL(request.url).pathname.slice("/api/ai".length), request.method);
  if (!path) return json({ error: "not found" }, 404);
  if (!tokenUsable(env.token)) return json({ error: "スマホなどから使うための中継が設定されていません（GENERATOR_TOKEN）", offline: true }, 503);

  const now = (env.now ?? Date.now)();
  const reg = await env.store.getSetting(GENERATOR_URL_KEY);
  if (!reg?.value || now - reg.updatedAt > REGISTRATION_TTL_MS) return json({ error: OFFLINE, offline: true }, 503);

  let body: string | undefined;
  if (request.method === "POST") {
    if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return json({ error: "JSONで送ってください" }, 415);
    body = await request.text();
    if (new TextEncoder().encode(body).length > MAX_BODY_BYTES) return json({ error: "依頼が大きすぎます" }, 413);
  }

  let res: Response;
  try {
    res = await (env.fetch ?? fetch)(`${reg.value}${path}`, {
      method: request.method,
      headers: { authorization: `Bearer ${env.token.trim()}`, accept: "application/json", ...(body !== undefined ? { "content-type": "application/json" } : {}) },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return json({ error: OFFLINE, offline: true }, 503);
  }
  // トンネルの先が止まっていると、Cloudflare のエラーページ（HTML）が返る
  if (!(res.headers.get("content-type") ?? "").includes("application/json")) return json({ error: OFFLINE, offline: true }, 503);
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    return json({ error: OFFLINE, offline: true }, 503);
  }
  return json(data, res.status);
}

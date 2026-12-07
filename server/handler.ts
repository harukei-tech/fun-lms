/**
 * 問題生成API。Cloudflare Workers の形（export default { fetch }）で書いてあり、
 * ローカルでは server/dev.ts から Node で動かす。APIキーはここ（サーバー側）にだけ置く。
 */
import Anthropic from "@anthropic-ai/sdk";
import domainsJson from "../data/domains.json";
import { DomainsSchema } from "../src/schema/question";
import { generateQuestions, GenerateError } from "./generate";
import { GenerateRequestSchema } from "./schemas";
import { handleProgress } from "./progress";
import type { Store } from "./store";

export interface Env {
  ANTHROPIC_API_KEY?: string;
  /** "1" なら AI を呼ばずに固定の問題を返す（動作確認用） */
  MOCK_AI?: string;
  /** 設定すると、リクエストに x-access-token ヘッダーが必要になる（公開するときは必ず設定） */
  ACCESS_TOKEN?: string;
  /** 公開するときに、呼び出しを許可するオリジン（例：https://example.pages.dev） */
  ALLOWED_ORIGIN?: string;
  /** 進捗の保存先（DB）。ないときは /api/me が 503 を返し、画面は端末だけで動く */
  store?: Store;
}

const domains = DomainsSchema.parse(domainsJson);

function json(body: unknown, status: number, env: Env, extra: Record<string, string> = {}): Response {
  const headers: Record<string, string> = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra };
  if (env.ALLOWED_ORIGIN) {
    headers["access-control-allow-origin"] = env.ALLOWED_ORIGIN;
    headers["access-control-allow-headers"] = "content-type, x-access-token";
    headers["access-control-allow-methods"] = "POST, GET, PUT, OPTIONS";
    // 進捗のクッキーを別オリジンから送るため
    headers["access-control-allow-credentials"] = "true";
  }
  return new Response(JSON.stringify(body), { status, headers });
}

export async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return json({}, 204, env);

  if (env.ACCESS_TOKEN && request.headers.get("x-access-token") !== env.ACCESS_TOKEN) {
    return json({ error: "アクセスが許可されていません" }, 401, env);
  }

  if (url.pathname === "/api/status" && request.method === "GET") {
    return json({ ready: env.MOCK_AI === "1" || !!env.ANTHROPIC_API_KEY, mock: env.MOCK_AI === "1" }, 200, env);
  }

  if (url.pathname === "/api/me" || url.pathname.startsWith("/api/me/")) {
    if (!env.store) return json({ error: "進捗の保存先がありません" }, 503, env);
    try {
      return await handleProgress(request, env.store, (body, status, extra) => json(body, status, env, extra));
    } catch (e) {
      console.error(e);
      return json({ error: "進捗を保存できませんでした" }, 500, env);
    }
  }

  if (url.pathname === "/api/generate" && request.method === "POST") {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: "JSONで送ってください" }, 400, env);
    }
    const parsed = GenerateRequestSchema.safeParse(body);
    if (!parsed.success) return json({ error: parsed.error.issues.map((i) => i.message).join(" / ") }, 400, env);

    const units = typeof body === "object" && body && Array.isArray((body as { units?: unknown }).units)
      ? ((body as { units: unknown[] }).units.filter((u) => typeof u === "string").slice(0, 200) as string[])
      : [];
    try {
      const client = env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }) : undefined;
      const result = await generateQuestions(parsed.data, domains, units, { client, mock: env.MOCK_AI === "1" });
      return json(result, 200, env);
    } catch (e) {
      if (e instanceof GenerateError) return json({ error: e.message }, e.status, env);
      if (e instanceof Anthropic.AuthenticationError) return json({ error: "APIキーが正しくありません" }, 502, env);
      if (e instanceof Anthropic.RateLimitError) return json({ error: "混み合っています。少し待ってからもう一度試してください。" }, 429, env);
      if (e instanceof Anthropic.APIError) return json({ error: `AIの呼び出しに失敗しました（${e.status ?? "接続エラー"}）` }, 502, env);
      console.error(e);
      return json({ error: "サーバーでエラーが起きました" }, 500, env);
    }
  }
  return json({ error: "not found" }, 404, env);
}

export default { fetch: handle };

/**
 * 進捗API・共有の問題・親ページの確認。Cloudflare Workers（server/worker.ts）とローカル（server/dev.ts）で共通。
 * 問題の生成はここには無い（自分の PC で動かす別サービス：generator/）。
 * スマホなどからの「AIで作る」は、ここから PC へ中継する（server/aiRelay.ts。公開版だけ）。
 */
import { handleAiRelay, handleRegister } from "./aiRelay";
import { handleProgress } from "./progress";
import { handleShared } from "./sharedQuestions";
import type { Store } from "./store";

export interface Env {
  /** 進捗の保存先（DB）。ないときは /api/me が 503 を返し、画面は端末だけで動く */
  store?: Store;
  /** PC の問題生成サービスとの合言葉（GENERATOR_TOKEN）。未設定なら /api/ai の中継は使わない */
  generatorToken?: string;
  /** テスト用：PC への呼び出しを差しかえる */
  fetch?: typeof fetch;
}

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });
}

export async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);

  // 親ページを開けるかどうか。公開時は Worker（server/worker.ts）が許可していないIPを先に 403 にするので、ここまで来れば使ってよい
  if (url.pathname === "/api/parent/access" && request.method === "GET") {
    return json({ ok: true }, 200);
  }

  if (url.pathname === "/api/me" || url.pathname.startsWith("/api/me/")) {
    if (!env.store) return json({ error: "進捗の保存先がありません" }, 503);
    try {
      return await handleProgress(request, env.store, json);
    } catch (e) {
      console.error(e);
      return json({ error: "進捗を保存できませんでした" }, 500);
    }
  }

  if (url.pathname === "/api/questions" || url.pathname.startsWith("/api/questions/")) {
    if (!env.store) return json({ error: "問題の保存先がありません" }, 503);
    try {
      return await handleShared(request, env.store, json);
    } catch (e) {
      console.error(e);
      return json({ error: "問題を保存できませんでした" }, 500);
    }
  }

  if (url.pathname === "/api/generator/register" || url.pathname === "/api/ai" || url.pathname.startsWith("/api/ai/")) {
    if (!env.store) return json({ error: "保存先がありません" }, 503);
    const relay = { store: env.store, token: env.generatorToken, fetch: env.fetch };
    try {
      return url.pathname === "/api/generator/register" ? await handleRegister(request, relay, json) : await handleAiRelay(request, relay, json);
    } catch (e) {
      console.error(e);
      return json({ error: "中継でエラーが起きました" }, 500);
    }
  }

  return json({ error: "not found" }, 404);
}

export default { fetch: handle };

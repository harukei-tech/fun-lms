/**
 * 公開用：Cloudflare Workers の入口（wrangler.jsonc の main）。
 *   - 子ども用の画面・進捗API・共有の問題の一覧（GET /api/questions）：だれでも使える
 *   - それ以外の API（問題の公開・更新・取り消し、親ページの確認など、親ページが使うもの）：接続元IP（CF-Connecting-IP）が許可リスト ALLOWED_IPS にあるときだけ
 *     画面は HashRouter（#/parent）なのでサーバーからは見分けられない。画面側は /api/parent/access に聞いて、
 *     403 なら中に入れない（src/features/parent/access.ts）。本当の制限はこの API 側
 *   - /api/... は server/handler.ts（進捗は D1）、それ以外は dist/ の画面（Workers の静的アセット）
 *   - 問題の生成はここには無い。自分の PC の生成サービス（generator/）を、Cloudflare Quick Tunnel 越しに中継する（/api/ai/*、server/aiRelay.ts）
 *     PC からの URL の登録（POST /api/generator/register）だけは IP ではなく合言葉（GENERATOR_TOKEN）で確かめる
 *
 * ALLOWED_IPS・GENERATOR_TOKEN は Cloudflare の secret に入れる（リポジトリには書かない）。
 */
import { handle } from "./handler";
import { d1Store, type D1Database } from "./d1Store";
import { isAllowed, parseAllowList, type ParsedAllowList } from "./ipAllow";

export interface WorkerEnv {
  DB: D1Database;
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** 親ページを使ってよいIP（カンマ区切り。CIDR 可）。未設定・空・書き間違いがあれば、だれも親ページを使えない */
  ALLOWED_IPS?: string;
  /** PC の問題生成サービスとの合言葉（32文字以上）。未設定ならスマホなどからは「AIで作る」を使えない */
  GENERATOR_TOKEN?: string;
}

// 同じ secret の値なら解析し直さない（Worker のインスタンスはしばらく使い回される）
let cache: { raw: string | undefined; list: ParsedAllowList } | undefined;
function allowList(raw: string | undefined): ParsedAllowList {
  if (cache && cache.raw === raw) return cache.list;
  const list = parseAllowList(raw);
  if (list.invalid.length) console.error(`ALLOWED_IPS に読めない項目があるため、親ページはだれも使えません: ${list.invalid.join(", ")}`);
  else if (!list.rules.length) console.error("ALLOWED_IPS が設定されていないため、親ページはだれも使えません");
  cache = { raw, list };
  return list;
}

const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  // 検索エンジンに載せない
  "x-robots-tag": "noindex, nofollow",
};

function withHeaders(res: Response, extra: Record<string, string>): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(extra)) out.headers.set(k, v);
  return out;
}

const isApi = (path: string) => path === "/api" || path.startsWith("/api/");
/**
 * IP で制限しない API：進捗（/api/me）と共有の問題の一覧（GET /api/questions）。
 * PC からの URL の登録（POST /api/generator/register）は、PC のIPが変わっても届くよう IP ではなく合言葉で確かめる。
 * それ以外は許可したIPからだけ
 */
const isPublicApi = (path: string, method: string) =>
  path === "/api/me" ||
  path.startsWith("/api/me/") ||
  (path === "/api/questions" && (method === "GET" || method === "HEAD")) ||
  (path === "/api/generator/register" && method === "POST");

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (isApi(url.pathname) && !isPublicApi(url.pathname, request.method)) {
      // CF-Connecting-IP は Cloudflare が付け直すので、利用者が偽装することはできない
      const ip = request.headers.get("cf-connecting-ip");
      if (!isAllowed(ip, allowList(env.ALLOWED_IPS))) {
        // 相手自身のIPを返しておくと、許可リストに足すときに役立つ（漏れる情報はない）
        return new Response(JSON.stringify({ error: "この場所からは使えません", ip }), {
          status: 403,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...SECURITY_HEADERS },
        });
      }
    }

    if (isApi(url.pathname)) {
      const res = await handle(request, { store: d1Store(env.DB), generatorToken: env.GENERATOR_TOKEN });
      return withHeaders(res, SECURITY_HEADERS);
    }
    return withHeaders(await env.ASSETS.fetch(request), SECURITY_HEADERS);
  },
};

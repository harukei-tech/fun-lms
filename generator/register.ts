/**
 * Quick Tunnel の今の URL を、公開版の Worker に知らせる（POST /api/generator/register、server/aiRelay.ts）。
 * URL は cloudflared の起動のたびに変わる。cloudflared の metrics（/quicktunnel）から読み、
 * 変わったとき・数分おきに登録し直す。止めるときは登録を消す。
 */

export interface RegisterOptions {
  /** cloudflared の metrics（例：http://tunnel:2000） */
  metricsUrl: string;
  /** 公開版の URL（例：https://fun-lms.xxx.workers.dev） */
  appUrl: string;
  token: string;
  fetch?: typeof fetch;
  log?: (msg: string) => void;
  now?: () => number;
}

/** 変わっていなくても、これだけたったら登録し直す（Worker 側は 15 分で古いとみなす） */
export const REFRESH_MS = 5 * 60_000;

/** 今の Quick Tunnel のホスト名（まだ無ければ null） */
export async function readTunnelHost(metricsUrl: string, f: typeof fetch = fetch): Promise<string | null> {
  try {
    const r = await f(`${metricsUrl.replace(/\/+$/, "")}/quicktunnel`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const host = ((await r.json()) as { hostname?: unknown }).hostname;
    return typeof host === "string" && host.endsWith(".trycloudflare.com") ? host : null;
  } catch {
    return null;
  }
}

export function createRegistrar(o: RegisterOptions) {
  const f = o.fetch ?? fetch;
  const log = o.log ?? console.log;
  const now = o.now ?? Date.now;
  const endpoint = `${o.appUrl.replace(/\/+$/, "")}/api/generator/register`;
  let last: { url: string; at: number } | null = null;
  let failing = false;

  const send = async (url: string | null) => {
    const r = await f(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${o.token.trim()}`, "content-type": "application/json" },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) throw new Error(`${r.status} ${((await r.json().catch(() => ({}))) as { error?: string }).error ?? ""}`.trim());
  };

  return {
    /** 1回分。登録し直したら true */
    async tick(): Promise<boolean> {
      const host = await readTunnelHost(o.metricsUrl, f);
      if (!host) return false;
      const url = `https://${host}`;
      if (last && last.url === url && now() - last.at < REFRESH_MS) return false;
      try {
        await send(url);
        // URL そのものはログに出さない（知られても合言葉がなければ使えないが、念のため）
        if (!last || last.url !== url || failing) log("トンネルの URL を公開版に登録しました（スマホなどからも「AIで作る」が使えます）");
        last = { url, at: now() };
        failing = false;
        return true;
      } catch (e) {
        if (!failing) log(`トンネルの URL を公開版に登録できませんでした：${(e as Error).message}（PUBLIC_APP_URL・GENERATOR_TOKEN を確認してください）`);
        failing = true;
        return false;
      }
    },
    /** 止めるときに登録を消す（失敗しても気にしない。Worker 側は時間で古いとみなす） */
    async unregister(): Promise<void> {
      if (!last) return;
      await send(null).catch(() => {});
      last = null;
    },
  };
}

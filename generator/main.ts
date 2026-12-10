/**
 * 問題生成サービスの起動（compose の generator サービス）。generator/service.ts を Node の HTTP サーバーで動かす。
 *   PORT（8788）        ：この PC のブラウザから（compose で 127.0.0.1 にだけ公開）
 *   TUNNEL_PORT（8789） ：Cloudflare Quick Tunnel（compose の tunnel サービス）から。合言葉 GENERATOR_TOKEN が要る
 * GENERATOR_TOKEN・PUBLIC_APP_URL・TUNNEL_METRICS_URL がそろっていれば、トンネルの URL を公開版に登録し続ける。
 */
import { createServer } from "node:http";
import { tokenUsable } from "../server/secret";
import { claudeCliModel } from "./claudeCli";
import { createRegistrar } from "./register";
import { createGenerator, parseOrigins, type Via } from "./service";

const mock = process.env.MOCK_AI === "1";
const hasToken = !!process.env.CLAUDE_CODE_OAUTH_TOKEN;
const token = process.env.GENERATOR_TOKEN?.trim() || undefined;
const generator = createGenerator({
  allowedOrigins: parseOrigins(process.env.GENERATOR_ALLOWED_ORIGINS ?? "http://localhost:5173"),
  model: hasToken ? claudeCliModel() : undefined,
  mock,
  token,
});
const port = Number(process.env.PORT ?? 8788);
const tunnelPort = Number(process.env.TUNNEL_PORT ?? 8789);

function serve(via: Via, listenPort: number, onListen: () => void) {
  createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
      const request = new Request(`http://localhost${req.url}`, {
        method: req.method,
        headers,
        body: req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS" ? undefined : body,
      });
      const response = await generator.handle(request, via);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (e) {
      console.error(e);
      res.writeHead(500).end();
    }
  }).listen(listenPort, onListen);
}

serve("local", port, () => {
  const mode = mock ? "モック（AIを呼ばない）" : hasToken ? "Claude Code（サブスクリプション）" : "トークン未設定（.env の CLAUDE_CODE_OAUTH_TOKEN）";
  console.log(`問題生成サービス: http://localhost:${port}  [${mode}]`);
  console.log(`呼び出しを許可する画面: ${parseOrigins(process.env.GENERATOR_ALLOWED_ORIGINS ?? "http://localhost:5173").join(", ") || "（なし）"}`);
});

const metricsUrl = process.env.TUNNEL_METRICS_URL?.trim();
const appUrl = process.env.PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
if (!tokenUsable(token)) {
  console.log("スマホなどから使うための口は閉じています（.env の GENERATOR_TOKEN が未設定か、32文字未満）");
} else {
  serve("tunnel", tunnelPort, () => console.log(`トンネルからの口: ${tunnelPort}（合言葉が要る）`));
  if (metricsUrl && appUrl?.startsWith("https://")) {
    const registrar = createRegistrar({ metricsUrl, appUrl, token });
    const timer = setInterval(() => void registrar.tick(), 30_000);
    void registrar.tick();
    const stop = () => {
      clearInterval(timer);
      void registrar.unregister().finally(() => process.exit(0));
      setTimeout(() => process.exit(0), 5000).unref();
    };
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop);
  } else {
    console.log("トンネルの URL は登録しません（.env の PUBLIC_APP_URL に公開版の https:// の URL を書いてください）");
  }
}

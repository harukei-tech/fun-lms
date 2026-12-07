/** ローカル用：server/handler.ts を Node の HTTP サーバーで動かす（compose の api サービス） */
import { createServer } from "node:http";
import { handle, type Env } from "./handler";
import { openSqliteStore } from "./sqliteStore";

// 進捗の DB。compose では名前付きボリューム（/data）に置くので、コンテナを作り直しても消えない
const dbPath = process.env.DB_PATH ?? "/data/fun-lms.db";

const env: Env = {
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || undefined,
  MOCK_AI: process.env.MOCK_AI,
  ACCESS_TOKEN: process.env.ACCESS_TOKEN || undefined,
  ALLOWED_ORIGIN: process.env.ALLOWED_ORIGIN || undefined,
  store: openSqliteStore(dbPath),
};
const port = Number(process.env.PORT ?? 8787);

createServer(async (req, res) => {
  try {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const request = new Request(`http://localhost${req.url}`, {
      method: req.method,
      headers: req.headers as Record<string, string>,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
    });
    const response = await handle(request, env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) {
    console.error(e);
    res.writeHead(500).end();
  }
}).listen(port, () => {
  const mode = env.MOCK_AI === "1" ? "モック（AIを呼ばない）" : env.ANTHROPIC_API_KEY ? "AIあり" : "APIキー未設定";
  console.log(`問題生成API: http://localhost:${port}  [${mode}]  進捗DB: ${dbPath}`);
});

/** ローカル用：server/handler.ts（進捗API）を Node の HTTP サーバーで動かす（compose の api サービス） */
import { createServer } from "node:http";
import { handle, type Env } from "./handler";
import { openSqliteStore } from "./sqliteStore";

// 進捗の DB。compose では名前付きボリューム（/data）に置くので、コンテナを作り直しても消えない
const dbPath = process.env.DB_PATH ?? "/data/fun-lms.db";

const env: Env = { store: openSqliteStore(dbPath) };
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
  console.log(`進捗API: http://localhost:${port}  進捗DB: ${dbPath}`);
});

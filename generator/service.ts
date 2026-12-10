/**
 * 問題生成サービス（自分の PC で動かす。compose の generator サービス）。
 *   GET  /status     使えるか { ready, mock }
 *   POST /jobs       問題を作り始める → 202 { id }
 *   GET  /jobs/:id   進み具合 { state: "running" } / { state: "done", result } / { state: "error", error, status }
 *
 * 生成は数分かかることがある。Cloudflare 経由の呼び出しは約100秒で切れるので、作り始めて、できたかを何度か聞く形にしている。
 *
 * 呼び出しの口は2つ（generator/main.ts）：
 *   - local  ：この PC のブラウザから直接（http://localhost:8788）。compose で 127.0.0.1 にだけ公開する
 *       - Origin が許可リスト（GENERATOR_ALLOWED_ORIGINS）にある画面からだけ（ほかのサイトに勝手に使わせない）
 *       - Host が localhost / 127.0.0.1 のときだけ（DNS リバインディング対策）
 *       - POST は application/json だけ（ブラウザが必ず事前確認＝プリフライトをするので、許可していないサイトからは送れない）
 *   - tunnel ：スマホなどから、公開版の Worker が Cloudflare Quick Tunnel 越しに中継してくる（server/aiRelay.ts）
 *       - 合言葉（GENERATOR_TOKEN）が合うときだけ。トンネルの URL を知られても、合言葉がなければ何もできない
 *       - compose のネットワーク内（tunnel サービス）からだけ届き、PC の外には公開しない
 * どちらの口でも、同時に作るのは1件だけ。
 */
import domainsJson from "../data/domains.json";
import { bearerToken, sameSecret, tokenUsable } from "../server/secret";
import { DomainsSchema } from "../src/schema/question";
import { generateQuestions, GenerateError, type GenerateResult, type Model } from "./generate";
import { GenerateRequestSchema } from "./schemas";

export interface ServiceEnv {
  /** 呼び出しを許可する画面のオリジン（カンマ区切り。例：https://fun-lms.xxx.workers.dev,http://localhost:5173） */
  allowedOrigins: string[];
  /** AI の呼び出し（なければ「準備ができていない」） */
  model?: Model;
  /** true なら AI を呼ばずに固定の問題を返す（動作確認用） */
  mock?: boolean;
  /** トンネル経由（Worker からの中継）の合言葉。32文字未満・未設定なら、トンネルの口はすべて断る */
  token?: string;
}

export type Via = "local" | "tunnel";

export type JobView =
  | { state: "running"; startedAt: number }
  | { state: "done"; result: GenerateResult }
  | { state: "error"; error: string; status: number };

const domains = DomainsSchema.parse(domainsJson);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
/** 終わった結果を取りに来るのを待つ時間 */
const KEEP_FINISHED_MS = 30 * 60_000;
const MAX_JOBS = 20;

export function parseOrigins(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(/[\s,]+/)
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export interface Generator {
  handle(request: Request, via?: Via): Promise<Response>;
}

export function createGenerator(env: ServiceEnv, now: () => number = Date.now): Generator {
  const jobs = new Map<string, { view: JobView; finishedAt?: number }>();
  let running = false;

  const prune = () => {
    const t = now();
    for (const [id, j] of jobs) if (j.finishedAt !== undefined && t - j.finishedAt > KEEP_FINISHED_MS) jobs.delete(id);
    // 多すぎるときは古いものから（終わったものだけ）
    for (const [id, j] of jobs) {
      if (jobs.size <= MAX_JOBS) break;
      if (j.finishedAt !== undefined) jobs.delete(id);
    }
  };

  const startJob = (req: Parameters<typeof generateQuestions>[0], units: string[]): string => {
    const id = crypto.randomUUID();
    const job: { view: JobView; finishedAt?: number } = { view: { state: "running", startedAt: now() } };
    jobs.set(id, job);
    running = true;
    void generateQuestions(req, domains, units, { model: env.model, mock: env.mock })
      .then((result) => {
        job.view = { state: "done", result };
      })
      .catch((e: unknown) => {
        if (e instanceof GenerateError) job.view = { state: "error", error: e.message, status: e.status };
        else {
          console.error(e);
          job.view = { state: "error", error: "生成サービスでエラーが起きました", status: 500 };
        }
      })
      .finally(() => {
        job.finishedAt = now();
        running = false;
      });
    return id;
  };

  return {
    async handle(request, via = "local") {
      const url = new URL(request.url);
      const cors: Record<string, string> = {};
      const json = (body: unknown, status: number) =>
        new Response(JSON.stringify(body), {
          status,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...cors },
        });

      if (via === "tunnel") {
        // インターネットから届く口。合言葉が合わなければ、何があるかも教えない
        if (!tokenUsable(env.token) || !(await sameSecret(bearerToken(request), env.token))) return json({ error: "unauthorized" }, 401);
      } else {
        const origin = request.headers.get("origin");
        const host = (request.headers.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
        const localHost = LOCAL_HOSTS.has(host);
        const allowed = localHost && origin !== null && env.allowedOrigins.includes(origin);
        if (allowed) {
          cors["access-control-allow-origin"] = origin;
          cors["vary"] = "Origin";
        }
        if (!localHost) return json({ error: "localhost からだけ使えます" }, 403);
        if (!allowed) return json({ error: "この画面からは使えません（GENERATOR_ALLOWED_ORIGINS に追加してください）" }, 403);

        if (request.method === "OPTIONS") {
          return new Response(null, {
            status: 204,
            headers: {
              ...cors,
              "access-control-allow-methods": "GET, POST",
              "access-control-allow-headers": "content-type",
              // 公開サイトから localhost を呼ぶときの、ブラウザの事前確認（Private Network Access）に答える
              "access-control-allow-private-network": "true",
              "access-control-max-age": "600",
            },
          });
        }
      }

      if (url.pathname === "/status" && request.method === "GET") {
        return json({ ready: !!env.mock || !!env.model, mock: !!env.mock }, 200);
      }

      if (url.pathname === "/jobs" && request.method === "POST") {
        if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
          return json({ error: "JSONで送ってください" }, 415);
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ error: "JSONで送ってください" }, 400);
        }
        const parsed = GenerateRequestSchema.safeParse(body);
        if (!parsed.success) return json({ error: parsed.error.issues.map((i) => i.message).join(" / ") }, 400);
        const units =
          typeof body === "object" && body && Array.isArray((body as { units?: unknown }).units)
            ? ((body as { units: unknown[] }).units.filter((u) => typeof u === "string").slice(0, 200) as string[])
            : [];
        if (!env.mock && !env.model) return json({ error: "AIが設定されていません" }, 503);
        if (running) return json({ error: "ほかの問題を作っているところです。終わってからもう一度試してください。" }, 429);
        prune();
        return json({ id: startJob(parsed.data, units) }, 202);
      }

      const m = /^\/jobs\/([A-Za-z0-9-]{1,64})$/.exec(url.pathname);
      if (m && request.method === "GET") {
        const job = jobs.get(m[1]);
        if (!job) return json({ error: "見つかりません（時間がたって消えたかもしれません）" }, 404);
        return json(job.view, 200);
      }

      return json({ error: "not found" }, 404);
    },
  };
}

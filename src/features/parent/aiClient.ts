import type { Mode } from "../../schema/question";
import type { ValidationIssue } from "../../schema/validate";

/**
 * 問題生成サービス（自分の PC で動かす。compose の generator サービス、generator/）へのつなぎ方は2通り：
 *   - relay  ：公開版の Worker（/api/ai）が Cloudflare Quick Tunnel 越しに PC へ中継する。スマホなどからも使える（server/aiRelay.ts）
 *   - direct ：この PC のブラウザから直接 localhost を呼ぶ（開発中や、トンネルを動かしていないとき）
 * どちらも、PC でサービスが動いているときだけ使える。
 */
export const GENERATOR_URL = ((import.meta.env.VITE_GENERATOR_URL as string | undefined) ?? "http://localhost:8788").replace(/\/+$/, "");
const RELAY_URL = "/api/ai";

export type AiVia = "relay" | "direct";
export interface AiStatus {
  ready: boolean;
  mock: boolean;
  via: AiVia;
}

const baseOf = (via: AiVia) => (via === "relay" ? RELAY_URL : GENERATOR_URL);
/** できたかを聞く間隔と、待つ上限 */
const POLL_MS = 2000;
const MAX_WAIT_MS = 15 * 60_000;
/** 聞くのに続けて失敗したら、あきらめる回数（一時的な切断は待つ） */
const MAX_POLL_FAILURES = 5;

export interface GenerateInput {
  mode: Mode;
  request: string;
  count: number;
  difficulty: 0 | 1 | 2 | 3;
  domain?: string;
  /** kid の学年 */
  grade?: number;
  existing?: string[];
  units?: string[];
}

export interface GeneratedItem {
  raw: Record<string, unknown>;
  issues: ValidationIssue[];
}

export interface GenerateResponse {
  items: GeneratedItem[];
  note: string;
  repaired: boolean;
  model: string;
}

async function probe(url: string): Promise<{ ready: boolean; mock: boolean } | null> {
  try {
    // つながらないときに長く待たせない
    const r = await fetch(url, { signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (!r.ok) return null;
    const b = (await r.json()) as { ready?: unknown; mock?: unknown };
    return { ready: b.ready === true, mock: b.mock === true };
  } catch {
    return null;
  }
}

/** 使えるつなぎ方を探す。先に Worker 経由（スマホでも使える）、だめならこの PC の localhost。どちらもだめなら null */
export async function aiStatus(): Promise<AiStatus | null> {
  const relay = await probe(`${RELAY_URL}/status`);
  if (relay) return { ...relay, via: "relay" };
  const direct = await probe(`${GENERATOR_URL}/status`);
  return direct ? { ...direct, via: "direct" } : null;
}

const UNREACHABLE = "問題生成サービスにつながりません。PC で生成サービスが動いているか確認してください（docs/deploy.md）";

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("aborted", "AbortError"));
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException("aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function call(url: string, init: RequestInit): Promise<{ status: number; body: Record<string, unknown> }> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, cache: "no-store" });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error(UNREACHABLE);
  }
  const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: r.status, body };
}

/** 問題を作る：作り始めて（POST /jobs）、できるまで聞く（GET /jobs/:id） */
export async function generate(input: GenerateInput, via: AiVia, signal?: AbortSignal): Promise<GenerateResponse> {
  const base = baseOf(via);
  const started = await call(`${base}/jobs`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });
  if (started.status !== 202 || typeof started.body.id !== "string") {
    throw new Error((started.body.error as string | undefined) ?? `エラー（${started.status}）`);
  }
  const id = started.body.id;
  const t0 = Date.now();
  let failures = 0;
  while (Date.now() - t0 < MAX_WAIT_MS) {
    await wait(POLL_MS, signal);
    let res: { status: number; body: Record<string, unknown> };
    try {
      res = await call(`${base}/jobs/${encodeURIComponent(id)}`, { signal });
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      if (++failures >= MAX_POLL_FAILURES) throw e;
      continue;
    }
    if (res.status !== 200) {
      // 中継の一時的な失敗（503）は少し待つ。それ以外（404 など）はあきらめる
      if (res.status === 503 && ++failures < MAX_POLL_FAILURES) continue;
      throw new Error((res.body.error as string | undefined) ?? `エラー（${res.status}）`);
    }
    failures = 0;
    const state = res.body.state;
    if (state === "done") return res.body.result as GenerateResponse;
    if (state === "error") throw new Error((res.body.error as string | undefined) ?? "生成できませんでした");
  }
  throw new Error("時間がかかりすぎたので、待つのをやめました。少ない問題数でもう一度試してください。");
}

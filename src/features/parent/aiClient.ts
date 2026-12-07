import type { Mode } from "../../schema/question";
import type { ValidationIssue } from "../../schema/validate";

/** 問題生成APIの場所。ローカルでは Vite のプロキシ経由（同じオリジンの /api） */
const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";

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

export async function aiStatus(): Promise<{ ready: boolean; mock: boolean } | null> {
  try {
    const r = await fetch(`${BASE}/api/status`);
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

export async function generate(input: GenerateInput, signal?: AbortSignal): Promise<GenerateResponse> {
  let r: Response;
  try {
    r = await fetch(`${BASE}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error("問題生成サーバーにつながりません（docker compose up -d で api が動いているか確認してください）");
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((body as { error?: string }).error ?? `エラー（${r.status}）`);
  return body as GenerateResponse;
}

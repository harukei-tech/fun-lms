import { ID_PREFIX, OFFICIAL_ID_RE, type Mode, type Question } from "../schema/question";

/** その mode の正式IDの最大番号 + 1 */
export function nextOfficialId(mode: Mode, usedIds: Iterable<string>): string {
  let max = 0;
  for (const id of usedIds) {
    const m = OFFICIAL_ID_RE.exec(id);
    if (m && m[1] === ID_PREFIX[mode]) max = Math.max(max, Number(m[2]));
  }
  return `${ID_PREFIX[mode]}-${String(max + 1).padStart(4, "0")}`;
}

/**
 * 承認：status を published にし、正式なIDを振る。
 * すでに正式な形式の id で、ほかの公開済み問題と重ならなければその id のまま。
 * usedIds：すべての問題（下書きを含む）の id。publishedIds：このエントリー以外の公開済み問題の id。
 */
export function approveQuestion(q: Question, usedIds: Iterable<string>, publishedIds: ReadonlySet<string>): Question {
  const m = OFFICIAL_ID_RE.exec(q.id);
  const keep = m && m[1] === ID_PREFIX[q.mode] && !publishedIds.has(q.id);
  return { ...q, id: keep ? q.id : nextOfficialId(q.mode, usedIds), status: "published" };
}

/** 項目の並びをそろえて JSON にする（差分を見やすくするため） */
const FIELD_ORDER: (keyof Question)[] = [
  "id", "status", "mode", "subject", "domain", "unit", "tags", "difficulty", "grade",
  "question", "figure", "choices", "answer", "hint", "explanation",
];

export function canonical(q: Question): Question {
  const out: Record<string, unknown> = {};
  for (const k of FIELD_ORDER) if (q[k] !== undefined) out[k] = q[k];
  return out as Question;
}

export function toExportJson(qs: readonly Question[]): string {
  const sorted = [...qs].sort((a, b) => a.id.localeCompare(b.id));
  return JSON.stringify(sorted.map(canonical), null, 2) + "\n";
}

/**
 * 貼り付けられたテキストから問題の配列を取り出す。
 * AI の出力によくある ```json ... ``` の囲みや、1問だけのオブジェクトにも対応する。
 */
export function parsePasted(text: string): { items: unknown[] } | { error: string } {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const body = (fenced ? fenced[1] : text).trim();
  if (!body) return { error: "何も貼り付けられていません" };
  try {
    const data: unknown = JSON.parse(body);
    if (Array.isArray(data)) return { items: data };
    if (data && typeof data === "object") return { items: [data] };
    return { error: "問題の配列（[ ... ]）か、1問のオブジェクト（{ ... }）を貼り付けてください" };
  } catch (e) {
    return { error: `JSONとして読めません：${(e as Error).message}` };
  }
}

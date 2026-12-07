import type { Question } from "../schema/question";
import type { AnswerRecord } from "../storage/progress";

/** 正答率は「1回目で正解したか」で数える */
export interface Tally {
  answered: number;
  correct: number;
}

export const emptyTally = (): Tally => ({ answered: 0, correct: 0 });
export const rate = (t: Tally | undefined): number | null => (t && t.answered ? t.correct / t.answered : null);
export const percent = (t: Tally | undefined): string => {
  const r = rate(t);
  return r === null ? "—" : `${Math.round(r * 100)}%`;
};

/**
 * 履歴を key ごとに集計する。今は存在しない問題（削除・ID変更）の履歴は無視する。
 * recent を指定すると、key ごとに新しい方から recent 件だけを数える。
 */
export function tallyBy(
  history: readonly AnswerRecord[],
  questions: ReadonlyMap<string, Question>,
  key: (q: Question) => string,
  recent?: number,
): Map<string, Tally> {
  const out = new Map<string, Tally>();
  const sorted = [...history].sort((a, b) => b.at - a.at); // 新しい順
  for (const r of sorted) {
    const q = questions.get(r.qid);
    if (!q) continue;
    const k = key(q);
    const t = out.get(k) ?? emptyTally();
    if (recent !== undefined && t.answered >= recent) continue;
    t.answered += 1;
    if (r.firstTry) t.correct += 1;
    out.set(k, t);
  }
  return out;
}

export function totalTally(history: readonly AnswerRecord[], questions: ReadonlyMap<string, Question>): Tally {
  return tallyBy(history, questions, () => "all").get("all") ?? emptyTally();
}

/** 復習の重み付けに使う、unit ごとの直近の正答率 */
export const UNIT_RECENT = 10;
export function unitRecentRates(history: readonly AnswerRecord[], questions: ReadonlyMap<string, Question>): Map<string, number> {
  const m = new Map<string, number>();
  for (const [unit, t] of tallyBy(history, questions, (q) => q.unit, UNIT_RECENT)) m.set(unit, t.correct / t.answered);
  return m;
}

export const byId = (qs: readonly Question[]): Map<string, Question> => new Map(qs.map((q) => [q.id, q]));

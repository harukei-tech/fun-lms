import type { AnswerRecord } from "../storage/progress";

/**
 * 簡易的な間隔反復（Leitner 方式）。
 * 1回目で正解 → 次の箱へ。まちがえた（kid で2回目以降に正解した場合も含む）→ 箱0に戻る。
 * 箱ごとに、次に出すまでの日数が決まっている。
 */
export const BOX_INTERVAL_DAYS = [0, 1, 3, 7, 14] as const;
export const MAX_BOX = BOX_INTERVAL_DAYS.length - 1;
const DAY = 24 * 60 * 60 * 1000;

export interface CardState {
  qid: string;
  box: number;
  seen: number;
  correct: number;
  lastAt: number;
  lastCorrect: boolean;
  dueAt: number;
}

/** 履歴から問題ごとの状態を作る（状態は保存せず、毎回履歴から計算する） */
export function buildCardStates(history: readonly AnswerRecord[]): Map<string, CardState> {
  const map = new Map<string, CardState>();
  for (const r of [...history].sort((a, b) => a.at - b.at)) {
    const s = map.get(r.qid) ?? { qid: r.qid, box: 0, seen: 0, correct: 0, lastAt: 0, lastCorrect: false, dueAt: 0 };
    s.seen += 1;
    s.lastAt = r.at;
    s.lastCorrect = r.firstTry;
    if (r.firstTry) {
      s.correct += 1;
      s.box = Math.min(MAX_BOX, s.box + 1);
    } else {
      s.box = 0;
    }
    s.dueAt = r.at + BOX_INTERVAL_DAYS[s.box] * DAY;
    map.set(r.qid, s);
  }
  return map;
}

/** 出題の優先度：小さいほど先に出す */
export const Tier = { Wrong: 0, Due: 1, Unseen: 2, Later: 3 } as const;
export type TierValue = (typeof Tier)[keyof typeof Tier];

export function tierOf(state: CardState | undefined, now: number): TierValue {
  if (!state) return Tier.Unseen;
  if (!state.lastCorrect) return Tier.Wrong;
  if (state.dueAt <= now) return Tier.Due;
  return Tier.Later;
}

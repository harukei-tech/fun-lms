import type { Question } from "../schema/question";
import type { AnswerRecord } from "../storage/progress";
import { shuffle, type Rng } from "./random";
import { buildCardStates, Tier, tierOf } from "./srs";
import { byId, unitRecentRates } from "./stats";

export const KID_SESSION = { min: 5, max: 10, default: 5 } as const;
export const ADULT_SESSION_SIZES = [5, 10, 20] as const;

/**
 * smart：おまかせ（まちがえた問題 → 復習の期限が来た問題 → まだ出ていない問題 → 残り）
 * review：まちがえた問題と期限が来た問題だけ
 * random：ランダム
 */
export type Strategy = "smart" | "review" | "random";

export interface SessionItem {
  question: Question;
  /** 表示用にシャッフル済みの選択肢 */
  choices: string[];
}

export interface BuildOptions {
  history?: readonly AnswerRecord[];
  strategy?: Strategy;
  rng?: Rng;
  now?: number;
}

/** 選択肢は表示のたびにシャッフルする（answer は文字列なので順番に依存しない） */
export function toSessionItem(q: Question, rng: Rng = Math.random): SessionItem {
  return { question: q, choices: shuffle(q.choices, rng) };
}

/** 優先度の順に並べた問題（出題候補）。復習の件数表示にも使う */
export function orderPool(pool: readonly Question[], opts: BuildOptions = {}): Question[] {
  const { history = [], strategy = "smart", rng = Math.random, now = Date.now() } = opts;
  if (strategy === "random") return shuffle(pool, rng);

  const states = buildCardStates(history);
  const unitRate = unitRecentRates(history, byId(pool));
  const scored = pool.map((q) => {
    const tier = tierOf(states.get(q.id), now);
    // 同じ優先度の中では、unit の正答率が低いものを先に。少しゆらぎを入れて毎回同じ順にならないようにする
    const weight = (unitRate.get(q.unit) ?? 0.5) + rng() * 0.35;
    return { q, tier, weight };
  });
  return scored
    .filter((s) => strategy !== "review" || s.tier === Tier.Wrong || s.tier === Tier.Due)
    .sort((a, b) => a.tier - b.tier || a.weight - b.weight)
    .map((s) => s.q);
}

export function buildSession(pool: readonly Question[], size: number, opts: BuildOptions = {}): SessionItem[] {
  const rng = opts.rng ?? Math.random;
  const chosen = orderPool(pool, opts).slice(0, Math.max(0, size));
  // 選んだ問題の中では順番を混ぜる（同じ unit が続きすぎないように）
  return shuffle(chosen, rng).map((q) => toSessionItem(q, rng));
}

export function isCorrect(q: Question, choice: string): boolean {
  return q.answer === choice;
}

/** 復習が必要な問題の数（まちがえた + 期限が来た） */
export function reviewCount(pool: readonly Question[], history: readonly AnswerRecord[], now = Date.now()): number {
  const states = buildCardStates(history);
  return pool.filter((q) => {
    const t = tierOf(states.get(q.id), now);
    return t === Tier.Wrong || t === Tier.Due;
  }).length;
}

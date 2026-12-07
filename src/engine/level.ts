/**
 * kid の実力に合わせた出題（保護者の操作なしで、自動で調整する）。
 *
 * - 教科ごとに「はしご」を持つ：1年ステップ1 → 1年ステップ2 → 1年ステップ3 → 2年ステップ1 → … → 3年ステップ3。
 *   ステップ = 学年の中での difficulty。問題がない段は飛ばす。
 * - だれでも一番下（いちばん易しい問題）から始め、回答の正誤で段を上り下りする。
 *   いまの段の問題を「1回目で正解」が FAST_UP 問つづく、または直近 LEVEL_UP.window 問中 LEVEL_UP.need 問 → 1段上へ。
 *   （はじめのうちは連続正解ですばやく上がるので、実力の位置まで早く着く）
 *   直近 LEVEL_DOWN.window 問中 LEVEL_DOWN.max 問以下 → 1段下へ（むずかしすぎるので戻す）。
 * - 段は回答の履歴から毎回計算する（保存しない。経験値と同じ考え方）。
 * - 出題は教科ごとに、いまの段 7割 ＋ 同じ学年の下のステップの復習 3割。学年はまたがない
 *   （問題が足りないときだけ、近い段から埋める）。
 */
import type { Question } from "../schema/question";
import type { AnswerRecord } from "../storage/progress";
import { shuffle, type Rng } from "./random";
import { orderPool, toSessionItem, type BuildOptions, type SessionItem } from "./session";

export const FAST_UP = 5;
export const LEVEL_UP = { window: 8, need: 7 } as const;
export const LEVEL_DOWN = { window: 6, max: 2 } as const;
/** 1回の出題のうち、いまの段の問題の割合 */
export const MAIN_RATIO = 0.7;

/** はしごの1段 */
export interface Rung {
  grade: number;
  step: number;
}

export interface SubjectLevel {
  grade: number;
  step: number;
  /** はしごの何段目か（0 = 一番下） */
  index: number;
  /** はしごの段数 */
  rungs: number;
  /** いまの段の直近の結果（古い順。最大 LEVEL_UP.window 件） */
  recent: boolean[];
  /** あと何問つづけて正解すれば上の段か（一番上なら null） */
  toNext: number | null;
  /** 1つ上の段（一番上なら null） */
  next: Rung | null;
  /** この教科で、これまでに答えた数 */
  answered: number;
}

const rungKey = (grade: number, step: number) => grade * 10 + step;
const rungOf = (q: Question): Rung => ({ grade: q.grade ?? 1, step: q.difficulty });

/** 問題がある段を、易しい順に並べる */
export function ladder(subjectQuestions: readonly Question[]): Rung[] {
  const keys = [...new Set(subjectQuestions.map((q) => rungKey(rungOf(q).grade, rungOf(q).step)))].sort((a, b) => a - b);
  return keys.map((k) => ({ grade: Math.floor(k / 10), step: k % 10 }));
}

const upReady = (recent: boolean[]) =>
  (recent.length >= FAST_UP && recent.slice(-FAST_UP).every(Boolean)) ||
  (recent.length >= LEVEL_UP.window && recent.slice(-LEVEL_UP.window).filter(Boolean).length >= LEVEL_UP.need);

/** recent にあと何問つづけて正解すれば上がるか */
function needed(recent: boolean[]): number {
  for (let k = 0; k <= FAST_UP; k++) if (upReady([...recent, ...Array<boolean>(k).fill(true)])) return k;
  return FAST_UP;
}

/** 1つの教科の段を、履歴を古い順にたどって決める */
export function subjectLevel(history: readonly AnswerRecord[], subjectQuestions: readonly Question[]): SubjectLevel {
  const byId = new Map(subjectQuestions.map((q) => [q.id, q]));
  const rungs = ladder(subjectQuestions);
  let index = 0;
  let recent: boolean[] = [];
  let answered = 0;
  for (const r of history) {
    const q = byId.get(r.qid);
    if (!q || !rungs.length) continue;
    answered++;
    const now = rungs[index];
    // いまの段の問題だけで判定する（復習や、ほかの段の問題は数えない）
    if (q.grade !== now.grade || q.difficulty !== now.step) continue;
    recent = [...recent, r.firstTry].slice(-LEVEL_UP.window);
    if (index < rungs.length - 1 && upReady(recent)) {
      index++;
      recent = [];
    } else if (index > 0) {
      const last = recent.slice(-LEVEL_DOWN.window);
      if (last.length >= LEVEL_DOWN.window && last.filter(Boolean).length <= LEVEL_DOWN.max) {
        index--;
        recent = [];
      }
    }
  }
  const at = rungs[index] ?? { grade: 1, step: 1 };
  const top = index >= rungs.length - 1;
  return { ...at, index, rungs: rungs.length, recent, toNext: top ? null : needed(recent), next: top ? null : rungs[index + 1], answered };
}

/** 教科ごとの段 */
export function subjectLevels(history: readonly AnswerRecord[], questions: readonly Question[]): Record<string, SubjectLevel> {
  const out: Record<string, SubjectLevel> = {};
  for (const s of new Set(questions.map((q) => q.subject))) out[s] = subjectLevel(history, questions.filter((q) => q.subject === s));
  return out;
}

/**
 * 段に合わせて出題する。pool は分野でしぼったもの（しぼらなくてもよい）。
 * 教科ごとに候補を並べ、教科をかわりばんこに取る（正解が続いた教科だけが後回しになって、片方の教科ばかりにならないように）。
 */
export function buildLeveledSession(
  pool: readonly Question[],
  size: number,
  levels: Record<string, SubjectLevel>,
  opts: BuildOptions = {},
): SessionItem[] {
  const rng: Rng = opts.rng ?? Math.random;
  const subjects = shuffle([...new Set(pool.map((q) => q.subject))], rng);
  const queues = subjects.map((s) => {
    const lv = levels[s] ?? { grade: 1, step: 1 };
    return subjectQueue(pool.filter((q) => q.subject === s), lv, opts, rng);
  });
  const chosen: Question[] = [];
  for (let i = 0; chosen.length < size && queues.some((q) => i < q.length); i++) {
    for (const q of queues) if (i < q.length && chosen.length < size) chosen.push(q[i]);
  }
  return shuffle(chosen.slice(0, size), rng).map((q) => toSessionItem(q, rng));
}

/**
 * 1つの教科の候補の順番：いまの段 7割・同じ学年の下のステップ 3割 の割合で交互に並べ、
 * そのあとに残り（いまの段 → 同じ学年の下 → ほかの段を近い順。同じ近さなら易しいほう）を続ける。
 */
function subjectQueue(qs: readonly Question[], at: Rung, opts: BuildOptions, rng: Rng): Question[] {
  const here = rungKey(at.grade, at.step);
  const main = orderPool(qs.filter((q) => q.grade === at.grade && q.difficulty === at.step), { ...opts, rng });
  const below = orderPool(qs.filter((q) => q.grade === at.grade && q.difficulty < at.step), { ...opts, rng });
  const rest = qs
    .filter((q) => q.grade !== at.grade || q.difficulty > at.step)
    .map((q) => {
      const k = rungKey(rungOf(q).grade, rungOf(q).step);
      // 段の近さ（学年が違えば遠い）。同じ近さなら易しいほうを先に
      const d = Math.abs(k - here) * 2 + (k > here ? 1 : 0);
      return { q, d: d + rng() * 0.5 };
    })
    .sort((a, b) => a.d - b.d)
    .map((x) => x.q);

  const out: Question[] = [];
  let m = 0;
  let b = 0;
  const reviewRatio = 1 - MAIN_RATIO;
  for (let k = 0; m < main.length && b < below.length; k++) {
    const takeBelow = Math.floor((k + 1) * reviewRatio + 1e-9) > Math.floor(k * reviewRatio + 1e-9);
    out.push(takeBelow ? below[b++] : main[m++]);
  }
  return [...out, ...main.slice(m), ...below.slice(b), ...rest];
}

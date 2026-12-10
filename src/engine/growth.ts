import type { Question } from "../schema/question";
import type { AnswerRecord } from "../storage/progress";
import { buildCardStates, MAX_BOX } from "./srs";
import { byId, rate, tallyBy } from "./stats";

/* ===== 経験値 ===== */

/** 1回目で正解 +10、2回目以降で正解 +5（kid）。adult の不正解は 0 */
export const XP_RULE = { firstTry: 10, retry: 5 } as const;

/**
 * 以前は FEVER 中の正解で経験値が1.5倍だった。そのころの履歴（fever: true）はそのまま数える（レベルが下がらないように）。
 * いまの FEVER は こうげき力アップ（engine/battle.ts の FEVER_ATTACK）で、履歴に fever は残さない。
 */
export const LEGACY_FEVER_XP = 1.5;

/** 1回目での正解がこの数だけ続くと FEVER。次の問題から こうげき力アップ（間違えると終わる） */
export const FEVER_AT = 3;
/** 回答する前のコンボ数で、その問題が FEVER 中かを決める */
export const isFever = (comboBefore: number): boolean => comboBefore >= FEVER_AT;

export function baseXp(r: AnswerRecord): number {
  if (r.firstTry) return XP_RULE.firstTry;
  return r.attempts > 1 ? XP_RULE.retry : 0;
}

export function xpForRecord(r: AnswerRecord): number {
  const base = baseXp(r);
  return r.fever ? base * LEGACY_FEVER_XP : base;
}

/** 経験値は保存せず、履歴から毎回計算する（履歴と食い違わないように） */
export const totalXp = (history: readonly AnswerRecord[]): number => history.reduce((s, r) => s + xpForRecord(r), 0);

/* ===== レベル ===== */

/** レベル L から L+1 に必要な経験値。少しずつ増える（Lv1→2 は 50、Lv2→3 は 60 …） */
export const xpToNext = (level: number): number => 50 + (level - 1) * 10;

export interface LevelInfo {
  level: number;
  /** 今のレベルに入ってからの経験値 */
  into: number;
  /** 次のレベルまでに必要な経験値（このレベルの幅） */
  span: number;
}

export function levelInfo(xp: number): LevelInfo {
  let level = 1;
  let rest = Math.max(0, xp);
  while (rest >= xpToNext(level)) {
    rest -= xpToNext(level);
    level++;
  }
  return { level, into: rest, span: xpToNext(level) };
}

/* ===== 称号 ===== */

export const KID_TITLES: readonly { level: number; title: string }[] = [
  { level: 1, title: "みならい ヒーロー" },
  { level: 2, title: "ほしの たまご" },
  { level: 3, title: "さんすう レンジャー" },
  { level: 5, title: "ひかりの せんし" },
  { level: 7, title: "ぎんがの まもりて" },
  { level: 10, title: "うちゅう ヒーロー" },
  { level: 15, title: "でんせつの ヒーロー" },
  { level: 20, title: "ソラの あいぼう" },
];

/** adult の称号（情報処理安全確保支援士への道） */
export const ADULT_TITLES: readonly { level: number; title: string }[] = [
  { level: 1, title: "見習いセキュリティ戦士" },
  { level: 2, title: "ログ解析の新星" },
  { level: 3, title: "パケット探偵" },
  { level: 5, title: "ファイアウォールの守り手" },
  { level: 7, title: "暗号マスター" },
  { level: 10, title: "インシデント・ハンター" },
  { level: 15, title: "ゼロデイ・スレイヤー" },
  { level: 20, title: "伝説のセキュリティ専門家" },
];

const pickTitle = (list: readonly { level: number; title: string }[], level: number) => {
  let t = list[0].title;
  for (const x of list) if (level >= x.level) t = x.title;
  return t;
};

export const kidTitle = (level: number): string => pickTitle(KID_TITLES, level);
export const adultTitle = (level: number): string => pickTitle(ADULT_TITLES, level);
export const titleFor = (mode: "kid" | "adult", level: number): string => (mode === "kid" ? kidTitle(level) : adultTitle(level));

/* ===== 熟練度 ===== */

export const MASTERY_RECENT = 20;

/**
 * domain ごとの熟練度（0〜100）。
 *   直近20回の正答率（1回目で正解）× 50 ＋ その domain の全問題の「箱の平均」× 50
 * 箱の平均は、まだ出ていない問題を 0 として数える（解いた範囲の広さも反映される）。
 */
export function computeMastery(
  history: readonly AnswerRecord[],
  questions: readonly Question[],
  domainList: readonly string[],
): Record<string, number> {
  const qmap = byId(questions);
  const recent = tallyBy(history, qmap, (q) => q.domain, MASTERY_RECENT);
  const states = buildCardStates(history.filter((r) => qmap.has(r.qid)));
  const out: Record<string, number> = {};
  for (const d of domainList) {
    const qs = questions.filter((q) => q.domain === d);
    const acc = rate(recent.get(d)) ?? 0;
    const box = qs.length ? qs.reduce((s, q) => s + (states.get(q.id)?.box ?? 0), 0) / (qs.length * MAX_BOX) : 0;
    out[d] = Math.round(100 * (0.5 * acc + 0.5 * box));
  }
  return out;
}

/** 表示する熟練度は、過去の最高値との大きい方（下がらない） */
export function mergeBest(current: Record<string, number>, best: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { ...best };
  for (const [d, v] of Object.entries(current)) out[d] = Math.max(v, best[d] ?? 0);
  return out;
}

/** kid の「のびしろ」：熟練度がいちばん低い分野（全部同じならなし） */
export function growthRoom(mastery: Record<string, number>, domainList: readonly string[]): string[] {
  const vals = domainList.map((d) => mastery[d] ?? 0);
  const min = Math.min(...vals);
  if (vals.every((v) => v === min)) return [];
  return domainList.filter((d) => (mastery[d] ?? 0) === min);
}

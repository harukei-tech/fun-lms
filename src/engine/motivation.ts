import type { Mode } from "../schema/question";
import type { AnswerRecord } from "../storage/progress";
import { ADULT_TITLES, KID_TITLES, XP_RULE, type LevelInfo } from "./growth";

/**
 * メニュー画面で「やる気」を出すための数字。どれも履歴から毎回計算する（保存しない）。
 * 経験値のルールは変えない（表示だけ）。
 */

/** 1日の目標（回答数） */
export const DAILY_GOAL: Record<Mode, number> = { kid: 5, adult: 10 };

/** 端末の日付（ローカル時刻）で日を区切る */
const dayStart = (t: number): number => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const prevDay = (start: number): number => {
  const d = new Date(start);
  d.setDate(d.getDate() - 1);
  return d.getTime();
};

export function todayCount(history: readonly AnswerRecord[], now = Date.now()): number {
  const s = dayStart(now);
  return history.filter((r) => dayStart(r.at) === s).length;
}

export interface Streak {
  /** 連続して取り組んだ日数（今日まだなら昨日までの連続） */
  days: number;
  /** 今日すでに取り組んだか */
  today: boolean;
}

export function streak(history: readonly AnswerRecord[], now = Date.now()): Streak {
  const days = new Set(history.map((r) => dayStart(r.at)));
  const today = days.has(dayStart(now));
  let d = today ? dayStart(now) : prevDay(dayStart(now));
  let n = 0;
  while (days.has(d)) {
    n++;
    d = prevDay(d);
  }
  return { days: n, today };
}

/** 次のレベルまで、1回目で正解したら あと何問か */
export const answersToLevelUp = (lv: LevelInfo): number => Math.ceil((lv.span - lv.into) / XP_RULE.firstTry);

/** 次にもらえる称号（もう最後なら null） */
export function nextTitle(mode: Mode, level: number): { level: number; title: string } | null {
  const list = mode === "kid" ? KID_TITLES : ADULT_TITLES;
  return list.find((t) => t.level > level) ?? null;
}

/** 熟練度（0〜100）を星 0〜3 にする */
export const masteryStars = (v: number): number => (v >= 80 ? 3 : v >= 50 ? 2 : v >= 20 ? 1 : 0);

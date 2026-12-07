import { describe, expect, it } from "vitest";
import { levelInfo } from "../engine/growth";
import { answersToLevelUp, masteryStars, nextTitle, streak, todayCount } from "../engine/motivation";
import type { AnswerRecord } from "../storage/progress";

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const rec = (t: number): AnswerRecord => ({ qid: "x", firstTry: true, attempts: 1, at: t });
const NOW = at(2026, 12, 3, 9);

describe("今日の回答数と連続日数", () => {
  it("今日の分だけ数える（日付はローカル時刻で区切る）", () => {
    const h = [rec(at(2026, 12, 3, 0)), rec(at(2026, 12, 3, 8)), rec(at(2026, 12, 2, 23))];
    expect(todayCount(h, NOW)).toBe(2);
  });

  it("今日やっていれば今日から、まだなら昨日から数える", () => {
    const h = [rec(at(2026, 12, 1)), rec(at(2026, 12, 2)), rec(at(2026, 11, 29))];
    expect(streak(h, NOW)).toEqual({ days: 2, today: false });
    expect(streak([...h, rec(at(2026, 12, 3, 8))], NOW)).toEqual({ days: 3, today: true });
  });

  it("2日以上あくと 0 にもどる", () => {
    expect(streak([rec(at(2026, 11, 30))], NOW)).toEqual({ days: 0, today: false });
    expect(streak([], NOW)).toEqual({ days: 0, today: false });
  });

  it("月またぎも続く", () => {
    const h = [rec(at(2026, 11, 30)), rec(at(2026, 12, 1)), rec(at(2026, 12, 2)), rec(at(2026, 12, 3))];
    expect(streak(h, NOW).days).toBe(4);
  });
});

describe("次の目標", () => {
  it("レベルアップまでの問題数", () => {
    expect(answersToLevelUp(levelInfo(0))).toBe(5);
    expect(answersToLevelUp(levelInfo(45))).toBe(1);
    expect(answersToLevelUp(levelInfo(41))).toBe(1);
  });

  it("次の称号", () => {
    expect(nextTitle("kid", 1)).toEqual({ level: 2, title: "ほしの たまご" });
    expect(nextTitle("adult", 3)?.level).toBe(5);
    expect(nextTitle("kid", 99)).toBeNull();
  });

  it("星の数", () => {
    expect([0, 19, 20, 49, 50, 79, 80, 100].map(masteryStars)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
});

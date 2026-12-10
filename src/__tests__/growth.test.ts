import { describe, expect, it } from "vitest";
import samples from "../../data/questions/sample-questions.json";
import { QuestionSchema } from "../schema/question";
import { computeMastery, isFever, growthRoom, kidTitle, levelInfo, mergeBest, totalXp, xpForRecord, xpToNext } from "../engine/growth";
import type { AnswerRecord } from "../storage/progress";

const rec = (qid: string, firstTry: boolean, attempts = firstTry ? 1 : 2, at = 0): AnswerRecord => ({ qid, firstTry, attempts, at });

describe("経験値とレベル", () => {
  it("1回目で正解 +10、2回目以降 +5、adult の不正解 0", () => {
    expect(xpForRecord(rec("a", true))).toBe(10);
    expect(xpForRecord(rec("a", false, 3))).toBe(5);
    expect(xpForRecord(rec("a", false, 1))).toBe(0);
    expect(totalXp([rec("a", true), rec("b", false, 2), rec("c", false, 1)])).toBe(15);
  });

  it("以前の FEVER の履歴（fever: true）は1.5倍のまま。FEVER は3連続正解のあとの問題から", () => {
    // 1回目で正解 10 × 1.5 = 15（レベルが下がらないように、昔の記録はそのまま）
    expect(xpForRecord({ ...rec("a", true), fever: true })).toBe(15);
    expect(xpForRecord({ ...rec("a", false, 1), fever: true })).toBe(0);
    expect(totalXp([rec("a", true), { ...rec("b", true), fever: true }])).toBe(25); // 10 + 15
    expect([0, 1, 2, 3, 4].map(isFever)).toEqual([false, false, false, true, true]);
  });

  it("レベルの境目", () => {
    expect(levelInfo(0)).toEqual({ level: 1, into: 0, span: 50 });
    expect(levelInfo(49).level).toBe(1);
    expect(levelInfo(50)).toEqual({ level: 2, into: 0, span: 60 });
    expect(levelInfo(50 + 60 + 5)).toEqual({ level: 3, into: 5, span: 70 });
    expect(xpToNext(10)).toBe(140);
  });

  it("称号はレベルに応じて変わる", () => {
    expect(kidTitle(1)).toBe("みならい ヒーロー");
    expect(kidTitle(4)).toBe("さんすう レンジャー");
    expect(kidTitle(99)).toBe("ソラの あいぼう");
  });
});

describe("熟練度", () => {
  const qs = samples.filter((s) => s.mode === "kid" && s.status === "published").map((s) => QuestionSchema.parse(s));
  const domains = ["数と計算", "図形", "測定", "データの活用"];

  it("履歴がなければ 0", () => {
    expect(computeMastery([], qs, domains)).toEqual({ 数と計算: 0, 図形: 0, 測定: 0, データの活用: 0 });
  });

  it("正答率と箱の進み具合から計算する", () => {
    // 図形は k-0005 の1問だけ。1回正解 → 正答率 100%、箱 1/4
    const m = computeMastery([rec("k-0005", true)], qs, domains);
    expect(m["図形"]).toBe(Math.round(100 * (0.5 * 1 + 0.5 * 0.25)));
  });

  it("表示値は過去の最高値を下回らない", () => {
    expect(mergeBest({ a: 30, b: 80 }, { a: 50, b: 60, c: 10 })).toEqual({ a: 50, b: 80, c: 10 });
  });

  it("のびしろ：いちばん低い分野。全部同じならなし", () => {
    expect(growthRoom({ a: 10, b: 30, c: 10 }, ["a", "b", "c"])).toEqual(["a", "c"]);
    expect(growthRoom({ a: 0, b: 0 }, ["a", "b"])).toEqual([]);
  });
});

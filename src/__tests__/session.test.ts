import { describe, expect, it } from "vitest";
import samples from "../../data/questions/sample-questions.json";
import { QuestionSchema } from "../schema/question";
import { buildSession, isCorrect, toSessionItem } from "../engine/session";
import { shuffle } from "../engine/random";

const qs = samples.map((s) => QuestionSchema.parse(s));

describe("session", () => {
  it("shuffle は要素を失わず、元の配列を変えない", () => {
    const a = [1, 2, 3, 4, 5];
    const b = shuffle(a);
    expect([...b].sort()).toEqual(a);
    expect(a).toEqual([1, 2, 3, 4, 5]);
  });

  it("選択肢はシャッフルされても正解判定は文字列で行う", () => {
    const q = qs[1];
    let rng = 0.99;
    const item = toSessionItem(q, () => (rng = (rng * 7.3) % 1));
    expect([...item.choices].sort()).toEqual([...q.choices].sort());
    expect(isCorrect(q, q.answer)).toBe(true);
    expect(isCorrect(q, item.choices.find((c) => c !== q.answer)!)).toBe(false);
  });

  it("問題数が足りなければあるだけ出す", () => {
    expect(buildSession(qs.slice(0, 3), 5)).toHaveLength(3);
    expect(buildSession(qs, 5)).toHaveLength(5);
    expect(new Set(buildSession(qs, 10).map((i) => i.question.id)).size).toBe(10);
  });
});

import { describe, expect, it } from "vitest";
import { buildLeveledSession, FAST_UP, ladder, LEVEL_DOWN, LEVEL_UP, subjectLevel, subjectLevels, type SubjectLevel } from "../engine/level";
import type { Question } from "../schema/question";
import type { AnswerRecord } from "../storage/progress";

const mk = (id: string, subject: string, difficulty: number, grade: number): Question => ({
  id, status: "published", mode: "kid", subject, domain: "d", unit: "u", tags: [], difficulty, grade,
  question: id, choices: ["a", "b"], answer: "a",
});
// 各教科：1〜3年 × ステップ1〜3 を 10問ずつ
const QS = ["さんすう", "こくご"].flatMap((s) =>
  [1, 2, 3].flatMap((g) => [1, 2, 3].flatMap((d) => Array.from({ length: 10 }, (_, i) => mk(`${s}-${g}-${d}-${i}`, s, d, g)))),
);
const math = QS.filter((q) => q.subject === "さんすう");
let t = 0;
const ans = (qid: string, ok: boolean): AnswerRecord => ({ qid, firstTry: ok, attempts: ok ? 1 : 2, at: ++t });
const run = (g: number, d: number, results: boolean[]) => results.map((ok, i) => ans(`さんすう-${g}-${d}-${i % 10}`, ok));
const allOk = (n: number) => Array<boolean>(n).fill(true);

describe("実力に合わせた段（はしご）", () => {
  it("段は 1年ステップ1 から 3年ステップ3 まで易しい順。問題がない段は飛ばす", () => {
    expect(ladder(math)).toHaveLength(9);
    expect(ladder(math)[0]).toEqual({ grade: 1, step: 1 });
    expect(ladder(math)[3]).toEqual({ grade: 2, step: 1 });
    expect(ladder([mk("a", "s", 1, 1), mk("b", "s", 3, 1), mk("c", "s", 1, 2)])).toEqual([
      { grade: 1, step: 1 }, { grade: 1, step: 3 }, { grade: 2, step: 1 },
    ]);
  });

  it("はじめは一番下（1年ステップ1）", () => {
    expect(subjectLevel([], math)).toMatchObject({ grade: 1, step: 1, index: 0, toNext: FAST_UP, next: { grade: 1, step: 2 } });
  });

  it(`${FAST_UP}問つづけて正解すると、すぐ上の段へ`, () => {
    expect(subjectLevel(run(1, 1, allOk(FAST_UP)), math)).toMatchObject({ grade: 1, step: 2 });
    expect(subjectLevel(run(1, 1, allOk(FAST_UP - 1)), math)).toMatchObject({ step: 1, toNext: 1 });
  });

  it(`まちがいがあっても、直近${LEVEL_UP.window}問中${LEVEL_UP.need}問で上の段へ`, () => {
    const h = run(1, 1, [true, true, false, true, true, true, true, true]);
    expect(subjectLevel(h, math).step).toBe(2);
  });

  it("学年をまたいで上がっていく（ステップ3の次は次の学年のステップ1）", () => {
    const h = [...run(1, 1, allOk(5)), ...run(1, 2, allOk(5)), ...run(1, 3, allOk(5))];
    expect(subjectLevel(h, math)).toMatchObject({ grade: 2, step: 1, index: 3 });
  });

  it("いまの段以外の問題（復習など）は判定に数えない", () => {
    const h = [...run(1, 1, allOk(5)), ...run(1, 1, allOk(5))];
    expect(subjectLevel(h, math)).toMatchObject({ grade: 1, step: 2 });
  });

  it(`直近${LEVEL_DOWN.window}問で${LEVEL_DOWN.max}問以下しか正解できないと1段下へ（学年をまたいで戻ることもある）`, () => {
    const up = [...run(1, 1, allOk(5)), ...run(1, 2, allOk(5)), ...run(1, 3, allOk(5))];
    const h = [...up, ...run(2, 1, [false, true, false, false, true, false])];
    expect(subjectLevel(h, math)).toMatchObject({ grade: 1, step: 3 });
  });

  it("一番上より上にはならない", () => {
    const h = [1, 2, 3].flatMap((g) => [1, 2, 3].flatMap((d) => run(g, d, allOk(5))));
    expect(subjectLevel(h, math)).toMatchObject({ grade: 3, step: 3, toNext: null, next: null });
  });

  it("教科ごとに別々", () => {
    const lv = subjectLevels(run(1, 1, allOk(5)), QS);
    expect(lv["さんすう"]).toMatchObject({ grade: 1, step: 2 });
    expect(lv["こくご"]).toMatchObject({ grade: 1, step: 1 });
  });
});

describe("段に合わせた出題", () => {
  const at = (grade: number, step: number): SubjectLevel => ({ grade, step, index: 0, rungs: 9, recent: [], toNext: 1, next: null, answered: 0 });
  const tags = (items: { question: Question }[]) => items.map((i) => `${i.question.grade}-${i.question.difficulty}`);

  it("一番下なら、1年ステップ1の問題だけ", () => {
    const s = tags(buildLeveledSession(math, 10, { さんすう: at(1, 1) }));
    expect(s.every((x) => x === "1-1")).toBe(true);
  });

  it("7割がいまの段、3割が同じ学年の下のステップ。ほかの学年は出さない", () => {
    const s = tags(buildLeveledSession(math, 10, { さんすう: at(2, 3) }));
    expect(s.filter((x) => x === "2-3")).toHaveLength(7);
    expect(s.filter((x) => x === "2-1" || x === "2-2")).toHaveLength(3);
  });

  it("学年のステップ1では復習なし（前の学年は混ぜない）", () => {
    const s = tags(buildLeveledSession(math, 10, { さんすう: at(2, 1) }));
    expect(s.every((x) => x === "2-1")).toBe(true);
  });

  it("教科が混ざるときは、かわりばんこに半分ずつ。それぞれの段で", () => {
    const s = buildLeveledSession(QS, 10, { さんすう: at(3, 2), こくご: at(1, 1) });
    const m = s.filter((i) => i.question.subject === "さんすう");
    const k = s.filter((i) => i.question.subject === "こくご");
    expect(m).toHaveLength(5);
    expect(k).toHaveLength(5);
    expect(m.every((i) => i.question.grade === 3)).toBe(true);
    expect(k.every((i) => i.question.grade === 1 && i.question.difficulty === 1)).toBe(true);
  });

  it("足りないときは近い段（同じ近さなら易しいほう）で埋める", () => {
    const few = [mk("x1", "さんすう", 1, 2), mk("x2", "さんすう", 3, 1), mk("x3", "さんすう", 2, 2), mk("x4", "さんすう", 3, 3)];
    const s = buildLeveledSession(few, 3, { さんすう: at(2, 1) }).map((i) => i.question.id).sort();
    expect(s).toEqual(["x1", "x2", "x3"]);
  });
});

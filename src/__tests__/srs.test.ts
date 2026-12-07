import { describe, expect, it } from "vitest";
import samples from "../../data/questions/sample-questions.json";
import { QuestionSchema } from "../schema/question";
import { buildCardStates, MAX_BOX, Tier, tierOf } from "../engine/srs";
import { orderPool, reviewCount } from "../engine/session";
import { byId, tallyBy, unitRecentRates } from "../engine/stats";
import type { AnswerRecord } from "../storage/progress";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 1);
const rec = (qid: string, firstTry: boolean, day: number): AnswerRecord => ({ qid, firstTry, attempts: firstTry ? 1 : 2, at: T0 + day * DAY });
const adult = samples.filter((s) => s.mode === "adult" && s.status === "published").map((s) => QuestionSchema.parse(s));

describe("buildCardStates", () => {
  it("正解で箱が進み、間違えると箱0に戻る", () => {
    const s = buildCardStates([rec("a", true, 0), rec("a", true, 1), rec("a", false, 2)]).get("a")!;
    expect(s.box).toBe(0);
    expect(s.seen).toBe(3);
    expect(s.correct).toBe(2);
  });

  it("箱は上限で止まり、期限は箱の間隔で決まる", () => {
    const h = Array.from({ length: 8 }, (_, i) => rec("a", true, i));
    const s = buildCardStates(h).get("a")!;
    expect(s.box).toBe(MAX_BOX);
    expect(s.dueAt).toBe(T0 + 7 * DAY + 14 * DAY);
  });

  it("履歴の順番がばらばらでも時刻順に処理する", () => {
    const s = buildCardStates([rec("a", false, 2), rec("a", true, 0)]).get("a")!;
    expect(s.box).toBe(0);
    expect(s.lastCorrect).toBe(false);
  });
});

describe("tierOf", () => {
  const states = buildCardStates([rec("wrong", false, 0), rec("due", true, 0), rec("later", true, 0), rec("later", true, 1)]);
  const now = T0 + 1.5 * DAY;
  it.each([
    ["wrong", Tier.Wrong],
    ["due", Tier.Due], // 箱1 → 1日後が期限
    ["later", Tier.Later], // 箱2 → 3日後が期限
    ["unseen", Tier.Unseen],
  ])("%s", (qid, tier) => expect(tierOf(states.get(qid), now)).toBe(tier));
});

describe("orderPool", () => {
  const [a1, a2, a3, a4] = adult;
  const history = [rec(a1.id, true, 0), rec(a1.id, true, 1), rec(a2.id, false, 0), rec(a3.id, true, 0)];
  const now = T0 + 2 * DAY;

  it("smart：間違えた → 期限 → 未出題 → 残り の順", () => {
    const order = orderPool(adult, { history, now, rng: () => 0 }).map((q) => q.id);
    expect(order).toEqual([a2.id, a3.id, a4.id, a1.id]);
  });

  it("review：間違えた問題と期限の来た問題だけ", () => {
    const order = orderPool(adult, { history, now, strategy: "review", rng: () => 0 }).map((q) => q.id);
    expect(order).toEqual([a2.id, a3.id]);
    expect(reviewCount(adult, history, now)).toBe(2);
  });

  it("同じ優先度なら unit の正答率が低い方が先", () => {
    const h = [rec(a1.id, false, 0), rec(a2.id, false, 0), rec(a2.id, false, 0.1), rec(a1.id, true, 0.05)];
    // a1 は最後が不正解なので両方 Wrong。unit 正答率は a1 の unit 50%、a2 の unit 0%
    const h2 = [...h, rec(a1.id, false, 0.2)];
    const order = orderPool([a1, a2], { history: h2, now, rng: () => 0 }).map((q) => q.id);
    expect(order).toEqual([a2.id, a1.id]);
  });
});

describe("stats", () => {
  it("unit ごとの直近の正答率", () => {
    const qmap = byId(adult);
    const h = [rec(adult[0].id, true, 0), rec(adult[0].id, false, 1), rec("deleted", true, 2)];
    expect(unitRecentRates(h, qmap).get(adult[0].unit)).toBe(0.5);
    expect(tallyBy(h, qmap, () => "x").get("x")).toEqual({ answered: 2, correct: 1 });
    expect(tallyBy(h, qmap, () => "x", 1).get("x")).toEqual({ answered: 1, correct: 0 });
  });
});

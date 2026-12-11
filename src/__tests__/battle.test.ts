import { describe, expect, it } from "vitest";
import { applyHit, baseDamage, runGoal, treasureStats, comboMultiplier, critChance, CRIT, lapHp, newAdventure, normalize, powerOf, rollHit, rollTreasure } from "../engine/battle";
import { DUNGEONS } from "../features/adventure/dungeons";

const d = DUNGEONS.kid;
const never = () => 0.99; // かいしんが出ない・N の たからもの
const always = () => 0; // かいしんが出る・SR の たからもの

describe("ダメージ", () => {
  it("むずかしい問題ほど大きい（kid は学年×ステップ、adult はむずかしさ）", () => {
    expect(powerOf({ mode: "kid", grade: 1, difficulty: 1 })).toBe(1);
    expect(powerOf({ mode: "kid", grade: 3, difficulty: 3 })).toBe(9);
    expect(powerOf({ mode: "kid", grade: 6, difficulty: 3 })).toBe(9);
    expect(powerOf({ mode: "adult", difficulty: 3 })).toBe(6);
    expect(baseDamage(9)).toBeGreaterThan(baseDamage(1) * 3);
  });

  it("連続正解ほど倍率が上がる（上限あり）。かいしんも出やすくなる", () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(5)).toBeCloseTo(1.5);
    expect(comboMultiplier(99)).toBeCloseTo(2);
    expect(critChance(0)).toBeCloseTo(CRIT.base);
    expect(critChance(99)).toBe(CRIT.max);
  });

  it("かいしん・FEVER・やりなおしを掛け合わせる", () => {
    const plain = rollHit({ power: 1, firstTry: true, comboBefore: 0, fever: false }, never);
    expect(plain).toMatchObject({ damage: 14, crit: false });
    expect(rollHit({ power: 1, firstTry: true, comboBefore: 0, fever: false }, always)).toMatchObject({ damage: 28, crit: true });
    expect(rollHit({ power: 1, firstTry: false, comboBefore: 0, fever: false }, never).damage).toBe(7);
    expect(rollHit({ power: 1, firstTry: true, comboBefore: 3, fever: true }, never).damage).toBe(Math.round(14 * 1.3 * 1.5));
  });
});

describe("ダンジョン", () => {
  it("はじめは1階・HP 満タン", () => {
    expect(newAdventure(d)).toMatchObject({ lap: 1, floor: 0, hp: d.floors[0].hp });
  });

  const hit = (damage: number, crit = false) => ({ damage, crit });

  it("HP が残っていれば同じ階のまま。こうげき回数・かいしん・最大ダメージも数える", () => {
    const { state, events } = applyHit(newAdventure(d), hit(10, true), d, never);
    expect(state).toMatchObject({ floor: 0, hp: d.floors[0].hp - 10, totalDamage: 10, hits: 1, crits: 1, maxHit: 10 });
    expect(events.map((e) => e.type)).toEqual(["hit"]);
  });

  it("たおすと次の階へ。次のモンスターは HP 満タンから（あまりは持ちこさない）。たからものとずかんがふえる", () => {
    const { state, events } = applyHit(newAdventure(d), hit(d.floors[0].hp + 50), d, never);
    expect(events.map((e) => e.type)).toEqual(["hit", "defeat"]);
    expect(state).toMatchObject({ floor: 1, hp: d.floors[1].hp });
    expect(state.defeated[d.floors[0].id]).toBe(1);
    expect(Object.values(state.treasures)).toEqual([1]);
    const defeat = events[1];
    expect(defeat.type === "defeat" && defeat.newTreasure && defeat.firstDefeat).toBe(true);
  });

  it("1回のぼうけんの目標：n体。ボスは1体でボスせん。ふつうのぼうけんはボスの手前で区切る", () => {
    expect(runGoal(newAdventure(d), d, 2)).toEqual({ count: 2, boss: false });
    expect(runGoal({ ...newAdventure(d), floor: 3 }, d, 2)).toEqual({ count: 1, boss: false }); // 4階のつぎは中ボス
    expect(runGoal({ ...newAdventure(d), floor: 4 }, d, 2)).toEqual({ count: 1, boss: true });
    expect(runGoal({ ...newAdventure(d), floor: 9 }, d, 3)).toEqual({ count: 1, boss: true });
  });

  it("じっせき：たからものの数（レア度べつ）・たおした数・ボス", () => {
    let s = newAdventure(d);
    for (let i = 0; i < 5; i++) s = applyHit(s, hit(9999), d, never).state;
    const st = treasureStats(s, d);
    expect(st).toMatchObject({ total: 5, defeated: 5, bosses: 1, N: 4, R: 1, SR: 0 });
  });

  it("ボスはレアが出やすい（ラスボスは必ず SR）", () => {
    expect(rollTreasure(d, "boss", never).rarity).toBe("SR");
    expect(rollTreasure(d, "normal", never).rarity).toBe("N");
    expect(rollTreasure(d, "normal", always).rarity).toBe("SR");
  });

  it("最奥のボスをたおすと次の周。モンスターが強くなる", () => {
    const atBoss = { ...newAdventure(d), floor: d.floors.length - 1, hp: 5 };
    const { state, events } = applyHit(atBoss, { damage: 999, crit: false }, d, never);
    expect(events.map((e) => e.type)).toEqual(["hit", "defeat", "clear"]);
    expect(state).toMatchObject({ lap: 2, floor: 0, hp: lapHp(d.floors[0], 2), clears: 1 });
    expect(lapHp(d.floors[0], 2)).toBe(Math.round(d.floors[0].hp * 1.5));
  });

  it("保存データがこわれていても始められる", () => {
    expect(normalize(null, d)).toEqual(newAdventure(d));
    expect(normalize({ ...newAdventure(d), floor: 99, hp: -1 }, d)).toMatchObject({ floor: d.floors.length - 1, hp: d.floors[d.floors.length - 1].hp });
  });

  it("どのダンジョンも、どのレア度のたからものもある", () => {
    for (const dg of Object.values(DUNGEONS)) {
      for (const r of ["N", "R", "SR"]) expect(dg.treasures.some((t) => t.rarity === r)).toBe(true);
      expect(dg.floors[dg.floors.length - 1].kind).toBe("boss");
    }
  });
});

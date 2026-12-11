/**
 * ぼうけん（ダンジョンでモンスターをたおす）のルール。画面に依存しない計算だけを置く。
 *
 * - 問題に正解すると、いまのモンスターにダメージ。むずかしい問題ほど・連続正解ほど大きい。
 *   ダメージ = 基本（むずかしさ）× れんぞく ボーナス × FEVER × かいしん（ランダム）× やりなおし
 * - HP が 0 になったら次の階へ。次のモンスターは HP 満タンから（あまったダメージは持ちこさない）。
 * - 1回のぼうけん（ラン）は「モンスターを n体 たおす」のが目標。問題の数では終わらない（runGoal）。
 * - たおすと たからばこ（N / R / SR をランダムに）。ボスはレアが出やすい。
 * - 最奥（最後の階）のボスをたおすと 1しゅう クリア。次の周はモンスターが強くなる。
 */
import type { Question } from "../schema/question";
import type { Rng } from "./random";

export type Rarity = "N" | "R" | "SR";

export interface Monster {
  id: string;
  name: string;
  icon: string;
  /** 1周目の HP */
  hp: number;
  kind: "normal" | "midboss" | "boss";
  /** 攻撃のときのセリフ */
  line: string;
}

export interface Treasure {
  id: string;
  name: string;
  icon: string;
  rarity: Rarity;
}

export interface Dungeon {
  name: string;
  floors: Monster[];
  treasures: Treasure[];
}

/** ぼうけんの進み具合（保存する） */
export interface AdventureState {
  /** 何周目か（1〜） */
  lap: number;
  /** いまの階（0 始まり） */
  floor: number;
  /** いまのモンスターの のこり HP */
  hp: number;
  /** たおしたモンスター（ずかん）：id → 回数 */
  defeated: Record<string, number>;
  /** たからもの：id → 個数 */
  treasures: Record<string, number>;
  /** これまでに与えたダメージの合計 */
  totalDamage: number;
  /** こうげき（正解）の回数 */
  hits: number;
  /** かいしんの回数 */
  crits: number;
  /** いちばん大きなダメージ */
  maxHit: number;
  /** 目標を達成したラン（ぼうけん）の回数 */
  runs: number;
  /** 最奥のボスをたおした回数 */
  clears: number;
}

// ---- ダメージ ----

export const CRIT = { base: 0.08, perCombo: 0.02, max: 0.3, multiplier: 2 } as const;
export const COMBO_BONUS = { perCombo: 0.1, maxCombo: 10 } as const;
/** やりなおして正解（kid）のときの倍率 */
export const RETRY_MULTIPLIER = 0.5;
/** FEVER 中は こうげき力アップ（いまのバトルが有利になる） */
export const FEVER_ATTACK = 1.5;

/**
 * 問題の「つよさ」1〜9。むずかしい問題ほど大きなダメージになる。
 * kid：学年とステップ（1年ステップ1 = 1 … 3年ステップ3 = 9）。4年より上も 9 まで
 * （モンスターの HP は学年で変わらないので、上の学年で 一撃に ならないように）。adult：むずかしさ 1〜3 を 2・4・6 に。
 */
export const KID_POWER_MAX = 9;
export function powerOf(q: Pick<Question, "mode" | "difficulty" | "grade">): number {
  if (q.mode === "kid") return Math.min(KID_POWER_MAX, ((q.grade ?? 1) - 1) * 3 + q.difficulty);
  return q.difficulty * 2;
}

export const baseDamage = (power: number) => 10 + power * 4;

export interface HitInput {
  power: number;
  firstTry: boolean;
  /** 答える前の連続正解数 */
  comboBefore: number;
  fever: boolean;
}

export interface Hit {
  damage: number;
  base: number;
  comboMultiplier: number;
  fever: boolean;
  crit: boolean;
  retry: boolean;
}

export const critChance = (comboBefore: number) => Math.min(CRIT.max, CRIT.base + CRIT.perCombo * Math.max(0, comboBefore));
export const comboMultiplier = (comboBefore: number) => 1 + COMBO_BONUS.perCombo * Math.min(COMBO_BONUS.maxCombo, Math.max(0, comboBefore));

export function rollHit(input: HitInput, rng: Rng = Math.random): Hit {
  const base = baseDamage(input.power);
  const cm = comboMultiplier(input.comboBefore);
  const crit = rng() < critChance(input.comboBefore);
  const fm = input.fever ? FEVER_ATTACK : 1;
  const rm = input.firstTry ? 1 : RETRY_MULTIPLIER;
  const damage = Math.max(1, Math.round(base * cm * fm * rm * (crit ? CRIT.multiplier : 1)));
  return { damage, base, comboMultiplier: cm, fever: input.fever, crit, retry: !input.firstTry };
}

// ---- ダンジョンの進み具合 ----

/** 周回ごとに HP がふえる（2周目 1.5倍、3周目 2倍…） */
export const lapHp = (monster: Monster, lap: number) => Math.round(monster.hp * (1 + 0.5 * (lap - 1)));

export function newAdventure(d: Dungeon): AdventureState {
  return { lap: 1, floor: 0, hp: d.floors[0].hp, defeated: {}, treasures: {}, totalDamage: 0, hits: 0, crits: 0, maxHit: 0, runs: 0, clears: 0 };
}

/** 保存されていた状態を、いまのダンジョンに合わせて直す（階の数が変わったときなど） */
export function normalize(s: AdventureState | null, d: Dungeon): AdventureState {
  if (!s || typeof s !== "object") return newAdventure(d);
  const floor = Math.min(Math.max(0, Math.floor(s.floor ?? 0)), d.floors.length - 1);
  const lap = Math.max(1, Math.floor(s.lap ?? 1));
  const max = lapHp(d.floors[floor], lap);
  const hp = Number.isFinite(s.hp) && s.hp > 0 ? Math.min(s.hp, max) : max;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
  return {
    lap, floor, hp,
    defeated: s.defeated ?? {}, treasures: s.treasures ?? {},
    totalDamage: num(s.totalDamage), hits: num(s.hits), crits: num(s.crits), maxHit: num(s.maxHit), runs: num(s.runs),
    clears: num(s.clears) || lap - 1,
  };
}

export const DROP_RATES: Record<Monster["kind"], Record<Rarity, number>> = {
  normal: { N: 0.7, R: 0.25, SR: 0.05 },
  midboss: { N: 0, R: 0.7, SR: 0.3 },
  boss: { N: 0, R: 0, SR: 1 },
};

export function rollTreasure(d: Dungeon, kind: Monster["kind"], rng: Rng = Math.random): Treasure {
  const rates = DROP_RATES[kind];
  const r = rng();
  const rarity: Rarity = r < rates.SR ? "SR" : r < rates.SR + rates.R ? "R" : "N";
  const pool = d.treasures.filter((t) => t.rarity === rarity);
  return pool[Math.floor(rng() * pool.length) % pool.length];
}

export type BattleEvent =
  | { type: "hit"; monster: Monster; damage: number; hpBefore: number; hpAfter: number; maxHp: number }
  | { type: "defeat"; monster: Monster; treasure: Treasure; newTreasure: boolean; firstDefeat: boolean }
  | { type: "clear"; lap: number };

/**
 * こうげきする。HP が 0 になったら たおして次の階へ（次のモンスターは HP 満タンから。あまりは持ちこさない）。
 * 最後の階のボスをたおしたら次の周（1階から、HP が強くなる）。
 */
export function applyHit(state: AdventureState, hit: Pick<Hit, "damage" | "crit">, d: Dungeon, rng: Rng = Math.random): { state: AdventureState; events: BattleEvent[] } {
  const monster = d.floors[state.floor];
  const maxHp = lapHp(monster, state.lap);
  const dealt = Math.min(hit.damage, state.hp);
  let s: AdventureState = {
    ...state,
    defeated: { ...state.defeated },
    treasures: { ...state.treasures },
    hp: state.hp - dealt,
    totalDamage: state.totalDamage + hit.damage,
    hits: state.hits + 1,
    crits: state.crits + (hit.crit ? 1 : 0),
    maxHit: Math.max(state.maxHit, hit.damage),
  };
  const events: BattleEvent[] = [{ type: "hit", monster, damage: hit.damage, hpBefore: state.hp, hpAfter: s.hp, maxHp }];
  if (s.hp > 0) return { state: s, events };

  const treasure = rollTreasure(d, monster.kind, rng);
  events.push({ type: "defeat", monster, treasure, newTreasure: !s.treasures[treasure.id], firstDefeat: !s.defeated[monster.id] });
  s.defeated[monster.id] = (s.defeated[monster.id] ?? 0) + 1;
  s.treasures[treasure.id] = (s.treasures[treasure.id] ?? 0) + 1;
  if (s.floor === d.floors.length - 1) {
    events.push({ type: "clear", lap: s.lap });
    s = { ...s, lap: s.lap + 1, floor: 0, clears: s.clears + 1 };
  } else {
    s = { ...s, floor: s.floor + 1 };
  }
  s.hp = lapHp(d.floors[s.floor], s.lap);
  return { state: s, events };
}

/**
 * 1回のぼうけん（ラン）の目標：いまの階から n体。
 * ボス（中ボス・最奥のボス）は1体だけで1回のぼうけん（ボスせん）。ふつうのランはボスの手前で区切る。
 */
export function runGoal(state: AdventureState, d: Dungeon, n: number): { count: number; boss: boolean } {
  const first = d.floors[state.floor];
  if (first.kind !== "normal") return { count: 1, boss: true };
  let count = 0;
  for (let i = state.floor; i < d.floors.length && count < Math.max(1, n); i++) {
    if (d.floors[i].kind !== "normal") break;
    count++;
  }
  return { count: Math.max(1, count), boss: false };
}

/** 持っている たからものの集計 */
export function treasureStats(state: AdventureState, d: Dungeon) {
  const owned = d.treasures.filter((t) => state.treasures[t.id]);
  const total = Object.values(state.treasures).reduce((a, b) => a + b, 0);
  const byRarity = (r: Rarity) => d.treasures.filter((t) => t.rarity === r).reduce((a, t) => a + (state.treasures[t.id] ?? 0), 0);
  const defeated = Object.values(state.defeated).reduce((a, b) => a + b, 0);
  const bosses = d.floors.filter((m) => m.kind !== "normal").reduce((a, m) => a + (state.defeated[m.id] ?? 0), 0);
  return { kinds: owned.length, allKinds: d.treasures.length, total, N: byRarity("N"), R: byRarity("R"), SR: byRarity("SR"), defeated, bosses };
}

/** いちばん奥のボス */
export const lastBoss = (d: Dungeon) => d.floors[d.floors.length - 1];


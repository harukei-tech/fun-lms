import { useCallback, useRef, useState } from "react";
import { applyHit, powerOf, rollHit, runGoal, type AdventureState, type BattleEvent, type Hit, type Monster, type Treasure } from "../../engine/battle";
import type { Mode, Question } from "../../schema/question";
import { loadAdventure, saveAdventure } from "../../storage/adventure";
import { DUNGEONS } from "./dungeons";

/** 画面の演出用：最後に起きたこと（id が変わるたびに演出を出し直す） */
export type BattleFx =
  | { id: number; kind: "hit"; hit: Hit; events: BattleEvent[] }
  | { id: number; kind: "enemy"; monster: Monster };

/** 1回のぼうけん（ラン）の目標 */
export interface RunGoal {
  /** たおす数 */
  count: number;
  /** ボスせん（ボス1体） */
  boss: boolean;
}

/** この回（1ラン）のぼうけんの記録（結果画面で見せる） */
export interface BattleLog {
  damage: number;
  hits: number;
  crits: number;
  maxHit: number;
  defeated: { monster: Monster; treasure: Treasure; newTreasure: boolean }[];
  cleared: number[];
  goal: RunGoal;
  /** 目標を達成したか */
  achieved: boolean;
}

const emptyLog = (goal: RunGoal): BattleLog => ({ damage: 0, hits: 0, crits: 0, maxHit: 0, defeated: [], cleared: [], goal, achieved: false });

/**
 * ぼうけん（ダンジョンのモンスターとのたたかい）。正解でこうげき、まちがえると てきの こうげき（ペナルティはない）。
 * 1回のぼうけんは「モンスターを target体 たおす」まで。問題の数では終わらない。
 */
export function useBattle(mode: Mode, target: number) {
  const dungeon = DUNGEONS[mode];
  const [state, setState] = useState<AdventureState>(() => loadAdventure(mode));
  const ref = useRef(state);
  const [fx, setFx] = useState<BattleFx | null>(null);
  const [log, setLog] = useState<BattleLog>(() => emptyLog(runGoal(state, dungeon, target)));
  const logRef = useRef(log);

  const update = (l: BattleLog) => {
    logRef.current = l;
    setLog(l);
  };

  /** 正解したときのこうげき。目標を達成したら achieved: true */
  const attack = useCallback(
    (q: Question, o: { firstTry: boolean; comboBefore: number; fever: boolean }) => {
      const hit = rollHit({ power: powerOf(q), ...o });
      let { state: next, events } = applyHit(ref.current, hit, dungeon);
      const l = logRef.current;
      const defeated = [
        ...l.defeated,
        ...events.flatMap((e) => (e.type === "defeat" ? [{ monster: e.monster, treasure: e.treasure, newTreasure: e.newTreasure }] : [])),
      ];
      const achieved = !l.achieved && defeated.length >= l.goal.count;
      if (achieved) next = { ...next, runs: next.runs + 1 };
      ref.current = next;
      setState(next);
      saveAdventure(mode, next);
      setFx({ id: Date.now(), kind: "hit", hit, events });
      update({
        ...l,
        damage: l.damage + hit.damage,
        hits: l.hits + 1,
        crits: l.crits + (hit.crit ? 1 : 0),
        maxHit: Math.max(l.maxHit, hit.damage),
        defeated,
        cleared: [...l.cleared, ...events.flatMap((e) => (e.type === "clear" ? [e.lap] : []))],
        achieved: l.achieved || achieved,
      });
      return { hit, events, achieved: l.achieved || achieved };
    },
    [dungeon, mode],
  );

  /** まちがえたときの、てきの こうげき（演出だけ） */
  const enemyAttack = useCallback(() => {
    setFx({ id: Date.now(), kind: "enemy", monster: dungeon.floors[ref.current.floor] });
  }, [dungeon]);

  /** 「つづけて たたかう」のとき：いまの階から新しい目標で */
  const restart = useCallback(() => {
    setFx(null);
    update(emptyLog(runGoal(ref.current, dungeon, target)));
  }, [dungeon, target]);

  return { dungeon, state, fx, log, attack, enemyAttack, restart };
}

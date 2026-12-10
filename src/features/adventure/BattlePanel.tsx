import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FEVER_ATTACK, lapHp, type AdventureState, type Dungeon, type Monster, type Treasure } from "../../engine/battle";
import type { Mode } from "../../schema/question";
import { useSound } from "../../app/SoundContext";
import { Hero } from "../kid/Hero";
import { confettiBig } from "../fx/celebrate";
import type { BattleFx, BattleLog } from "./useBattle";

const RARITY_LABEL = { N: "ノーマル", R: "レア", SR: "スーパーレア" } as const;

export function floorLabel(mode: Mode, floor: number, total: number) {
  return mode === "kid" ? `ちか ${floor + 1}かい / ${total}` : `B${floor + 1}F / ${total}`;
}

/**
 * 出題画面の上の たたかい。ソラ ⚔️ モンスター（HP バー）。
 * 正解で ダメージの数字が出て、たおすと ばくはつ ＋ たからばこ。まちがえると てきの こうげき（演出だけ）。
 */
export function BattlePanel({ mode, dungeon, state, fx, turn, log }: {
  mode: Mode;
  dungeon: Dungeon;
  state: AdventureState;
  fx: BattleFx | null;
  /** このぼうけんの目標と、たおした数 */
  log: BattleLog;
  /** いま何問目か。次の問題へ進んだら、たおした演出を片づけて次のモンスターを出す */
  turn: number;
}) {
  const kid = mode === "kid";
  const { play } = useSound();
  // たおしたときは、次の問題へ進むまで たおれた モンスターと たからものを見せる（FEVER の演出と重なっても見のがさないように）
  const [defeat, setDefeat] = useState<{ id: number; monster: Monster; treasure: Treasure; newTreasure: boolean } | null>(null);
  const [clearLap, setClearLap] = useState<number | null>(null);

  useEffect(() => {
    if (!fx) return;
    if (fx.kind === "enemy") {
      play("enemy");
      return;
    }
    play(fx.hit.crit ? "crit" : "hit");
    const d = fx.events.find((e) => e.type === "defeat");
    const clear = fx.events.find((e) => e.type === "clear");
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (d && d.type === "defeat") {
      setDefeat({ id: fx.id, monster: d.monster, treasure: d.treasure, newTreasure: d.newTreasure });
      timers.push(setTimeout(() => play("defeat"), 250));
      timers.push(setTimeout(() => play("treasure"), 900));
    }
    if (clear && clear.type === "clear") {
      timers.push(
        setTimeout(() => {
          setClearLap(clear.lap);
          play("fanfare");
          confettiBig();
        }, 900),
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [fx, play]);

  useEffect(() => setDefeat(null), [turn]);

  const monster = defeat?.monster ?? dungeon.floors[state.floor];
  const maxHp = defeat ? 1 : lapHp(monster, state.lap);
  const hp = defeat ? 0 : state.hp;
  const pct = Math.max(0, Math.round((hp / maxHp) * 100));
  const hit = fx?.kind === "hit" ? fx.hit : null;
  const enemyFx = fx?.kind === "enemy" ? fx : null;
  const enemy = enemyFx !== null;
  const boss = monster.kind !== "normal";

  return (
    <section className={`battle battle-${mode}${boss ? " is-boss" : ""}${enemy ? " is-enemy-turn" : ""}`} aria-label={kid ? "たたかい" : "バトル"} key={enemyFx ? enemyFx.id : undefined}>
      <div className="battle-head">
        <RunProgress mode={mode} log={log} />
        {boss && <span className="battle-boss">{monster.kind === "boss" ? (kid ? "さいおうの ボス！" : "LAST BOSS") : kid ? "ちゅうボス！" : "BOSS"}</span>}
        {state.lap > 1 && <span className="battle-lap">{kid ? `${state.lap}しゅうめ` : `${state.lap}周目`}</span>}
      </div>
      <div className="battle-field">
        <span className={`battle-hero${hit ? " is-attacking" : ""}`} key={hit ? `h${fx?.id}` : "h"} aria-hidden="true">
          {kid ? <Hero pose={hit ? "victory" : enemy ? "encourage" : "idle"} size={54} /> : <span className="battle-hero-icon">🧑‍💻</span>}
        </span>
        <div className="battle-enemy">
          <span
            className={`battle-monster${defeat ? " is-defeated" : hit ? " is-hit" : ""}${enemy ? " is-attacking" : ""}`}
            key={defeat ? `d${defeat.id}` : hit ? `m${fx?.id}` : `m${monster.id}`}
            aria-hidden="true"
          >
            {monster.icon}
          </span>
          {hit && !defeat && (
            <span className={`battle-damage${hit.crit ? " is-crit" : ""}`} key={`dmg${fx?.id}`}>
              {hit.crit && <small>{kid ? "かいしんの いちげき！" : "CRITICAL!"}</small>}
              {hit.damage}
            </span>
          )}
        </div>
        <div className="battle-status">
          {enemyFx && <span className="battle-line" key={`l${enemyFx.id}`}>{enemyFx.monster.line}</span>}
          <span className="battle-name">{monster.name}</span>
          <span className="battle-hp" role="meter" aria-label="HP" aria-valuemin={0} aria-valuemax={maxHp} aria-valuenow={hp}>
            <span style={{ width: `${pct}%` }} className={pct <= 25 ? "is-low" : undefined} />
          </span>
          <span className="battle-hp-num">HP {hp} / {defeat ? "—" : maxHp}</span>
        </div>
      </div>
      {hit && !defeat && <HitDetail mode={mode} fxId={fx!.id} hit={hit} />}
      {enemyFx && <p className="battle-note" key={`n${enemyFx.id}`}>{kid ? "だいじょうぶ！ もういちど よく みて こうげきだ！" : "被弾！ 次の問題で取り返そう"}</p>}
      {defeat && (
        <div className="battle-defeat" key={`x${defeat.id}`} role="status">
          <span className="battle-defeat-text">{kid ? `${defeat.monster.name}を やっつけた！` : `${defeat.monster.name} を撃破！`}</span>
          {log.achieved && <span className="battle-defeat-goal">{kid ? "🎯 もくひょう たっせい！" : "🎯 目標達成！"}</span>}
          <span className={`treasure treasure-${defeat.treasure.rarity}`}>
            <span className="treasure-box" aria-hidden="true">🎁</span>
            <span className="treasure-icon" aria-hidden="true">{defeat.treasure.icon}</span>
            <span className="treasure-name">
              <small>{RARITY_LABEL[defeat.treasure.rarity]}</small>
              {defeat.treasure.name}
              {defeat.newTreasure && <b className="treasure-new">NEW!</b>}
            </span>
          </span>
        </div>
      )}
      {clearLap !== null && <ClearOverlay mode={mode} dungeon={dungeon} lap={clearLap} onClose={() => setClearLap(null)} />}
    </section>
  );
}

/** この ぼうけん（1ラン）で あと何体 たおせば クリアか。たおした数だけ ● がうまる */
function RunProgress({ mode, log }: { mode: Mode; log: BattleLog }) {
  const kid = mode === "kid";
  const { count, boss } = log.goal;
  const done = Math.min(log.defeated.length, count);
  const rest = count - done;
  const text = log.achieved
    ? "クリア！"
    : boss
      ? kid ? "ボスを たおせば クリア！" : "ボス撃破でクリア"
      : kid ? `あと ${rest}たい で クリア` : `あと ${rest}体でクリア`;
  return (
    <span className={`battle-goal${log.achieved ? " is-achieved" : ""}`} aria-label={kid ? `この ぼうけん：${count}たい中 ${done}たい たおした` : `今回の出撃：${count}体中 ${done}体撃破`}>
      <span aria-hidden="true">🎯</span>
      <span className="battle-goal-pips" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => <span key={i} className={i < done ? "on" : ""} />)}
      </span>
      <span>{text}</span>
    </span>
  );
}

/** ダメージの内わけ（むずかしさ・れんぞく・FEVER・かいしん） */
function HitDetail({ mode, fxId, hit }: { mode: Mode; fxId: number; hit: NonNullable<Extract<BattleFx, { kind: "hit" }>["hit"]> }) {
  const kid = mode === "kid";
  return (
    <p className="battle-detail" key={`d${fxId}`}>
      <span>{kid ? `つよさ ${hit.base}` : `基本 ${hit.base}`}</span>
      {hit.comboMultiplier > 1 && <span className="is-combo">{kid ? "れんぞく" : "COMBO"} ×{hit.comboMultiplier.toFixed(1)}</span>}
      {hit.fever && <span className="is-fever">FEVER ×{FEVER_ATTACK}</span>}
      {hit.crit && <span className="is-crit">{kid ? "かいしん" : "CRIT"} ×2</span>}
      {hit.retry && <span>{kid ? "やりなおし ×0.5" : "×0.5"}</span>}
    </p>
  );
}

/** 最奥のボスをたおしたとき */
function ClearOverlay({ mode, dungeon, lap, onClose }: { mode: Mode; dungeon: Dungeon; lap: number; onClose: () => void }) {
  const kid = mode === "kid";
  const boss = dungeon.floors[dungeon.floors.length - 1];
  // 出題画面の重なり（FEVER 中の z-index など）に影響されないよう、body の直下に出す
  return createPortal(
    <div className="dungeon-clear" data-mode={mode} role="dialog" aria-label={kid ? "ダンジョン クリア" : "ダンジョン制覇"} onClick={onClose}>
      <div className="dungeon-clear-card">
        <p className="dungeon-clear-title">{kid ? "ダンジョン クリア！！" : "DUNGEON CLEAR!!"}</p>
        <span className="dungeon-clear-boss" aria-hidden="true">{boss.icon}</span>
        <p>{kid ? `さいおうの ボス「${boss.name}」を たおした！` : `最奥のボス「${boss.name}」を撃破！`}</p>
        {kid && <Hero pose="victory" size={110} />}
        <p className="muted">{kid ? `つぎは ${lap + 1}しゅうめ。もっと つよい モンスターが まってるぞ！` : `次は ${lap + 1}周目。敵がさらに強くなる。`}</p>
        <button type="button" className="big-button" onClick={onClose}>{kid ? "やったー！" : "次へ"}</button>
      </div>
    </div>,
    document.body,
  );
}

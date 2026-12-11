import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { FEVER_ATTACK, lapHp, type AdventureState, type Dungeon, type Hit, type Monster, type Treasure } from "../../engine/battle";
import type { Mode } from "../../schema/question";
import { useSound } from "../../app/SoundContext";
import { Hero } from "../kid/Hero";
import { confettiBig } from "../fx/celebrate";
import type { BattleFx, BattleLog } from "./useBattle";

const RARITY_LABEL = { N: "ノーマル", R: "レア", SR: "スーパーレア" } as const;

/**
 * いっしょに たたかう なかま。いまは自分ひとり（self）だけ。
 * 将来のマルチプレイ（協力して同じモンスターをたおす）では、ここに ほかの人が入り、
 * こうげきの演出（BattleFx）に だれの こうげきか（actorId）が付く。
 */
export interface PartyMember {
  id: string;
  name: string;
  self?: boolean;
}

const SOLO: PartyMember[] = [{ id: "me", name: "", self: true }];

/** こうげきの火花（角度） */
const SPARKS = [0, 45, 90, 135, 180, 225, 270, 315];
/** バトルバー（まどが 画面の外のとき）を出しておく時間。たおしたときは たからものを見せるので 少し長め */
const MINI_STAY_MS = 3000;
const MINI_STAY_DEFEAT_MS = 4000;
const MINI_LEAVE_MS = 400;
const BURST = Array.from({ length: 14 }, (_, i) => (i * 360) / 14);

/**
 * 出題画面の うしろで くりひろげられる たたかい（背景）。
 * - 空は 画面いっぱいに固定。問題カードは その上に のる（カードは すこし すける）。
 * - 上の「まど」（stage-window）で モンスターと なかまが たたかう。じめんは カードの うしろまで つづく。
 * - 斬撃・火花・ダメージの数字・ばくはつは、まどの上の 演出レイヤー（カードより上）に出す。
 */
export function BattleStage({
  mode,
  dungeon,
  state,
  fx,
  turn,
  log,
  fever = false,
  party = SOLO,
}: {
  mode: Mode;
  dungeon: Dungeon;
  state: AdventureState;
  fx: BattleFx | null;
  /** いま何問目か。次の問題へ進んだら、たおした演出を片づけて次のモンスターを出す */
  turn: number;
  /** このぼうけんの目標と、たおした数 */
  log: BattleLog;
  fever?: boolean;
  party?: PartyMember[];
}) {
  const kid = mode === "kid";
  const { play } = useSound();
  const [defeat, setDefeat] = useState<{ id: number; monster: Monster; treasure: Treasure; newTreasure: boolean } | null>(null);
  const [clearLap, setClearLap] = useState<number | null>(null);
  // まど（たたかい）が 画面に見えているか。見えていないときは、上に 小さな バトルバーを出す（HP・目標が いつも見えるように）
  const windowRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = windowRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setInView(e.intersectionRatio >= 0.4), { threshold: [0, 0.4, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // バトルバーは こたえた直後だけ。しばらくしたら 消える（解説を読むじゃまをしない）
  const [miniPhase, setMiniPhase] = useState<"show" | "leaving" | null>(null);
  useEffect(() => {
    if (!fx) return;
    setMiniPhase("show");
    const stay = fx.kind === "hit" && fx.events.some((e) => e.type === "defeat") ? MINI_STAY_DEFEAT_MS : MINI_STAY_MS;
    const t1 = setTimeout(() => setMiniPhase("leaving"), stay);
    const t2 = setTimeout(() => setMiniPhase(null), stay + MINI_LEAVE_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [fx]);

  useEffect(() => {
    if (!fx) return;
    if (fx.kind === "enemy") {
      const t = setTimeout(() => play("enemy"), 250);
      return () => clearTimeout(t);
    }
    const timers: ReturnType<typeof setTimeout>[] = [setTimeout(() => play(fx.hit.crit ? "crit" : "hit"), 280)];
    const d = fx.events.find((e) => e.type === "defeat");
    const clear = fx.events.find((e) => e.type === "clear");
    if (d && d.type === "defeat") {
      setDefeat({ id: fx.id, monster: d.monster, treasure: d.treasure, newTreasure: d.newTreasure });
      timers.push(setTimeout(() => play("defeat"), 600));
      timers.push(setTimeout(() => play("treasure"), 1250));
    }
    if (clear && clear.type === "clear") {
      timers.push(
        setTimeout(() => {
          setClearLap(clear.lap);
          play("fanfare");
          confettiBig();
        }, 1400),
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [fx, play]);

  // 次の問題へ進んだら、前の こうげきの 表示（内わけ・ひとこと）は 片づける
  const [staleFx, setStaleFx] = useState<number | null>(null);
  const fxIdRef = useRef<number | null>(null);
  fxIdRef.current = fx?.id ?? null;
  useEffect(() => {
    setDefeat(null);
    setStaleFx(fxIdRef.current);
  }, [turn]);

  const monster = defeat?.monster ?? dungeon.floors[state.floor];
  const maxHp = defeat ? 1 : lapHp(monster, state.lap);
  const hp = defeat ? 0 : state.hp;
  const pct = Math.max(0, Math.round((hp / maxHp) * 100));
  const fresh = fx && fx.id !== staleFx ? fx : null;
  const hit = fresh?.kind === "hit" ? fresh.hit : null;
  const enemyFx = fresh?.kind === "enemy" ? fresh : null;
  const boss = monster.kind !== "normal";
  // だれの こうげきか（いまは自分。マルチでは fx に actorId が付く）
  const attacker = party.find((p) => p.self) ?? party[0];
  const shake = (hit?.crit || enemyFx) && fresh ? fresh.id : null;

  return (
    <>
      {/* 背景：画面いっぱいの 空（固定）。問題カードは この上に のる */}
      <div className={`battle-stage stage-${mode}${boss ? " is-boss" : ""}${fever ? " is-fever" : ""}`} aria-hidden="true">
        <div className="stage-sky" />
      </div>

      {/* ページの中の「まど」：ここで たたかう（モンスター・なかま・HP・目標）。下のはしは カードの うしろに もぐる */}
      <div className={`stage-window stage-${mode}${boss ? " is-boss" : ""}`} ref={windowRef}>
        <div className={`stage-arena${shake ? " is-shake" : ""}`} key={shake ?? "arena"} aria-hidden="true">
          <div className="stage-floor" />
          <div className="stage-party">
            {party.map((p, i) => (
              <span
                key={p.id}
                className={`stage-member${p.id === attacker.id && hit ? " is-attacking" : ""}${enemyFx ? " is-hurt" : ""}`}
                style={{ "--i": i } as CSSProperties}
              >
                <span className="stage-member-body" key={p.id === attacker.id && fresh ? `a${fresh.id}` : p.id}>
                  {kid ? <Hero pose={hit ? "victory" : enemyFx ? "encourage" : "idle"} size={72} /> : <span className="stage-member-icon">🧑‍💻</span>}
                </span>
                {party.length > 1 && <span className="stage-member-name">{p.name}</span>}
              </span>
            ))}
          </div>
          <div className="stage-enemy">
            <span className="stage-shadow" />
            {/* 外がわは モンスターごと（新しい モンスターのときだけ あらわれる演出）。内がわは こうげきごとの うごき */}
            <span className="stage-monster-spawn" key={`${monster.id}-${state.lap}`}>
              <span
                className={`stage-monster${defeat ? " is-defeated" : hit ? " is-hit" : ""}${enemyFx ? " is-attacking" : ""}`}
                key={defeat ? `d${defeat.id}` : hit ? `m${fresh?.id}` : enemyFx ? `e${enemyFx.id}` : "idle"}
              >
                {monster.icon}
              </span>
            </span>
          </div>
          <div className="stage-plate">
            <span className="stage-name">{monster.name}</span>
            <span className="battle-hp" role="meter" aria-label="HP" aria-valuemin={0} aria-valuemax={maxHp} aria-valuenow={hp}>
              <span style={{ width: `${pct}%` }} className={pct <= 25 ? "is-low" : undefined} />
            </span>
            <span className="battle-hp-num">HP {hp} / {defeat ? "—" : maxHp}</span>
          </div>
          {defeat && (
            <span className={`stage-drop treasure-${defeat.treasure.rarity}`} key={`drop${defeat.id}`}>
              <span>{defeat.treasure.icon}</span>
            </span>
          )}
        </div>

        {/* 演出：少しだけ出て消える（斬撃・火花・ダメージ・ばくはつ） */}
        <div className={`battle-fx fx-${mode}`} aria-hidden="true">
          {hit && fresh && <AttackFx key={`atk${fresh.id}`} mode={mode} hit={hit} defeated={!!defeat && defeat.id === fresh.id} />}
          {enemyFx && (
            <div className="fx-enemy" key={`en${enemyFx.id}`}>
              <span className="fx-claw" />
              <span className="fx-red" />
              <span className="fx-line">{enemyFx.monster.line}</span>
            </div>
          )}
          {defeat && (
            <div className="fx-defeat" key={`x${defeat.id}`}>
              <span className="fx-boom">💥</span>
              {BURST.map((a) => (
                <span key={a} className="fx-burst" style={{ "--a": `${a}deg` } as CSSProperties} />
              ))}
            </div>
          )}
        </div>

        <div className="battle-head">
          <RunProgress mode={mode} log={log} />
          {boss && <span className="battle-boss">{monster.kind === "boss" ? (kid ? "さいおうの ボス！" : "LAST BOSS") : kid ? "ちゅうボス！" : "BOSS"}</span>}
          {state.lap > 1 && <span className="battle-lap">{kid ? `${state.lap}しゅうめ` : `${state.lap}周目`}</span>}
        </div>
        {/* 読み上げ用：いまの てき と HP */}
        <p className="sr-only" aria-live="polite">
          {defeat
            ? kid ? `${defeat.monster.name}を やっつけた！ ${defeat.treasure.name}を てにいれた` : `${defeat.monster.name} を撃破。${defeat.treasure.name} を獲得`
            : `${monster.name} HP ${hp} / ${maxHp}`}
        </p>
        {hit && !defeat && fresh && <HitDetail mode={mode} fxId={fresh.id} hit={hit} />}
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
      </div>
      {!inView && miniPhase && fresh && (
        <MiniBattleBar
          mode={mode}
          leaving={miniPhase === "leaving"}
          // fx.id は 起きた時刻。少し前の こうげきは、あとから スクロールしても 出し直さない
          fx={Date.now() - fresh.id < 2500 ? fresh : null}
          monster={monster}
          hp={hp}
          maxHp={maxHp}
          boss={boss}
          defeat={defeat}
          log={log}
        />
      )}
      {clearLap !== null && <ClearOverlay mode={mode} dungeon={dungeon} lap={clearLap} onClose={() => setClearLap(null)} />}
    </>
  );
}

/** こうげきの演出：とびどうぐ → 斬撃・火花 → ダメージの数字（かいしんは 画面がひかる） */
function AttackFx({ mode, hit, defeated }: { mode: Mode; hit: Hit; defeated: boolean }) {
  const kid = mode === "kid";
  return (
    <div className={`fx-attack${hit.crit ? " is-crit" : ""}${hit.fever ? " is-fever" : ""}`}>
      <span className="fx-shot">{kid ? "⭐" : "⚡"}</span>
      <span className="fx-slash" />
      {hit.crit && <span className="fx-slash fx-slash-2" />}
      {SPARKS.map((a) => (
        <span key={a} className="fx-spark" style={{ "--a": `${a}deg` } as CSSProperties} />
      ))}
      {hit.crit && <span className="fx-flash" />}
      <span className={`fx-damage${hit.crit ? " is-crit" : ""}${defeated ? " is-finish" : ""}`}>
        {hit.crit && <small>{kid ? "かいしんの いちげき！" : "CRITICAL!"}</small>}
        {hit.damage}
      </span>
    </div>
  );
}

/**
 * まどが 画面の外のとき（大人モードで 解説まで下がったとき など）に、画面の上に出す 小さな バトルバー。
 * てきの HP と 目標（ランの進み具合）が いつも見え、こうげき・ダメージ・たおした も ここで見える。
 */
function MiniBattleBar({ mode, leaving, fx, monster, hp, maxHp, boss, defeat, log }: {
  mode: Mode;
  leaving: boolean;
  fx: BattleFx | null;
  monster: Monster;
  hp: number;
  maxHp: number;
  boss: boolean;
  defeat: { id: number; treasure: Treasure } | null;
  log: BattleLog;
}) {
  const kid = mode === "kid";
  const hit = fx?.kind === "hit" ? fx.hit : null;
  const enemy = fx?.kind === "enemy" ? fx : null;
  const pct = Math.max(0, Math.round((hp / maxHp) * 100));
  return createPortal(
    <div
      className={`battle-mini mini-${mode}${boss ? " is-boss" : ""}${hit?.crit ? " is-crit" : ""}${enemy ? " is-enemy" : ""}${leaving ? " is-leaving" : ""}`}
      data-mode={mode}
      aria-hidden="true"
    >
      <span className={`mini-monster-wrap${enemy ? " is-enemy" : ""}`} key={fx ? `f${fx.id}` : "idle"}>
        <span className={`mini-monster${defeat ? " is-defeated" : hit ? " is-hit" : enemy ? " is-attacking" : ""}`}>{monster.icon}</span>
        {hit && (
          <span className={`mini-damage${hit.crit ? " is-crit" : ""}`}>
            {hit.damage}
          </span>
        )}
      </span>
      <span className="mini-body">
        <span className="mini-top">
          <span className="mini-name">
            {defeat ? `${kid ? "やっつけた！" : "撃破！"} ${defeat.treasure.icon} ${defeat.treasure.name}` : enemy ? enemy.monster.line : monster.name}
          </span>
          <span className="mini-hp-num">HP {hp}/{defeat ? "—" : maxHp}</span>
        </span>
        <span className="battle-hp"><span style={{ width: `${pct}%` }} className={pct <= 25 ? "is-low" : undefined} /></span>
      </span>
      <RunProgress mode={mode} log={log} compact />
    </div>,
    document.body,
  );
}

/** この ぼうけん（1ラン）で あと何体 たおせば クリアか。たおした数だけ ● がうまる */
function RunProgress({ mode, log, compact = false }: { mode: Mode; log: BattleLog; compact?: boolean }) {
  const kid = mode === "kid";
  const { count, boss } = log.goal;
  const done = Math.min(log.defeated.length, count);
  const rest = count - done;
  const text = log.achieved
    ? "クリア！"
    : boss
      ? kid ? "ボスを たおせば クリア！" : "ボス撃破でクリア"
      : kid ? `あと ${rest}たい で クリア` : `あと ${rest}体でクリア`;
  if (compact) {
    return (
      <span className={`battle-goal mini-goal${log.achieved ? " is-achieved" : ""}`}>
        <span className="battle-goal-pips">
          {Array.from({ length: count }, (_, i) => <span key={i} className={i < done ? "on" : ""} />)}
        </span>
        <span>{log.achieved ? "クリア！" : boss ? "BOSS" : kid ? `あと${rest}` : `残${rest}`}</span>
      </span>
    );
  }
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
function HitDetail({ mode, fxId, hit }: { mode: Mode; fxId: number; hit: Hit }) {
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

import { lapHp, lastBoss, runGoal, type AdventureState, type Dungeon, type Treasure } from "../../engine/battle";
import type { Mode } from "../../schema/question";
import { loadAdventure } from "../../storage/adventure";
import { DUNGEONS } from "./dungeons";
import type { BattleLog } from "./useBattle";

export function floorLabel(mode: Mode, floor: number, total: number) {
  return mode === "kid" ? `ちか ${floor + 1}かい / ${total}` : `B${floor + 1}F / ${total}`;
}

export const RARITY_LABEL = { N: "ノーマル", R: "レア", SR: "スーパーレア" } as const;

/** たからもの1つ（カード） */
export function TreasureCard({ t, count, isNew }: { t: Treasure; count?: number; isNew?: boolean }) {
  return (
    <li className={`treasure-card treasure-${t.rarity}`}>
      <span className="treasure-card-rarity">{t.rarity}</span>
      {isNew && <b className="treasure-new">NEW!</b>}
      <span className="treasure-card-icon" aria-hidden="true">{t.icon}</span>
      <span className="treasure-card-name">{t.name}</span>
      {count !== undefined && count > 1 && <span className="treasure-card-count">×{count}</span>}
    </li>
  );
}

/** 結果画面：このぼうけんで手に入れた たからもの と、たたかいの記録 */
export function BattleSummary({ mode, log }: { mode: Mode; log: BattleLog }) {
  const kid = mode === "kid";
  const d = DUNGEONS[mode];
  const now = loadAdventure(mode);
  const next = d.floors[now.floor];
  // このぼうけんの たからもの（同じものはまとめる。NEW は1回でも NEW なら）
  const got = new Map<string, { t: Treasure; count: number; isNew: boolean }>();
  for (const x of log.defeated) {
    const g = got.get(x.treasure.id);
    got.set(x.treasure.id, { t: x.treasure, count: (g?.count ?? 0) + 1, isNew: (g?.isNew ?? false) || x.newTreasure });
  }
  const order = { SR: 0, R: 1, N: 2 } as const;
  const treasures = [...got.values()].sort((a, b) => order[a.t.rarity] - order[b.t.rarity]);
  const nextGoal = runGoal(now, d, log.goal.count);

  return (
    <section className="battle-summary">
      <p className={`run-result${log.achieved ? " is-achieved" : ""}`}>
        {log.achieved
          ? log.goal.boss
            ? kid ? "🏆 ボスせん しょうり！" : "🏆 ボス撃破！"
            : kid ? `🎯 もくひょう たっせい！ ${log.goal.count}たい たおした！` : `🎯 目標達成！ ${log.goal.count}体撃破`
          : kid ? `🎯 もくひょう：${log.goal.count}たい（${log.defeated.length}たい たおした）` : `🎯 目標 ${log.goal.count}体（撃破 ${log.defeated.length}）`}
      </p>

      <h2>{kid ? "🎁 てにいれた たからもの" : "🎁 今回の戦利品"}</h2>
      {treasures.length ? (
        <ul className="treasure-grid">
          {treasures.map((x) => <TreasureCard key={x.t.id} t={x.t} count={x.count} isNew={x.isNew} />)}
        </ul>
      ) : (
        <p className="muted small">{kid ? "モンスターを たおすと たからばこが でるよ！" : "撃破で宝箱がドロップします。"}</p>
      )}

      <h2>{kid ? "⚔️ たたかいの きろく" : "⚔️ バトル記録"}</h2>
      <div className="battle-summary-stats">
        <div><strong>{log.damage}</strong><span>{kid ? "ダメージ" : "総ダメージ"}</span></div>
        <div><strong>{log.maxHit}</strong><span>{kid ? "さいだい" : "最大"}</span></div>
        <div><strong>{log.crits}</strong><span>{kid ? "かいしん" : "CRIT"}</span></div>
        <div><strong>{log.defeated.length}</strong><span>{kid ? "たおした" : "撃破"}</span></div>
      </div>
      {log.defeated.length > 0 && (
        <p className="run-defeated" aria-label={kid ? "たおした モンスター" : "撃破した敵"}>
          {log.defeated.map((x, i) => <span key={i} title={x.monster.name}>{x.monster.icon}</span>)}
        </p>
      )}
      <p className="battle-summary-next">
        {log.cleared.length > 0 && <strong>{kid ? "🎉 ダンジョン クリア！ " : "🎉 ダンジョン制覇！ "}</strong>}
        {kid ? "つぎの てき：" : "次の敵："}
        <span aria-hidden="true">{next.icon}</span> {next.name}（HP {now.hp} / {lapHp(next, now.lap)}）
        {nextGoal.boss && <strong className="next-boss">{kid ? " ・ つぎは ボスせん！" : " ・ 次はボス戦！"}</strong>}
      </p>
    </section>
  );
}

/** メニュー：ダンジョンの地図（いまの階・ボスまでの道のり） */
export function DungeonCard({ mode, state }: { mode: Mode; state?: AdventureState }) {
  const kid = mode === "kid";
  const d: Dungeon = DUNGEONS[mode];
  const s = state ?? loadAdventure(mode);
  const monster = d.floors[s.floor];
  const max = lapHp(monster, s.lap);
  const boss = lastBoss(d);
  const toBoss = d.floors.length - 1 - s.floor;
  return (
    <section className={`dungeon-card dungeon-${mode}`} aria-label={d.name}>
      <div className="dungeon-card-head">
        <h2>🏰 {d.name}</h2>
        {s.lap > 1 && <span className="battle-lap">{kid ? `${s.lap}しゅうめ` : `${s.lap}周目`}</span>}
      </div>
      <ol className="dungeon-map" aria-label={floorLabel(mode, s.floor, d.floors.length)}>
        {d.floors.map((m, i) => (
          <li key={m.id} className={`${i < s.floor ? "is-cleared" : i === s.floor ? "is-now" : ""}${m.kind !== "normal" ? " is-boss" : ""}`}>
            <span aria-hidden="true">{i < s.floor ? "✓" : i === s.floor || m.kind !== "normal" ? m.icon : "?"}</span>
          </li>
        ))}
      </ol>
      <div className="dungeon-now">
        <span className="dungeon-now-icon" aria-hidden="true">{monster.icon}</span>
        <span className="dungeon-now-body">
          <span className="dungeon-now-floor">{floorLabel(mode, s.floor, d.floors.length)}</span>
          <strong>{monster.name}</strong>
          <span className="battle-hp"><span style={{ width: `${Math.round((s.hp / max) * 100)}%` }} /></span>
        </span>
      </div>
      <p className="dungeon-goal">
        {toBoss === 0
          ? kid ? `🔥 さいおうの ボス「${boss.name}」と たたかい中！` : `🔥 最奥のボス「${boss.name}」と交戦中！`
          : kid ? `さいおうの ボス ${boss.icon} まで あと ${toBoss}かい` : `最奥のボス ${boss.icon} まで あと ${toBoss}フロア`}
      </p>
    </section>
  );
}

import { Link } from "react-router-dom";
import type { Mode } from "../../schema/question";
import { loadAdventure } from "../../storage/adventure";
import { SoundToggle } from "../fx/SoundToggle";
import { DUNGEONS } from "./dungeons";
import { treasureStats } from "../../engine/battle";

const RARITY_ORDER = { SR: 0, R: 1, N: 2 } as const;

/** モンスターずかん と たからもの。まだのものは「？」で見せて、集めたくなるように */
export function Zukan({ mode }: { mode: Mode }) {
  const kid = mode === "kid";
  const d = DUNGEONS[mode];
  const s = loadAdventure(mode);
  const monsters = d.floors.filter((m) => s.defeated[m.id]).length;
  const treasures = [...d.treasures].sort((a, b) => RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity]);
  return (
    <main className={`screen zukan zukan-${mode}`}>
      <div className="topbar">
        <Link to={`/${mode}`} className="back-link">{kid ? "← もどる" : "← 戻る"}</Link>
        <SoundToggle mode={mode} />
      </div>
      <h1 className="zukan-title">{kid ? "📖 ずかん" : "📖 図鑑"}</h1>

      <section className="panel-card">
        <h2>{kid ? "🏅 じっせき" : "🏅 実績"}</h2>
        <ul className="record-grid">
          {records(kid, s, treasureStats(s, d)).map(([label, value]) => (
            <li key={label}><b>{value}</b><span>{label}</span></li>
          ))}
        </ul>
      </section>

      <section className="panel-card">
        <h2>{kid ? `👾 モンスター（${monsters}/${d.floors.length}）` : `👾 モンスター（${monsters}/${d.floors.length}）`}</h2>
        <ul className="zukan-grid">
          {d.floors.map((m, i) => {
            const n = s.defeated[m.id] ?? 0;
            return (
              <li key={m.id} className={n ? "is-got" : "is-unknown"}>
                <span className="zukan-icon" aria-hidden="true">{n ? m.icon : "？"}</span>
                <span className="zukan-name">{n ? m.name : kid ? `ちか ${i + 1}かいの なにか` : `B${i + 1}F の何か`}</span>
                {n > 0 && <span className="zukan-count">×{n}</span>}
                {m.kind !== "normal" && <span className="zukan-boss">{m.kind === "boss" ? "BOSS" : "中BOSS"}</span>}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="panel-card">
        <h2>{kid ? `🎁 たからもの（${Object.keys(s.treasures).length}/${d.treasures.length}）` : `🎁 戦利品（${Object.keys(s.treasures).length}/${d.treasures.length}）`}</h2>
        <ul className="zukan-grid">
          {treasures.map((t) => {
            const n = s.treasures[t.id] ?? 0;
            return (
              <li key={t.id} className={`treasure-${t.rarity}${n ? " is-got" : " is-unknown"}`}>
                <span className="zukan-rarity">{t.rarity}</span>
                <span className="zukan-icon" aria-hidden="true">{n ? t.icon : "？"}</span>
                <span className="zukan-name">{n ? t.name : "？？？"}</span>
                {n > 0 && <span className="zukan-count">×{n}</span>}
              </li>
            );
          })}
        </ul>
        <p className="muted small">
          {kid ? "モンスターを たおすと たからばこが でるよ。ボスは レアが でやすい！" : "撃破で宝箱がドロップ。ボスはレア確定枠あり。"}
        </p>
      </section>
    </main>
  );
}

function records(kid: boolean, s: ReturnType<typeof loadAdventure>, t: ReturnType<typeof treasureStats>): [string, string | number][] {
  return kid
    ? [
        ["たからもの", `${t.total}こ`],
        ["あつめた しゅるい", `${t.kinds}/${t.allKinds}`],
        ["スーパーレア", t.SR],
        ["レア", t.R],
        ["たおした モンスター", t.defeated],
        ["たおした ボス", t.bosses],
        ["ダンジョン クリア", s.clears],
        ["ぼうけん たっせい", s.runs],
        ["こうげき", s.hits],
        ["かいしんの いちげき", s.crits],
        ["さいだい ダメージ", s.maxHit],
        ["ダメージ ごうけい", s.totalDamage],
      ]
    : [
        ["戦利品", `${t.total}個`],
        ["コレクション", `${t.kinds}/${t.allKinds}`],
        ["SR", t.SR],
        ["R", t.R],
        ["撃破数", t.defeated],
        ["ボス撃破", t.bosses],
        ["迷宮制覇", s.clears],
        ["出撃達成", s.runs],
        ["攻撃回数", s.hits],
        ["クリティカル", s.crits],
        ["最大ダメージ", s.maxHit],
        ["累計ダメージ", s.totalDamage],
      ];
}

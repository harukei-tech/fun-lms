import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { treasureStats } from "../../engine/battle";
import { loadAdventure } from "../../storage/adventure";
import { DUNGEONS } from "../adventure/dungeons";
import type { LevelInfo } from "../../engine/growth";
import { answersToLevelUp, nextTitle, type Streak } from "../../engine/motivation";
import type { Mode } from "../../schema/question";

/** kid と adult で言い回しだけ変える */
const T = {
  kid: {
    mission: "きょうの ミッション",
    missionGoal: (g: number) => `${g}もん とこう！`,
    clear: "クリア！",
    streak: (d: number) => `${d}にち れんぞく！`,
    streakZero: "れんぞく 0にち",
    streakKeep: "きょう やると きろく こうしん！",
    levelUp: (n: number, lv: number) => `あと ${n}もん せいかいで Lv${lv}！`,
    nextTitle: (lv: number, t: string) => `Lv${lv}で「${t}」に なれる！`,
    after: (n: number) => `あと ${n}もん`,
  },
  adult: {
    mission: "今日のミッション",
    missionGoal: (g: number) => `${g}問 解く`,
    clear: "CLEAR!",
    streak: (d: number) => `${d}日連続`,
    streakZero: "連続 0日",
    streakKeep: "今日解けば記録更新！",
    levelUp: (n: number, lv: number) => `あと ${n}問 正解で Lv${lv}！`,
    nextTitle: (lv: number, t: string) => `Lv${lv}で称号「${t}」を獲得`,
    after: (n: number) => `あと ${n}問`,
  },
} as const;

/** メニューの「きろく」1行（アイコン・見出し・数字・バー・ひとこと） */
function RecordRow({ to, icon, label, value, pct, sub, tone, done }: { to?: string; icon: string; label: string; value: ReactNode; pct: number; sub: ReactNode; tone: string; done?: boolean }) {
  const body = (
    <>
      <span className="rec-icon" aria-hidden="true">{icon}</span>
      <span className="rec-main">
        <span className="rec-head">
          <span className="rec-label">{label}</span>
          <span className="rec-value">{value}</span>
        </span>
        <span className="rec-bar"><span style={{ width: `${Math.round(Math.min(1, pct) * 100)}%` }} /></span>
        <span className="rec-sub">{sub}</span>
      </span>
      {to && <span className="rec-go" aria-hidden="true">›</span>}
    </>
  );
  const cls = `rec-row rec-${tone}${done ? " is-done" : ""}`;
  return <li>{to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
}

/**
 * メニューの「きろく」：レベル・きょうのミッション・たからもの を3行にまとめる。
 * くわしくは それぞれの画面（せいちょう／成績、ずかん）で見る。
 */
export function HomeRecords({ mode, lv, title, today, goal, streak, note }: { mode: Mode; lv: LevelInfo; title: string; today: number; goal: number; streak: Streak; note?: string }) {
  const t = T[mode];
  const kid = mode === "kid";
  const n = answersToLevelUp(lv);
  const next = nextTitle(mode, lv.level);
  const done = Math.min(today, goal);
  const clear = today >= goal;
  const st = treasureStats(loadAdventure(mode), DUNGEONS[mode]);
  return (
    <section className="home-section" aria-labelledby={`rec-${mode}`}>
      <h2 className="home-section-title" id={`rec-${mode}`}>{kid ? "📒 きろく" : "📒 記録"}</h2>
      <ul className="rec-list">
        <RecordRow
          to={kid ? "/kid/growth" : "/adult/stats"}
          icon={kid ? "⭐" : "👑"}
          tone="level"
          label={title}
          value={`Lv ${lv.level}`}
          pct={lv.into / lv.span}
          sub={<>
            <span className={n <= 2 ? "is-close" : undefined}>⬆️ {t.levelUp(n, lv.level + 1)}</span>
            {note && <span> ・ {note}</span>}
            {!note && next && <span className="rec-muted"> ・ {t.nextTitle(next.level, next.title)}</span>}
          </>}
        />
        <RecordRow
          icon="🎯"
          tone="mission"
          done={clear}
          label={t.mission}
          value={`${done} / ${goal}`}
          pct={done / goal}
          sub={<>
            <span>{clear ? `🎉 ${t.clear}` : t.after(goal - done)}</span>
            <span className={streak.days ? "rec-streak" : "rec-muted"}> ・ 🔥 {streak.days ? t.streak(streak.days) : t.streakZero}</span>
            {streak.days > 0 && !streak.today && <span className="rec-muted">（{t.streakKeep}）</span>}
          </>}
        />
        <RecordRow
          to={`/${mode}/zukan`}
          icon="🎁"
          tone="treasure"
          label={kid ? "たからもの・ずかん" : "戦利品・図鑑"}
          value={<>{st.kinds}<small> / {st.allKinds}{kid ? "しゅるい" : "種"}</small></>}
          pct={st.kinds / st.allKinds}
          sub={<>
            <span className="rec-rarity"><b className="r-SR">SR {st.SR}</b> <b className="r-R">R {st.R}</b> <b className="r-N">N {st.N}</b></span>
            <span> ・ {kid ? `${st.defeated}たい たおした` : `${st.defeated}体撃破`}</span>
            {st.bosses > 0 && <span> ・ {kid ? `ボス ${st.bosses}` : `ボス ${st.bosses}`}</span>}
          </>}
        />
      </ul>
    </section>
  );
}

export interface Stage {
  key: string;
  label: string;
  icon: string;
  /** 0〜100 */
  mastery: number;
  stars: number;
  count: number;
  /** 要復習などのバッジ */
  badge?: string;
}

/** 分野ごとのステージ。押すとその分野だけで出題する */
export function StageMap({ title, sub, stages, onPick, unitLabel }: { title?: string; sub?: ReactNode; stages: Stage[]; onPick: (key: string) => void; unitLabel: string }) {
  return (
    <section className="stage-map" aria-label={title}>
      {title && <h3 className="stage-map-title">{title}</h3>}
      {sub}
      <div className="stage-grid">
        {stages.map((s, i) => (
          <button
            key={s.key}
            type="button"
            className={`stage stage-${i % 6}`}
            disabled={s.count === 0}
            onClick={() => onPick(s.key)}
          >
            {s.badge && <span className="stage-badge">{s.badge}</span>}
            <span className="stage-planet" aria-hidden="true">{s.icon}</span>
            <span className="stage-name">{s.label}</span>
            <span className="stage-stars" aria-label={`ほし ${s.stars}こ`}>
              {[0, 1, 2].map((k) => <span key={k} className={k < s.stars ? "on" : ""}>★</span>)}
            </span>
            <span className="stage-meter"><span style={{ width: `${s.mastery}%` }} /></span>
            <span className="stage-count">{s.count}{unitLabel}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

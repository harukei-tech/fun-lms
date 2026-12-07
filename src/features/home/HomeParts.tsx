import type { ReactNode } from "react";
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
    streakZero: "きょうから れんぞく きろくを つくろう",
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
    streakZero: "今日から連続記録をつくろう",
    streakKeep: "今日解けば記録更新！",
    levelUp: (n: number, lv: number) => `あと ${n}問 正解で Lv${lv}！`,
    nextTitle: (lv: number, t: string) => `Lv${lv}で称号「${t}」を獲得`,
    after: (n: number) => `あと ${n}問`,
  },
} as const;

/** 今日のミッション（目標の回答数）と連続日数 */
export function MissionCard({ mode, count, goal, streak }: { mode: Mode; count: number; goal: number; streak: Streak }) {
  const t = T[mode];
  const done = Math.min(count, goal);
  const clear = count >= goal;
  return (
    <section className={`mission-card${clear ? " is-clear" : ""}`} aria-label={t.mission}>
      <div className="mission-main">
        <p className="mission-head">
          🎯 {t.mission}
          <span className="mission-goal">{t.missionGoal(goal)}</span>
        </p>
        {mode === "kid" ? (
          <div className="mission-stars" role="img" aria-label={`${goal}もん中 ${done}もん`}>
            {Array.from({ length: goal }, (_, i) => (
              <span key={i} className={i < done ? "on" : ""}>★</span>
            ))}
          </div>
        ) : (
          <div className="mission-bar" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={done}>
            <span style={{ width: `${(done / goal) * 100}%` }} />
            <em>{done} / {goal}</em>
          </div>
        )}
        <p className="mission-sub">{clear ? `🎉 ${t.clear}` : t.after(goal - done)}</p>
      </div>
      <div className={`streak${streak.days ? "" : " is-zero"}`}>
        <span className="streak-flame" aria-hidden="true">🔥</span>
        <strong>{streak.days ? t.streak(streak.days) : "0"}</strong>
        <small>{streak.days === 0 ? t.streakZero : streak.today ? "" : t.streakKeep}</small>
      </div>
    </section>
  );
}

/** 次の目標（レベルアップまで・次の称号） */
export function NextGoal({ mode, lv }: { mode: Mode; lv: LevelInfo }) {
  const t = T[mode];
  const next = nextTitle(mode, lv.level);
  const n = answersToLevelUp(lv);
  return (
    <p className={`next-goal${n <= 2 ? " is-close" : ""}`}>
      <span>⬆️ {t.levelUp(n, lv.level + 1)}</span>
      {next && <span className="next-title">👑 {t.nextTitle(next.level, next.title)}</span>}
    </p>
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
export function StageMap({ title, sub, stages, onPick, unitLabel }: { title: string; sub?: ReactNode; stages: Stage[]; onPick: (key: string) => void; unitLabel: string }) {
  return (
    <section className="stage-map" aria-label={title}>
      <h2 className="stage-map-title">{title}</h2>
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

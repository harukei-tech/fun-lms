import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { reviewCount } from "../../engine/session";
import { runGoal } from "../../engine/battle";
import { loadAdventure } from "../../storage/adventure";
import { DUNGEONS } from "../adventure/dungeons";
import { KID_RUN } from "./KidPlay";
import { sfx } from "../../audio/sfx";
import { Hero, HERO_NAME } from "./Hero";
import { SoundToggle } from "../fx/SoundToggle";
import { kidDomainLabel, kidDomains, kidLevels, kidPool, kidSubjectDomains, kidSubjectName, kidSubjects, kidSubjectTitle } from "./kidData";
import type { SubjectLevel } from "../../engine/level";
import { kidTitle, levelInfo, totalXp, type LevelInfo } from "../../engine/growth";
import { answersToLevelUp, DAILY_GOAL, masteryStars, streak, todayCount, type Streak } from "../../engine/motivation";
import { loadHistory } from "../../storage/progress";
import { updateMastery } from "../../storage/growth";
import { domainIcon } from "../home/domainIcons";
import { HomeRecords, StageMap, type Stage } from "../home/HomeParts";
import { DungeonCard } from "../adventure/AdventureParts";

export { kidPool } from "./kidData";


/** ソラのセリフ：いまの状況で一番やる気が出そうな一言を選ぶ */
function heroLine(o: { first: boolean; today: number; goal: number; lv: LevelInfo; st: Streak; review: number }): string {
  if (o.first) return `ぼくは ${HERO_NAME}！\nもんだいを といて モンスターを やっつけよう！`;
  if (o.today >= o.goal) return "きょうの ミッション クリア！ すごいぞ！\nもっと つよく なりに いこう！";
  const n = answersToLevelUp(o.lv);
  if (n <= 2) return `あと ${n}もん せいかいで レベルアップ！\nいまが チャンスだ！`;
  if (o.st.days > 0 && !o.st.today) return `${o.st.days}にち れんぞく ちょうせん中！\nきょうも きろくを のばそう！`;
  if (o.review > 0) return `まちがえた もんだいに リベンジ できるよ！\nいっしょに やっつけよう！`;
  return "きょうも いっしょに がんばろう！\nじゅんびは いいかな？";
}

export function KidHome() {
  const nav = useNavigate();
  const pool = useMemo(kidPool, []);
  const history = useMemo(() => loadHistory("kid"), []);
  const domainList = useMemo(kidDomains, []);
  const mastery = useMemo(() => updateMastery("kid", pool, domainList), [pool, domainList]);
  const lv = levelInfo(totalXp(history));
  const today = todayCount(history);
  const st = streak(history);
  const goal = DAILY_GOAL.kid;
  const review = reviewCount(pool, history);
  // つぎの ぼうけんの目標（ボスの階なら ボスせん）
  const runG = runGoal(loadAdventure("kid"), DUNGEONS.kid, KID_RUN.default);
  // 教科ごとの、いまの学年・ステップ（正誤から自動で決まる）
  const levels = kidLevels(history);

  const go = (q: string) => {
    sfx.tap();
    nav(`/kid/play?${q}`);
  };

  const levelOfDomain = (d: string) => levels[pool.find((q) => q.domain === d)?.subject ?? ""]?.grade ?? 1;
  const stageOf = (d: string): Stage => ({
    key: d,
    label: kidDomainLabel(d),
    icon: domainIcon(d),
    mastery: mastery[d] ?? 0,
    stars: masteryStars(mastery[d] ?? 0),
    // いまの学年の問題数（その教科の学年）
    count: pool.filter((q) => q.domain === d && q.grade === levelOfDomain(d)).length,
  });

  return (
    <main className="screen kid-home home-screen">
      <div className="topbar">
        <Link to="/" className="back-link">← もどる</Link>
        <SoundToggle />
      </div>

      <div className="home-banner">
        <span className="banner-stars" aria-hidden="true" />
        <div className="banner-hero"><Hero pose={today >= goal ? "victory" : "cheer"} size={120} /></div>
        <p className="bubble banner-bubble">
          {heroLine({ first: history.length === 0, today, goal, lv, st, review })}
        </p>
      </div>

      <section className="home-section home-adventure" aria-label="ぼうけん">
        <DungeonCard mode="kid" />
        {pool.length === 0 ? (
          <p className="notice">まだ もんだいが ないよ。おとなの ひとに きいてみてね。</p>
        ) : (
          <div className="start-area">
            <button type="button" className={`big-button start-button${runG.boss ? " is-boss" : ""}`} onClick={() => go(`t=${KID_RUN.default}`)}>
              {runG.boss ? "👹 ボスせんに いどむ！" : "⚔️ ぼうけんに いく！"}
              <small>{runG.boss ? "ボスを たおせ！" : `モンスターを ${runG.count}たい たおそう`}</small>
            </button>
            <button type="button" className="big-button secondary short-button" onClick={() => go("t=1")}>
              ⚡ さくっと 1たい だけ
            </button>
          </div>
        )}
      </section>

      <HomeRecords mode="kid" lv={lv} title={kidTitle(lv.level)} today={today} goal={goal} streak={st} />

      {pool.length > 0 && (
        <section className="home-section" aria-labelledby="kid-stages">
          <h2 className="home-section-title" id="kid-stages">🪐 ほしを えらんで たたかう</h2>
          {kidSubjects().map((s) => (
            <StageMap
              key={s}
              title={kidSubjectTitle(s)}
              sub={levels[s] && <StepMeter subject={s} lv={levels[s]} />}
              stages={kidSubjectDomains(s).map(stageOf)}
              unitLabel="もん"
              onPick={(d) => go(new URLSearchParams({ t: String(KID_RUN.default), domain: d }).toString())}
            />
          ))}
        </section>
      )}
    </main>
  );
}

/** 教科の学習ステップ（学年の中のレベル）と、つぎのステップまで */
function StepMeter({ subject, lv }: { subject: string; lv: SubjectLevel }) {
  return (
    <p className="step-meter">
      <span className="step-meter-grade">{lv.grade}ねんせい</span>
      <span className="step-meter-steps" aria-label={`${kidSubjectName(subject)} ${lv.grade}ねんせい ステップ ${lv.step}`}>
        {[1, 2, 3].map((n) => (
          <span key={n} className={n <= lv.step ? "on" : ""}>{n}</span>
        ))}
      </span>
      <span className="step-meter-text">
        {lv.toNext === null || !lv.next
          ? "さいごの ステップ！ ぜんぶ クリアを めざそう"
          : lv.next.grade > lv.grade
            ? `あと ${lv.toNext}もん れんぞく せいかいで ${lv.next.grade}ねんせいへ！`
            : `あと ${lv.toNext}もん れんぞく せいかいで ステップ ${lv.next.step}`}
      </span>
    </p>
  );
}

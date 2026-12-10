import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { reviewCount, type Strategy } from "../../engine/session";
import { runGoal } from "../../engine/battle";
import { loadAdventure } from "../../storage/adventure";
import { DUNGEONS } from "../adventure/dungeons";
import { adultTitle, levelInfo, totalXp } from "../../engine/growth";
import { percent, totalTally } from "../../engine/stats";
import { sfx } from "../../audio/sfx";
import { SoundToggle } from "../fx/SoundToggle";
import { Hero, HERO_NAME } from "../kid/Hero";
import { useAdultData } from "./useAdultData";
import { answersToLevelUp, DAILY_GOAL, masteryStars, streak, todayCount, type Streak } from "../../engine/motivation";
import { updateMastery } from "../../storage/growth";
import { DungeonCard } from "../adventure/AdventureParts";
import { domainIcon } from "../home/domainIcons";
import { HomeRecords, StageMap, type Stage } from "../home/HomeParts";
import type { LevelInfo } from "../../engine/growth";


/** ソラのセリフ：いまの状況で一番やる気が出そうな一言を選ぶ */
function heroLine(o: { first: boolean; today: number; goal: number; lv: LevelInfo; st: Streak; review: number; weak: string | null }): string {
  if (o.first) return `${HERO_NAME}だ！ 情報セキュリティの資格合格まで、\n一緒にレベルを上げていこう！`;
  if (o.today >= o.goal) return "今日のミッション達成、見事だ！\nこの勢いで、もうひと狩りいこう！";
  const n = answersToLevelUp(o.lv);
  if (n <= 2) return `あと ${n}問 正解でレベルアップだ！\n一気に決めよう！`;
  if (o.st.days > 0 && !o.st.today) return `${o.st.days}日連続で挑戦中！\n今日も記録を伸ばそう！`;
  if (o.review > 0) return `復習待ちの問題が ${o.review}問 いる。\nリベンジして熟練度を上げよう！`;
  if (o.weak) return `「${o.weak}」エリアは伸びしろ十分。\n攻略して星を集めよう！`;
  return "準備はいいか？\n今日もクエストに出発だ！";
}

const STRATEGY_LABEL: Record<Strategy, string> = {
  smart: "おまかせ（間違えた問題・復習期限を優先）",
  review: "復習のみ",
  random: "ランダム",
};

export function AdultHome() {
  const nav = useNavigate();
  const { questions, qmap, domainList, history } = useAdultData();
  const [domain, setDomain] = useState("");
  const [unit, setUnit] = useState("");
  const [size, setSize] = useState(2);
  const [strategy, setStrategy] = useState<Strategy>("smart");

  const allReview = reviewCount(questions, history);
  const lv = levelInfo(totalXp(history));
  const mastery = useMemo(() => updateMastery("adult", questions, domainList), [questions, domainList]);
  const today = todayCount(history);
  const st = streak(history);
  const goal = DAILY_GOAL.adult;
  const stages: Stage[] = domainList.map((d) => {
    const qs = questions.filter((q) => q.domain === d);
    const r = reviewCount(qs, history);
    return {
      key: d,
      label: d,
      icon: domainIcon(d),
      mastery: mastery[d] ?? 0,
      stars: masteryStars(mastery[d] ?? 0),
      count: qs.length,
      badge: r ? `復習 ${r}` : undefined,
    };
  });
  const weak = history.length ? [...stages].filter((x) => x.count).sort((a, b) => a.mastery - b.mastery)[0]?.label ?? null : null;
  const total = totalTally(history, qmap);

  const units = useMemo(
    () => [...new Set(questions.filter((q) => !domain || q.domain === domain).map((q) => q.unit))].sort(),
    [questions, domain],
  );
  const pool = questions.filter((q) => (!domain || q.domain === domain) && (!unit || q.unit === unit));
  const toReview = reviewCount(pool, history);
  const available = strategy === "review" ? toReview : pool.length;

  // つぎの出撃の目標（ボスの階ならボス戦）
  const runG = runGoal(loadAdventure("adult"), DUNGEONS.adult, 2);
  const go = (p: Record<string, string>) => {
    sfx.tap();
    nav(`/adult/play?${new URLSearchParams(p)}`);
  };
  const startCustom = () => {
    const p: Record<string, string> = { t: String(size), s: strategy };
    if (domain) p.domain = domain;
    if (unit) p.unit = unit;
    go(p);
  };

  return (
    <main className="screen adult-home home-screen">
      <div className="topbar">
        <Link to="/" className="back-link">← ホーム</Link>
        <SoundToggle mode="adult" />
      </div>

      <div className="home-banner">
        <span className="banner-stars" aria-hidden="true" />
        <div className="banner-hero"><Hero pose={today >= goal ? "victory" : "cheer"} size={110} /></div>
        <p className="bubble banner-bubble">
          {heroLine({ first: history.length === 0, today, goal, lv, st, review: allReview, weak })}
        </p>
      </div>

      <section className="home-section home-adventure" aria-label="出撃">
        <DungeonCard mode="adult" />
        <div className="start-area">
          <button type="button" className={`big-button start-button${runG.boss ? " is-boss" : ""}`} disabled={!questions.length} onClick={() => go({ t: "2", s: "smart" })}>
            {runG.boss ? "🐉 ボス戦に挑む！" : "⚔️ 迷宮へ出撃！"}
            <small>{runG.boss ? "ボス撃破で帰還" : `${runG.count}体撃破で帰還`} ・ 苦手と復習を優先して出題</small>
          </button>
          <button type="button" className="big-button quest-review short-button" disabled={!allReview} onClick={() => go({ t: "3", s: "review" })}>
            {allReview ? `🔁 リベンジクエスト（復習 ${allReview}問）` : "🔁 リベンジ対象なし"}
          </button>
        </div>
      </section>

      <HomeRecords
        mode="adult"
        lv={lv}
        title={adultTitle(lv.level)}
        today={today}
        goal={goal}
        streak={st}
        note={total.answered ? `正答率 ${percent(total)}・${total.answered}問` : undefined}
      />

      <section className="home-section" aria-labelledby="adult-stages">
        <h2 className="home-section-title" id="adult-stages">🗺️ エリアを選んで出撃</h2>
        <StageMap
          stages={stages}
          unitLabel="問"
          onPick={(d) => go({ t: "2", s: "smart", domain: d })}
        />
      <details className="custom-quest">
        <summary>🎯 カスタムクエスト（分野・単元をしぼる）</summary>
        <div className="form-grid">
          <label>
            分野
            <select value={domain} onChange={(e) => { setDomain(e.target.value); setUnit(""); }}>
              <option value="">すべて</option>
              {domainList.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label>
            単元
            <select value={unit} onChange={(e) => setUnit(e.target.value)}>
              <option value="">すべて</option>
              {units.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </label>
          <label>
            討伐数
            <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
              {[1, 2, 3].map((n) => <option key={n} value={n}>{n}体（ボスは1体で終了）</option>)}
            </select>
          </label>
          <fieldset>
            <legend>出題順</legend>
            {(Object.keys(STRATEGY_LABEL) as Strategy[]).map((s) => (
              <label key={s} className="radio">
                <input type="radio" name="strategy" checked={strategy === s} onChange={() => setStrategy(s)} />
                {STRATEGY_LABEL[s]}
              </label>
            ))}
          </fieldset>
        </div>
        <p className="muted">対象 {pool.length}問（うち要復習 {toReview}問）</p>
        <button type="button" className="big-button" disabled={available === 0} onClick={startCustom}>
          {available === 0 ? (strategy === "review" ? "復習する問題はありません" : "対象の問題がありません") : `出発！（${size}体撃破${strategy === "review" ? "・復習がなくなったら終了" : ""}）`}
        </button>
      </details>
      </section>
    </main>
  );
}

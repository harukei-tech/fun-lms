import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { kidTitle, levelInfo } from "../../engine/growth";
import { updateMastery } from "../../storage/growth";
import { useSound } from "../../app/SoundContext";
import { confettiBig } from "../fx/celebrate";
import { LevelUpOverlay } from "../fx/LevelUpOverlay";
import { XpTally } from "../fx/XpTally";
import { Hero, HERO_NAME } from "./Hero";
import { kidDomains, kidLevels, kidPool, kidSubjectName } from "./kidData";
import type { SubjectLevel } from "../../engine/level";
import { loadHistory } from "../../storage/progress";
import { BattleSummary } from "../adventure/AdventureParts";
import type { BattleLog } from "../adventure/useBattle";

interface Props {
  total: number;
  firstTry: number;
  xpBefore: number;
  gained: number;
  maxCombo: number;
  /** セッション開始時点の学習ステップ（教科ごと） */
  levelsBefore: Record<string, SubjectLevel>;
  battleLog: BattleLog;
  onAgain: () => void;
}

export function KidResult({ total, firstTry, xpBefore, gained, maxCombo, levelsBefore, battleLog, onAgain }: Props) {
  const { play } = useSound();
  const before = levelInfo(xpBefore);
  const after = levelInfo(xpBefore + gained);
  const leveledUp = after.level > before.level;
  const newTitle = kidTitle(after.level) !== kidTitle(before.level) ? kidTitle(after.level) : null;
  const [overlay, setOverlay] = useState(false);

  // 学年・ステップが上がった教科（下がったときは知らせない。責めないため）
  const stepUps = useMemo(() => {
    const after = kidLevels(loadHistory("kid"));
    return Object.entries(after)
      .filter(([s, lv]) => lv.index > (levelsBefore[s]?.index ?? 0))
      .map(([s, lv]) => ({ subject: s, lv, gradeUp: lv.grade > (levelsBefore[s]?.grade ?? 1) }));
  }, [levelsBefore]);

  // 熟練度（最高値）を更新しておく
  useMemo(() => updateMastery("kid", kidPool(), kidDomains()), []);

  useEffect(() => {
    confettiBig();
    play("fanfare");
    // 最初の1回だけ鳴らす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 経験値の集計が終わってから、レベルアップの演出を出す
  const onTallied = useCallback(() => {
    if (!leveledUp) return;
    play("levelUp");
    confettiBig();
    setOverlay(true);
  }, [leveledUp, play]);

  return (
    <main className="screen result-screen">
      <Hero pose="victory" size={150} />
      <h1 className="result-title">ぜんぶ できたね！</h1>
      <p className="result-stars" aria-label={`${total}もんちゅう ${firstTry}もん 1かいで せいかい`}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i < firstTry ? "star on" : "star"}>★</span>
        ))}
      </p>
      <BattleSummary mode="kid" log={battleLog} />
      <XpTally mode="kid" xpBefore={xpBefore} gained={gained} onFinish={onTallied} />
      {stepUps.map((u) => (
        <p key={u.subject} className="step-up" role="status">
          <span className="step-up-badge" aria-hidden="true">🚀</span>
          <span>
            <strong>
              {u.gradeUp
                ? `${kidSubjectName(u.subject)}は ${u.lv.grade}ねんせいの もんだいに しんきゅう！`
                : `${kidSubjectName(u.subject)} ステップ ${u.lv.step} に アップ！`}
            </strong>
            <br />
            つぎからは もっと むずかしい もんだいに ちょうせんだ！
          </span>
        </p>
      ))}
      <p className="bubble">
        {total}もん ちゅう {firstTry}もん、1かいめで せいかい！
        {maxCombo >= 2 && <><br />さいこう {maxCombo}れんぞく！</>}
        <br />
        {HERO_NAME}も びっくりの パワーだ！
      </p>
      <div className="big-buttons">
        <button type="button" className="big-button" onClick={onAgain}>⚔️ つづけて たたかう！</button>
        <Link to="/kid/growth" className="big-button secondary">せいちょう きろく</Link>
        <Link to="/kid" className="big-button secondary">おわる</Link>
      </div>

      {overlay && <LevelUpOverlay mode="kid" from={before.level} to={after.level} newTitle={newTitle} onClose={() => setOverlay(false)} />}
    </main>
  );
}

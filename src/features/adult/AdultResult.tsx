import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { adultTitle, levelInfo, XP_RULE } from "../../engine/growth";
import { updateMastery } from "../../storage/growth";
import { useSound } from "../../app/SoundContext";
import { confettiBig } from "../fx/celebrate";
import { LevelUpOverlay } from "../fx/LevelUpOverlay";
import { XpTally } from "../fx/XpTally";
import { Hero } from "../kid/Hero";
import { useAdultData } from "./useAdultData";

export interface Answer {
  qid: string;
  correct: boolean;
  /** FEVER 中に答えたか（正解なら経験値 XP_RULE.feverMultiplier 倍） */
  fever?: boolean;
}

interface Props {
  answers: Answer[];
  xpBefore: number;
  maxCombo: number;
  onAgain: () => void;
}

function headline(rate: number): string {
  if (rate === 1) return "パーフェクト！";
  if (rate >= 0.8) return "すばらしい！";
  if (rate >= 0.6) return "クエストクリア！";
  return "おつかれさま！";
}

export function AdultResult({ answers, xpBefore, maxCombo, onAgain }: Props) {
  const { qmap, questions, domainList } = useAdultData();
  const { play } = useSound();
  const correct = answers.filter((a) => a.correct).length;
  const rate = correct / answers.length;
  const base = correct * XP_RULE.firstTry;
  const bonus = answers.filter((a) => a.correct && a.fever).length * XP_RULE.firstTry * (XP_RULE.feverMultiplier - 1);
  const gained = base + bonus;
  const before = levelInfo(xpBefore);
  const after = levelInfo(xpBefore + gained);
  const leveledUp = after.level > before.level;
  const newTitle = adultTitle(after.level) !== adultTitle(before.level) ? adultTitle(after.level) : null;
  const [overlay, setOverlay] = useState(false);
  const wrongIds = answers.filter((a) => !a.correct).map((a) => a.qid);

  useMemo(() => updateMastery("adult", questions, domainList), [questions, domainList]);

  useEffect(() => {
    confettiBig();
    play("fanfare");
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
      <Hero pose="victory" size={140} />
      <h1 className="result-title">{headline(rate)}</h1>
      <p className="result-score">
        <strong>{correct}</strong> / {answers.length} 問正解（{Math.round(rate * 100)}%）
      </p>
      <p className="result-stars" aria-hidden="true">
        {answers.map((a, i) => (
          <span key={i} className={a.correct ? "star on" : "star"}>★</span>
        ))}
      </p>
      {maxCombo >= 2 && <p className="result-title-line">最大 {maxCombo} COMBO</p>}
      <XpTally mode="adult" xpBefore={xpBefore} base={base} bonus={bonus} onFinish={onTallied} />

      <section className="result-review">
        <h2>ふりかえり</h2>
        <ul className="result-list">
          {answers.map((a, i) => {
            const q = qmap.get(a.qid);
            return (
              <li key={`${a.qid}-${i}`} className={a.correct ? "good" : "bad"}>
                <span className="mark">{a.correct ? "○" : "×"}</span>
                <span className="result-q">{q?.question}</span>
                <span className="muted">{q?.unit}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="big-buttons">
        {wrongIds.length > 0 && (
          <Link className="big-button" to={`/adult/play?${new URLSearchParams({ ids: wrongIds.join(",") })}`}>
            間違えた {wrongIds.length}問にリベンジ！
          </Link>
        )}
        <button type="button" className={wrongIds.length ? "big-button secondary" : "big-button"} onClick={onAgain}>
          もう一度クエスト
        </button>
        <Link to="/adult/stats" className="big-button secondary">成績・熟練度</Link>
        <Link to="/adult" className="big-button secondary">ホームへ</Link>
      </div>

      {overlay && <LevelUpOverlay mode="adult" from={before.level} to={after.level} newTitle={newTitle} onClose={() => setOverlay(false)} />}
    </main>
  );
}

import { useEffect, useRef, useState } from "react";
import { levelInfo, titleFor } from "../../engine/growth";
import { useSound } from "../../app/SoundContext";
import type { Mode } from "../../schema/question";

interface Props {
  mode: Mode;
  xpBefore: number;
  /** FEVER を除いた経験値 */
  base: number;
  /** FEVER で増えた経験値 */
  bonus: number;
  /** 集計が終わったら呼ぶ（レベルアップ演出はこのあと） */
  onFinish: () => void;
}

const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * 結果画面の経験値集計。内訳 → 合計のカウントアップ → 経験値バーが伸びる（レベルをまたぐと一周して Lv が上がる）。
 * 問題中は経験値を見せず、ここでまとめて見せる。
 */
export function XpTally({ mode, xpBefore, base, bonus, onFinish }: Props) {
  const kid = mode === "kid";
  const total = base + bonus;
  const { play } = useSound();
  const [step, setStep] = useState(0); // 0: 何もなし 1: 内訳1 2: 内訳2 3: カウント中 4: 完了
  const [shown, setShown] = useState(0);
  const finished = useRef(false);

  useEffect(() => {
    if (reduced()) {
      setStep(4);
      setShown(total);
      return;
    }
    const timers = [setTimeout(() => setStep(1), 300), setTimeout(() => setStep(2), 800), setTimeout(() => setStep(3), 1300)];
    return () => timers.forEach(clearTimeout);
  }, [total]);

  // 合計のカウントアップ（経験値バーもいっしょに伸びる）
  useEffect(() => {
    if (step !== 3) return;
    const ms = Math.min(2600, 900 + total * 12);
    const t0 = performance.now();
    let raf = 0;
    let lastTick = 0;
    const frame = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 2);
      setShown(Math.round(total * eased));
      if (t - lastTick > 70) {
        play("tick");
        lastTick = t;
      }
      if (p < 1) raf = requestAnimationFrame(frame);
      else setStep(4);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [step, total, play]);

  useEffect(() => {
    if (step === 4 && !finished.current) {
      finished.current = true;
      onFinish();
    }
  }, [step, onFinish]);

  const startLv = levelInfo(xpBefore).level;
  const lv = levelInfo(xpBefore + shown);
  const pct = Math.round((lv.into / lv.span) * 100);
  const ups = lv.level - startLv;

  return (
    <section className={`xp-tally${step === 4 ? " is-done" : ""}`} aria-label={kid ? "けいけんち" : "経験値"}>
      <ul className="tally-lines">
        <li className={step >= 1 ? "show" : ""}>
          <span>{kid ? "⭐ せいかい ボーナス" : "⭐ 正解ボーナス"}</span>
          <strong>+{base}</strong>
        </li>
        <li className={`tally-fever${step >= 2 ? " show" : ""}${bonus ? "" : " is-zero"}`}>
          <span>{kid ? "🔥 フィーバー ボーナス" : "🔥 FEVER ボーナス"}</span>
          <strong>+{bonus}</strong>
        </li>
      </ul>
      <p className={`tally-total${step >= 3 ? " show" : ""}`} aria-live="polite">
        <span>{kid ? "けいけんち" : "獲得経験値"}</span>
        <strong>+{shown}</strong>
        <small>XP</small>
      </p>
      <div className="tally-bar">
        <div className="tally-bar-head">
          <span key={lv.level} className={`tally-level${ups > 0 ? " is-up" : ""}`}>Lv {lv.level}</span>
          {ups > 0 && <span key={`u${ups}`} className="tally-up">LEVEL UP!{ups > 1 ? ` ×${ups}` : ""}</span>}
          <span className="tally-num">
            {lv.into} / {lv.span}
          </span>
        </div>
        <div className="tally-track">
          <span style={{ width: `${pct}%` }} />
        </div>
        <p className="tally-title">
          {kid ? "しょうごう：" : "称号："}
          {titleFor(mode, lv.level)}
        </p>
      </div>
    </section>
  );
}

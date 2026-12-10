import { useEffect, useState, type ReactNode } from "react";
import { FEVER_ATTACK } from "../../engine/battle";
import { ComboBadge } from "../fx/Combo";
import { FEVER_AT, isFever } from "../../engine/growth";
import type { Mode } from "../../schema/question";
import { Hero } from "../kid/Hero";

/** 問題が変わったとき・結果に移ったときにページの先頭へ戻す（スマホで下までスクロールしたままにならないように） */
export function useScrollTopOn(key: string): void {
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [key]);
}

/** 出てきたときに画面内までスクロールする ref（スマホで「つぎへ」が画面の外に隠れないように） */
export function scrollIntoViewRef(el: HTMLElement | null): void {
  if (!el) return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
}

/** 1問ごとの結果：1回目で正解 / やり直して正解（kid）/ 不正解（adult） */
export type StepResult = "good" | "retry" | "miss";

/**
 * すごろく風の進み具合。ソラが1問ずつ進み、ゴールをめざす。
 * 終わった問題は ★（1回目で正解）・○（やり直して正解）・✕（不正解）になる。
 */
export function JourneyTrack({ mode, total, index, results }: { mode: Mode; total: number; index: number; results: (StepResult | undefined)[] }) {
  const kid = mode === "kid";
  const label = kid ? `${index + 1}もんめ / ${total}もん` : `${index + 1}問目 / ${total}問`;
  return (
    <div className="journey" role="img" aria-label={label}>
      <ol className={`journey-steps${total > 10 ? " is-many" : ""}`} style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr)) auto` }}>
        {Array.from({ length: total }, (_, i) => {
          const r = results[i];
          const now = i === index;
          return (
            <li key={i} className={`step${r ? ` step-${r}` : ""}${now ? " step-now" : ""}`}>
              {now && (
                <span className="journey-hero" aria-hidden="true">
                  <Hero pose="idle" size={30} />
                </span>
              )}
              <span className="step-mark">{r === "good" ? "★" : r === "retry" ? "○" : r === "miss" ? "✕" : total > 10 ? "" : i + 1}</span>
            </li>
          );
        })}
        <li className="step-goal" aria-hidden="true">{kid ? "🏆" : "🏁"}</li>
      </ol>
    </div>
  );
}

/**
 * FEVER ゲージ。1回目での正解が FEVER_AT 回続くと満タンになり FEVER（こうげき力 FEVER_ATTACK 倍）。
 * 経験値やレベルは問題中には出さず、結果画面でまとめて見せる。
 */
export function FeverGauge({ mode, combo }: { mode: Mode; combo: number }) {
  const kid = mode === "kid";
  const fever = isFever(combo);
  const rest = FEVER_AT - combo;
  return (
    <div className={`fever-gauge${fever ? " is-fever" : ""}`} aria-live="polite">
      <span className="fg-label">{fever ? "FEVER!!" : "FEVER"}</span>
      <span className="fg-cells" aria-hidden="true">
        {Array.from({ length: FEVER_AT }, (_, i) => (
          <span key={i} className={i < combo ? "on" : ""} />
        ))}
      </span>
      <span className="fg-text">
        {fever
          ? kid
            ? `🔥 こうげき力 ${FEVER_ATTACK}ばい！（${combo}れんぞく）`
            : `🔥 攻撃力 ×${FEVER_ATTACK}（${combo} COMBO）`
          : kid
            ? `あと ${rest}もん れんぞく せいかいで フィーバー！`
            : `あと ${rest}連続正解で FEVER（攻撃力×${FEVER_ATTACK}）`}
      </span>
    </div>
  );
}

/** FEVER 突入の全画面演出（少しだけ出て消える。タップでも消せる） */
export function FeverIntro({ mode, onDone }: { mode: Mode; onDone: () => void }) {
  const kid = mode === "kid";
  useEffect(() => {
    const t = setTimeout(onDone, 2000);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="fever-intro" role="alert" onClick={onDone}>
      <div className="fever-rays" aria-hidden="true" />
      <div className="fever-intro-body">
        <Hero pose="victory" size={130} />
        <p className="fever-title">{kid ? "フィーバー タイム！！" : "FEVER TIME!!"}</p>
        <p className="fever-sub">
          {kid ? `つぎの もんだいから こうげき力 ${FEVER_ATTACK}ばい！` : `次の問題から 攻撃力 ×${FEVER_ATTACK}！`}
        </p>
        <p className="fever-note">{kid ? "まちがえるまで つづくよ！" : "ミスするまで継続！"}</p>
      </div>
    </div>
  );
}

/** FEVER 中の背景：虹色に流れる光とキラキラ */
const SPARKS = Array.from({ length: 26 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i * 0.37) % 3,
  dur: 2.6 + ((i * 7) % 5) * 0.4,
  size: 1 + ((i * 5) % 4) * 0.4,
}));
export function FeverAura() {
  return (
    <div className="fever-aura" aria-hidden="true">
      {SPARKS.map((p, i) => (
        <span
          key={i}
          className="spark"
          style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, fontSize: `${p.size}rem` }}
        >
          {i % 3 === 0 ? "★" : "✦"}
        </span>
      ))}
    </div>
  );
}

/** 問題の上の見出し：「だい 3もん」＋分野＋むずかしさ（★と学年）。最後の問題は「ラスト！」 */
export function QuestionBanner({ mode, index, total, domain, icon, difficulty, grade, extra }: {
  mode: Mode; index: number; total: number; domain: string; icon: string;
  /** 学年の中でのむずかしさ 1〜3 */
  difficulty: number;
  grade?: number;
  extra?: ReactNode;
}) {
  const kid = mode === "kid";
  const last = index === total - 1;
  const stars = "★".repeat(difficulty) + "☆".repeat(Math.max(0, 3 - difficulty));
  const level = kid ? ["", "やさしい", "ふつう", "むずかしい"][difficulty] : ["", "基本", "標準", "応用"][difficulty];
  return (
    <div className="qbanner">
      <span className="qbanner-no">{kid ? `だい ${index + 1}もん` : `Q${index + 1}`}</span>
      <span className="qbanner-domain">
        <span aria-hidden="true">{icon}</span> {domain}
      </span>
      {extra}
      <span className={`qbanner-level qbanner-level-${difficulty}`} aria-label={kid ? `${grade ? `${grade}ねん ` : ""}むずかしさ ${level}` : `難易度 ${difficulty}（${level}）`}>
        {kid && grade && <span className="qbanner-grade">{grade}ねん</span>}
        <span className="qbanner-stars" aria-hidden="true">{stars}</span>
        <span className="qbanner-level-text">{level}</span>
      </span>
      {last && total > 1 && <span className="qbanner-last">{kid ? "ラスト 1もん！" : "FINAL!"}</span>}
    </div>
  );
}

/** スタンプに渡す内容。id を変えるたびに出し直す */
export interface StampInfo {
  id: number;
  result: "good" | "miss";
  /** FEVER 中の正解なら「ATK ×倍率」を出す */
  fever: boolean;
  /** 正解のときの ほめことば（なければ「せいかい！」） */
  text?: string;
  /** 正解したあとの れんぞく正解数（2から出す） */
  combo?: number;
}

/**
 * 正解・不正解の大きなスタンプ（少しだけ出て消える）。key={id} で出し直す。
 * kid の不正解には使わない（責めない）。
 */
export function Stamp({ mode, info }: { mode: Mode; info: StampInfo }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setVisible(false), 1100);
    return () => clearTimeout(t);
  }, []);
  if (!visible) return null;
  const kid = mode === "kid";
  const good = info.result === "good";
  return (
    <div className={`stamp stamp-${info.result}`} aria-hidden="true">
      <span className="stamp-mark">{good ? "" : "✕"}</span>
      <span className="stamp-text">{good ? (info.text ?? (kid ? "せいかい！" : "CORRECT!")) : "MISS"}</span>
      {good && info.combo !== undefined && <ComboBadge count={info.combo} mode={mode} />}
      {info.fever && good && <span className="stamp-xp">ATK ×{FEVER_ATTACK}!</span>}
    </div>
  );
}

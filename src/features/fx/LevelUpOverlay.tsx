import { Hero } from "../kid/Hero";

interface Props {
  mode: "kid" | "adult";
  from: number;
  to: number;
  newTitle: string | null;
  onClose: () => void;
}

/** レベルアップの全画面演出（kid・adult 共通。文言だけ変える） */
export function LevelUpOverlay({ mode, from, to, newTitle, onClose }: Props) {
  const kid = mode === "kid";
  return (
    <div className="levelup-overlay" role="dialog" aria-modal="true" aria-label="レベルアップ" onClick={onClose}>
      <div className="levelup-card" onClick={(e) => e.stopPropagation()}>
        <div className="levelup-rays" aria-hidden="true" />
        <p className="levelup-head">{kid ? "レベルアップ！" : "LEVEL UP!"}</p>
        <Hero pose="victory" size={170} />
        <p className="levelup-level">
          Lv {from} <span aria-hidden="true">→</span> <strong>Lv {to}</strong>
        </p>
        {newTitle && (
          <p className="levelup-title">
            {kid ? "あたらしい しょうごう！" : "新しい称号を獲得！"}
            <br />
            <strong>「{newTitle}」</strong>
          </p>
        )}
        <button type="button" className="big-button" onClick={onClose} autoFocus>
          {kid ? "やったー！" : "よっしゃ！"}
        </button>
      </div>
    </div>
  );
}

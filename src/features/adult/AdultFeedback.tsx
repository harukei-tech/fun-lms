import type { ReactNode } from "react";
import { ADULT_LABELS } from "../../components/QuestionCard";
import type { SessionItem } from "../../engine/session";
import { Hero } from "../kid/Hero";

interface Props {
  item: SessionItem;
  correct: boolean;
  message: string;
  /** コンボ表示など、ふきだしの横に出すもの */
  extra?: ReactNode;
  /** 次へボタンなど */
  action?: ReactNode;
}

/** adult の回答後の表示：ソラのリアクション＋ふきだし＋解説（解説は必ず出す） */
export function AdultFeedback({ item, correct, message, extra, action }: Props) {
  const q = item.question;
  return (
    <div className="adult-feedback" aria-live="polite">
      <div className="adult-reaction">
        <Hero pose={correct ? "cheer" : "encourage"} size={88} />
        <p className={`bubble ${correct ? "bubble-good" : "bubble-oshii"}`}>
          {message}
          {!correct && <span className="bubble-sub">正解は「{ADULT_LABELS[item.choices.indexOf(q.answer)]}」</span>}
          {extra}
        </p>
      </div>
      {q.explanation && (
        <div className="explanation">
          <h3>📘 解説</h3>
          <p>{q.explanation}</p>
        </div>
      )}
      {action}
    </div>
  );
}

export const ADULT_PRAISE = ["正解！", "お見事！", "完璧！", "さすが！", "その調子！", "ナイス！"];
export const ADULT_OSHII = ["おしい！", "ドンマイ！", "次は取れる！", "ここで覚えよう！"];
export const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];

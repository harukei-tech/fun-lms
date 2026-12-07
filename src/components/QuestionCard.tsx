import type { ReactNode } from "react";
import { Figure } from "../figures/Figure";
import type { SessionItem } from "../engine/session";

/** adult の選択肢の記号（試験と同じ） */
export const ADULT_LABELS = ["ア", "イ", "ウ", "エ"] as const;

export interface QuestionCardProps {
  item: SessionItem;
  /** 押して間違えた選択肢 */
  wrong?: ReadonlySet<string>;
  /** 回答済みなら正解の選択肢を強調し、全部押せなくする */
  solved?: boolean;
  onChoose?: (choice: string) => void;
  /** 問題番号の表示など（例：「3 / 5」） */
  header?: ReactNode;
  /** 選択肢の下に出すもの（ヒント・解説・つぎへボタンなど） */
  footer?: ReactNode;
  /** 演出用の追加クラス（例：コンボ中の is-fever） */
  className?: string;
}

/** 出題画面の本体。親ページのプレビューでも同じものを使う（見た目をそろえるため） */
export function QuestionCard({ item, wrong, solved = false, onChoose, header, footer, className }: QuestionCardProps) {
  const q = item.question;
  const adult = q.mode === "adult";
  return (
    <article className={`qcard qcard-${q.mode}${className ? ` ${className}` : ""}`} data-subject={q.subject} data-domain={q.domain}>
      {header && <div className="qcard-header">{header}</div>}
      <h2 className="qcard-question">{q.question}</h2>
      {q.figure && <Figure fig={q.figure} />}
      {/* 答えがみじかい（数など）ときは、スマホで2列にならべる（長いことばは折れて読みにくいので1列のまま） */}
      <div className={`choices${item.choices.every((c) => [...c].length <= 5) ? " is-short" : ""}`} data-count={item.choices.length}>
        {item.choices.map((c, i) => {
          const isWrong = wrong?.has(c) ?? false;
          const isAnswer = solved && c === q.answer;
          return (
            <button
              key={c}
              type="button"
              style={{ animationDelay: `${0.05 + i * 0.06}s` }}
              className={`choice choice-${i}${isWrong ? " is-wrong" : ""}${isAnswer ? " is-correct" : ""}`}
              disabled={solved || isWrong || !onChoose}
              onClick={() => onChoose?.(c)}
            >
              {adult && <span className="choice-label">{ADULT_LABELS[i]}</span>}
              <span className="choice-text">{c}</span>
            </button>
          );
        })}
      </div>
      {footer && <div className="qcard-footer">{footer}</div>}
    </article>
  );
}

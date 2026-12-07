import { useMemo, useState } from "react";
import { QuestionCard } from "../../components/QuestionCard";
import { AdultFeedback } from "../adult/AdultFeedback";
import { isCorrect, toSessionItem } from "../../engine/session";
import type { Question } from "../../schema/question";
import { Hero } from "../kid/Hero";

/** 実際の出題画面と同じ部品・同じ見た目で、試しに解けるプレビュー（履歴には記録しない） */
export function PreviewPlayer({ question }: { question: Question }) {
  const [round, setRound] = useState(0);
  const item = useMemo(() => toSessionItem(question), [question, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [wrong, setWrong] = useState<Set<string>>(new Set());
  const [solved, setSolved] = useState(false);
  const kid = question.mode === "kid";

  const reset = () => {
    setRound((r) => r + 1);
    setWrong(new Set());
    setSolved(false);
  };

  const choose = (c: string) => {
    if (isCorrect(question, c)) setSolved(true);
    else if (kid) setWrong((w) => new Set(w).add(c));
    else {
      setWrong(new Set([c]));
      setSolved(true);
    }
  };

  const footer = kid ? (
    <div className="kid-feedback">
      <Hero pose={solved ? "cheer" : wrong.size ? "encourage" : "idle"} size={80} />
      <div className="kid-feedback-body">
        {solved && <p className="bubble bubble-good">せいかい！</p>}
        {!solved && wrong.size > 0 && <p className="bubble bubble-oshii">おしい！</p>}
        {!solved && wrong.size > 0 && question.hint && <p className="hint">💡 {question.hint}</p>}
      </div>
    </div>
  ) : (
    solved && <AdultFeedback item={item} correct={wrong.size === 0} message={wrong.size === 0 ? "正解！" : "おしい！"} />
  );

  return (
    <div className="preview-frame mode-root" data-mode={question.mode}>
      <div className="preview-bar">
        <span>プレビュー（{kid ? "kid" : "adult"} の出題画面）</span>
        <button type="button" className="secondary-button" onClick={reset}>選択肢を並べかえて最初から</button>
      </div>
      <QuestionCard key={round} item={item} wrong={wrong} solved={solved} onChoose={choose} footer={footer} />
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { QuestionCard } from "../../components/QuestionCard";
import { buildSession, isCorrect, type Strategy } from "../../engine/session";
import { totalXp } from "../../engine/growth";
import { appendHistory, loadHistory } from "../../storage/progress";
import { useSound } from "../../app/SoundContext";
import { confettiBig, confettiBurst } from "../fx/celebrate";
import { ComboBadge, isComboMilestone } from "../fx/Combo";
import { SoundToggle } from "../fx/SoundToggle";
import { AdultFeedback, ADULT_OSHII, ADULT_PRAISE, pick } from "./AdultFeedback";
import { AdultResult, type Answer } from "./AdultResult";
import { useAdultData } from "./useAdultData";
import { FEVER_AT, isFever } from "../../engine/growth";
import { domainIcon } from "../home/domainIcons";
import { FeverAura, FeverGauge, FeverIntro, JourneyTrack, QuestionBanner, Stamp, useScrollTopOn, type StampInfo } from "../play/PlayParts";

const STRATEGIES: Strategy[] = ["smart", "review", "random"];

/** 出題条件（URL）か「もう一度」で、状態ごと作り直す */
export function AdultPlay() {
  const [params] = useSearchParams();
  const [round, setRound] = useState(0);
  return <AdultSession key={`${params.toString()}#${round}`} params={params} onAgain={() => setRound((r) => r + 1)} />;
}

function AdultSession({ params, onAgain }: { params: URLSearchParams; onAgain: () => void }) {
  const { questions } = useAdultData();
  const { play } = useSound();
  const n = Math.max(1, Math.min(50, Number(params.get("n")) || 10));
  const s = params.get("s");
  const strategy: Strategy = STRATEGIES.includes(s as Strategy) ? (s as Strategy) : "smart";
  const domain = params.get("domain");
  const unit = params.get("unit");
  const ids = params.get("ids")?.split(",").filter(Boolean);

  const items = useMemo(() => {
    const pool = questions.filter(
      (q) => (!domain || q.domain === domain) && (!unit || q.unit === unit) && (!ids || ids.includes(q.id)),
    );
    return buildSession(pool, ids ? ids.length : n, { history: loadHistory("adult"), strategy: ids ? "random" : strategy });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- 条件が変わったらコンポーネントごと作り直す
  const xpBefore = useMemo(() => totalXp(loadHistory("adult")), []);

  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [message, setMessage] = useState("");
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [done, setDone] = useState(false);
  const [stamp, setStamp] = useState<StampInfo | null>(null);
  const [feverIntro, setFeverIntro] = useState(false);
  const closeIntro = useCallback(() => setFeverIntro(false), []);
  useScrollTopOn(`${index}-${done}`);

  const item = items[index];

  const choose = useCallback(
    (c: string) => {
      if (!item || selected !== null) return;
      const correct = isCorrect(item.question, c);
      setSelected(c);
      const fever = correct && isFever(combo);
      setAnswers((a) => [...a, { qid: item.question.id, correct, fever }]);
      appendHistory("adult", { qid: item.question.id, firstTry: correct, attempts: 1, at: Date.now(), ...(fever ? { fever } : {}) });
      setStamp({ id: Date.now(), result: correct ? "good" : "miss", fever });
      if (correct) {
        const nc = combo + 1;
        setCombo(nc);
        setMaxCombo((m) => Math.max(m, nc));
        setMessage(pick(ADULT_PRAISE));
        if (isComboMilestone(nc)) confettiBig();
        else confettiBurst();
        play("correct");
        if (nc === FEVER_AT) {
          setFeverIntro(true);
          play("fever");
        } else if (nc >= 2) play("combo", nc);
      } else {
        setCombo(0);
        setMessage(pick(ADULT_OSHII));
        play("oops");
      }
    },
    [item, selected, combo, play],
  );

  const next = useCallback(() => {
    if (selected === null) return;
    if (index === items.length - 1) setDone(true);
    else {
      play("tap");
      setIndex((i) => i + 1);
      setSelected(null);
    }
  }, [index, items.length, selected, play]);

  // キーボード：1〜4 で回答、Enter・→ で次へ
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || !item) return;
      const i = Number(e.key) - 1;
      if (selected === null && i >= 0 && i < item.choices.length) choose(item.choices[i]);
      else if (selected !== null && (e.key === "Enter" || e.key === "ArrowRight")) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, next, item, selected, done]);

  if (items.length === 0) {
    return (
      <main className="screen">
        <div className="topbar"><Link to="/adult" className="back-link">← 戻る</Link></div>
        <p className="notice">条件に合う問題がありません。</p>
      </main>
    );
  }

  if (done) return <AdultResult answers={answers} xpBefore={xpBefore} maxCombo={maxCombo} onAgain={onAgain} />;

  const q = item.question;
  const answered = selected !== null;
  const correct = answered && isCorrect(q, selected);
  const last = index === items.length - 1;

  return (
    <main className={`screen adult-play play-screen${isFever(combo) ? " is-fever" : ""}`}>
      {isFever(combo) && <FeverAura />}
      {feverIntro && <FeverIntro mode="adult" onDone={closeIntro} />}
      <div className="topbar">
        <Link to="/adult" className="back-link">← 中断</Link>
        <SoundToggle mode="adult" />
      </div>
      <JourneyTrack mode="adult" total={items.length} index={index} results={items.map((_, i) => (answers[i] ? (answers[i].correct ? "good" : "miss") : undefined))} />
      <FeverGauge mode="adult" combo={combo} />
      {stamp && <Stamp key={stamp.id} mode="adult" info={stamp} />}
      <QuestionCard
        key={index}
        item={item}
        wrong={answered && !correct ? new Set([selected]) : undefined}
        solved={answered}
        onChoose={choose}
        className={isFever(combo) ? "is-fever" : undefined}
        header={
          <QuestionBanner
            mode="adult"
            index={index}
            total={items.length}
            domain={q.domain}
            icon={domainIcon(q.domain)}
            difficulty={q.difficulty}
            extra={<span className="chip">{q.unit}</span>}
          />
        }
        footer={
          answered && (
            <AdultFeedback
              item={item}
              correct={correct}
              message={message}
              extra={correct && <ComboBadge count={combo} mode="adult" />}
              action={
                <button type="button" className="big-button next-button" onClick={next} autoFocus>
                  {last ? "結果を見る！" : "次の問題 →"}
                </button>
              }
            />
          )
        }
      />
      {!answered && <p className="keyhint">⌨ 1〜{item.choices.length} キーで回答 ／ Enter で次へ</p>}
    </main>
  );
}

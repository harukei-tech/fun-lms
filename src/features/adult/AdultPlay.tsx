import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { QuestionCard } from "../../components/QuestionCard";
import { buildSession, isCorrect, type Strategy } from "../../engine/session";
import { totalXp } from "../../engine/growth";
import { appendHistory, loadHistory } from "../../storage/progress";
import { useSound } from "../../app/SoundContext";
import { confettiBig, confettiBurst } from "../fx/celebrate";
import { isComboMilestone } from "../fx/Combo";
import { SoundToggle } from "../fx/SoundToggle";
import { AdultFeedback, ADULT_OSHII, ADULT_PRAISE, pick } from "./AdultFeedback";
import { AdultResult, type Answer } from "./AdultResult";
import { useBattle } from "../adventure/useBattle";
import { BattleStage } from "../adventure/BattleStage";
import { useAdultData } from "./useAdultData";
import { FEVER_AT, isFever } from "../../engine/growth";
import { domainIcon } from "../home/domainIcons";
import { FeverAura, FeverGauge, FeverIntro, QuestionBanner, Stamp, useScrollTopOn, type StampInfo } from "../play/PlayParts";

const STRATEGIES: Strategy[] = ["smart", "review", "random"];
const BATCH = 5;

/** 出題条件（URL）か「もう一度」で、状態ごと作り直す */
export function AdultPlay() {
  const [params] = useSearchParams();
  const [round, setRound] = useState(0);
  return <AdultSession key={`${params.toString()}#${round}`} params={params} onAgain={() => setRound((r) => r + 1)} />;
}

function AdultSession({ params, onAgain }: { params: URLSearchParams; onAgain: () => void }) {
  const { questions } = useAdultData();
  const { play } = useSound();
  // 1回の出撃で倒す数（1〜3）。問題の数では終わらない
  const target = Math.max(1, Math.min(3, Number(params.get("t")) || 2));
  const s = params.get("s");
  const strategy: Strategy = STRATEGIES.includes(s as Strategy) ? (s as Strategy) : "smart";
  const domain = params.get("domain");
  const unit = params.get("unit");
  const ids = params.get("ids")?.split(",").filter(Boolean);

  // 問題は BATCH 問ずつ組み、足りなくなったら足す。
  // ids=（お試し）と 復習モードは、問題がなくなったらそこで終わり（復習完了）
  const pool = useMemo(
    () => questions.filter((q) => (!domain || q.domain === domain) && (!unit || q.unit === unit) && (!ids || ids.includes(q.id))),
    [], // eslint-disable-line react-hooks/exhaustive-deps -- 条件が変わったらコンポーネントごと作り直す
  );
  const finite = !!ids || strategy === "review";
  const plan = useCallback(
    (exclude: readonly string[]) =>
      buildSession(
        pool.filter((q) => !exclude.includes(q.id)),
        ids ? ids.length : BATCH,
        { history: loadHistory("adult"), strategy: ids ? "random" : strategy },
      ),
    [pool, ids, strategy],
  );
  const [items, setItems] = useState(() => plan([]));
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
  // バトル：正解でモンスターに攻撃、不正解で敵の攻撃（演出のみ）
  const battle = useBattle("adult", target);
  const [runOver, setRunOver] = useState(false);
  useScrollTopOn(`${index}-${done}`);

  const item = items[index];

  const choose = useCallback(
    (c: string) => {
      if (!item || selected !== null) return;
      const correct = isCorrect(item.question, c);
      setSelected(c);
      const fever = correct && isFever(combo);
      setAnswers((a) => [...a, { qid: item.question.id, correct, fever }]);
      appendHistory("adult", { qid: item.question.id, firstTry: correct, attempts: 1, at: Date.now() });
      setStamp(
        correct
          ? { id: Date.now(), result: "good", fever, text: pick(ADULT_PRAISE), combo: combo + 1 }
          : { id: Date.now(), result: "miss", fever },
      );
      if (correct) {
        const { achieved } = battle.attack(item.question, { firstTry: true, comboBefore: combo, fever });
        if (achieved) setRunOver(true);
      } else battle.enemyAttack();
      if (correct) {
        const nc = combo + 1;
        setCombo(nc);
        setMaxCombo((m) => Math.max(m, nc));
        setMessage("");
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
    [item, selected, combo, play, battle],
  );

  const next = useCallback(() => {
    if (selected === null) return;
    const outOfQuestions = finite && index === items.length - 1;
    if (runOver || outOfQuestions) {
      setDone(true);
      return;
    }
    // 足りなくなったら足す（出した問題は除く。なくなったら出しなおす）
    if (index === items.length - 1) {
      const asked = items.map((it) => it.question.id);
      let more = plan(asked);
      if (more.length === 0) more = plan(asked.slice(-3));
      setItems([...items, ...more]);
    }
    play("tap");
    setIndex((i) => i + 1);
    setSelected(null);
  }, [index, items, selected, play, runOver, finite, plan]);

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

  if (done) return <AdultResult answers={answers} xpBefore={xpBefore} maxCombo={maxCombo} battleLog={battle.log} onAgain={onAgain} />;

  const q = item.question;
  const answered = selected !== null;
  const correct = answered && isCorrect(q, selected);
  /** この問題で出撃終わり（目標達成、または 復習・お試しの問題がなくなった） */
  const last = answered && (runOver || (finite && index === items.length - 1));

  return (
    <main className={`screen adult-play play-screen${isFever(combo) ? " is-fever" : ""}`}>
      {isFever(combo) && <FeverAura />}
      {feverIntro && <FeverIntro mode="adult" onDone={closeIntro} />}
      <div className="topbar">
        <Link to="/adult" className="back-link">← 中断</Link>
        <SoundToggle mode="adult" />
      </div>
      <BattleStage mode="adult" dungeon={battle.dungeon} state={battle.state} fx={battle.fx} turn={index} log={battle.log} fever={isFever(combo)} />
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
            total={finite ? items.length : 0}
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

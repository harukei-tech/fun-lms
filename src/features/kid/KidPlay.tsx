import { useCallback, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { QuestionCard } from "../../components/QuestionCard";
import { buildSession, isCorrect, type SessionItem } from "../../engine/session";
import { buildLeveledSession, type SubjectLevel } from "../../engine/level";
import { appendHistory, loadHistory, type AnswerRecord } from "../../storage/progress";
import { FEVER_AT, isFever, totalXp, xpForRecord } from "../../engine/growth";
import { useSound } from "../../app/SoundContext";
import { Hero, type HeroPose } from "./Hero";
import { SoundToggle } from "../fx/SoundToggle";
import { confettiBig, confettiBurst } from "../fx/celebrate";
import { isComboMilestone } from "../fx/Combo";
import { kidDomainLabel, kidLevels, kidPool, kidSubjectName } from "./kidData";
import { KidResult } from "./KidResult";
import { useBattle } from "../adventure/useBattle";
import { BattleStage } from "../adventure/BattleStage";
import { domainIcon } from "../home/domainIcons";
import { FeverAura, FeverGauge, FeverIntro, QuestionBanner, scrollIntoViewRef, Stamp, useScrollTopOn, type StampInfo, type StepResult } from "../play/PlayParts";

const PRAISE = ["せいかい！", "すごい！", "やったね！", "かんぺき！", "さすが！"];
const OSHII = ["おしい！", "あと すこし！", "もう いっかい やってみよう！"];

const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];

/** 教科ごとの段をまとめた文字列（段が変わったかどうかの比較用） */
const levelSig = (lv: Record<string, SubjectLevel>) =>
  Object.entries(lv)
    .map(([s, l]) => `${s}:${l.index}`)
    .sort()
    .join(",");

/** 1回のぼうけんで たおす数（t=1 は「さくっと」） */
export const KID_RUN = { default: 2, min: 1, max: 3 } as const;
/** 問題は何問かずつ組んで、足りなくなったら足す（ぼうけんは問題の数では終わらない） */
const BATCH = 6;

interface Plan {
  items: SessionItem[];
  /** この出題を組んだときの段 */
  sig: string;
}

/**
 * 出題を組む。ids=k-0001,k-0004 で問題を指定できる（親ページのお試しや動作確認用）。
 * ふだんは教科ごとの実力の位置（学年・ステップ。正誤から自動で決まる）に合わせて出す。
 * domain=図形 のように分野をしぼれる（メニューの「ほし」から）。exclude はこのセッションで出した問題。
 */
function makePlan(size: number, ids: string | null, domain: string | null, exclude: readonly string[] = []): Plan {
  if (ids) {
    const list = ids.split(",");
    return { items: buildSession(kidPool().filter((q) => list.includes(q.id)), list.length, { strategy: "random" }), sig: "" };
  }
  const history = loadHistory("kid");
  const levels = kidLevels(history);
  const pool = kidPool().filter((q) => (!domain || q.domain === domain) && !exclude.includes(q.id));
  return { items: buildLeveledSession(pool, size, levels, { history, strategy: "smart" }), sig: levelSig(levels) };
}

export function KidPlay() {
  const [params] = useSearchParams();
  const target = Math.min(KID_RUN.max, Math.max(KID_RUN.min, Number(params.get("t")) || KID_RUN.default));
  const [seed, setSeed] = useState(0);
  const ids = params.get("ids");
  const domain = params.get("domain");
  // 出題は最初に組むが、とちゅうで段（ステップ・学年）が変わったら、残りの問題を組み直す
  const [plan, setPlan] = useState<Plan>(() => makePlan(BATCH, ids, domain));
  /** 目標（モンスターを target体）を達成した。ids=（お試し）のときは問題がなくなったら終わり */
  const [runOver, setRunOver] = useState(false);
  const items = plan.items;
  /** この問題で段が上がった教科（「つぎから むずかしく なるよ」と知らせる） */
  const [stepUp, setStepUp] = useState<{ subject: string; lv: SubjectLevel; gradeUp: boolean } | null>(null);
  // セッション開始時点の学年・ステップ（結果画面でアップを知らせる）
  const levelsBefore = useMemo(() => kidLevels(loadHistory("kid")), [seed]);

  // セッション開始時点の経験値（結果画面でレベルアップを判定する）
  const xpBefore = useMemo(() => totalXp(loadHistory("kid")), [seed]);
  const [gained, setGained] = useState(0);
  const [feverIntro, setFeverIntro] = useState(false);
  const closeIntro = useCallback(() => setFeverIntro(false), []);
  const [index, setIndex] = useState(0);
  const [wrong, setWrong] = useState<Set<string>>(new Set());
  const [solved, setSolved] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pose, setPose] = useState<HeroPose>("idle");
  const [firstTryCount, setFirstTryCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [done, setDone] = useState(false);
  const [results, setResults] = useState<StepResult[]>([]);
  const [stamp, setStamp] = useState<StampInfo | null>(null);
  const { play } = useSound();
  // ぼうけん：正解でモンスターにこうげき
  const battle = useBattle("kid", target);
  useScrollTopOn(`${seed}-${index}-${done}`);

  if (items.length === 0) {
    return (
      <main className="screen">
        <p className="notice">まだ もんだいが ないよ。</p>
        <Link to="/kid" className="big-button">もどる</Link>
      </main>
    );
  }

  if (done) {
    return (
      <KidResult
        total={results.length}
        firstTry={firstTryCount}
        xpBefore={xpBefore}
        gained={gained}
        maxCombo={maxCombo}
        levelsBefore={levelsBefore}
        battleLog={battle.log}
        onAgain={() => {
          battle.restart();
          setCombo(0);
          setMaxCombo(0);
          setGained(0);
          setFeverIntro(false);
          // 「もう いっかい」：いまの段で組み直す
          setPlan(makePlan(BATCH, ids, domain));
          setRunOver(false);
          setStepUp(null);
          setSeed((s) => s + 1);
          setIndex(0);
          setWrong(new Set());
          setSolved(false);
          setMessage(null);
          setPose("idle");
          setFirstTryCount(0);
          setResults([]);
          setStamp(null);
          setDone(false);
        }}
      />
    );
  }

  const item = items[index];
  const q = item.question;
  /** この問題で ぼうけん終わり（目標達成） */
  const last = solved && runOver;

  const choose = (c: string) => {
    if (isCorrect(q, c)) {
      const firstTry = wrong.size === 0;
      setSolved(true);
      setMessage(null);
      setPose("cheer");
      if (firstTry) setFirstTryCount((x) => x + 1);
      const fever = firstTry && isFever(combo);
      const c = firstTry ? combo + 1 : 0;
      setCombo(c);
      setMaxCombo((m) => Math.max(m, c));
      if (isComboMilestone(c)) confettiBig();
      else confettiBurst();
      play("correct");
      if (c === FEVER_AT) {
        setFeverIntro(true);
        play("fever");
      } else if (c >= 2) play("combo", c);
      const rec: AnswerRecord = { qid: q.id, firstTry, attempts: wrong.size + 1, at: Date.now() };
      // こうげき！ むずかしい問題・連続正解・FEVER ほど大きなダメージ（かいしんは ランダム）
      const { achieved } = battle.attack(q, { firstTry, comboBefore: firstTry ? combo : 0, fever });
      if (achieved || (ids && index === items.length - 1)) setRunOver(true);
      const before = ids ? null : kidLevels(loadHistory("kid"));
      appendHistory("kid", rec);
      const xp = xpForRecord(rec);
      setGained((g) => g + xp);
      setResults((r) => [...r, firstTry ? "good" : "retry"]);
      setStamp({ id: Date.now(), result: "good", fever, text: pick(PRAISE), combo: c });
      // 段が上がったら、その場で知らせる（下がったときは知らせない。残りの問題は next で組み直す）
      if (before) {
        const after = kidLevels(loadHistory("kid"));
        const up = Object.entries(after).find(([s, lv]) => s === q.subject && lv.index > (before[s]?.index ?? 0));
        if (up) {
          setStepUp({ subject: up[0], lv: up[1], gradeUp: up[1].grade > (before[up[0]]?.grade ?? 1) });
          play("levelUp");
          confettiBig();
        }
      }
    } else {
      setWrong((w) => new Set(w).add(c));
      setCombo(0);
      battle.enemyAttack();
      setMessage(pick(OSHII));
      setPose("encourage");
      play("oops");
    }
  };

  const next = () => {
    if (last) {
      setDone(true);
      return;
    }
    play("tap");
    // 段が変わっていたら、残りの問題をいまの段で組み直す。足りなくなったら足す（出した問題は除く。なくなったら出しなおす）
    if (!ids) {
      const sig = levelSig(kidLevels(loadHistory("kid")));
      const asked = items.slice(0, index + 1);
      const remaining = sig !== plan.sig ? [] : items.slice(index + 1);
      if (remaining.length === 0) {
        const askedIds = asked.map((it) => it.question.id);
        let more = makePlan(BATCH, ids, domain, askedIds);
        if (more.items.length === 0) more = makePlan(BATCH, ids, domain, askedIds.slice(-3));
        setPlan({ items: [...asked, ...more.items], sig: more.sig });
      }
    }
    setStepUp(null);
    setIndex((i) => i + 1);
    setWrong(new Set());
    setSolved(false);
    setMessage(null);
    setPose("idle");
  };

  return (
    <main className={`screen kid-play play-screen${isFever(combo) ? " is-fever" : ""}`}>
      {isFever(combo) && <FeverAura />}
      {feverIntro && <FeverIntro mode="kid" onDone={closeIntro} />}
      <div className="topbar">
        <Link to="/kid" className="back-link">← やめる</Link>
        <SoundToggle />
      </div>
      <BattleStage mode="kid" dungeon={battle.dungeon} state={battle.state} fx={battle.fx} turn={index} log={battle.log} fever={isFever(combo)} />
      <FeverGauge mode="kid" combo={combo} />
      {stamp && <Stamp key={stamp.id} mode="kid" info={stamp} />}

      <QuestionCard
        key={`${seed}-${index}`}
        item={item}
        wrong={wrong}
        solved={solved}
        onChoose={choose}
        className={isFever(combo) ? "is-fever" : undefined}
        header={<QuestionBanner mode="kid" index={index} total={ids ? items.length : 0} domain={kidDomainLabel(q.domain)} icon={domainIcon(q.domain)} difficulty={q.difficulty} grade={q.grade} />}
        footer={
          <div className="kid-feedback" aria-live="polite">
            <Hero pose={pose} size={96} />
            <div className="kid-feedback-body">
              {message && !solved && <p className="bubble bubble-oshii">{message}</p>}
              {!solved && wrong.size > 0 && q.hint && <p className="hint">💡 {q.hint}</p>}
              {solved && stepUp && (
                <p className="step-up step-up-inline" role="status">
                  <span className="step-up-badge" aria-hidden="true">🚀</span>
                  <span>
                    <strong>
                      {stepUp.gradeUp
                        ? `${kidSubjectName(stepUp.subject)}は ${stepUp.lv.grade}ねんせいへ しんきゅう！`
                        : `${kidSubjectName(stepUp.subject)} ステップ ${stepUp.lv.step} に アップ！`}
                    </strong>
                    <br />
                    {last ? "つぎの ちょうせんから むずかしく なるよ！" : "つぎの もんだいから すこし むずかしく なるよ！"}
                  </span>
                </p>
              )}
              {solved && (
                <button type="button" className="big-button next-button" onClick={next} ref={scrollIntoViewRef}>
                  {last ? "けっかを みる！" : "つぎの もんだい →"}
                </button>
              )}
            </div>
          </div>
        }
      />
    </main>
  );
}

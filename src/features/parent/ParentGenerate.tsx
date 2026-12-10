import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { domains } from "../../data/loadQuestions";
import { kidLevels } from "../kid/kidData";
import { loadHistory } from "../../storage/progress";
import { getBank } from "../../data/questionBank";
import type { Mode } from "../../schema/question";
import { QuestionSchema } from "../../schema/question";
import { addEntries } from "../../storage/drafts";
import { Hero } from "../kid/Hero";
import { approveEntry } from "./actions";
import type { Bank } from "../../data/questionBank";
import { aiStatus, generate, type AiStatus, type GeneratedItem, type GenerateResponse } from "./aiClient";
import { IssueList } from "./IssueList";
import { PreviewPlayer } from "./PreviewPlayer";

const EXAMPLES: Record<Mode, string[]> = {
  kid: [
    "とけいの よみかたを れんしゅうしたい。15ふんや 45ふんも 入れて",
    "くり上がりの たしざんを、ヒーローが でてくる ぶんしょうだいで",
    "かけざんの 2のだんと 5のだんを、ならんだ ものを 数える問題で",
    "ものさしで ながさを よむ問題。cm と mm を まぜて",
    "2年生で ならう かんじの よみかた。にて いる かんじを まちがいの せんたくしに",
  ],
  adult: [
    "公開鍵暗号とデジタル署名の違いを問う問題",
    "ランサムウェアやサプライチェーン攻撃など、最近の攻撃手法と対策",
    "TLS 1.3 のハンドシェイクについて",
    "個人情報保護法と不正アクセス禁止法の基本",
  ],
};

const DIFFICULTY = [
  { v: 0, label: "おまかせ" },
  { v: 1, label: "やさしい" },
  { v: 2, label: "ふつう" },
  { v: 3, label: "むずかしい" },
] as const;

type CardState = { status: "new" } | { status: "draft"; key: string } | { status: "published"; id: string } | { status: "discarded" };

export function ParentGenerate() {
  const nav = useNavigate();
  const [mode, setMode] = useState<Mode>("kid");
  const [request, setRequest] = useState("");
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<0 | 1 | 2 | 3>(0);
  const [domain, setDomain] = useState("");
  // kid は、いま取り組んでいる学年で作る（変えられる）
  const [grade, setGrade] = useState(() => Math.max(1, ...Object.values(kidLevels(loadHistory("kid"))).map((l) => l.grade)));
  const [loading, setLoading] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [cards, setCards] = useState<CardState[]>([]);
  const [status, setStatus] = useState<AiStatus | null | undefined>(undefined);
  const abort = useRef<AbortController | null>(null);

  // 教科が複数あるとき（kid：さんすう・こくご）は、全教科の分野から選べるようにする
  const domainList = Object.entries(domains[mode] ?? {}).flatMap(([subject, ds]) => ds.map((d) => ({ subject, d })));

  const checkStatus = () => {
    setStatus(undefined);
    void aiStatus().then(setStatus);
  };
  useEffect(checkStatus, []);
  // 生成サービスにつながり（Worker 経由か、この PC の localhost）、トークンも設定されているときだけ作れる
  const canGenerate = !!status && (status.ready || status.mock);

  useEffect(() => {
    if (!loading) return;
    const t0 = Date.now();
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 500);
    return () => clearInterval(t);
  }, [loading]);

  const run = async () => {
    setError(null);
    setResult(null);
    setLoading(true);
    setElapsed(0);
    abort.current = new AbortController();
    try {
      if (!status) throw new Error("問題生成サービスにつながっていません");
      const bank = getBank();
      const same = bank.questions.filter((q) => q.mode === mode);
      const res = await generate(
        {
          mode,
          request,
          count,
          difficulty,
          domain: domain || undefined,
          ...(mode === "kid" ? { grade } : {}),
          existing: same.map((q) => q.question.slice(0, 300)).slice(0, 300),
          units: [...new Set(same.map((q) => q.unit))],
        },
        status.via,
        abort.current.signal,
      );
      setResult(res);
      setCards(res.items.map(() => ({ status: "new" })));
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const setCard = (i: number, c: CardState) => setCards((cs) => cs.map((x, j) => (j === i ? c : x)));
  const isValid = (it: GeneratedItem) => !it.issues.some((i) => i.level === "error");

  const saveDraft = (i: number): string => {
    const [entry] = addEntries([result!.items[i].raw]);
    setCard(i, { status: "draft", key: entry.key });
    return entry.key;
  };
  const [publishing, setPublishing] = useState(false);
  /** みんなに公開する。失敗したら下書きとして残す */
  const publishOne = async (i: number, c: CardState, bank: () => Bank): Promise<boolean> => {
    const key = c.status === "draft" ? c.key : addEntries([result!.items[i].raw])[0].key;
    try {
      const id = await approveEntry(bank(), key);
      setCard(i, { status: "published", id });
      return true;
    } catch (e) {
      setCard(i, { status: "draft", key });
      setError((e as Error).message);
      return false;
    }
  };
  const publish = async (i: number) => {
    setPublishing(true);
    await publishOne(i, cards[i], getBank);
    setPublishing(false);
  };
  const edit = (i: number) => {
    const c = cards[i];
    const key = c.status === "draft" ? c.key : saveDraft(i);
    nav(`/parent/q/${encodeURIComponent(key)}`);
  };
  // id がぶつからないよう1問ずつ順に公開する。失敗したらそこで止める
  const publishAll = async () => {
    if (!result) return;
    setPublishing(true);
    for (const [i, it] of result.items.entries()) {
      const c = cards[i];
      if (!isValid(it) || c.status === "published" || c.status === "discarded") continue;
      if (!(await publishOne(i, c, getBank))) break;
    }
    setPublishing(false);
  };

  const pending = cards.filter((c) => c.status === "new" || c.status === "draft").length;

  return (
    <main className="screen ai-screen">
      <h1>✨ AIで問題を作る</h1>
      <p className="muted">
        どんな問題がほしいかを、ふつうの文章で書いてください。AIが問題・選択肢・答え・ヒントや解説を作ります。
        できた問題は、実際の画面で試してから公開できます。
      </p>
      {status === null && (
        <p className="notice-line">
          PC の問題生成サービスにつながらないため、いまは AI で作れません。PC で次のどちらかを動かしてから、もう一度確認してください。
          <br />・スマホなど、どの端末からも使う：<code>docker compose --profile tunnel up -d generator tunnel</code>
          <br />・この PC のブラウザからだけ使う：<code>docker compose up -d generator</code>
          <br />手で問題を作る・直す・公開するのは、いつでもできます。{" "}
          <button type="button" className="secondary-button" onClick={checkStatus}>もう一度確認する</button>
        </p>
      )}
      {status && !status.ready && (
        <p className="notice-line">問題生成サービスに Claude Code のトークンが設定されていません。PC の <code>.env</code> に <code>CLAUDE_CODE_OAUTH_TOKEN=...</code> を書いて、<code>docker compose up -d generator</code> で再起動してください。</p>
      )}
      {status?.mock && <p className="notice-line">いまは動作確認モード（MOCK_AI=1）です。AIは呼ばずに、決まった問題を返します。</p>}

      <section className="panel ai-form">
        <div className="mode-pick" role="radiogroup" aria-label="だれ向け">
          {(["kid", "adult"] as Mode[]).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? "pick on" : "pick"} onClick={() => { setMode(m); setDomain(""); }}>
              {m === "kid" ? "🎒 小学生（さんすう／かんじ）" : "🔐 おとな（情報セキュリティ）"}
            </button>
          ))}
        </div>

        <label className="field">
          どんな問題がほしい？
          <textarea
            className="request-input"
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            maxLength={800}
            placeholder={EXAMPLES[mode][0]}
          />
        </label>
        <div className="examples">
          <span className="muted small">例：</span>
          {EXAMPLES[mode].map((ex) => (
            <button key={ex} type="button" className="example-chip" onClick={() => setRequest(ex)}>{ex}</button>
          ))}
        </div>

        <div className="form-grid">
          {mode === "kid" && (
            <label>
              学年
              <select value={grade} onChange={(e) => setGrade(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6].map((g) => <option key={g} value={g}>小学{g}年</option>)}
              </select>
            </label>
          )}
          <label>
            問題の数
            <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}問</option>)}
            </select>
          </label>
          <label>
            むずかしさ
            <select value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value) as 0 | 1 | 2 | 3)}>
              {DIFFICULTY.map((d) => <option key={d.v} value={d.v}>{d.label}</option>)}
            </select>
          </label>
          <label>
            分野
            <select value={domain} onChange={(e) => setDomain(e.target.value)}>
              <option value="">おまかせ</option>
              {domainList.map(({ subject, d }) => <option key={d} value={d}>{subject} / {d}</option>)}
            </select>
          </label>
        </div>

        <div className="button-row">
          <button type="button" className="primary-button" disabled={loading || !request.trim() || !canGenerate} onClick={run}>
            {loading ? "作っています…" : result ? "もう一度作る" : "問題を作る"}
          </button>
          {loading && <button type="button" className="secondary-button" onClick={() => abort.current?.abort()}>やめる</button>}
        </div>
      </section>

      {loading && (
        <section className="ai-loading" aria-live="polite">
          <Hero pose="cheer" size={90} />
          <p>ソラが問題を考えています…（{elapsed}秒）<br /><span className="muted small">ふつう30秒〜1分ほどかかります</span></p>
        </section>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}

      {result && (
        <section>
          <div className="ai-result-head">
            <h2>できた問題（{result.items.length}問）</h2>
            {pending > 0 && <button type="button" className="primary-button" disabled={publishing} onClick={() => void publishAll()}>問題のないものを全部公開</button>}
          </div>
          {result.note && <p className="notice-line">AIからのメモ：{result.note}</p>}
          {result.repaired && <p className="muted small">AIが最初の案のまちがいを自分で直しました。</p>}
          <div className="ai-cards">
            {result.items.map((it, i) => {
              const c = cards[i];
              if (c.status === "discarded") return null;
              const parsed = QuestionSchema.safeParse(it.raw);
              return (
                <article key={i} className="panel ai-card">
                  <div className="ai-card-head">
                    <strong>{i + 1}問目</strong>
                    {c.status === "published" && <span className="badge badge-good">みんなに公開しました（{c.id}）</span>}
                    {c.status === "draft" && <span className="badge badge-draft">下書きに保存しました</span>}
                    {!isValid(it) && <span className="badge badge-error">直すところがあります</span>}
                  </div>
                  {parsed.success ? <PreviewPlayer question={parsed.data} /> : <p className="muted">この問題はプレビューできません。「手直しする」で直してください。</p>}
                  <IssueList issues={it.issues} />
                  {c.status !== "published" && (
                    <div className="button-row">
                      <button type="button" className="primary-button" disabled={publishing || !isValid(it)} onClick={() => void publish(i)}>公開する</button>
                      <button type="button" className="secondary-button" onClick={() => edit(i)}>手直しする</button>
                      {c.status === "new" && <button type="button" className="secondary-button" onClick={() => saveDraft(i)}>下書きに保存</button>}
                      {c.status === "new" && <button type="button" className="danger-button" onClick={() => setCard(i, { status: "discarded" })}>いらない</button>}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          <p className="muted small">公開した問題は、この端末ですぐ出題されます。ほかの端末に反映するには<Link to="/parent/export">エクスポート</Link>してください。</p>
        </section>
      )}
    </main>
  );
}

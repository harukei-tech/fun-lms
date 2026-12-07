import { useState } from "react";
import { Link } from "react-router-dom";
import { removeEntries } from "../../storage/drafts";
import { IssueList } from "./IssueList";
import { approveEntry } from "./actions";
import { entryBadge, rawField } from "./labels";
import { useBank } from "./useBank";

type StatusFilter = "all" | "draft" | "published" | "problem";

export function ParentHome() {
  const { bank, refresh } = useBank();
  const [mode, setMode] = useState<"all" | "kid" | "adult">("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [flash, setFlash] = useState<string | null>(null);

  const entries = bank.entries.filter((e) => {
    const m = e.question?.mode ?? rawField(e.raw, "mode");
    if (mode !== "all" && m !== mode) return false;
    if (status === "problem") return e.state === "invalid" || e.state === "duplicate" || e.issues.length > 0;
    // エラーのある下書き（invalid）も「下書き」に含める（直す必要があるため）
    if (status === "draft") return e.state !== "superseded" && (e.question?.status ?? rawField(e.raw, "status")) === "draft";
    if (status === "published") return e.state === "active" && e.question?.status === "published";
    return true;
  });
  // 手当てが必要なもの（エラー・下書き）を上に、あとは id 順
  const rank = (e: (typeof entries)[number]) =>
    e.state === "invalid" || e.state === "duplicate" ? 0 : e.state === "superseded" ? 3 : e.question?.status === "draft" ? 1 : 2;
  const idOf = (e: (typeof entries)[number]) => e.question?.id ?? rawField(e.raw, "id");
  entries.sort((a, b) => rank(a) - rank(b) || idOf(a).localeCompare(idOf(b)));
  const reflected = bank.entries.filter((e) => e.source === "local" && e.state === "superseded");
  const drafts = bank.entries.filter((e) => e.state !== "superseded" && (e.question?.status ?? rawField(e.raw, "status")) === "draft");
  const localPublished = bank.entries.filter((e) => e.source === "local" && e.state === "active" && e.question?.status === "published");

  const approve = (key: string) => {
    try {
      const id = approveEntry(bank, key);
      setFlash(`承認しました（${id}）`);
      refresh();
    } catch (err) {
      setFlash((err as Error).message);
    }
  };

  return (
    <main className="screen parent-home">
      {flash && <p className="flash" role="status">{flash}</p>}

      <section className="panel summary-row">
        <div><span className="stat-num">{bank.questions.filter((q) => q.status === "published").length}</span><span className="stat-label">公開中</span></div>
        <div><span className="stat-num">{drafts.length}</span><span className="stat-label">下書き</span></div>
        <div><span className="stat-num">{localPublished.length}</span><span className="stat-label">未エクスポートの承認</span></div>
        <div><span className="stat-num">{bank.repoIssues.filter((i) => i.level === "error").length}</span><span className="stat-label">ファイルのエラー</span></div>
      </section>

      {bank.repoIssues.length > 0 && (
        <section className="panel">
          <h2>data/questions の検証結果</h2>
          <p className="muted small">エラーのある問題は出題されません。ファイルを直してください。</p>
          <IssueList issues={bank.repoIssues} showSource />
        </section>
      )}

      {localPublished.length > 0 && (
        <p className="notice-line">
          この端末で承認した問題が {localPublished.length} 問あります。<Link to="/parent/export">エクスポート</Link>して data/questions/ に置くと、ほかの端末にも反映されます。
        </p>
      )}
      {reflected.length > 0 && (
        <p className="notice-line">
          リポジトリに反映済みの問題が {reflected.length} 問、この端末に残っています。
          <button type="button" className="secondary-button" onClick={() => { removeEntries(reflected.map((e) => e.key)); refresh(); setFlash("反映済みの問題を端末から削除しました"); }}>
            端末から削除
          </button>
        </p>
      )}

      <section className="panel">
        <div className="list-toolbar">
          <h2>問題一覧（{entries.length}）</h2>
          <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} aria-label="モード">
            <option value="all">kid・adult</option>
            <option value="kid">kid</option>
            <option value="adult">adult</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} aria-label="状態">
            <option value="all">すべて</option>
            <option value="draft">下書き</option>
            <option value="published">公開</option>
            <option value="problem">エラー・警告あり</option>
          </select>
          <Link className="primary-button" to="/parent/ai">✨ AIで問題を作る</Link>
        </div>
        <table className="data-table entry-table">
          <thead>
            <tr><th>状態</th><th>ID</th><th>mode</th><th>分野 / 単元</th><th>問題文</th><th>場所</th><th></th></tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const b = entryBadge(e);
              const q = e.question;
              const errors = e.issues.filter((i) => i.level === "error").length;
              const warns = e.issues.length - errors;
              return (
                <tr key={e.key} className={e.state !== "active" ? "row-dim" : undefined}>
                  <td>
                    <span className={`badge ${b.cls}`}>{b.text}</span>
                    {errors > 0 && e.state === "active" && <span className="badge badge-error">エラー{errors}</span>}
                    {warns > 0 && <span className="badge badge-warn">警告{warns}</span>}
                  </td>
                  <td><code>{q?.id ?? rawField(e.raw, "id")}</code></td>
                  <td>{q?.mode ?? rawField(e.raw, "mode")}{q?.grade ? `・${q.grade}年` : ""}</td>
                  <td className="wrap">{q ? `${q.domain} / ${q.unit}` : rawField(e.raw, "unit")}</td>
                  <td className="wrap question-cell">{q?.question ?? rawField(e.raw, "question")}</td>
                  <td className="muted small">{e.origin}</td>
                  <td className="actions">
                    <Link className="text-link" to={`/parent/q/${encodeURIComponent(e.key)}`}>開く</Link>
                    {e.state === "active" && q?.status === "draft" && (
                      <button type="button" className="secondary-button small-button" onClick={() => approve(e.key)}>承認</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </main>
  );
}

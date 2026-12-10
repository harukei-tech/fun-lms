import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { domains } from "../../data/loadQuestions";
import { validateQuestions } from "../../schema/validate";
import { addEntries, putEntry, removeEntries } from "../../storage/drafts";
import { unpublishShared, updateShared } from "../../storage/shared";
import { IssueList } from "./IssueList";
import { EasyEditor } from "./EasyEditor";
import { PreviewPlayer } from "./PreviewPlayer";
import { approveEntry } from "./actions";
import { entryBadge, originLabel, rawField } from "./labels";
import { useBank } from "./useBank";

export function ParentEdit() {
  const { key = "" } = useParams();
  const { bank, refresh } = useBank();
  // 保存・承認で編集欄が読み直されてもメッセージが消えないよう、ここで持つ
  const [flash, setFlash] = useState<string | null>(null);
  const entry = bank.entries.find((e) => e.key === key);
  if (!entry) {
    return (
      <main className="screen">
        <p className="panel">問題が見つかりません。<Link to="/parent">一覧へ</Link></p>
      </main>
    );
  }
  return <Editor key={`${entry.key}-${entry.updatedAt ?? 0}`} entryKey={entry.key} bank={bank} refresh={refresh} flash={flash} setFlash={setFlash} />;
}

interface EditorProps {
  entryKey: string;
  bank: ReturnType<typeof useBank>["bank"];
  refresh: () => void;
  flash: string | null;
  setFlash: (m: string | null) => void;
}

function Editor({ entryKey, bank, refresh, flash, setFlash }: EditorProps) {
  const nav = useNavigate();
  const entry = bank.entries.find((e) => e.key === entryKey)!;
  const isShared = entry.source === "shared";
  const editable = entry.source === "local" || isShared;
  const [busy, setBusy] = useState(false);
  // ほかの人が作った共有の問題を変えるときは、ひとこと確認する
  const othersOk = () =>
    !isShared || entry.shared?.mine || window.confirm(`「${entry.shared?.authorName}」さんが作った問題です。変更してよいですか？（最後に更新した人として、あなたの名前が記録されます）`);
  const initial = JSON.stringify(entry.raw, null, 2);
  const [text, setText] = useState(initial);
  const dirty = text !== initial;
  const [tab, setTab] = useState<"easy" | "json">(editable ? "easy" : "json");

  const check = useMemo(() => {
    try {
      const raw: unknown = JSON.parse(text);
      const r = validateQuestions([{ source: "編集中", data: [raw] }], domains);
      return { raw, question: r.valid[0], issues: r.issues, error: null as string | null };
    } catch (e) {
      return { raw: null, question: undefined, issues: [], error: `JSONとして読めません：${(e as Error).message}` };
    }
  }, [text]);

  const badge = entryBadge(entry);
  const save = async () => {
    if (!isShared) {
      putEntry(entry.key, check.raw);
      setFlash("保存しました");
      refresh();
      return;
    }
    if (!check.question || check.question.status !== "published") {
      setFlash("公開中の問題は、エラーを直し、status を published のままにして保存してください");
      return;
    }
    if (check.question.id !== entry.question?.id) {
      setFlash("公開中の問題の id は変えられません");
      return;
    }
    if (!othersOk()) return;
    setBusy(true);
    try {
      await updateShared(check.question);
      setFlash("保存しました（みんなの問題も更新されました）");
    } catch (e) {
      setFlash((e as Error).message);
    } finally {
      setBusy(false);
      refresh();
    }
  };
  const approve = async () => {
    if (dirty) putEntry(entry.key, check.raw);
    // 保存した内容で承認する
    const fresh = { ...bank, entries: bank.entries.map((e) => (e.key === entry.key ? { ...e, question: check.question, raw: check.raw } : e)) };
    setBusy(true);
    try {
      const id = await approveEntry(fresh, entry.key);
      setFlash(`承認して、みんなに公開しました（${id}）`);
      nav(`/parent/q/${encodeURIComponent(`shared:${id}`)}`, { replace: true });
    } catch (e) {
      setFlash((e as Error).message);
    } finally {
      setBusy(false);
      refresh();
    }
  };
  const remove = () => {
    if (!window.confirm("この問題を端末から削除しますか？")) return;
    removeEntries([entry.key]);
    nav("/parent");
  };
  /** 公開をやめる：みんなに出題されなくなる。内容はこの端末の下書きとして残す */
  const unpublish = async () => {
    const q = entry.question;
    if (!q) return;
    const whose = entry.shared?.mine ? "" : `「${entry.shared?.authorName}」さんが作った問題です。`;
    if (!window.confirm(`${whose}公開をやめますか？ みんなに出題されなくなります（内容はこの端末の下書きとして残ります）。`)) return;
    setBusy(true);
    try {
      await unpublishShared(q.id);
      const [draft] = addEntries([{ ...q, status: "draft" }]);
      setFlash("公開をやめました。下書きとして残しています。");
      nav(`/parent/q/${encodeURIComponent(draft.key)}`, { replace: true });
    } catch (e) {
      setFlash((e as Error).message);
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const canApprove = !isShared && !!check.question && check.question.status === "draft" && entry.state !== "superseded";

  return (
    <main className="screen parent-edit">
      <div className="topbar">
        <Link to="/parent" className="back-link">← 一覧</Link>
        <span>
          <span className={`badge ${badge.cls}`}>{badge.text}</span> <span className="muted small">{originLabel(entry)}</span>
        </span>
      </div>
      {flash && <p className="flash" role="status">{flash}</p>}
      {entry.note && <p className="notice-line">{entry.note}</p>}

      <div className="edit-grid">
        <section className="panel">
          <div className="tabs" role="tablist">
            {editable && (
              <button type="button" role="tab" aria-selected={tab === "easy"} className={tab === "easy" ? "tab on" : "tab"} onClick={() => setTab("easy")}>かんたん編集</button>
            )}
            <button type="button" role="tab" aria-selected={tab === "json"} className={tab === "json" ? "tab on" : "tab"} onClick={() => setTab("json")}>JSON（上級者向け）</button>
          </div>
          {isShared && (
            <p className="muted small">
              みんなに公開中の問題です（{originLabel(entry)}）。直して「保存」すると、すぐにみんなの問題も変わります。
            </p>
          )}
          {!editable && (
            <p className="muted small">
              リポジトリの問題です（<code>{entry.origin}</code>）。内容を変えるときはファイルを直接編集してください。
              {entry.question?.status === "draft" && "下書きなので、ここで承認できます（承認した版がこの端末に保存されます）。"}
            </p>
          )}
          {tab === "easy" && editable && check.raw && typeof check.raw === "object" ? (
            <EasyEditor value={check.raw as Record<string, unknown>} onChange={(v) => setText(JSON.stringify(v, null, 2))} />
          ) : (
            <textarea
              className="json-input json-edit"
              value={text}
              onChange={(e) => setText(e.target.value)}
              readOnly={!editable}
              spellCheck={false}
              aria-label="問題のJSON"
            />
          )}
          {check.error && <p className="form-error" role="alert">{check.error}</p>}
          <IssueList issues={check.issues} />
          {!check.error && check.issues.length === 0 && <p className="ok-line">✓ エラーはありません</p>}
          <div className="button-row">
            {editable && (
              <button type="button" className="secondary-button" disabled={busy || !dirty || !!check.error} onClick={() => void save()}>保存</button>
            )}
            {!isShared && (
              <button type="button" className="primary-button" disabled={busy || !canApprove || (!editable && dirty)} onClick={() => void approve()}>
                {dirty ? "保存して承認" : "承認して公開"}
              </button>
            )}
            {entry.source === "local" && <button type="button" className="danger-button" onClick={remove}>削除</button>}
            {isShared && entry.state === "active" && (
              <button type="button" className="danger-button" disabled={busy} onClick={() => void unpublish()}>公開をやめる</button>
            )}
          </div>
          {!isShared && (
            <p className="muted small">承認すると、みんなに公開されます（作成者としてあなたの名前が記録されます）。status が published になり、正式なID（{(check.question?.mode ?? rawField(check.raw, "mode")) === "adult" ? "a-" : "k-"}0001 の形式）が振られます。</p>
          )}
        </section>

        <section className="preview-col">
          {check.question ? (
            <PreviewPlayer key={text} question={check.question} />
          ) : (
            <p className="panel muted">エラーを直すとプレビューが表示されます。</p>
          )}
        </section>
      </div>
    </main>
  );
}

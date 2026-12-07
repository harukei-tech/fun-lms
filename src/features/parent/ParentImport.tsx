import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { domains } from "../../data/loadQuestions";
import { parsePasted } from "../../engine/approve";
import { validateQuestions } from "../../schema/validate";
import { addEntries } from "../../storage/drafts";
import { IssueList } from "./IssueList";
import { rawField } from "./labels";

/** 貼り付けたものは必ず下書き（draft）として保存する。公開は承認で行う */
const asDraft = (raw: unknown) => (raw && typeof raw === "object" && !Array.isArray(raw) ? { ...(raw as object), status: "draft" } : raw);

export function ParentImport() {
  const nav = useNavigate();
  const [text, setText] = useState("");
  const parsed = useMemo(() => (text.trim() ? parsePasted(text) : null), [text]);
  const items = parsed && "items" in parsed ? parsed.items.map(asDraft) : [];
  const results = useMemo(
    () => items.map((raw) => validateQuestions([{ source: "貼り付け", data: [raw] }], domains)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [text],
  );
  const okCount = results.filter((r) => r.valid.length === 1).length;

  const save = () => {
    addEntries(items);
    nav("/parent");
  };

  return (
    <main className="screen">
      <h1>JSON取り込み（上級者向け）</h1>
      <p className="notice-line">ふつうは <Link to="/parent/ai">✨ AIで作る</Link> が便利です。ここは、問題のJSONをそのまま取り込みたいとき用です。</p>
      <p className="muted">
        問題のJSON（配列、または1問）を貼り付けてください。AIの出力の <code>```json</code> の囲みはそのままでもかまいません。
        追加した問題は <strong>下書き</strong> になり、一覧から確認・承認すると出題されます。
        AIへの依頼文は <code>docs/generator-prompt.md</code> にあります。
      </p>
      <textarea
        className="json-input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'[\n  { "id": "tmp-001", "status": "draft", "mode": "kid", ... }\n]'}
        spellCheck={false}
        aria-label="問題のJSON"
      />
      {parsed && "error" in parsed && <p className="form-error" role="alert">{parsed.error}</p>}
      {items.length > 0 && (
        <section className="panel">
          <h2>読み取り結果：{items.length}問（そのまま使える {okCount}問、要修正 {items.length - okCount}問）</h2>
          <ul className="import-list">
            {items.map((raw, i) => (
              <li key={i}>
                <div>
                  <span className={`badge ${results[i].valid.length ? "badge-good" : "badge-error"}`}>{results[i].valid.length ? "OK" : "要修正"}</span>
                  <code>{rawField(raw, "id") || `#${i + 1}`}</code> {rawField(raw, "question")}
                </div>
                <IssueList issues={results[i].issues} />
              </li>
            ))}
          </ul>
          <p className="muted small">要修正の問題も下書きとして保存できます。一覧の「開く」から直せます。</p>
          <div className="button-row">
            <button type="button" className="primary-button" onClick={save}>下書きとして追加（{items.length}問）</button>
            <Link to="/parent" className="secondary-button">やめる</Link>
          </div>
        </section>
      )}
    </main>
  );
}

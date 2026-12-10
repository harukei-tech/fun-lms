import { useState, type FormEvent } from "react";
import { getAuthorName, setAuthorName } from "../../storage/shared";

/**
 * 作成者の名前。問題を公開・変更すると、みんなの一覧に「作成：○○」と出る。
 * 名前は利用者（このブラウザ）ごとに保存される。
 */
export function AuthorNameForm({ onSaved, compact = false }: { onSaved?: (name: string) => void; compact?: boolean }) {
  const [name, setName] = useState(getAuthorName);
  const [saved, setSaved] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (!v) return;
    setAuthorName(v);
    setSaved(true);
    onSaved?.(v);
  };
  return (
    <form className={compact ? "author-form compact" : "author-form"} onSubmit={submit}>
      <label>
        作成者の名前
        <input
          value={name}
          maxLength={20}
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
          }}
          placeholder="ニックネームでOK（例：たろう）"
          aria-label="作成者の名前"
        />
      </label>
      <button type="submit" className="secondary-button" disabled={!name.trim()}>保存</button>
      {saved && <span className="muted small">保存しました</span>}
    </form>
  );
}

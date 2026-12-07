import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { hasPin, isUnlocked, markUnlocked, PIN_RE, setPin, verifyPin } from "../../storage/parentLock";

/** 親ページのPINロック。PINが未設定なら最初に設定してもらう */
export function PinGate({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(isUnlocked);
  const [pinExists, setPinExists] = useState(hasPin);

  if (unlocked) return <>{children}</>;

  return (
    <main className="screen pin-screen">
      <div className="topbar"><Link to="/" className="back-link">← ホーム</Link></div>
      {pinExists ? (
        <EnterPin onOk={() => { markUnlocked(true); setUnlocked(true); }} />
      ) : (
        <SetupPin onDone={() => { setPinExists(true); markUnlocked(true); setUnlocked(true); }} />
      )}
    </main>
  );
}

function EnterPin({ onOk }: { onOk: () => void }) {
  const [pin, setPinValue] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (lockedUntil <= Date.now()) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [lockedUntil]);

  const locked = lockedUntil > now;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = verifyPin(pin);
    setPinValue("");
    if (r.ok) return onOk();
    setLockedUntil(r.lockedUntil);
    setNow(Date.now());
    setMsg(r.lockedUntil > Date.now() ? "しばらく待ってからもう一度入力してください" : `PINが違います（あと ${r.remaining} 回）`);
  };

  return (
    <form className="panel pin-form" onSubmit={submit}>
      <h1>保護者用ページ</h1>
      <p className="muted">PINを入力してください。</p>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        pattern="\d*"
        maxLength={8}
        aria-label="PIN"
        value={pin}
        disabled={locked}
        onChange={(e) => setPinValue(e.target.value.replace(/\D/g, ""))}
        autoFocus
      />
      <button type="submit" className="primary-button" disabled={locked || pin.length < 4}>
        {locked ? `ロック中（あと ${Math.ceil((lockedUntil - now) / 1000)} 秒）` : "開く"}
      </button>
      {msg && <p className="form-error" role="alert">{msg}</p>}
      <details className="muted small">
        <summary>PINを忘れたとき</summary>
        <p>
          ブラウザの開発者ツールのコンソールで <code>localStorage.removeItem("fun-lms:v1:parent-pin")</code> を実行すると、PINを設定し直せます（学習履歴や下書きは消えません）。
        </p>
      </details>
    </form>
  );
}

export function SetupPin({ onDone, title = "PINを設定してください" }: { onDone: () => void; title?: string }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!PIN_RE.test(a)) return setMsg("PINは4〜8桁の数字にしてください");
    if (a !== b) return setMsg("確認用のPINが一致しません");
    setPin(a);
    onDone();
  };

  return (
    <form className="panel pin-form" onSubmit={submit}>
      <h1>{title}</h1>
      <p className="muted">問題の追加・公開をする保護者用ページを守るPINです（4〜8桁の数字）。子どもに見られないように入力してください。</p>
      <label>
        PIN
        <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={a} onChange={(e) => setA(e.target.value.replace(/\D/g, ""))} autoFocus />
      </label>
      <label>
        もう一度
        <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={b} onChange={(e) => setB(e.target.value.replace(/\D/g, ""))} />
      </label>
      <button type="submit" className="primary-button">設定する</button>
      {msg && <p className="form-error" role="alert">{msg}</p>}
    </form>
  );
}

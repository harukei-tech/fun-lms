import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { markUnlocked } from "../../storage/parentLock";
import { getAuthorName } from "../../storage/shared";
import { checkParentAccess, type ParentAccess } from "./access";
import { AuthorNameForm } from "./AuthorName";
import { PinGate } from "./PinGate";

export function ParentLayout() {
  const [access, setAccess] = useState<ParentAccess | null>(null);
  useEffect(() => {
    let alive = true;
    void checkParentAccess().then((a) => alive && setAccess(a));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="mode-root" data-mode="parent">
      {access === null ? (
        <main className="screen pin-screen"><p className="notice-line">確認しています…</p></main>
      ) : access.allowed ? (
        <PinGate>
          <ParentShell />
        </PinGate>
      ) : (
        <main className="screen pin-screen">
          <div className="topbar"><Link to="/" className="back-link">← ホーム</Link></div>
          <h1>問題管理</h1>
          <p>この場所からは、問題管理のページは使えません。</p>
          {access.ip && <p className="notice-line">この端末のIP：{access.ip}</p>}
        </main>
      )}
    </div>
  );
}

function ParentShell() {
  const nav = useNavigate();
  // 「設定」で名前を変えたあと、ページを移ると読み直す
  useLocation();
  const [, bump] = useState(0);
  const author = getAuthorName();
  return (
    <div className="parent">
      <header className="parent-header">
        <strong>問題管理</strong>
        <nav>
          <NavLink to="/parent" end>一覧</NavLink>
          <NavLink to="/parent/ai">✨ AIで作る</NavLink>
          <NavLink to="/parent/import">JSON取り込み</NavLink>
          <NavLink to="/parent/export">エクスポート</NavLink>
          <NavLink to="/parent/settings">設定</NavLink>
        </nav>
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            markUnlocked(false);
            nav("/");
          }}
        >
          ロックして戻る
        </button>
      </header>
      {author ? (
        <p className="author-line muted small">作成者：<strong>{author}</strong>（公開・変更した問題に記録されます。<NavLink to="/parent/settings">変更</NavLink>）</p>
      ) : (
        <div className="notice-line">
          <span>問題を公開するには、先に作成者の名前を決めてください。みんなの問題の一覧に「作成：○○」と表示されます。</span>
          <AuthorNameForm compact onSaved={() => bump((n) => n + 1)} />
        </div>
      )}
      <Outlet />
    </div>
  );
}

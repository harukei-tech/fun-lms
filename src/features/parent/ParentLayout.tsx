import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { markUnlocked } from "../../storage/parentLock";
import { PinGate } from "./PinGate";

export function ParentLayout() {
  return (
    <div className="mode-root" data-mode="parent">
      <PinGate>
        <ParentShell />
      </PinGate>
    </div>
  );
}

function ParentShell() {
  const nav = useNavigate();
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
      <Outlet />
    </div>
  );
}

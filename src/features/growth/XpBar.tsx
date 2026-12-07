import type { LevelInfo } from "../../engine/growth";

export function XpBar({ info, label }: { info: LevelInfo; label?: string }) {
  const pct = Math.round((info.into / info.span) * 100);
  return (
    <div className="xp">
      <div className="xp-head">
        <span className="xp-level">Lv {info.level}</span>
        <span className="xp-num">{label ?? `${info.into} / ${info.span}`}</span>
      </div>
      <div className="xp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={info.span} aria-valuenow={info.into}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

import { percent, type Tally } from "../../engine/stats";

export function RateBar({ t }: { t: Tally | undefined }) {
  const r = t && t.answered ? t.correct / t.answered : null;
  return (
    <span className="rate">
      <span className="rate-bar"><span style={{ width: `${(r ?? 0) * 100}%` }} /></span>
      <span className="rate-text">{percent(t)}</span>
    </span>
  );
}

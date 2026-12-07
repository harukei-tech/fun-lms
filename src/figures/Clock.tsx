import type { FigureOf } from "../schema/figure";

/** アナログ時計。短い針は分に合わせて少しずつ進む（3じ30ぷん なら 3と4の間） */
export function Clock({ fig }: { fig: FigureOf<"clock"> }) {
  const hourDeg = (fig.hour % 12) * 30 + fig.minute * 0.5;
  const minuteDeg = fig.minute * 6;
  const R = 90;

  return (
    <svg className="fig-clock" viewBox="-100 -100 200 200" aria-hidden="true">
      <circle r={R + 6} className="clock-rim" />
      <circle r={R} className="clock-face" />
      {Array.from({ length: 60 }, (_, i) => {
        const major = i % 5 === 0;
        const a = (i * 6 * Math.PI) / 180;
        const r1 = major ? R - 11 : R - 6;
        return (
          <line
            key={i}
            x1={Math.sin(a) * r1}
            y1={-Math.cos(a) * r1}
            x2={Math.sin(a) * (R - 1)}
            y2={-Math.cos(a) * (R - 1)}
            className={major ? "clock-tick major" : "clock-tick"}
          />
        );
      })}
      {Array.from({ length: 12 }, (_, i) => {
        const n = i + 1;
        const a = (n * 30 * Math.PI) / 180;
        const r = R - 26;
        return (
          <text key={n} x={Math.sin(a) * r} y={-Math.cos(a) * r} className="clock-num" dominantBaseline="central" textAnchor="middle">
            {n}
          </text>
        );
      })}
      <line y1={10} y2={-46} transform={`rotate(${hourDeg})`} className="clock-hand hour" />
      <line y1={14} y2={-72} transform={`rotate(${minuteDeg})`} className="clock-hand minute" />
      <circle r={6} className="clock-pin" />
    </svg>
  );
}

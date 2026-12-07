import type { FigureOf } from "../schema/figure";

const MM = 6; // viewBox 上の 1mm の幅
const PAD = 18;

/** ものさしの上に、0 からテープを貼った図。cm の目盛りに数字、5mm に中くらいの目盛り */
export function Ruler({ fig }: { fig: FigureOf<"ruler"> }) {
  const cm = Math.min(16, Math.max(5, Math.ceil(fig.lengthMm / 10) + 2));
  const width = cm * 10 * MM + PAD * 2;
  const rulerY = 46;
  const rulerH = 62;

  return (
    <svg className="fig-ruler" viewBox={`0 0 ${width} ${rulerY + rulerH + 6}`} aria-hidden="true">
      {/* テープ */}
      <rect className="ruler-tape" x={PAD} y={8} width={fig.lengthMm * MM} height={30} rx={3} />
      <line className="ruler-guide" x1={PAD + fig.lengthMm * MM} y1={8} x2={PAD + fig.lengthMm * MM} y2={rulerY} />
      {/* ものさし */}
      <rect className="ruler-body" x={4} y={rulerY} width={width - 8} height={rulerH} rx={6} />
      {Array.from({ length: cm * 10 + 1 }, (_, mm) => {
        const x = PAD + mm * MM;
        const len = mm % 10 === 0 ? 26 : mm % 5 === 0 ? 18 : 11;
        return <line key={mm} className={mm % 10 === 0 ? "ruler-tick major" : "ruler-tick"} x1={x} y1={rulerY} x2={x} y2={rulerY + len} />;
      })}
      {Array.from({ length: cm + 1 }, (_, c) => (
        <text key={c} className="ruler-num" x={PAD + c * 10 * MM} y={rulerY + 46} textAnchor="middle">
          {c}
        </text>
      ))}
    </svg>
  );
}

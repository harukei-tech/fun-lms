import type { FigureOf } from "../schema/figure";

/** 目盛りの間隔：めもりが 10 本前後になるようにする */
export function barStep(max: number): number {
  for (const s of [1, 2, 5, 10, 20, 50, 100]) if (max / s <= 10) return s;
  return Math.ceil(max / 10);
}

/**
 * ぼうグラフ。読み取り問題なので、棒の上に数値は書かない（目盛りで読ませる）。
 * 1目盛りごとに横線を引く。
 */
export function Bar({ fig }: { fig: FigureOf<"bar"> }) {
  const max = Math.max(1, ...fig.values);
  const step = barStep(max);
  const top = Math.ceil(max / step) * step;
  const W = 360;
  const H = 240;
  const left = 44;
  const bottom = 34;
  const plotH = H - bottom - 26;
  const plotW = W - left - 12;
  const slot = plotW / fig.labels.length;
  const barW = Math.min(56, slot * 0.6);
  const y = (v: number) => H - bottom - (v / top) * plotH;

  return (
    <svg className="fig-bar" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <text className="bar-unit" x={4} y={14}>（{fig.unit}）</text>
      {Array.from({ length: top / step + 1 }, (_, i) => {
        const v = i * step;
        return (
          <g key={v}>
            <line className={v === 0 ? "bar-axis" : "bar-grid"} x1={left} x2={W - 12} y1={y(v)} y2={y(v)} />
            <text className="bar-tick" x={left - 8} y={y(v)} textAnchor="end" dominantBaseline="central">{v}</text>
          </g>
        );
      })}
      <line className="bar-axis" x1={left} x2={left} y1={y(0)} y2={y(top)} />
      {fig.labels.map((label, i) => {
        const cx = left + slot * (i + 0.5);
        const v = fig.values[i] ?? 0;
        return (
          <g key={label}>
            <rect className={`bar-rect bar-c${i % 5}`} x={cx - barW / 2} y={y(v)} width={barW} height={y(0) - y(v)} rx={3} />
            <text className="bar-label" x={cx} y={H - bottom + 22} textAnchor="middle">{label}</text>
          </g>
        );
      })}
    </svg>
  );
}

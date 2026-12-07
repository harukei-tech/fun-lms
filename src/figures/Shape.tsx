import type { FigureOf } from "../schema/figure";

/** 図形。頂点の数を数えやすいように、頂点に小さな点を打つ */
export function Shape({ fig }: { fig: FigureOf<"shape"> }) {
  const dots = (pts: [number, number][]) => pts.map(([x, y], i) => <circle key={i} className="shape-vertex" cx={x} cy={y} r={4} />);

  switch (fig.shape) {
    case "triangle": {
      const p: [number, number][] = [[100, 20], [180, 160], [20, 160]];
      return (
        <svg className="fig-shape" viewBox="0 0 200 180" aria-hidden="true">
          <polygon className="shape-fill" points={p.map((x) => x.join(",")).join(" ")} />
          {dots(p)}
        </svg>
      );
    }
    case "square": {
      const p: [number, number][] = [[30, 20], [170, 20], [170, 160], [30, 160]];
      return (
        <svg className="fig-shape" viewBox="0 0 200 180" aria-hidden="true">
          <polygon className="shape-fill" points={p.map((x) => x.join(",")).join(" ")} />
          {dots(p)}
        </svg>
      );
    }
    case "rectangle": {
      const p: [number, number][] = [[20, 40], [240, 40], [240, 150], [20, 150]];
      return (
        <svg className="fig-shape" viewBox="0 0 260 190" aria-hidden="true">
          <polygon className="shape-fill" points={p.map((x) => x.join(",")).join(" ")} />
          {dots(p)}
        </svg>
      );
    }
    case "circle":
      return (
        <svg className="fig-shape" viewBox="0 0 200 180" aria-hidden="true">
          <circle className="shape-fill" cx={100} cy={90} r={72} />
        </svg>
      );
    case "box": {
      // はこの形（直方体）。見えない辺は点線
      const f: [number, number][] = [[30, 70], [170, 70], [170, 170], [30, 170]];
      const d = [50, -45];
      const b = f.map(([x, y]) => [x + d[0], y + d[1]] as [number, number]);
      return (
        <svg className="fig-shape" viewBox="0 0 240 190" aria-hidden="true">
          <polygon className="shape-fill shape-side" points={[f[0], f[1], b[1], b[0]].map((x) => x.join(",")).join(" ")} />
          <polygon className="shape-fill shape-side2" points={[f[1], f[2], b[2], b[1]].map((x) => x.join(",")).join(" ")} />
          <polygon className="shape-fill" points={f.map((x) => x.join(",")).join(" ")} />
          <polyline className="shape-hidden" points={[f[3], b[3], b[0]].map((x) => x.join(",")).join(" ")} />
          <line className="shape-hidden" x1={b[3][0]} y1={b[3][1]} x2={b[2][0]} y2={b[2][1]} />
          {dots([...f, b[0], b[1], b[2]])}
        </svg>
      );
    }
  }
}

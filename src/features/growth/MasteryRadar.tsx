import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from "recharts";

export interface RadarDatum {
  domain: string;
  value: number;
}

/** 軸の名前。長いときはスペース・「・」のところで改行する（スマホで「かんじの かき」などが端で切れないように） */
function WrapTick({ x = 0, y = 0, payload, textAnchor }: { x?: number; y?: number; payload?: { value: string }; textAnchor?: string }) {
  const text = String(payload?.value ?? "");
  // 長い名前だけ、スペースと「・」のあとで改行する
  const words = text.length > 5 ? text.split(/ |(?<=・)/).filter(Boolean) : [text];
  const anchor = (textAnchor ?? "middle") as "start" | "middle" | "end";
  return (
    <g className="recharts-polar-angle-axis-tick">
      <text x={x} y={y} textAnchor={anchor} dominantBaseline="central">
        {words.map((w, i) => (
          <tspan key={i} x={x} dy={i === 0 ? `${-(words.length - 1) * 0.6}em` : "1.2em"}>{w}</tspan>
        ))}
      </text>
    </g>
  );
}

/** 熟練度のレーダーチャート（0〜100）。色は CSS 変数で付ける（ダークモード対応） */
export function MasteryRadar({ data, label }: { data: RadarDatum[]; label: string }) {
  return (
    <div className="radar-chart" role="img" aria-label={`${label}：${data.map((d) => `${d.domain} ${d.value}`).join("、")}`}>
      <ResponsiveContainer width="100%" height={300}>
        <RadarChart data={data} outerRadius="68%">
          <PolarGrid />
          <PolarAngleAxis dataKey="domain" tick={<WrapTick />} />
          <PolarRadiusAxis domain={[0, 100]} tickCount={5} angle={90} tick={false} axisLine={false} />
          <Radar dataKey="value" isAnimationActive={false} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

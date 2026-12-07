import type { Figure as FigureData } from "../schema/figure";
import { ArrayFig } from "./ArrayFig";
import { Bar } from "./Bar";
import { Clock } from "./Clock";
import { Count } from "./Count";
import { ImageFig } from "./ImageFig";
import { Ruler } from "./Ruler";
import { SafeSvg } from "./SafeSvg";
import { Shape } from "./Shape";

function Body({ fig }: { fig: FigureData }) {
  switch (fig.type) {
    case "clock":
      return <Clock fig={fig} />;
    case "count":
      return <Count fig={fig} />;
    case "array":
      return <ArrayFig fig={fig} />;
    case "ruler":
      return <Ruler fig={fig} />;
    case "shape":
      return <Shape fig={fig} />;
    case "bar":
      return <Bar fig={fig} />;
    case "image":
      return <ImageFig fig={fig} />;
    case "svg":
      return <SafeSvg fig={fig} />;
  }
}

/** 図の描画テンプレートの振り分け。alt は figure 全体の説明として読み上げに使う */
export function Figure({ fig }: { fig: FigureData }) {
  return (
    <figure className={`figure figure-${fig.type}`} role="img" aria-label={fig.alt}>
      <Body fig={fig} />
    </figure>
  );
}

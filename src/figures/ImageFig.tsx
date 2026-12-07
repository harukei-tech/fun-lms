import type { FigureOf } from "../schema/figure";

/** public/ 内の画像。src は public/ からの相対パス */
export function ImageFig({ fig }: { fig: FigureOf<"image"> }) {
  const src = import.meta.env.BASE_URL + fig.src.replace(/^\/+/, "");
  return <img className="fig-image" src={src} alt="" loading="lazy" />;
}

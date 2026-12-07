import { useMemo } from "react";
import type { FigureOf } from "../schema/figure";
import { sanitizeSvg } from "./sanitizeSvg";

export function SafeSvg({ fig }: { fig: FigureOf<"svg"> }) {
  const html = useMemo(() => sanitizeSvg(fig.svg), [fig.svg]);
  return <div className="fig-svg" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}

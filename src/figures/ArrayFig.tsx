import type { FigureOf } from "../schema/figure";
import { Item } from "./items";

/** 〇こずつ 〇れつ。1れつを横1行として並べる */
export function ArrayFig({ fig }: { fig: FigureOf<"array"> }) {
  return (
    <div className="fig-array" style={{ gridTemplateColumns: `repeat(${fig.cols}, auto)` }}>
      {Array.from({ length: fig.rows * fig.cols }, (_, i) => (
        <Item kind={fig.item} key={i} />
      ))}
    </div>
  );
}

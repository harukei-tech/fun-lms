import type { FigureOf } from "../schema/figure";
import { Item } from "./items";

/** まとまりごとに枠で囲む。5こずつ並べると数えやすい（10のまとまりの学習につながる） */
export function Count({ fig }: { fig: FigureOf<"count"> }) {
  return (
    <div className="fig-count">
      {fig.groups.map((n, gi) => (
        <div className="count-group" key={gi}>
          {Array.from({ length: Math.ceil(n / 5) }, (_, row) => (
            <div className="count-row" key={row}>
              {Array.from({ length: Math.min(5, n - row * 5) }, (_, i) => (
                <Item kind={fig.item} key={i} />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

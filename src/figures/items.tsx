import type { JSX } from "react";
import type { ItemKind } from "../schema/figure";

/**
 * 図のアイコン（シンプルなSVG）。絵文字は端末によって形や大きさが変わり、
 * 数えるときに見づらいことがあるので、SVGで描く。
 * 新しい item を足すときは schema/figure.ts の ITEM_KINDS にも追加する。
 */
const ICONS: Record<ItemKind, JSX.Element> = {
  apple: (
    <>
      <path d="M20 9 Q21 4 24 2" fill="none" stroke="#7a4a1e" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M21 8 Q28 3 32 7 Q27 11 21 8 Z" fill="#43b04a" />
      <path d="M20 11 C13 6 4 10 4 20 C4 30 12 38 20 35 C28 38 36 30 36 20 C36 10 27 6 20 11 Z" fill="#e8453c" />
      <ellipse cx="12" cy="18" rx="3" ry="5" fill="#fff" opacity="0.35" />
    </>
  ),
  star: (
    <path
      d="M20 2 L25.3 13.1 L37.5 14.5 L28.5 22.8 L30.9 34.9 L20 28.9 L9.1 34.9 L11.5 22.8 L2.5 14.5 L14.7 13.1 Z"
      fill="#ffc72c"
      stroke="#e29a00"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  ),
  block: (
    <>
      <rect x="4" y="6" width="32" height="30" rx="5" fill="#3a7bec" />
      <rect x="4" y="6" width="32" height="8" rx="4" fill="#6fa2ff" />
      <circle cx="13" cy="6" r="3.5" fill="#6fa2ff" />
      <circle cx="27" cy="6" r="3.5" fill="#6fa2ff" />
    </>
  ),
  car: (
    <>
      <path d="M3 27 V21 Q3 18 6 18 L11 17 L15 10 Q16 9 18 9 H27 Q29 9 30 11 L33 17 Q37 18 37 22 V27 Z" fill="#2fb36d" />
      <path d="M16.5 11.5 H22 V17 H13.5 Z M24 11.5 H28 L30.5 17 H24 Z" fill="#cdeffd" />
      <circle cx="11" cy="28" r="5" fill="#333" />
      <circle cx="11" cy="28" r="2" fill="#ccc" />
      <circle cx="29" cy="28" r="5" fill="#333" />
      <circle cx="29" cy="28" r="2" fill="#ccc" />
    </>
  ),
  fish: (
    <>
      <path d="M28 20 L38 11 L37 29 Z" fill="#ff9a3c" />
      <ellipse cx="18" cy="20" rx="15" ry="10" fill="#ff7a1a" />
      <circle cx="10" cy="18" r="2.6" fill="#fff" />
      <circle cx="10" cy="18" r="1.3" fill="#222" />
      <path d="M17 13 Q20 20 17 27" fill="none" stroke="#ffb46e" strokeWidth="2" />
    </>
  ),
};

export const ITEM_LABEL: Record<ItemKind, string> = {
  apple: "りんご",
  star: "ほし",
  block: "ブロック",
  car: "くるま",
  fish: "さかな",
};

export function Item({ kind }: { kind: ItemKind }) {
  return (
    <svg className="fig-item" viewBox="0 0 40 40" aria-hidden="true">
      {ICONS[kind]}
    </svg>
  );
}

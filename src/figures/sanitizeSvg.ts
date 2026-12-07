import DOMPurify from "dompurify";

/**
 * 自由SVGのサニタイズ。script・イベント属性は DOMPurify が除去する。
 * さらに外部参照や埋め込みになりうる要素（image / use / a / foreignObject / style）も禁止する。
 */
export function sanitizeSvg(svg: string): string {
  return DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ["image", "use", "a", "foreignObject", "style", "script"],
    FORBID_ATTR: ["href", "xlink:href", "style"],
  });
}

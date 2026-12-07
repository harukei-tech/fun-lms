// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { sanitizeSvg } from "../figures/sanitizeSvg";
import { barStep } from "../figures/Bar";

describe("sanitizeSvg", () => {
  it("script・イベント属性・外部参照を取り除く", () => {
    const dirty = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="alert(1)">
      <script>alert(1)</script>
      <image href="https://evil.example/x.png" />
      <use href="https://evil.example/s.svg#a" />
      <a href="javascript:alert(1)"><text>link</text></a>
      <foreignObject><div>x</div></foreignObject>
      <rect width="5" height="5" fill="currentColor" style="background:url(https://evil.example)" />
    </svg>`;
    const clean = sanitizeSvg(dirty);
    expect(clean).toContain("<rect");
    expect(clean).not.toMatch(/script|onload|<image|<use|<a |foreignObject|evil\.example|style=/i);
  });

  it("サンプルの構成図は描画に必要な要素が残る", () => {
    const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 20'><rect x='1' y='1' width='20' height='10'/><line x1='0' y1='0' x2='5' y2='5'/><text x='5' y='5'>FW1</text></svg>";
    const clean = sanitizeSvg(svg);
    expect(clean).toContain("viewBox");
    expect(clean).toContain("FW1");
    expect(clean).toContain("<line");
  });
});

describe("barStep", () => {
  it.each([
    [8, 1],
    [10, 1],
    [15, 2],
    [40, 5],
    [100, 10],
  ])("最大 %i → 目盛り %i", (max, step) => expect(barStep(max)).toBe(step));
});

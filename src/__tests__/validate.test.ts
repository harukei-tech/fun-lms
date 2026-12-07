import { describe, expect, it } from "vitest";
import domainsJson from "../../data/domains.json";
import samples from "../../data/questions/sample-questions.json";
import { DomainsSchema } from "../schema/question";
import { validateQuestions } from "../schema/validate";

const domains = DomainsSchema.parse(domainsJson);
const base = samples[1]; // k-0002（count の図）
const run = (...qs: unknown[]) => validateQuestions([{ source: "test", data: qs }], domains);

describe("validateQuestions", () => {
  it("サンプル問題はすべて有効", () => {
    const r = validateQuestions([{ source: "sample", data: samples }], domains);
    expect(r.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(r.valid).toHaveLength(samples.length);
  });

  it("answer が choices にないとエラー", () => {
    const r = run({ ...base, answer: "99こ" });
    expect(r.valid).toHaveLength(0);
    expect(r.issues).toContainEqual(expect.objectContaining({ questionRef: "k-0002", field: "answer", level: "error" }));
  });

  it("kid の問題に grade（学年）がないとエラー。範囲外もエラー", () => {
    const { grade: _omit, ...noGrade } = base as typeof base & { grade?: number };
    void _omit;
    expect(run(noGrade).issues).toContainEqual(expect.objectContaining({ field: "grade", level: "error" }));
    expect(run({ ...base, grade: 7 }).valid).toHaveLength(0);
    expect(run({ ...base, grade: 1 }).valid).toHaveLength(1);
  });

  it("domains.json にない domain はエラー", () => {
    const r = run({ ...base, domain: "ずけい" });
    expect(r.issues).toContainEqual(expect.objectContaining({ field: "domain", level: "error" }));
  });

  it("図の値の範囲外はどの項目かわかる", () => {
    const r = run({ ...samples[0], figure: { type: "clock", hour: 13, minute: 0, alt: "x" } });
    expect(r.issues).toContainEqual(expect.objectContaining({ questionRef: "k-0001", field: "figure.hour" }));
  });

  it("figure の alt は必須", () => {
    const r = run({ ...base, figure: { type: "count", item: "apple", groups: [1, 2] } });
    expect(r.issues).toContainEqual(expect.objectContaining({ field: "figure.alt" }));
  });

  it("count の合計は20以下", () => {
    const r = run({ ...base, figure: { type: "count", item: "apple", groups: [15, 6], alt: "x" } });
    expect(r.issues).toContainEqual(expect.objectContaining({ field: "figure.groups" }));
  });

  it("公開済みの id は mode と一致した形式", () => {
    expect(run({ ...base, id: "a-0099" }).issues).toContainEqual(expect.objectContaining({ field: "id", level: "error" }));
    expect(run({ ...base, id: "tmp-001" }).valid).toHaveLength(0);
    expect(run({ ...base, id: "tmp-001", status: "draft" }).valid).toHaveLength(1);
  });

  it("adult は explanation 必須、kid の hint なしは警告だけ", () => {
    const { explanation: _e, ...adultNoExp } = samples[7];
    expect(run(adultNoExp).issues).toContainEqual(expect.objectContaining({ field: "explanation", level: "error" }));
    const { hint: _h, ...kidNoHint } = base;
    const r = run(kidNoHint);
    expect(r.valid).toHaveLength(1);
    expect(r.issues).toContainEqual(expect.objectContaining({ field: "hint", level: "warning" }));
  });

  it("id の重複はエラー（ファイルをまたいでも）", () => {
    const r = validateQuestions([{ source: "a.json", data: [base] }, { source: "b.json", data: [base] }], domains);
    expect(r.valid).toHaveLength(1);
    expect(r.issues).toContainEqual(expect.objectContaining({ source: "b.json", field: "id" }));
  });

  it("配列でないファイルはエラー", () => {
    const r = validateQuestions([{ source: "x.json", data: { id: "k-0001" } }], domains);
    expect(r.issues[0]).toMatchObject({ source: "x.json", level: "error" });
  });
});

import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { sha256Hex } from "../engine/sha256";
import { approveQuestion, canonical, nextOfficialId, parsePasted, toExportJson } from "../engine/approve";
import { buildBank, repoKey } from "../data/questionBank";
import { QuestionSchema } from "../schema/question";
import type { LocalEntry } from "../storage/drafts";
import samples from "../../data/questions/sample-questions.json";

const draft = { ...samples[1], id: "tmp-001", status: "draft" };
const entry = (key: string, raw: unknown): LocalEntry => ({ key, raw, createdAt: 0, updatedAt: 0 });

describe("sha256", () => {
  it.each(["", "abc", "salt:1234", "日本語のPIN", "x".repeat(200)])("node:crypto と一致（%s）", (s) => {
    expect(sha256Hex(s)).toBe(createHash("sha256").update(s).digest("hex"));
  });
});

describe("approve", () => {
  it("次の正式IDは、その mode の最大番号 + 1", () => {
    expect(nextOfficialId("kid", ["k-0001", "k-0016", "a-0099", "tmp-001"])).toBe("k-0017");
    expect(nextOfficialId("adult", [])).toBe("a-0001");
  });

  it("tmp の id には新しいIDを振り、status を published にする", () => {
    const q = QuestionSchema.parse(draft);
    const a = approveQuestion(q, ["k-0001", "k-0016"], new Set(["k-0001"]));
    expect(a).toMatchObject({ id: "k-0017", status: "published" });
  });

  it("正式な形式で重ならない id はそのまま、重なれば振り直す", () => {
    const q = QuestionSchema.parse({ ...draft, id: "k-0007" });
    expect(approveQuestion(q, ["k-0007", "k-0016"], new Set()).id).toBe("k-0007");
    expect(approveQuestion(q, ["k-0007", "k-0016"], new Set(["k-0007"])).id).toBe("k-0017");
    // mode と合わない接頭辞も振り直す
    expect(approveQuestion(QuestionSchema.parse({ ...draft, id: "a-0001" }), ["k-0016"], new Set()).id).toBe("k-0017");
  });

  it("エクスポートは項目の順番をそろえ、id 順に並べる", () => {
    const q = QuestionSchema.parse({ ...samples[0] });
    expect(Object.keys(canonical(q))[0]).toBe("id");
    const json = JSON.parse(toExportJson([QuestionSchema.parse(samples[2]), q]));
    expect(json.map((x: { id: string }) => x.id)).toEqual(["k-0001", "k-0003"]);
  });
});

describe("parsePasted", () => {
  it("```json の囲み・1問だけ・不正なJSON", () => {
    expect(parsePasted('説明\n```json\n[{"a":1}]\n```\n')).toEqual({ items: [{ a: 1 }] });
    expect(parsePasted('{"a":1}')).toEqual({ items: [{ a: 1 }] });
    expect(parsePasted("[1,")).toHaveProperty("error");
    expect(parsePasted("  ")).toHaveProperty("error");
  });
});

describe("buildBank", () => {
  it("端末の下書きは出題されない。tmp の id が重なってもよい", () => {
    const b = buildBank([entry("x", draft), entry("y", draft)]);
    expect(b.entries.filter((e) => e.source === "local").every((e) => e.state === "active")).toBe(true);
    expect(b.questions.filter((q) => q.id === "tmp-001")).toHaveLength(2);
  });

  it("リポジトリの下書きを端末で承認すると置きかわる", () => {
    const k7 = samples.find((s) => s.id === "k-0007")!;
    const b = buildBank([entry("x", { ...k7, status: "published" })]);
    expect(b.entries.find((e) => e.key === repoKey("k-0007"))?.state).toBe("superseded");
    expect(b.questions.find((q) => q.id === "k-0007")?.status).toBe("published");
  });

  it("リポジトリに公開済みの同じ id があれば、端末の方は反映済み", () => {
    const b = buildBank([entry("x", samples[0])]);
    expect(b.entries.find((e) => e.key === "x")?.state).toBe("superseded");
    expect(b.questions.filter((q) => q.id === "k-0001")).toHaveLength(1);
  });

  it("端末の公開済みどうしで id が重なれば2つ目は重複", () => {
    const q = { ...draft, id: "k-9900", status: "published" };
    const b = buildBank([entry("x", q), entry("y", q)]);
    expect(b.entries.find((e) => e.key === "y")?.state).toBe("duplicate");
  });

  it("エラーのある下書きは invalid として一覧に残る", () => {
    const b = buildBank([entry("x", { ...draft, answer: "ない" })]);
    const e = b.entries.find((x) => x.key === "x")!;
    expect(e.state).toBe("invalid");
    expect(e.issues.some((i) => i.field === "answer")).toBe(true);
  });
});

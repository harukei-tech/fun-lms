/**
 * 問題の生成：依頼 → AI → アプリと同じ検証 → エラーがあれば1回だけ直してもらう。
 * AI の呼び出し方（Claude Code CLI など）は Model として外から渡す（generator/claudeCli.ts）。
 */
import { z } from "zod";
import type { Domains, Mode } from "../src/schema/question";
import { validateQuestions, type ValidationIssue } from "../src/schema/validate";
import { mockOutput } from "./mock";
import { systemPrompt, userPrompt } from "./prompt";
import { GenOutputSchema, type GenerateRequest, type GenOutput } from "./schemas";

export const MODEL = "claude-opus-5-5";

/**
 * AI に返してもらう形（JSON Schema）。Claude Code の --json-schema に渡す。
 * Claude Code の検証は 2020-12 版の $schema を読めない（"no schema with key or ref"）ので、
 * draft-07 の形で作り、$schema の宣言は付けない。
 */
export const GEN_OUTPUT_JSON_SCHEMA: Record<string, unknown> = (() => {
  const schema = z.toJSONSchema(GenOutputSchema, { target: "draft-7" }) as Record<string, unknown>;
  delete schema.$schema;
  return schema;
})();

export interface GeneratedItem {
  /** 問題の生データ（id は tmp-001 …、status は draft） */
  raw: Record<string, unknown>;
  issues: ValidationIssue[];
}

export interface GenerateResult {
  items: GeneratedItem[];
  note: string;
  /** 1回目にエラーがあり、AI に直してもらったか */
  repaired: boolean;
  model: string;
}

export class GenerateError extends Error {
  constructor(message: string, readonly status = 500) {
    super(message);
  }
}

/** AI の出力を、アプリの問題の形にする（null の項目は省く） */
export function toRawQuestions(out: GenOutput, mode: Mode): Record<string, unknown>[] {
  return out.questions.map((q, i) => {
    const raw: Record<string, unknown> = {
      id: `tmp-${String(i + 1).padStart(3, "0")}`,
      status: "draft",
      mode,
      subject: q.subject,
      domain: q.domain,
      unit: q.unit,
      tags: q.tags,
      difficulty: q.difficulty,
      ...(q.grade != null ? { grade: q.grade } : {}),
      question: q.question,
    };
    if (q.figure) raw.figure = q.figure;
    raw.choices = q.choices;
    raw.answer = q.answer;
    if (q.hint) raw.hint = q.hint;
    if (q.explanation) raw.explanation = q.explanation;
    return raw;
  });
}

export function checkItems(raws: Record<string, unknown>[], domains: Domains): GeneratedItem[] {
  return raws.map((raw) => ({ raw, issues: validateQuestions([{ source: "AI", data: [raw] }], domains).issues }));
}

const hasErrors = (items: GeneratedItem[]) => items.some((it) => it.issues.some((i) => i.level === "error"));

function describeErrors(items: GeneratedItem[]): string {
  return items
    .flatMap((it, n) => it.issues.filter((i) => i.level === "error").map((i) => `- ${n + 1}問目の ${i.field}：${i.message}`))
    .join("\n");
}

/** AI を1回呼ぶ。system はルール、prompt は依頼。返り値は JSON（形はまだ確かめていない） */
export type Model = (input: { system: string; prompt: string }) => Promise<unknown>;

export interface GenerateDeps {
  model?: Model;
  mock?: boolean;
}

export async function generateQuestions(req: GenerateRequest, domains: Domains, units: string[], deps: GenerateDeps): Promise<GenerateResult> {
  if (deps.mock) {
    const out = mockOutput(req);
    return { items: checkItems(toRawQuestions(out, req.mode), domains), note: out.note, repaired: false, model: "mock" };
  }
  const model = deps.model;
  if (!model) throw new GenerateError("AIが設定されていません", 503);

  const system = systemPrompt(domains);
  const ask = async (prompt: string): Promise<GenOutput> => {
    const parsed = GenOutputSchema.safeParse(await model({ system, prompt }));
    if (!parsed.success) throw new GenerateError("AIの出力を読み取れませんでした。もう一度試してください。", 502);
    return parsed.data;
  };

  const request = userPrompt(req, units);
  let out = await ask(request);
  let items = checkItems(toRawQuestions(out, req.mode), domains);
  let repaired = false;

  // エラーがあれば1回だけ、前の出力とエラーの内容を伝えて直してもらう
  if (hasErrors(items)) {
    out = await ask(
      `${request}\n\n<previous_output>\n${JSON.stringify(out)}\n</previous_output>\n\n` +
        `上の出力をアプリで検証したところ、次のエラーが見つかりました。エラーを直して、${out.questions.length}問すべてをもう一度出力してください。\n${describeErrors(items)}`,
    );
    items = checkItems(toRawQuestions(out, req.mode), domains);
    repaired = true;
  }
  return { items, note: out.note, repaired, model: MODEL };
}

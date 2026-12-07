import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Domains, Mode } from "../src/schema/question";
import { validateQuestions, type ValidationIssue } from "../src/schema/validate";
import { mockOutput } from "./mock";
import { systemPrompt, userPrompt } from "./prompt";
import { GenOutputSchema, type GenerateRequest, type GenOutput } from "./schemas";

export const MODEL = "claude-opus-5-5";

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

export interface GenerateDeps {
  client?: Anthropic;
  mock?: boolean;
}

export async function generateQuestions(req: GenerateRequest, domains: Domains, units: string[], deps: GenerateDeps): Promise<GenerateResult> {
  if (deps.mock) {
    const out = mockOutput(req);
    return { items: checkItems(toRawQuestions(out, req.mode), domains), note: out.note, repaired: false, model: "mock" };
  }
  const client = deps.client;
  if (!client) throw new GenerateError("AIのAPIキーが設定されていません（.env の ANTHROPIC_API_KEY）", 503);

  const system = systemPrompt(domains);
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: userPrompt(req, units) }];

  const ask = async () => {
    const res = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      // 正しさが大事なので effort は high（Opus 5.5 の既定は medium）
      output_config: { effort: "high", format: betaZodOutputFormat(GenOutputSchema) },
      // ルール部分はどの依頼でも同じなので、キャッシュする
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages,
      // 安全のための判定で断られたとき、別のモデルで続ける
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    if (res.stop_reason === "refusal") throw new GenerateError("この要望では問題を作れませんでした。言い方を変えてみてください。", 422);
    if (res.stop_reason === "max_tokens") throw new GenerateError("問題が長すぎて途中で切れました。問題数を減らしてください。", 422);
    if (!res.parsed_output) throw new GenerateError("AIの出力を読み取れませんでした。もう一度試してください。", 502);
    return res;
  };

  const first = await ask();
  let out = first.parsed_output!;
  let items = checkItems(toRawQuestions(out, req.mode), domains);
  let repaired = false;

  // エラーがあれば1回だけ、エラーの内容を伝えて直してもらう
  if (hasErrors(items)) {
    messages.push({ role: "assistant", content: first.content });
    messages.push({
      role: "user",
      content: `アプリの検証で次のエラーが見つかりました。エラーを直して、${out.questions.length}問すべてをもう一度出力してください。\n${describeErrors(items)}`,
    });
    const second = await ask();
    out = second.parsed_output!;
    items = checkItems(toRawQuestions(out, req.mode), domains);
    repaired = true;
  }
  return { items, note: out.note, repaired, model: MODEL };
}

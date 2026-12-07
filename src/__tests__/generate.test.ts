import { describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import domainsJson from "../../data/domains.json";
import { DomainsSchema } from "../schema/question";
import { generateQuestions, GenerateError, toRawQuestions } from "../../server/generate";
import { handle } from "../../server/handler";
import { mockOutput } from "../../server/mock";
import { systemPrompt, userPrompt } from "../../server/prompt";
import type { GenerateRequest, GenOutput } from "../../server/schemas";

const domains = DomainsSchema.parse(domainsJson);
const kidReq: GenerateRequest = { mode: "kid", request: "とけいの問題", count: 3, difficulty: 0 };

/** client.beta.messages.parse だけを持つ、にせのクライアント（APIは呼ばない） */
function fakeClient(outputs: (GenOutput | "refusal")[]) {
  const calls: unknown[] = [];
  const client = {
    beta: {
      messages: {
        parse: async (params: unknown) => {
          const p = params as { messages: unknown[] };
          calls.push({ ...p, messages: [...p.messages] });
          const o = outputs.shift()!;
          if (o === "refusal") return { stop_reason: "refusal", parsed_output: null, content: [] };
          return { stop_reason: "end_turn", parsed_output: o, content: [{ type: "text", text: JSON.stringify(o) }] };
        },
      },
    },
  } as unknown as Anthropic;
  return { client, calls };
}

describe("toRawQuestions", () => {
  it("tmp の id・draft・mode を付け、null の項目は省く", () => {
    const raws = toRawQuestions(mockOutput(kidReq), "kid");
    expect(raws[0]).toMatchObject({ id: "tmp-001", status: "draft", mode: "kid" });
    expect(raws[2]).not.toHaveProperty("figure");
    expect(raws[0]).not.toHaveProperty("explanation");
  });
});

describe("generateQuestions", () => {
  it("モック：エラーのある問題には issues が付く", async () => {
    const r = await generateQuestions(kidReq, domains, [], { mock: true });
    expect(r.items).toHaveLength(3);
    expect(r.items[0].issues).toEqual([]);
    expect(r.items[2].issues.some((i) => i.field === "domain")).toBe(true);
  });

  it("エラーがあれば1回だけ直してもらう（エラー内容とAIの前の出力を渡す）", async () => {
    const bad = mockOutput(kidReq);
    const fixed: GenOutput = { ...bad, questions: bad.questions.map((q) => ({ ...q, domain: q.domain === "かたち" ? "図形" : q.domain })) };
    const { client, calls } = fakeClient([bad, fixed]);
    const r = await generateQuestions(kidReq, domains, ["時こくと時間"], { client });
    expect(r.repaired).toBe(true);
    expect(r.items.every((it) => it.issues.length === 0)).toBe(true);
    expect(calls).toHaveLength(2);
    const second = calls[1] as { messages: { role: string; content: unknown }[] };
    expect(second.messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(String(second.messages[2].content)).toContain("3問目の domain");
  });

  it("エラーがなければ1回で終わる。モデル・effort・フォールバック・キャッシュの設定", async () => {
    const good = mockOutput({ ...kidReq, count: 2 });
    const { client, calls } = fakeClient([good]);
    const r = await generateQuestions({ ...kidReq, count: 2 }, domains, [], { client });
    expect(r.repaired).toBe(false);
    const p = calls[0] as Record<string, unknown>;
    expect(p.model).toBe("claude-opus-5-5");
    expect(p.fallbacks).toBe("default");
    expect((p.output_config as { effort: string }).effort).toBe("high");
    expect(JSON.stringify(p.system)).toContain("ephemeral");
  });

  it("断られたらわかりやすいエラー", async () => {
    const { client } = fakeClient(["refusal"]);
    await expect(generateQuestions(kidReq, domains, [], { client })).rejects.toBeInstanceOf(GenerateError);
  });

  it("APIキーがなければ 503", async () => {
    await expect(generateQuestions(kidReq, domains, [], {})).rejects.toMatchObject({ status: 503 });
  });
});

describe("prompt", () => {
  it("domain の一覧と、要望・既存の問題が入る", () => {
    expect(systemPrompt(domains)).toContain("kid / さんすう：数と計算、図形、測定、データの活用");
    const u = userPrompt({ ...kidReq, existing: ["とけいは なんじ？"] }, ["時こくと時間"]);
    expect(u).toContain("<request>\nとけいの問題\n</request>");
    expect(u).toContain("時こくと時間");
    expect(u).toContain("とけいは なんじ？");
  });
});

describe("handler", () => {
  const post = (body: unknown, env = {}, headers: Record<string, string> = {}) =>
    handle(new Request("http://x/api/generate", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", ...headers } }), env);

  it("入力のチェック", async () => {
    const r = await post({ ...kidReq, count: 99 }, { MOCK_AI: "1" });
    expect(r.status).toBe(400);
    expect((await post({ ...kidReq, request: " " }, { MOCK_AI: "1" })).status).toBe(400);
  });

  it("モックで生成できる", async () => {
    const r = await post(kidReq, { MOCK_AI: "1" });
    expect(r.status).toBe(200);
    expect((await r.json()).items).toHaveLength(3);
  });

  it("ACCESS_TOKEN を設定するとトークンが必要", async () => {
    expect((await post(kidReq, { MOCK_AI: "1", ACCESS_TOKEN: "s" })).status).toBe(401);
    expect((await post(kidReq, { MOCK_AI: "1", ACCESS_TOKEN: "s" }, { "x-access-token": "s" })).status).toBe(200);
  });

  it("status", async () => {
    const r = await handle(new Request("http://x/api/status"), {});
    expect(await r.json()).toEqual({ ready: false, mock: false });
  });
});

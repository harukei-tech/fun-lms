import { describe, expect, it } from "vitest";
import domainsJson from "../../data/domains.json";
import { DomainsSchema } from "../schema/question";
import { claudeCliModel, cliArgs, readCliOutput, type Runner } from "../../generator/claudeCli";
import { generateQuestions, GenerateError, toRawQuestions, type Model } from "../../generator/generate";
import { mockOutput } from "../../generator/mock";
import { systemPrompt, userPrompt } from "../../generator/prompt";
import type { GenerateRequest, GenOutput } from "../../generator/schemas";
import { createRegistrar, readTunnelHost, REFRESH_MS } from "../../generator/register";
import { createGenerator, parseOrigins, type ServiceEnv, type Via } from "../../generator/service";

const domains = DomainsSchema.parse(domainsJson);
const kidReq: GenerateRequest = { mode: "kid", request: "とけいの問題", count: 3, difficulty: 0 };

/** 決まった出力を順に返す、にせの AI（呼ばれた内容を記録する） */
function fakeModel(outputs: unknown[]) {
  const calls: { system: string; prompt: string }[] = [];
  const model: Model = async (input) => {
    calls.push(input);
    return outputs.shift();
  };
  return { model, calls };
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

  it("エラーがあれば1回だけ直してもらう（前の出力とエラー内容を渡す）", async () => {
    const bad = mockOutput(kidReq);
    const fixed: GenOutput = { ...bad, questions: bad.questions.map((q) => ({ ...q, domain: q.domain === "かたち" ? "図形" : q.domain })) };
    const { model, calls } = fakeModel([bad, fixed]);
    const r = await generateQuestions(kidReq, domains, ["時こくと時間"], { model });
    expect(r.repaired).toBe(true);
    expect(r.items.every((it) => it.issues.length === 0)).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[1].prompt).toContain("3問目の domain");
    expect(calls[1].prompt).toContain("<previous_output>");
    expect(calls[1].prompt).toContain("時こくと時間");
    expect(calls[0].system).toBe(systemPrompt(domains));
  });

  it("エラーがなければ1回で終わる", async () => {
    const { model, calls } = fakeModel([mockOutput({ ...kidReq, count: 2 })]);
    const r = await generateQuestions({ ...kidReq, count: 2 }, domains, [], { model });
    expect(r.repaired).toBe(false);
    expect(r.model).toBe("claude-opus-5-5");
    expect(calls).toHaveLength(1);
  });

  it("出力の形がちがえば 502、AI が無ければ 503", async () => {
    const { model } = fakeModel([{ questions: "x" }]);
    await expect(generateQuestions(kidReq, domains, [], { model })).rejects.toMatchObject({ status: 502 });
    await expect(generateQuestions(kidReq, domains, [], {})).rejects.toMatchObject({ status: 503 });
  });
});

describe("Claude Code CLI", () => {
  const ok = (body: unknown) => ({ code: 0, stdout: JSON.stringify(body), stderr: "" });

  it("ツールなし・モデル・effort・構造化出力のスキーマを指定する", () => {
    const args = cliArgs("SYSTEM");
    const value = (flag: string) => args[args.indexOf(flag) + 1];
    expect(args[0]).toBe("-p");
    expect(value("--tools")).toBe("");
    expect(value("--model")).toBe("claude-opus-5-5");
    expect(value("--effort")).toBe("high");
    expect(value("--output-format")).toBe("json");
    expect(value("--system-prompt")).toBe("SYSTEM");
    const schema = JSON.parse(value("--json-schema"));
    expect(schema.properties).toHaveProperty("questions");
    // Claude Code は 2020-12 版の $schema を読めない（"no schema with key or ref"）。宣言は付けない
    expect(schema).not.toHaveProperty("$schema");
    expect(JSON.stringify(schema)).not.toContain("2020-12");
    expect(args).toContain("--no-session-persistence");
    // --bare は OAuth のトークンを読まないので使わない
    expect(args).not.toContain("--bare");
  });

  it("構造化出力を取り出す。無ければ本文を JSON として読む", () => {
    expect(readCliOutput(ok({ type: "result", subtype: "success", is_error: false, result: "", structured_output: { a: 1 } }))).toEqual({ a: 1 });
    expect(readCliOutput(ok({ type: "result", subtype: "success", is_error: false, result: "{\"a\":2}" }))).toEqual({ a: 2 });
    expect(() => readCliOutput(ok({ type: "result", subtype: "success", result: "ふつうの文章" }))).toThrow(GenerateError);
  });

  it("ログインできない・上限・そのほかの失敗を、わかる言葉で返す", () => {
    const fail = (result: string) => () => readCliOutput(ok({ type: "result", subtype: "success", is_error: true, result }));
    expect(fail("Invalid API key · Please run /login")).toThrow(expect.objectContaining({ status: 503 }));
    expect(fail("Claude usage limit reached")).toThrow(expect.objectContaining({ status: 429 }));
    expect(fail("something broke")).toThrow(expect.objectContaining({ status: 502 }));
    expect(() => readCliOutput({ code: 1, stdout: "", stderr: "Not logged in. Please run /login" })).toThrow(expect.objectContaining({ status: 503 }));
    expect(() => readCliOutput(ok({ type: "result", subtype: "error_max_turns" }))).toThrow(expect.objectContaining({ status: 502 }));
  });

  it("依頼は標準入力で渡す", async () => {
    const seen: { args: string[]; stdin: string }[] = [];
    const run: Runner = async (args, stdin) => {
      seen.push({ args, stdin });
      return ok({ type: "result", subtype: "success", is_error: false, structured_output: { x: 1 } });
    };
    expect(await claudeCliModel(run)({ system: "S", prompt: "P" })).toEqual({ x: 1 });
    expect(seen[0].stdin).toBe("P");
  });
});

describe("問題生成サービス", () => {
  const ORIGIN = "https://fun-lms.example.workers.dev";
  const TOKEN = "t".repeat(40);
  const env = (extra: Partial<ServiceEnv> = {}): ServiceEnv => ({ allowedOrigins: [ORIGIN, "http://localhost:5173"], mock: true, token: TOKEN, ...extra });
  const req = (path: string, init: { method?: string; origin?: string | null; host?: string; body?: unknown; type?: string; auth?: string } = {}) => {
    const headers: Record<string, string> = { host: init.host ?? "localhost:8788" };
    if (init.origin !== null) headers.origin = init.origin ?? ORIGIN;
    if (init.body !== undefined) headers["content-type"] = init.type ?? "application/json";
    if (init.auth) headers.authorization = init.auth;
    return new Request(`http://localhost:8788${path}`, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  };
  /** 作り始めて、終わるまで聞く */
  async function runJob(g: ReturnType<typeof createGenerator>, body: unknown, via: Via = "local", auth?: string) {
    const started = await g.handle(req("/jobs", { body, auth }), via);
    expect(started.status).toBe(202);
    const { id } = (await started.json()) as { id: string };
    for (;;) {
      const r = await g.handle(req(`/jobs/${id}`, { auth }), via);
      const v = (await r.json()) as { state: string };
      if (v.state !== "running") return v as { state: string; result?: { items: unknown[] }; error?: string; status?: number };
      await new Promise((res) => setTimeout(res, 0));
    }
  }

  it("許可した画面からなら status を返し、CORS ヘッダーを付ける", async () => {
    const r = await createGenerator(env()).handle(req("/status"));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ready: true, mock: true });
    expect(r.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    const noModel = await createGenerator(env({ mock: false })).handle(req("/status"));
    expect(await noModel.json()).toEqual({ ready: false, mock: false });
  });

  it("許可していない画面・Origin なし・localhost 以外の Host は 403", async () => {
    const g = createGenerator(env());
    for (const r of [
      req("/status", { origin: "https://evil.example" }),
      req("/status", { origin: null }),
      req("/status", { host: "evil.example:8788" }),
      req("/jobs", { origin: "https://evil.example", body: kidReq }),
      // 合言葉を付けても、この PC のブラウザ用の口では Origin・Host の確認は変わらない
      req("/status", { host: "x.trycloudflare.com", auth: `Bearer ${TOKEN}` }),
    ]) {
      const res = await g.handle(r);
      expect(res.status).toBe(403);
      expect(res.headers.get("access-control-allow-origin")).toBeNull();
    }
  });

  it("事前確認（プリフライト）に答える。公開サイトから localhost を呼ぶための許可も返す", async () => {
    const r = await createGenerator(env()).handle(req("/jobs", { method: "OPTIONS" }));
    expect(r.status).toBe(204);
    expect(r.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(r.headers.get("access-control-allow-headers")).toBe("content-type");
    expect(r.headers.get("access-control-allow-private-network")).toBe("true");
  });

  it("作り始めて、できたかを聞く形で生成できる。JSON 以外・形のちがう依頼は受け付けない", async () => {
    const g = createGenerator(env());
    const done = await runJob(g, kidReq);
    expect(done.state).toBe("done");
    expect(done.result!.items).toHaveLength(3);
    expect((await g.handle(req("/jobs", { body: kidReq, type: "text/plain" }))).status).toBe(415);
    expect((await g.handle(req("/jobs", { body: { ...kidReq, count: 99 } }))).status).toBe(400);
    expect((await g.handle(req("/jobs", { body: { ...kidReq, request: " " } }))).status).toBe(400);
    expect((await g.handle(req("/jobs/nai"))).status).toBe(404);
  });

  it("AI の失敗は、ジョブのエラーとして返す。AI が無ければ作り始めない", async () => {
    const broken: Model = async () => ({ wrong: true });
    expect(await runJob(createGenerator(env({ mock: false, model: broken })), kidReq)).toMatchObject({ state: "error", status: 502 });
    expect((await createGenerator(env({ mock: false })).handle(req("/jobs", { body: kidReq }))).status).toBe(503);
  });

  it("同時に作るのは1件だけ", async () => {
    let release!: () => void;
    const slow: Model = () => new Promise((resolve) => (release = () => resolve(mockOutput({ ...kidReq, count: 1 }))));
    const g = createGenerator(env({ mock: false, model: slow }));
    const first = await g.handle(req("/jobs", { body: { ...kidReq, count: 1 } }));
    expect(first.status).toBe(202);
    const { id } = (await first.json()) as { id: string };
    await new Promise((r) => setTimeout(r, 0));
    expect((await g.handle(req("/jobs", { body: kidReq }))).status).toBe(429);
    expect(await (await g.handle(req(`/jobs/${id}`))).json()).toMatchObject({ state: "running" });
    release();
    await new Promise((r) => setTimeout(r, 0));
    expect(await (await g.handle(req(`/jobs/${id}`))).json()).toMatchObject({ state: "done" });
    // 終われば次を受け付ける
    expect((await g.handle(req("/jobs", { body: { ...kidReq, count: 1 } }))).status).toBe(202);
  });

  it("トンネルの口：合言葉が合うときだけ。Origin・Host は問わない（Worker からの中継）", async () => {
    const g = createGenerator(env());
    const tunnel = (init: Parameters<typeof req>[1]) => req("/status", { origin: null, host: "x.trycloudflare.com", ...init });
    expect((await g.handle(tunnel({}), "tunnel")).status).toBe(401);
    expect((await g.handle(tunnel({ auth: "Bearer wrong" }), "tunnel")).status).toBe(401);
    expect((await g.handle(tunnel({ auth: `Bearer ${TOKEN}x` }), "tunnel")).status).toBe(401);
    const ok = await g.handle(tunnel({ auth: `Bearer ${TOKEN}` }), "tunnel");
    expect(ok.status).toBe(200);
    expect(ok.headers.get("access-control-allow-origin")).toBeNull();
    expect((await runJob(g, kidReq, "tunnel", `Bearer ${TOKEN}`)).state).toBe("done");
  });

  it("合言葉が未設定・短すぎるときは、トンネルの口はすべて断る", async () => {
    for (const token of [undefined, "", "short"]) {
      const g = createGenerator(env({ token }));
      const r = req("/status", { origin: null, host: "x.trycloudflare.com", auth: `Bearer ${token ?? ""}` });
      expect((await g.handle(r, "tunnel")).status).toBe(401);
    }
  });

  it("許可する画面の書き方", () => {
    expect(parseOrigins("https://a.example/, http://localhost:5173 ,,")).toEqual(["https://a.example", "http://localhost:5173"]);
    expect(parseOrigins(undefined)).toEqual([]);
  });
});

describe("トンネルの URL の登録", () => {
  const TOKEN = "t".repeat(40);
  function fakeNet(host: () => string | null, registerStatus = 200) {
    const sent: { auth: string | null; url: unknown }[] = [];
    const f = (async (input: string | URL | Request, init?: RequestInit) => {
      const u = String(input);
      if (u === "http://tunnel:2000/quicktunnel") {
        const h = host();
        return h === null ? new Response("", { status: 404 }) : Response.json({ hostname: h });
      }
      if (u === "https://app.example/api/generator/register") {
        sent.push({ auth: new Headers(init?.headers).get("authorization"), url: JSON.parse(String(init?.body)).url });
        return Response.json(registerStatus === 200 ? { ok: true } : { error: "合言葉がちがいます" }, { status: registerStatus });
      }
      throw new Error(`unexpected ${u}`);
    }) as typeof fetch;
    return { f, sent };
  }

  it("cloudflared から今のホスト名を読む。trycloudflare.com 以外は使わない", async () => {
    expect(await readTunnelHost("http://tunnel:2000", fakeNet(() => "abc-def.trycloudflare.com").f)).toBe("abc-def.trycloudflare.com");
    expect(await readTunnelHost("http://tunnel:2000", fakeNet(() => "evil.example").f)).toBeNull();
    expect(await readTunnelHost("http://tunnel:2000", fakeNet(() => null).f)).toBeNull();
  });

  it("URL が変わったとき・時間がたったときだけ登録し直す。止めるときは消す", async () => {
    let host: string | null = null;
    let t = 0;
    const { f, sent } = fakeNet(() => host);
    const logs: string[] = [];
    const r = createRegistrar({ metricsUrl: "http://tunnel:2000", appUrl: "https://app.example/", token: TOKEN, fetch: f, now: () => t, log: (m) => logs.push(m) });
    expect(await r.tick()).toBe(false); // まだトンネルができていない
    host = "aaa.trycloudflare.com";
    expect(await r.tick()).toBe(true);
    expect(sent).toEqual([{ auth: `Bearer ${TOKEN}`, url: "https://aaa.trycloudflare.com" }]);
    t += 60_000;
    expect(await r.tick()).toBe(false);
    host = "bbb.trycloudflare.com";
    expect(await r.tick()).toBe(true);
    t += REFRESH_MS;
    expect(await r.tick()).toBe(true);
    expect(sent.map((s) => s.url)).toEqual(["https://aaa.trycloudflare.com", "https://bbb.trycloudflare.com", "https://bbb.trycloudflare.com"]);
    await r.unregister();
    expect(sent.at(-1)!.url).toBeNull();
    // URL そのものはログに出さない
    expect(logs.join("\n")).not.toMatch(/trycloudflare/);
  });

  it("登録に失敗したらログに1回だけ出し、次の回にまた試す", async () => {
    const { f, sent } = fakeNet(() => "aaa.trycloudflare.com", 401);
    const logs: string[] = [];
    const r = createRegistrar({ metricsUrl: "http://tunnel:2000", appUrl: "https://app.example", token: TOKEN, fetch: f, log: (m) => logs.push(m) });
    expect(await r.tick()).toBe(false);
    expect(await r.tick()).toBe(false);
    expect(sent).toHaveLength(2);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(/401/);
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

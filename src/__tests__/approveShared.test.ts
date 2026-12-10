// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import samples from "../../data/questions/sample-questions.json";
import { getBank } from "../data/questionBank";
import { approveEntry, approveMany } from "../features/parent/actions";
import { addEntries, loadEntries } from "../storage/drafts";
import { loadShared, setAuthorName, type SharedEntry } from "../storage/shared";
import { saveLocal } from "../storage/local";

const draft = (extra: Record<string, unknown> = {}) => ({ ...samples[1], id: "tmp-001", status: "draft", ...extra });

/** サーバーの代わり：POST された問題をそのまま「公開済み」として返す */
function fakeServer(status = 201) {
  const posted: { question: { id: string }; author: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { question: { id: string }; author: string };
      posted.push(body);
      const res: SharedEntry = { question: body.question, authorName: body.author, authorKey: "k", mine: true, createdAt: 1, updatedByName: body.author, updatedAt: 1 };
      return new Response(JSON.stringify(status === 201 ? res : { error: "もう使われています" }), { status });
    }),
  );
  return posted;
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("承認して、みんなに公開する", () => {
  it("作成者の名前がないと公開しない", async () => {
    fakeServer();
    const [e] = addEntries([draft()]);
    await expect(approveEntry(getBank(), e.key)).rejects.toThrow(/作成者の名前/);
    expect(loadEntries()).toHaveLength(1);
  });

  it("正式な id を振って送り、公開できたら端末の下書きを消す。共有の控えにも入る", async () => {
    const posted = fakeServer();
    setAuthorName("たろう");
    const [e] = addEntries([draft()]);
    const id = await approveEntry(getBank(), e.key);
    expect(id).toMatch(/^k-\d{4}$/);
    expect(posted[0]).toMatchObject({ author: "たろう", question: { id, status: "published" } });
    expect(loadEntries()).toHaveLength(0);
    expect(loadShared().questions.map((x) => (x.question as { id: string }).id)).toEqual([id]);
    expect(getBank().questions.some((q) => q.id === id && q.status === "published")).toBe(true);
  });

  it("公開をやめた共有の問題の id は使わない", async () => {
    const posted = fakeServer();
    setAuthorName("たろう");
    // k-9990 は共有で使われたことがある（公開をやめた）。同じ id の下書きは振り直す
    saveLocal("shared-questions", { questions: [], usedIds: ["k-9990"] });
    const [e] = addEntries([draft({ id: "k-9990" })]);
    const id = await approveEntry(getBank(), e.key);
    expect(id).toBe("k-9991");
    expect(posted[0].question.id).toBe("k-9991");
  });

  it("サーバーに断られたら下書きは残す。まとめて公開は1問ずつ順に、失敗したら止まる", async () => {
    fakeServer(409);
    setAuthorName("たろう");
    const added = addEntries([draft(), draft()]);
    const r = await approveMany(getBank, added.map((x) => x.key));
    expect(r).toEqual({ ok: 0, error: "もう使われています" });
    expect(loadEntries()).toHaveLength(2);
  });

  it("まとめて公開すると、ちがう id が順に振られる", async () => {
    const posted = fakeServer();
    setAuthorName("たろう");
    const added = addEntries([draft(), draft(), draft()]);
    const r = await approveMany(getBank, added.map((x) => x.key));
    expect(r.ok).toBe(3);
    const ids = posted.map((p) => p.question.id);
    expect(new Set(ids).size).toBe(3);
  });
});

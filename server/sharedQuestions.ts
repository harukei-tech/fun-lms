/**
 * みんなで共有する公開済みの問題（/api/questions）。
 *   GET    /api/questions        一覧（だれでも。子どもの画面が出題に使う）
 *   POST   /api/questions        公開する { question, author }        ┐ 公開版では親ページと同じく
 *   PUT    /api/questions/:id    中身を更新する { question, author }   │ 許可したIPからだけ（server/worker.ts）
 *   DELETE /api/questions/:id    公開をやめる { author }               ┘
 *
 * 作成者は、クッキーの利用者（だれが書いたかの本当の区別）と、親ページで設定した名前（表示用）で記録する。
 * ほかの人が作った問題も直せる（画面で確認を出す）。最後に更新した人も記録する。
 */
import { z } from "zod";
import domainsJson from "../data/domains.json";
import { DomainsSchema, ID_PREFIX, OFFICIAL_ID_RE, type Question } from "../src/schema/question";
import { validateQuestions } from "../src/schema/validate";
import { readToken, userIdOf } from "./session";
import type { SharedRow, Store } from "./store";

type Reply = (body: unknown, status: number, extraHeaders?: Record<string, string>) => Response;

const domains = DomainsSchema.parse(domainsJson);
const MAX_QUESTION_BYTES = 100_000;

export const AuthorNameSchema = z.string().trim().min(1, "作成者の名前を入れてください").max(20, "作成者の名前は20文字までです");
const WriteBody = z.object({ question: z.unknown(), author: AuthorNameSchema });
const DeleteBody = z.object({ author: AuthorNameSchema });

/** 画面に返す1問分 */
export interface SharedQuestionView {
  question: Question;
  authorName: string;
  /** 作成者ごとに見分けるための値（利用者IDそのものは出さない） */
  authorKey: string;
  /** 見ている人が作成者か */
  mine: boolean;
  createdAt: number;
  updatedByName: string;
  updatedAt: number;
}

async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}
export const authorKeyOf = async (authorId: string) => (await sha256Hex(`author:${authorId}`)).slice(0, 12);

/** 公開してよい問題か（アプリと同じ検証＋公開済み・正式な id） */
function checkQuestion(raw: unknown): { question: Question } | { error: string } {
  if (new TextEncoder().encode(JSON.stringify(raw) ?? "").length > MAX_QUESTION_BYTES) return { error: "問題が大きすぎます" };
  const r = validateQuestions([{ source: "共有", data: [raw] }], domains);
  const q = r.valid[0];
  const errors = r.issues.filter((i) => i.level === "error");
  if (!q || errors.length) return { error: `問題にエラーがあります：${errors.map((i) => `${i.field} ${i.message}`).join(" / ") || "形が正しくありません"}` };
  if (q.status !== "published") return { error: "公開済み（published）の問題だけ共有できます" };
  const m = OFFICIAL_ID_RE.exec(q.id);
  if (!m || m[1] !== ID_PREFIX[q.mode]) return { error: `id は ${ID_PREFIX[q.mode]}-0001 の形にしてください` };
  return { question: q };
}

async function view(row: SharedRow, viewer: string | null): Promise<SharedQuestionView> {
  return {
    question: JSON.parse(row.data) as Question,
    authorName: row.authorName,
    authorKey: await authorKeyOf(row.authorId),
    mine: viewer !== null && viewer === row.authorId,
    createdAt: row.createdAt,
    updatedByName: row.updatedByName,
    updatedAt: row.updatedAt,
  };
}

export async function handleShared(request: Request, store: Store, reply: Reply, now = Date.now()): Promise<Response> {
  const url = new URL(request.url);
  const idPart = url.pathname.replace(/^\/api\/questions\/?/, "");
  const id = idPart ? decodeURIComponent(idPart) : null;

  const token = readToken(request);
  const viewer = token ? await userIdOf(token).then(async (uid) => ((await store.touchUser(uid, now)) ? uid : null)) : null;

  if (id === null && request.method === "GET") {
    const rows = await store.listShared();
    const questions = await Promise.all(rows.filter((r) => r.deletedAt === null).map((r) => view(r, viewer)));
    // 公開をやめた問題の id も返す（新しい問題に同じ id を振らないため）
    return reply({ questions, usedIds: rows.map((r) => r.id) }, 200);
  }

  if (!viewer) return reply({ error: "セッションがありません。ページを読みこみ直してください。" }, 401);
  const body = await request.json().catch(() => undefined);

  if (id === null && request.method === "POST") {
    const p = WriteBody.safeParse(body);
    if (!p.success) return reply({ error: p.error.issues.map((i) => i.message).join(" / ") }, 400);
    const c = checkQuestion(p.data.question);
    if ("error" in c) return reply({ error: c.error }, 400);
    const author = { id: viewer, name: p.data.author };
    const row: SharedRow = {
      id: c.question.id,
      mode: c.question.mode,
      data: JSON.stringify(c.question),
      authorId: author.id,
      authorName: author.name,
      createdAt: now,
      updatedById: author.id,
      updatedByName: author.name,
      updatedAt: now,
      deletedAt: null,
    };
    if (!(await store.insertShared(row))) {
      return reply({ error: `id ${c.question.id} はもう使われています。一覧を読みこみ直して、もう一度公開してください。` }, 409);
    }
    return reply(await view(row, viewer), 201);
  }

  if (id !== null && request.method === "PUT") {
    const p = WriteBody.safeParse(body);
    if (!p.success) return reply({ error: p.error.issues.map((i) => i.message).join(" / ") }, 400);
    const c = checkQuestion(p.data.question);
    if ("error" in c) return reply({ error: c.error }, 400);
    if (c.question.id !== id) return reply({ error: "id は変えられません" }, 400);
    const ok = await store.updateShared(id, JSON.stringify(c.question), { id: viewer, name: p.data.author }, now);
    if (!ok) return reply({ error: "その問題は見つかりません（公開をやめたかもしれません）" }, 404);
    const row = (await store.listShared()).find((r) => r.id === id)!;
    return reply(await view(row, viewer), 200);
  }

  if (id !== null && request.method === "DELETE") {
    const p = DeleteBody.safeParse(body);
    if (!p.success) return reply({ error: p.error.issues.map((i) => i.message).join(" / ") }, 400);
    const ok = await store.deleteShared(id, { id: viewer, name: p.data.author }, now);
    if (!ok) return reply({ error: "その問題は見つかりません（公開をやめたかもしれません）" }, 404);
    return reply({ ok: true }, 200);
  }

  return reply({ error: "not found" }, 404);
}

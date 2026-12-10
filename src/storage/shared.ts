/**
 * みんなで共有する公開済みの問題（サーバーの /api/questions。server/sharedQuestions.ts）。
 *
 * - 起動時にサーバーから一覧を取ってきて、端末にも控えておく（つながらないときは控えで出題する）
 * - 親ページで「公開」すると、ここからサーバーに送る。下書きは今までどおり利用者ごと（storage/drafts.ts）
 * - 作成者の名前（author-name）は利用者ごとに DB に保存し、公開・更新・取り消しのたびに送る
 */
import type { Question } from "../schema/question";
import { load, save, saveLocal } from "./local";

export interface SharedEntry {
  question: unknown;
  authorName: string;
  /** 作成者ごとに見分けるための値 */
  authorKey: string;
  /** 自分（このブラウザの利用者）が作った問題か */
  mine: boolean;
  createdAt: number;
  updatedByName: string;
  updatedAt: number;
}

export interface SharedCache {
  questions: SharedEntry[];
  /** 公開をやめたものも含めて、使われたことのある id（新しい問題に同じ id を振らないため） */
  usedIds: string[];
}

const KEY = "shared-questions";
const AUTHOR_KEY = "author-name";
const BASE = "/api/questions";
const TIMEOUT_MS = 6000;

const EMPTY: SharedCache = { questions: [], usedIds: [] };

export const loadShared = (): SharedCache => load<SharedCache>(KEY, EMPTY);
// 一覧はサーバーが正なので、端末にだけ控える（利用者ごとの同期はしない）
const saveShared = (c: SharedCache) => saveLocal(KEY, c);

export const getAuthorName = (): string => load<string>(AUTHOR_KEY, "");
export function setAuthorName(name: string): void {
  save(AUTHOR_KEY, name.trim().slice(0, 20));
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      credentials: "same-origin",
      ...init,
      headers: init?.body ? { "content-type": "application/json" } : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error("サーバーにつながりません。つながっているときにもう一度試してください。");
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    if (res.status === 403) throw new Error("この場所からは問題を公開・変更できません（許可したIPからだけ使えます）");
    throw new Error(body.error ?? `エラー（${res.status}）`);
  }
  return body as T;
}

/** サーバーから一覧を取り直す。つながらなければ控えのまま false */
export async function refreshShared(): Promise<boolean> {
  if (typeof fetch === "undefined") return false;
  try {
    const data = await call<SharedCache>("");
    saveShared({ questions: data.questions ?? [], usedIds: data.usedIds ?? [] });
    return true;
  } catch (e) {
    console.warn("共有の問題を読みこめません。端末の控えを使います。", e);
    return false;
  }
}

function requireAuthor(): string {
  const name = getAuthorName();
  if (!name) throw new Error("先に、作成者の名前を設定してください（問題管理の上の欄、または「設定」）");
  return name;
}

const idOf = (e: SharedEntry) => (e.question as { id?: string } | null)?.id;

/** 公開する（みんなに出題される）。作成者として自分の名前が記録される */
export async function publishShared(question: Question): Promise<SharedEntry> {
  const author = requireAuthor();
  const created = await call<SharedEntry>("", { method: "POST", body: JSON.stringify({ question, author }) });
  const c = loadShared();
  saveShared({ questions: [...c.questions.filter((e) => idOf(e) !== question.id), created], usedIds: [...new Set([...c.usedIds, question.id])] });
  return created;
}

/** 公開中の問題の中身を直す（ほかの人が作った問題も直せる。最後に更新した人として記録される） */
export async function updateShared(question: Question): Promise<SharedEntry> {
  const author = requireAuthor();
  const updated = await call<SharedEntry>(`/${encodeURIComponent(question.id)}`, { method: "PUT", body: JSON.stringify({ question, author }) });
  const c = loadShared();
  saveShared({ ...c, questions: c.questions.map((e) => (idOf(e) === question.id ? updated : e)) });
  return updated;
}

/** 公開をやめる（出題されなくなる。id は再利用しない） */
export async function unpublishShared(id: string): Promise<void> {
  const author = requireAuthor();
  await call(`/${encodeURIComponent(id)}`, { method: "DELETE", body: JSON.stringify({ author }) });
  const c = loadShared();
  saveShared({ ...c, questions: c.questions.filter((e) => idOf(e) !== id) });
}

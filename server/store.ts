/**
 * 利用者ごとの進捗の保存先（インターフェース）。
 * handler.ts はこれだけを見るので、ローカルは SQLite（server/sqliteStore.ts）、
 * 公開するときは Cloudflare D1 などに差しかえられる。
 */
import { z } from "zod";

export const ModeSchema = z.enum(["kid", "adult"]);
export type StoreMode = z.infer<typeof ModeSchema>;

export const AnswerSchema = z.object({
  qid: z.string().min(1).max(64),
  firstTry: z.boolean(),
  attempts: z.number().int().min(1).max(100),
  at: z.number().int().nonnegative(),
  fever: z.boolean().optional(),
});
export type StoredAnswer = z.infer<typeof AnswerSchema>;

export { SYNC_KEY_RE } from "../src/storage/syncKeys";
/** 1つの値の上限（作った問題をまとめて保存しても足りる大きさ） */
export const MAX_VALUE_BYTES = 2_000_000;
/** 画面に返す履歴の件数（端末側の上限と合わせる） */
export const HISTORY_LIMIT = 5000;

export interface UserData {
  history: Record<StoreMode, StoredAnswer[]>;
  kv: Record<string, unknown>;
}

export interface Store {
  /** 利用者がいれば最終アクセスを更新して true */
  touchUser(id: string, now: number): boolean;
  createUser(id: string, now: number): void;
  isEmpty(id: string): boolean;
  load(id: string): UserData;
  /** 同じ (mode, qid, at) は1回だけ入る（送り直しても二重にならない） */
  appendAnswers(id: string, mode: StoreMode, records: readonly StoredAnswer[]): void;
  putValue(id: string, key: string, value: unknown, now: number): void;
}

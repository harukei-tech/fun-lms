/**
 * 利用者ごとの進捗の保存先（インターフェース）。
 * handler.ts はこれだけを見るので、ローカルは SQLite（server/sqliteStore.ts）、
 * 公開時（Cloudflare Workers）は D1（server/d1Store.ts）を使う。D1 に合わせてすべて非同期。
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
  touchUser(id: string, now: number): Promise<boolean>;
  createUser(id: string, now: number): Promise<void>;
  isEmpty(id: string): Promise<boolean>;
  load(id: string): Promise<UserData>;
  /** 同じ (mode, qid, at) は1回だけ入る（送り直しても二重にならない） */
  appendAnswers(id: string, mode: StoreMode, records: readonly StoredAnswer[]): Promise<void>;
  putValue(id: string, key: string, value: unknown, now: number): Promise<void>;

  /** 共有の問題（公開をやめたものも含む） */
  listShared(): Promise<SharedRow[]>;
  /** 新しく公開する。同じ id がすでにあれば（公開をやめたものも含む）false */
  insertShared(row: SharedRow): Promise<boolean>;
  /** 中身を更新する。無い・公開をやめた id なら false */
  updateShared(id: string, data: string, by: SharedActor, now: number): Promise<boolean>;
  /** 公開をやめる（行は残す）。無い・すでにやめた id なら false */
  deleteShared(id: string, by: SharedActor, now: number): Promise<boolean>;

  /** サービス全体の設定（PC の問題生成サービスの URL など） */
  getSetting(key: string): Promise<{ value: string; updatedAt: number } | null>;
  setSetting(key: string, value: string, now: number): Promise<void>;
}

/** 共有の問題を書きかえた人（クッキーの利用者と、親ページで設定した名前） */
export interface SharedActor {
  id: string;
  name: string;
}

export interface SharedRow {
  id: string;
  mode: StoreMode;
  /** 問題の JSON */
  data: string;
  authorId: string;
  authorName: string;
  createdAt: number;
  updatedById: string;
  updatedByName: string;
  updatedAt: number;
  deletedAt: number | null;
}

/** shared_questions の行（DB の列名）と SharedRow の変換。SQLite と D1 で共通 */
import type { SharedRow, StoreMode } from "./store";

export interface SharedDbRow {
  id: string;
  mode: StoreMode;
  data: string;
  author_id: string;
  author_name: string;
  created_at: number;
  updated_by_id: string;
  updated_by_name: string;
  updated_at: number;
  deleted_at: number | null;
}

export const fromSharedRow = (r: SharedDbRow): SharedRow => ({
  id: r.id,
  mode: r.mode,
  data: r.data,
  authorId: r.author_id,
  authorName: r.author_name,
  createdAt: r.created_at,
  updatedById: r.updated_by_id,
  updatedByName: r.updated_by_name,
  updatedAt: r.updated_at,
  deletedAt: r.deleted_at ?? null,
});

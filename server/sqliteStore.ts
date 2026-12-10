/** ローカル用の保存先：Node 組み込みの SQLite（追加のパッケージ不要） */
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { HISTORY_LIMIT, type SharedRow, type Store, type StoredAnswer, type StoreMode, type UserData } from "./store";
import { fromSharedRow, type SharedDbRow } from "./sharedRow";

// テーブル定義は D1 と共通（migrations/*.sql を番号順に。どれも IF NOT EXISTS なので毎回流してよい）
const MIGRATIONS = new URL("../migrations/", import.meta.url);
const SCHEMA = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(new URL(f, MIGRATIONS), "utf8"))
  .join("\n");

interface AnswerRow {
  qid: string;
  first_try: number;
  attempts: number;
  at: number;
  fever: number;
}

export function openSqliteStore(path: string): Store {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);

  const touch = db.prepare("UPDATE users SET last_seen = ? WHERE id = ?");
  const create = db.prepare("INSERT OR IGNORE INTO users (id, created_at, last_seen) VALUES (?, ?, ?)");
  const anyAnswer = db.prepare("SELECT 1 FROM answers WHERE user_id = ? LIMIT 1");
  const anyValue = db.prepare("SELECT 1 FROM kv WHERE user_id = ? LIMIT 1");
  // 新しい順に HISTORY_LIMIT 件とって、古い順に並べ直す
  const history = db.prepare(
    "SELECT * FROM (SELECT qid, first_try, attempts, at, fever FROM answers WHERE user_id = ? AND mode = ? ORDER BY at DESC LIMIT ?) ORDER BY at",
  );
  const values = db.prepare("SELECT key, value FROM kv WHERE user_id = ?");
  const insertAnswer = db.prepare(
    "INSERT OR IGNORE INTO answers (user_id, mode, qid, first_try, attempts, at, fever) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  const upsertValue = db.prepare(
    "INSERT INTO kv (user_id, key, value, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
  );

  const listShared = db.prepare("SELECT * FROM shared_questions ORDER BY id");
  const insertShared = db.prepare(
    "INSERT OR IGNORE INTO shared_questions (id, mode, data, author_id, author_name, created_at, updated_by_id, updated_by_name, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)",
  );
  const updateShared = db.prepare(
    "UPDATE shared_questions SET data = ?, updated_by_id = ?, updated_by_name = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
  );
  const deleteShared = db.prepare(
    "UPDATE shared_questions SET deleted_at = ?, updated_by_id = ?, updated_by_name = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
  );

  const getSetting = db.prepare("SELECT value, updated_at FROM settings WHERE key = ?");
  const setSetting = db.prepare(
    "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
  );

  const toAnswer = (r: AnswerRow): StoredAnswer => ({
    qid: r.qid,
    firstTry: r.first_try === 1,
    attempts: r.attempts,
    at: r.at,
    ...(r.fever ? { fever: true } : {}),
  });

  return {
    touchUser: async (id, now) => Number(touch.run(now, id).changes) > 0,
    createUser: async (id, now) => void create.run(id, now, now),
    isEmpty: async (id) => !anyAnswer.get(id) && !anyValue.get(id),
    async load(id): Promise<UserData> {
      const rows = (mode: StoreMode) => (history.all(id, mode, HISTORY_LIMIT) as unknown as AnswerRow[]).map(toAnswer);
      const kv: Record<string, unknown> = {};
      for (const r of values.all(id) as unknown as { key: string; value: string }[]) kv[r.key] = JSON.parse(r.value);
      return { history: { kid: rows("kid"), adult: rows("adult") }, kv };
    },
    async appendAnswers(id, mode, records) {
      db.exec("BEGIN");
      try {
        for (const r of records) insertAnswer.run(id, mode, r.qid, r.firstTry ? 1 : 0, r.attempts, r.at, r.fever ? 1 : 0);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    putValue: async (id, key, value, now) => void upsertValue.run(id, key, JSON.stringify(value), now),
    listShared: async () => (listShared.all() as unknown as SharedDbRow[]).map(fromSharedRow),
    insertShared: async (r: SharedRow) =>
      Number(insertShared.run(r.id, r.mode, r.data, r.authorId, r.authorName, r.createdAt, r.updatedById, r.updatedByName, r.updatedAt).changes) > 0,
    updateShared: async (id, data, by, now) => Number(updateShared.run(data, by.id, by.name, now, id).changes) > 0,
    deleteShared: async (id, by, now) => Number(deleteShared.run(now, by.id, by.name, now, id).changes) > 0,
    async getSetting(key) {
      const r = getSetting.get(key) as { value: string; updated_at: number } | undefined;
      return r ? { value: r.value, updatedAt: r.updated_at } : null;
    },
    setSetting: async (key, value, now) => void setSetting.run(key, value, now),
  };
}

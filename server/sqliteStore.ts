/** ローカル用の保存先：Node 組み込みの SQLite（追加のパッケージ不要） */
import { DatabaseSync } from "node:sqlite";
import { HISTORY_LIMIT, type Store, type StoredAnswer, type StoreMode, type UserData } from "./store";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id         TEXT PRIMARY KEY,   -- クッキーの値の SHA-256（クッキーそのものは保存しない）
  created_at INTEGER NOT NULL,
  last_seen  INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS answers (
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode      TEXT NOT NULL CHECK (mode IN ('kid', 'adult')),
  qid       TEXT NOT NULL,
  first_try INTEGER NOT NULL,
  attempts  INTEGER NOT NULL,
  at        INTEGER NOT NULL,
  fever     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, mode, qid, at)
);
CREATE INDEX IF NOT EXISTS answers_by_time ON answers (user_id, mode, at);
CREATE TABLE IF NOT EXISTS kv (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key        TEXT NOT NULL,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, key)
);
`;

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

  const toAnswer = (r: AnswerRow): StoredAnswer => ({
    qid: r.qid,
    firstTry: r.first_try === 1,
    attempts: r.attempts,
    at: r.at,
    ...(r.fever ? { fever: true } : {}),
  });

  return {
    touchUser: (id, now) => Number(touch.run(now, id).changes) > 0,
    createUser: (id, now) => void create.run(id, now, now),
    isEmpty: (id) => !anyAnswer.get(id) && !anyValue.get(id),
    load(id): UserData {
      const rows = (mode: StoreMode) => (history.all(id, mode, HISTORY_LIMIT) as unknown as AnswerRow[]).map(toAnswer);
      const kv: Record<string, unknown> = {};
      for (const r of values.all(id) as unknown as { key: string; value: string }[]) kv[r.key] = JSON.parse(r.value);
      return { history: { kid: rows("kid"), adult: rows("adult") }, kv };
    },
    appendAnswers(id, mode, records) {
      db.exec("BEGIN");
      try {
        for (const r of records) insertAnswer.run(id, mode, r.qid, r.firstTry ? 1 : 0, r.attempts, r.at, r.fever ? 1 : 0);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    putValue: (id, key, value, now) => void upsertValue.run(id, key, JSON.stringify(value), now),
  };
}

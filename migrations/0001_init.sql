-- 進捗DBのテーブル。Cloudflare D1（wrangler d1 migrations apply）と
-- ローカルの SQLite（server/sqliteStore.ts が起動時に読む）の両方で使う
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

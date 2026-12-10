/** 公開用の保存先：Cloudflare D1（テーブルは migrations/0001_init.sql。ローカルの SQLite と同じ） */
import { HISTORY_LIMIT, type Store, type StoredAnswer, type UserData } from "./store";
import { fromSharedRow, type SharedDbRow } from "./sharedRow";

/** D1 のうち、ここで使う部分だけの型（@cloudflare/workers-types を入れずに済ませる） */
export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  meta: { changes?: number };
}
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}
export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

interface AnswerRow {
  qid: string;
  first_try: number;
  attempts: number;
  at: number;
  fever: number;
}

const toAnswer = (r: AnswerRow): StoredAnswer => ({
  qid: r.qid,
  firstTry: r.first_try === 1,
  attempts: r.attempts,
  at: r.at,
  ...(r.fever ? { fever: true } : {}),
});

/** D1 は1つの文に渡せる値が100個まで。1行7個なので14行ずつまとめて入れる */
const ROWS_PER_INSERT = 14;

export function d1Store(db: D1Database): Store {
  return {
    async touchUser(id, now) {
      const r = await db.prepare("UPDATE users SET last_seen = ? WHERE id = ?").bind(now, id).run();
      return (r.meta.changes ?? 0) > 0;
    },
    async createUser(id, now) {
      await db.prepare("INSERT OR IGNORE INTO users (id, created_at, last_seen) VALUES (?, ?, ?)").bind(id, now, now).run();
    },
    async isEmpty(id) {
      const row = await db
        .prepare("SELECT EXISTS (SELECT 1 FROM answers WHERE user_id = ?1) OR EXISTS (SELECT 1 FROM kv WHERE user_id = ?1) AS any")
        .bind(id)
        .first<{ any: number }>();
      return !row?.any;
    },
    async load(id): Promise<UserData> {
      // 新しい順に HISTORY_LIMIT 件とって、古い順に並べ直す
      const history = db.prepare(
        "SELECT * FROM (SELECT qid, first_try, attempts, at, fever FROM answers WHERE user_id = ? AND mode = ? ORDER BY at DESC LIMIT ?) ORDER BY at",
      );
      const [kid, adult, values] = await db.batch([
        history.bind(id, "kid", HISTORY_LIMIT),
        history.bind(id, "adult", HISTORY_LIMIT),
        db.prepare("SELECT key, value FROM kv WHERE user_id = ?").bind(id),
      ]);
      const kv: Record<string, unknown> = {};
      for (const r of values.results as { key: string; value: string }[]) kv[r.key] = JSON.parse(r.value);
      const rows = (res: D1Result) => (res.results as unknown as AnswerRow[]).map(toAnswer);
      return { history: { kid: rows(kid), adult: rows(adult) }, kv };
    },
    async appendAnswers(id, mode, records) {
      if (!records.length) return;
      const statements: D1PreparedStatement[] = [];
      for (let i = 0; i < records.length; i += ROWS_PER_INSERT) {
        const chunk = records.slice(i, i + ROWS_PER_INSERT);
        const sql =
          "INSERT OR IGNORE INTO answers (user_id, mode, qid, first_try, attempts, at, fever) VALUES " +
          chunk.map(() => "(?, ?, ?, ?, ?, ?, ?)").join(", ");
        const values = chunk.flatMap((r) => [id, mode, r.qid, r.firstTry ? 1 : 0, r.attempts, r.at, r.fever ? 1 : 0]);
        statements.push(db.prepare(sql).bind(...values));
      }
      // batch は1つのトランザクションとして実行される
      await db.batch(statements);
    },
    async putValue(id, key, value, now) {
      await db
        .prepare(
          "INSERT INTO kv (user_id, key, value, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        )
        .bind(id, key, JSON.stringify(value), now)
        .run();
    },
    async listShared() {
      const r = await db.prepare("SELECT * FROM shared_questions ORDER BY id").all<SharedDbRow>();
      return r.results.map(fromSharedRow);
    },
    async insertShared(r) {
      const res = await db
        .prepare(
          "INSERT OR IGNORE INTO shared_questions (id, mode, data, author_id, author_name, created_at, updated_by_id, updated_by_name, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)",
        )
        .bind(r.id, r.mode, r.data, r.authorId, r.authorName, r.createdAt, r.updatedById, r.updatedByName, r.updatedAt)
        .run();
      return (res.meta.changes ?? 0) > 0;
    },
    async updateShared(id, data, by, now) {
      const res = await db
        .prepare("UPDATE shared_questions SET data = ?, updated_by_id = ?, updated_by_name = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL")
        .bind(data, by.id, by.name, now, id)
        .run();
      return (res.meta.changes ?? 0) > 0;
    },
    async deleteShared(id, by, now) {
      const res = await db
        .prepare("UPDATE shared_questions SET deleted_at = ?, updated_by_id = ?, updated_by_name = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL")
        .bind(now, by.id, by.name, now, id)
        .run();
      return (res.meta.changes ?? 0) > 0;
    },
    async getSetting(key) {
      const r = await db.prepare("SELECT value, updated_at FROM settings WHERE key = ?").bind(key).first<{ value: string; updated_at: number }>();
      return r ? { value: r.value, updatedAt: r.updated_at } : null;
    },
    async setSetting(key, value, now) {
      await db
        .prepare(
          "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        )
        .bind(key, value, now)
        .run();
    },
  };
}

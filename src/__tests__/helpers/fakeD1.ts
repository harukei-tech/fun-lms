import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { D1Database, D1PreparedStatement, D1Result } from "../../../server/d1Store";

/** テスト用：node:sqlite の上に D1 と同じ形の API をかぶせる */
export function fakeD1(): D1Database {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  const dir = new URL("../../../migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) db.exec(readFileSync(new URL(f, dir), "utf8"));
  const stmt = (sql: string, args: unknown[] = []): D1PreparedStatement => {
    const p = () => db.prepare(sql);
    const vals = args as SQLInputValue[];
    return {
      bind: (...values) => stmt(sql, values),
      first: async <T,>() => (p().get(...vals) as T | undefined) ?? null,
      all: async <T,>() => ({ results: p().all(...vals) as T[], meta: {} }),
      run: async () => ({ results: [], meta: { changes: Number(p().run(...vals).changes) } }),
    };
  };
  return {
    prepare: (sql) => stmt(sql),
    async batch(statements) {
      db.exec("BEGIN");
      try {
        const out: D1Result[] = [];
        for (const s of statements) out.push(await s.all());
        db.exec("COMMIT");
        return out;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
}


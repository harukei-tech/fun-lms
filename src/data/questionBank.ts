import type { Mode, Question } from "../schema/question";
import { validateQuestions, type ValidationIssue } from "../schema/validate";
import { loadEntries, type LocalEntry } from "../storage/drafts";
import { domains, repoResult } from "./loadQuestions";

/**
 * 問題バンク：リポジトリの問題（data/questions）＋ この端末に保存した問題。
 *
 * 同じ id があるときのルール
 *  - リポジトリが draft、端末が published → 端末の方を使う（承認済みとして扱う）
 *  - それ以外 → リポジトリを優先し、端末の方は「反映済み／重複」として使わない
 * 下書きの id（tmp-001 など）は重なってもよい（承認時に正式な id を振るため）
 */
export type EntryState = "active" | "superseded" | "invalid" | "duplicate";

export interface BankEntry {
  key: string;
  source: "repo" | "local";
  /** 読み込み元の表示（ファイル名 or 「この端末」） */
  origin: string;
  raw: unknown;
  question?: Question;
  issues: ValidationIssue[];
  state: EntryState;
  note?: string;
  updatedAt?: number;
}

export interface Bank {
  entries: BankEntry[];
  /** 使える問題（draft も含む）。出題は published だけ */
  questions: Question[];
  repoIssues: ValidationIssue[];
}

export const repoKey = (id: string) => `repo:${id}`;

function validateLocal(e: LocalEntry): { question?: Question; issues: ValidationIssue[] } {
  const r = validateQuestions([{ source: "この端末", data: [e.raw] }], domains);
  return { question: r.valid[0], issues: r.issues };
}

export function buildBank(local: readonly LocalEntry[]): Bank {
  const repoById = new Map(repoResult.valid.map((q) => [q.id, q]));
  const entries: BankEntry[] = repoResult.valid.map((q) => ({
    key: repoKey(q.id),
    source: "repo",
    origin: repoResult.sources.get(q.id) ?? "data/questions",
    raw: q,
    question: q,
    issues: repoResult.issues.filter((i) => i.questionRef === q.id && i.source === repoResult.sources.get(q.id)),
    state: "active",
  }));

  const publishedLocalIds = new Set<string>();
  for (const e of local) {
    const { question, issues } = validateLocal(e);
    const base = { key: e.key, source: "local" as const, origin: "この端末", raw: e.raw, issues, updatedAt: e.updatedAt };
    if (!question) {
      entries.push({ ...base, state: "invalid" });
      continue;
    }
    if (question.status === "published") {
      const repo = repoById.get(question.id);
      if (repo && repo.status === "published") {
        entries.push({ ...base, question, state: "superseded", note: "リポジトリに同じ id の公開済み問題があります（反映済み）" });
        continue;
      }
      if (publishedLocalIds.has(question.id)) {
        entries.push({ ...base, question, state: "duplicate", note: `この端末に同じ id（${question.id}）の公開済み問題がほかにもあります` });
        continue;
      }
      publishedLocalIds.add(question.id);
      if (repo) {
        // リポジトリの draft を置きかえる
        const r = entries.find((x) => x.key === repoKey(question.id));
        if (r) {
          r.state = "superseded";
          r.note = "この端末で承認済み（エクスポートしてファイルを置きかえてください）";
        }
      }
    }
    entries.push({ ...base, question, state: "active" });
  }

  return {
    entries,
    questions: entries.filter((e) => e.state === "active" && e.question).map((e) => e.question!),
    repoIssues: repoResult.issues,
  };
}

export const getBank = (): Bank => buildBank(loadEntries());

export function publishedQuestions(mode: Mode): Question[] {
  return getBank().questions.filter((q) => q.status === "published" && q.mode === mode);
}

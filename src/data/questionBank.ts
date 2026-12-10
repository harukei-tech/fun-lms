import type { Mode, Question } from "../schema/question";
import { validateQuestions, type ValidationIssue } from "../schema/validate";
import { loadEntries, type LocalEntry } from "../storage/drafts";
import { loadShared, type SharedCache } from "../storage/shared";
import { domains, repoResult } from "./loadQuestions";

/**
 * 問題バンク：リポジトリの問題（data/questions）＋ みんなで共有する公開済みの問題（サーバー）＋ この端末の下書き。
 *
 * 同じ id があるときのルール
 *  - リポジトリが published → リポジトリを優先し、共有・端末の方は「反映済み」として使わない
 *  - リポジトリが draft、共有か端末が published → そちらを使う（承認済みとして扱う）
 *  - 共有と端末（以前この端末だけで公開したもの）が同じ id → 共有を優先
 * 下書きの id（tmp-001 など）は重なってもよい（承認時に正式な id を振るため）
 */
export type EntryState = "active" | "superseded" | "invalid" | "duplicate";

export interface SharedInfo {
  authorName: string;
  authorKey: string;
  mine: boolean;
  updatedByName: string;
  updatedAt: number;
}

export interface BankEntry {
  key: string;
  /** repo：data/questions、shared：みんなで共有（サーバー）、local：この端末（下書き、以前この端末だけで公開したもの） */
  source: "repo" | "shared" | "local";
  /** 読み込み元の表示（ファイル名・「みんな」・「この端末」） */
  origin: string;
  /** 共有の問題の作成者など */
  shared?: SharedInfo;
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
  /** どこかで使われている id（下書き・公開をやめた共有の問題も含む） */
  usedIds: Set<string>;
  /** 共有の問題で使われたことのある id（公開をやめたものも含む）。承認するときに避ける */
  sharedUsedIds: Set<string>;
}

export const repoKey = (id: string) => `repo:${id}`;
export const sharedKey = (id: string) => `shared:${id}`;

function validateLocal(e: LocalEntry): { question?: Question; issues: ValidationIssue[] } {
  const r = validateQuestions([{ source: "この端末", data: [e.raw] }], domains);
  return { question: r.valid[0], issues: r.issues };
}

export function buildBank(local: readonly LocalEntry[], shared: SharedCache = { questions: [], usedIds: [] }): Bank {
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

  const replaceRepoDraft = (id: string, note: string) => {
    const r = entries.find((x) => x.key === repoKey(id));
    if (r) {
      r.state = "superseded";
      r.note = note;
    }
  };

  const sharedIds = new Set<string>();
  for (const s of shared.questions) {
    const r = validateQuestions([{ source: "みんな", data: [s.question] }], domains);
    const question = r.valid[0];
    const id = question?.id ?? String((s.question as { id?: unknown } | null)?.id ?? "?");
    const info: SharedInfo = { authorName: s.authorName, authorKey: s.authorKey, mine: s.mine, updatedByName: s.updatedByName, updatedAt: s.updatedAt };
    const base = { key: sharedKey(id), source: "shared" as const, origin: "みんな", raw: s.question, issues: r.issues, shared: info, updatedAt: s.updatedAt };
    if (!question) {
      entries.push({ ...base, state: "invalid" });
      continue;
    }
    const repo = repoById.get(question.id);
    if (repo && repo.status === "published") {
      entries.push({ ...base, question, state: "superseded", note: "リポジトリに同じ id の公開済み問題があります（反映済み）" });
      continue;
    }
    if (repo) replaceRepoDraft(question.id, "みんなに公開済み（エクスポートしてファイルを置きかえてください）");
    sharedIds.add(question.id);
    entries.push({ ...base, question, state: "active" });
  }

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
      if (sharedIds.has(question.id)) {
        entries.push({ ...base, question, state: "superseded", note: "みんなに公開済みです（この端末の控えは消してかまいません）" });
        continue;
      }
      if (publishedLocalIds.has(question.id)) {
        entries.push({ ...base, question, state: "duplicate", note: `この端末に同じ id（${question.id}）の公開済み問題がほかにもあります` });
        continue;
      }
      publishedLocalIds.add(question.id);
      if (repo) replaceRepoDraft(question.id, "この端末で承認済み（エクスポートしてファイルを置きかえてください）");
    }
    entries.push({ ...base, question, state: "active" });
  }

  return {
    entries,
    questions: entries.filter((e) => e.state === "active" && e.question).map((e) => e.question!),
    repoIssues: repoResult.issues,
    usedIds: new Set([...entries.map((e) => e.question?.id ?? (e.raw as { id?: unknown } | null)?.id).filter((x): x is string => typeof x === "string"), ...shared.usedIds]),
    sharedUsedIds: new Set([...shared.usedIds, ...sharedIds]),
  };
}

export const getBank = (): Bank => buildBank(loadEntries(), loadShared());

export function publishedQuestions(mode: Mode): Question[] {
  return getBank().questions.filter((q) => q.status === "published" && q.mode === mode);
}

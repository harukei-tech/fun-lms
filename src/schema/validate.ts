import type { z } from "zod";
import { OFFICIAL_ID_RE, ID_PREFIX, QuestionSchema, type Domains, type Question } from "./question";

export type IssueLevel = "error" | "warning";

export interface ValidationIssue {
  level: IssueLevel;
  /** どの問題か（id が読めないときは "#3" のように配列の位置） */
  questionRef: string;
  /** どの項目か（例："figure.hour"、"answer"） */
  field: string;
  message: string;
  /** 読み込み元（ファイル名や「下書き」など） */
  source?: string;
}

export interface ValidationResult {
  /** エラーのない問題（警告はあってもよい） */
  valid: Question[];
  issues: ValidationIssue[];
}

export interface SourcedInput {
  source: string;
  data: unknown;
}

const pathToField = (path: PropertyKey[]): string =>
  path.reduce<string>((acc, p) => {
    if (typeof p === "number") return `${acc}[${p}]`;
    return acc ? `${acc}.${String(p)}` : String(p);
  }, "") || "(全体)";

function refOf(raw: unknown, index: number): string {
  if (raw && typeof raw === "object" && "id" in raw && typeof (raw as { id: unknown }).id === "string") {
    return (raw as { id: string }).id;
  }
  return `#${index + 1}`;
}

/** 形のチェックを通った1問に、項目をまたぐルールを当てる */
export function crossCheck(q: Question, domains: Domains): Omit<ValidationIssue, "questionRef" | "source">[] {
  const out: Omit<ValidationIssue, "questionRef" | "source">[] = [];
  const err = (field: string, message: string) => out.push({ level: "error", field, message });
  const warn = (field: string, message: string) => out.push({ level: "warning", field, message });

  if (!q.choices.includes(q.answer)) {
    err("answer", `answer「${q.answer}」が choices の中にありません（完全に同じ文字列にしてください）`);
  }
  const dup = q.choices.filter((c, i) => q.choices.indexOf(c) !== i);
  if (dup.length) err("choices", `choices に同じ文字列があります：${[...new Set(dup)].join("、")}`);

  const subjects = domains[q.mode] ?? {};
  const allowed = subjects[q.subject];
  if (!allowed) {
    err("subject", `subject「${q.subject}」は domains.json の ${q.mode} にありません（使えるもの：${Object.keys(subjects).join("、") || "なし"}）`);
  } else if (!allowed.includes(q.domain)) {
    err("domain", `domain「${q.domain}」は使えません（使えるもの：${allowed.join("、")}）`);
  }

  if (q.status === "published") {
    const m = OFFICIAL_ID_RE.exec(q.id);
    if (!m) err("id", `公開済みの id は ${ID_PREFIX[q.mode]}-0001 の形にしてください`);
    else if (m[1] !== ID_PREFIX[q.mode]) err("id", `mode が ${q.mode} なので、id は「${ID_PREFIX[q.mode]}-」で始めてください`);
  }

  if (q.mode === "adult" && !q.explanation) err("explanation", "adult の問題では explanation（解説）が必須です");
  if (q.mode === "kid" && q.grade === undefined) err("grade", "kid の問題には grade（学年：1〜6）が必要です");
  if (q.mode === "adult" && q.grade !== undefined) warn("grade", "adult の問題では grade は使いません");
  if (q.mode === "kid" && !q.hint) warn("hint", "kid の問題には hint を付けることを推奨します");

  return out;
}

/** 複数の問題（複数ファイルぶん）をまとめて検証する */
export function validateQuestions(inputs: SourcedInput[], domains: Domains): ValidationResult {
  const valid: Question[] = [];
  const issues: ValidationIssue[] = [];
  const seen = new Map<string, string>(); // id → 最初に出てきた source

  for (const { source, data } of inputs) {
    if (!Array.isArray(data)) {
      issues.push({ level: "error", questionRef: "(ファイル)", field: "(全体)", message: "問題の配列（[ ... ]）になっていません", source });
      continue;
    }
    data.forEach((raw, index) => {
      const questionRef = refOf(raw, index);
      const parsed = QuestionSchema.safeParse(raw);
      if (!parsed.success) {
        for (const issue of parsed.error.issues as z.core.$ZodIssue[]) {
          issues.push({ level: "error", questionRef, field: pathToField(issue.path), message: issue.message, source });
        }
        return;
      }
      const q = parsed.data;
      const extra = crossCheck(q, domains).map((i) => ({ ...i, questionRef, source }));
      issues.push(...extra);

      const prev = seen.get(q.id);
      if (prev !== undefined) {
        issues.push({ level: "error", questionRef, field: "id", message: `id が重複しています（${prev} にも同じ id があります）`, source });
        return;
      }
      seen.set(q.id, source);

      if (!extra.some((i) => i.level === "error")) valid.push(q);
    });
  }
  return { valid, issues };
}

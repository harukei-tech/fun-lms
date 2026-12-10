import type { BankEntry } from "../../data/questionBank";

export function entryBadge(e: BankEntry): { text: string; cls: string } {
  if (e.state === "invalid") return { text: "エラー", cls: "badge-error" };
  if (e.state === "duplicate") return { text: "ID重複", cls: "badge-error" };
  if (e.state === "superseded") return { text: e.source === "repo" ? "置きかえ済み" : "反映済み", cls: "badge-muted" };
  if (e.question?.status === "published") return { text: "公開", cls: "badge-good" };
  return { text: "下書き", cls: "badge-draft" };
}

export const rawField = (raw: unknown, k: string): string => {
  const v = (raw as Record<string, unknown> | null)?.[k];
  return typeof v === "string" || typeof v === "number" ? String(v) : "";
};

/** 一覧の「場所・作成者」の欄 */
export function originLabel(e: BankEntry): string {
  if (e.source !== "shared" || !e.shared) return e.origin;
  const who = `作成：${e.shared.authorName}${e.shared.mine ? "（自分）" : ""}`;
  return e.shared.updatedByName !== e.shared.authorName ? `みんな・${who}・更新：${e.shared.updatedByName}` : `みんな・${who}`;
}

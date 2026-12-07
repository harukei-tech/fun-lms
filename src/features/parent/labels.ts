import type { BankEntry } from "../../data/questionBank";

export function entryBadge(e: BankEntry): { text: string; cls: string } {
  if (e.state === "invalid") return { text: "エラー", cls: "badge-error" };
  if (e.state === "duplicate") return { text: "ID重複", cls: "badge-error" };
  if (e.state === "superseded") return { text: e.source === "local" ? "反映済み" : "置きかえ済み", cls: "badge-muted" };
  if (e.question?.status === "published") return { text: "公開", cls: "badge-good" };
  return { text: "下書き", cls: "badge-draft" };
}

export const rawField = (raw: unknown, k: string): string => {
  const v = (raw as Record<string, unknown> | null)?.[k];
  return typeof v === "string" || typeof v === "number" ? String(v) : "";
};

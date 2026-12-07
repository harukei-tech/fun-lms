import { approveQuestion, canonical } from "../../engine/approve";
import type { Bank } from "../../data/questionBank";
import { addEntries, putEntry } from "../../storage/drafts";

/** 承認：status を published にして正式IDを振り、この端末に保存する。新しい id を返す */
export function approveEntry(bank: Bank, key: string): string {
  const e = bank.entries.find((x) => x.key === key);
  if (!e?.question) throw new Error("エラーのある問題は承認できません");
  if (e.question.status === "published") return e.question.id;

  const usedIds = new Set<string>();
  for (const x of bank.entries) {
    if (x.question) usedIds.add(x.question.id);
    const rawId = (x.raw as { id?: unknown } | null)?.id;
    if (typeof rawId === "string") usedIds.add(rawId);
  }
  const publishedIds = new Set(
    bank.entries.filter((x) => x.key !== key && x.state === "active" && x.question?.status === "published").map((x) => x.question!.id),
  );
  const approved = canonical(approveQuestion(e.question, usedIds, publishedIds));
  if (e.source === "local") putEntry(e.key, approved);
  else addEntries([approved]); // リポジトリの下書き → 端末に承認済みとして保存（リポジトリの下書きを置きかえる）
  return approved.id;
}

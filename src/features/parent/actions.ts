import { approveQuestion, canonical } from "../../engine/approve";
import type { Bank } from "../../data/questionBank";
import { removeEntries } from "../../storage/drafts";
import { publishShared } from "../../storage/shared";

/**
 * 承認：status を published にして正式IDを振り、みんなで共有する問題として公開する（サーバーに保存）。
 * この端末の下書き（または以前この端末だけで公開したもの）は、公開できたら端末から消す。新しい id を返す。
 */
export async function approveEntry(bank: Bank, key: string): Promise<string> {
  const e = bank.entries.find((x) => x.key === key);
  if (!e?.question) throw new Error("エラーのある問題は承認できません");
  if (e.source === "shared") return e.question.id;

  // ほかの公開中の問題の id と、共有で使われたことのある id（公開をやめたものも）は避ける（回答履歴と食いちがわないように）
  const taken = new Set([
    ...bank.entries.filter((x) => x.key !== key && x.state === "active" && x.question?.status === "published").map((x) => x.question!.id),
    ...bank.sharedUsedIds,
  ]);
  const approved = canonical(approveQuestion(e.question, bank.usedIds, taken));
  await publishShared(approved);
  if (e.source === "local") removeEntries([e.key]);
  return approved.id;
}

/** いくつかを順に公開する（同時に送ると id がぶつかるので1つずつ）。公開できた数と最初のエラー */
export async function approveMany(getBank: () => Bank, keys: readonly string[]): Promise<{ ok: number; error?: string }> {
  let ok = 0;
  for (const key of keys) {
    try {
      await approveEntry(getBank(), key);
      ok++;
    } catch (e) {
      return { ok, error: (e as Error).message };
    }
  }
  return { ok };
}

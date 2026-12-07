import type { Mode } from "../schema/question";
import { computeMastery, mergeBest } from "../engine/growth";
import type { Question } from "../schema/question";
import { load, save } from "./local";
import { loadHistory } from "./progress";

const key = (mode: Mode) => `mastery-best:${mode}`;

/** 熟練度を計算し、過去の最高値と合わせて保存・返す */
export function updateMastery(mode: Mode, questions: readonly Question[], domainList: readonly string[]): Record<string, number> {
  const best = load<Record<string, number>>(key(mode), {});
  const merged = mergeBest(computeMastery(loadHistory(mode), questions, domainList), best);
  save(key(mode), merged);
  return merged;
}

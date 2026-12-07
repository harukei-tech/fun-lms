import { useMemo } from "react";
import { domains } from "../../data/loadQuestions";
import { publishedQuestions } from "../../data/questionBank";
import { byId } from "../../engine/stats";
import { loadHistory } from "../../storage/progress";

export const ADULT_SUBJECT = "セキュリティ";

/** adult の問題・分野・履歴をまとめて読む（画面を開くたびに最新の履歴を読む） */
export function useAdultData() {
  return useMemo(() => {
    const questions = publishedQuestions("adult");
    return {
      questions,
      qmap: byId(questions),
      domainList: domains.adult?.[ADULT_SUBJECT] ?? [],
      history: loadHistory("adult"),
    };
  }, []);
}

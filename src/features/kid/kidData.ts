import { domains } from "../../data/loadQuestions";
import { publishedQuestions } from "../../data/questionBank";
import { subjectLevels, type SubjectLevel } from "../../engine/level";
import type { AnswerRecord } from "../../storage/progress";

export const kidPool = () => publishedQuestions("kid");
/** 教科ごとの、いまの学年とステップ（回答の正誤から自動で決まる。src/engine/level.ts） */
export const kidLevels = (history: readonly AnswerRecord[]): Record<string, SubjectLevel> => subjectLevels(history, kidPool());
/** kid 向けの教科名 */
export const kidSubjectName = (s: string) => (s === "こくご" ? "かんじ" : s);
/** kid の教科（domains.json の順：さんすう、こくご…） */
export const kidSubjects = (): string[] => Object.keys(domains.kid ?? {});
/** 教科の分野 */
export const kidSubjectDomains = (subject: string): string[] => domains.kid?.[subject] ?? [];
/** すべての教科の分野（熟練度・成長グラフはこれで計算する） */
export const kidDomains = (): string[] => kidSubjects().flatMap(kidSubjectDomains);

/** kid のふりがな付き分野名（domains.json の値は漢字なので、表示だけやさしくする） */
const KID_DOMAIN_LABEL: Record<string, string> = {
  数と計算: "かずと けいさん",
  図形: "かたち",
  測定: "とけい・ながさ",
  データの活用: "グラフ・ひょう",
  漢字の読み: "かんじの よみ",
  漢字の書き: "かんじの かき",
};
export const kidDomainLabel = (d: string) => KID_DOMAIN_LABEL[d] ?? d;

/** 教科の見出し（メニューの「ほし」のまとまり） */
const KID_SUBJECT_TITLE: Record<string, string> = {
  さんすう: "🪐 さんすうの ほし",
  こくご: "🌙 かんじの ほし",
};
export const kidSubjectTitle = (s: string) => KID_SUBJECT_TITLE[s] ?? `⭐ ${s}の ほし`;

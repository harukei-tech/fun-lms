import { z } from "zod";
import { FigureSchema } from "./figure";

export const MODES = ["kid", "adult"] as const;
export const ModeSchema = z.enum(MODES);
export type Mode = z.infer<typeof ModeSchema>;

export const StatusSchema = z.enum(["draft", "published"]);
export type Status = z.infer<typeof StatusSchema>;

/** 正式ID：kid は k-0001、adult は a-0001 */
export const ID_PREFIX: Record<Mode, string> = { kid: "k", adult: "a" };
export const OFFICIAL_ID_RE = /^([ka])-(\d{4})$/;

/**
 * 1問ぶんの形（項目ごとのチェック）。
 * domain が domains.json にあるか、answer が choices にあるか などの
 * 項目をまたぐチェックは validate.ts で行う（domains.json を実行時に読むため）。
 */
export const QuestionSchema = z.object({
  id: z.string().trim().min(1),
  status: StatusSchema,
  mode: ModeSchema,
  subject: z.string().trim().min(1),
  domain: z.string().trim().min(1),
  unit: z.string().trim().min(1),
  tags: z.array(z.string()),
  /** 学年内でのむずかしさ（1 やさしい 〜 3 むずかしい） */
  difficulty: z.number().int().min(1).max(3),
  /** 学年（kid は必須。小1〜小6）。出題はこの学年で絞りこむ */
  grade: z.number().int().min(1).max(6).optional(),
  question: z.string().trim().min(1),
  figure: FigureSchema.optional(),
  choices: z.array(z.string().trim().min(1)).min(2, "choices は2個以上").max(4, "choices は4個以下"),
  answer: z.string().trim().min(1),
  hint: z.string().trim().min(1).optional(),
  explanation: z.string().trim().min(1).optional(),
});

export type Question = z.infer<typeof QuestionSchema>;

/** domains.json の形：mode → subject → domain の配列 */
export const DomainsSchema = z.record(ModeSchema, z.record(z.string(), z.array(z.string().min(1)).min(1)));
export type Domains = z.infer<typeof DomainsSchema>;

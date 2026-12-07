import { z } from "zod";
import { ITEM_KINDS, SHAPE_KINDS } from "../src/schema/figure";
import { ModeSchema } from "../src/schema/question";

/** 画面から受け取る依頼 */
export const GenerateRequestSchema = z.object({
  mode: ModeSchema,
  /** 「こんな問題を作ってほしい」という文章 */
  request: z.string().trim().min(1, "作ってほしい問題を書いてください").max(800, "要望は800文字以内にしてください"),
  count: z.number().int().min(1).max(10),
  /** 0 = おまかせ */
  difficulty: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  /** 空 = おまかせ */
  domain: z.string().max(40).optional(),
  /** kid の学年（ふだん出題している学年）。なければ AI に任せる */
  grade: z.number().int().min(1).max(6).optional(),
  /** 重複を避けるための、既存の問題文 */
  existing: z.array(z.string().max(300)).max(300).optional(),
});
export type GenerateRequest = z.infer<typeof GenerateRequestSchema>;

/*
 * AI に返してもらう形（構造化出力のスキーマ）。
 * id・status・mode はサーバーで付けるので AI には書かせない。
 * image 図はファイルが必要なので AI には使わせない。
 */
const item = z.enum(ITEM_KINDS);
const GenFigureSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("clock"), hour: z.number().int(), minute: z.number().int(), alt: z.string() }),
  z.object({ type: z.literal("count"), item, groups: z.array(z.number().int()), alt: z.string() }),
  z.object({ type: z.literal("array"), item, rows: z.number().int(), cols: z.number().int(), alt: z.string() }),
  z.object({ type: z.literal("ruler"), lengthMm: z.number().int(), alt: z.string() }),
  z.object({ type: z.literal("shape"), shape: z.enum(SHAPE_KINDS), alt: z.string() }),
  z.object({ type: z.literal("bar"), labels: z.array(z.string()), values: z.array(z.number()), unit: z.string(), alt: z.string() }),
  z.object({ type: z.literal("svg"), svg: z.string(), alt: z.string() }),
]);

export const GenQuestionSchema = z.object({
  subject: z.string(),
  domain: z.string(),
  unit: z.string(),
  tags: z.array(z.string()),
  difficulty: z.number().int(),
  /** kid は学年（1〜6）、adult は null */
  grade: z.number().int().nullable(),
  question: z.string(),
  figure: GenFigureSchema.nullable(),
  choices: z.array(z.string()),
  answer: z.string(),
  hint: z.string().nullable(),
  explanation: z.string().nullable(),
});

export const GenOutputSchema = z.object({
  questions: z.array(GenQuestionSchema),
  /** 依頼どおりに作れなかったときの説明（作れたときは空文字） */
  note: z.string(),
});
export type GenOutput = z.infer<typeof GenOutputSchema>;

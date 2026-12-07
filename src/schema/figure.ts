import { z } from "zod";

/** 図のアイコン。追加するときは src/figures/items.tsx にも描画を足す */
export const ITEM_KINDS = ["apple", "star", "block", "car", "fish"] as const;
export const ItemSchema = z.enum(ITEM_KINDS);
export type ItemKind = z.infer<typeof ItemSchema>;

export const SHAPE_KINDS = ["triangle", "square", "rectangle", "circle", "box"] as const;

const alt = z.string().trim().min(1, "alt（図の説明文）は必須です");
const int = z.number().int("整数にしてください");

export const ClockFigureSchema = z.object({
  type: z.literal("clock"),
  hour: int.min(1).max(12),
  minute: int.min(0).max(59),
  alt,
});

export const COUNT_MAX_TOTAL = 20;
export const CountFigureSchema = z.object({
  type: z.literal("count"),
  item: ItemSchema,
  groups: z
    .array(int.min(0))
    .min(1, "groups は1つ以上必要です")
    .refine((g) => g.reduce((a, b) => a + b, 0) <= COUNT_MAX_TOTAL, {
      message: `groups の合計は ${COUNT_MAX_TOTAL} 以下にしてください`,
    }),
  alt,
});

export const ArrayFigureSchema = z.object({
  type: z.literal("array"),
  item: ItemSchema,
  rows: int.min(1).max(9),
  cols: int.min(1).max(9),
  alt,
});

export const RulerFigureSchema = z.object({
  type: z.literal("ruler"),
  lengthMm: int.min(10).max(150),
  alt,
});

export const ShapeFigureSchema = z.object({
  type: z.literal("shape"),
  shape: z.enum(SHAPE_KINDS),
  alt,
});

export const BarFigureSchema = z
  .object({
    type: z.literal("bar"),
    labels: z.array(z.string().min(1)).min(1).max(5),
    values: z.array(z.number().min(0)),
    unit: z.string(),
    alt,
  })
  .refine((f) => f.labels.length === f.values.length, {
    message: "labels と values の個数をそろえてください",
    path: ["values"],
  });

export const ImageFigureSchema = z.object({
  type: z.literal("image"),
  /** public/ からの相対パス（例：images/kid/measure-1L.png） */
  src: z
    .string()
    .min(1)
    .refine((s) => !/^[a-z]+:/i.test(s) && !s.startsWith("//"), {
      message: "src は public/ 内の相対パスにしてください（外部URLは不可）",
    }),
  alt,
});

export const SvgFigureSchema = z.object({
  type: z.literal("svg"),
  svg: z.string().trim().startsWith("<svg", "svg は <svg で始まる文字列にしてください"),
  alt,
});

export const FigureSchema = z.discriminatedUnion("type", [
  ClockFigureSchema,
  CountFigureSchema,
  ArrayFigureSchema,
  RulerFigureSchema,
  ShapeFigureSchema,
  BarFigureSchema,
  ImageFigureSchema,
  SvgFigureSchema,
]);

export type Figure = z.infer<typeof FigureSchema>;
export type FigureType = Figure["type"];
export type FigureOf<T extends FigureType> = Extract<Figure, { type: T }>;

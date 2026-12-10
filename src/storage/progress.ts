import type { Mode } from "../schema/question";
import { load, save } from "./local";
import { queueAnswer } from "./sync";

/** 1回の回答の記録。復習（フェーズ2）・成長（フェーズ3）の計算元になる */
export interface AnswerRecord {
  qid: string;
  /** 最初の回答で正解したか */
  firstTry: boolean;
  /** 何回目で正解したか（kid は正解するまで挑戦できる。adult は1） */
  attempts: number;
  at: number;
  /** 以前の FEVER（経験値1.5倍）の記録。いまは保存しない（growth.ts の LEGACY_FEVER_XP） */
  fever?: boolean;
}

const key = (mode: Mode) => `history:${mode}`;

export function loadHistory(mode: Mode): AnswerRecord[] {
  return load<AnswerRecord[]>(key(mode), []);
}

export function appendHistory(mode: Mode, rec: AnswerRecord): void {
  const h = loadHistory(mode);
  h.push(rec);
  save(key(mode), h.slice(-5000));
  // サーバーの DB にも1件ずつ送る（届かなければあとで送り直す）
  queueAnswer(mode, rec);
}

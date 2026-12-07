import type { GenerateRequest, GenOutput } from "./schemas";

/** MOCK_AI=1 のときの固定の出力（APIキーなしで画面の流れを確かめるため。お金はかからない） */
export function mockOutput(req: GenerateRequest): GenOutput {
  const kid: GenOutput["questions"] = [
    {
      subject: "さんすう", domain: "測定", unit: "時こくと時間", tags: ["とけい", "15ふん"], difficulty: 2, grade: 1,
      question: "とけいは なんじ なんぷん？",
      figure: { type: "clock", hour: 7, minute: 15, alt: "7じ15ふんを さしている とけい" },
      choices: ["7じ15ふん", "3じ35ふん", "7じ3ぷん"], answer: "7じ15ふん",
      hint: "ながい はりが 3の ところは、5、10、15…と かぞえてみよう。", explanation: null,
    },
    {
      subject: "さんすう", domain: "数と計算", unit: "くり上がりのたし算", tags: ["たしざん", "ぶんしょうだい"], difficulty: 2, grade: 1,
      question: "ヒーローが ほしを 7こ あつめたよ。あと 6こ あつめると ぜんぶで なんこ？",
      figure: { type: "count", item: "star", groups: [7, 6], alt: "ほし 7こと 6こ" },
      choices: ["12こ", "13こ", "1こ"], answer: "13こ",
      hint: "7に あと 3こ たすと 10に なるね。6は 3と いくつかな？", explanation: null,
    },
    {
      // わざとエラー（domain が一覧にない）。修正の流れを確かめるため
      subject: "さんすう", domain: "かたち", unit: "三角形と四角形", tags: ["かたち"], difficulty: 1, grade: 2,
      question: "かどが 4つ ある かたちは どれ？",
      figure: null,
      choices: ["さんかくけい", "しかくけい", "まる"], answer: "しかくけい",
      hint: "かどを ゆびで かぞえてみよう。", explanation: null,
    },
  ];
  const adult: GenOutput["questions"] = [
    {
      subject: "セキュリティ", domain: "暗号・認証", unit: "デジタル署名", tags: ["公開鍵暗号"], difficulty: 1, grade: null,
      question: "デジタル署名で、署名の生成に用いる鍵はどれか。",
      figure: null,
      choices: ["送信者の秘密鍵", "送信者の公開鍵", "受信者の秘密鍵", "受信者の公開鍵"], answer: "送信者の秘密鍵",
      hint: null,
      explanation: "デジタル署名は送信者の秘密鍵で生成し、受信者は送信者の公開鍵で検証する。受信者の公開鍵で暗号化するのは機密性のための暗号化であり、署名ではない。",
    },
    {
      subject: "セキュリティ", domain: "攻撃手法", unit: "クロスサイトスクリプティング", tags: ["Webアプリ"], difficulty: 2, grade: null,
      question: "クロスサイトスクリプティングの対策として、最も適切なものはどれか。",
      figure: null,
      choices: ["出力時にHTMLエスケープを行う", "パスワードを定期的に変更する", "通信をTLSで暗号化する", "SQL文にプレースホルダを用いる"],
      answer: "出力時にHTMLエスケープを行う", hint: null,
      explanation: "XSSは利用者の入力がそのままHTMLとして出力されることで起こるため、出力時のエスケープが基本的な対策。プレースホルダはSQLインジェクション対策、TLSは盗聴対策で、XSSには効果がない。",
    },
  ];
  const list = req.mode === "kid" ? kid : adult;
  return { questions: Array.from({ length: Math.min(req.count, list.length) }, (_, i) => list[i]), note: "" };
}

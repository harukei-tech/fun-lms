/**
 * ダンジョンのデータ（モンスター・たからもの）。名前はすべてオリジナル。
 * HP は「10問で 2〜3体」くらいを目安に、奥ほど強くしている（src/engine/battle.ts のダメージ式に合わせて調整）。
 */
import type { Dungeon } from "../../engine/battle";
import type { Mode } from "../../schema/question";

const KID: Dungeon = {
  name: "ほしぞらの ダンジョン",
  floors: [
    { id: "k-m01", name: "のろのろ カタツムン", icon: "🐌", hp: 60, kind: "normal", line: "のろ〜り こうげき！" },
    { id: "k-m02", name: "パタパタ コウモリン", icon: "🦇", hp: 90, kind: "normal", line: "パタパタ たいあたり！" },
    { id: "k-m03", name: "ケロケロ ガエルン", icon: "🐸", hp: 120, kind: "normal", line: "ベロ〜ン！" },
    { id: "k-m04", name: "チョキチョキ ハサミン", icon: "🦂", hp: 150, kind: "normal", line: "チョキン！" },
    { id: "k-m05", name: "ガブリン キング", icon: "🦖", hp: 260, kind: "midboss", line: "ガオーーッ！" },
    { id: "k-m06", name: "ふわふわ オバケン", icon: "👻", hp: 180, kind: "normal", line: "おどかし こうげき〜！" },
    { id: "k-m07", name: "タコタコ ハカセ", icon: "🐙", hp: 210, kind: "normal", line: "スミ ぶしゃー！" },
    { id: "k-m08", name: "メカ ゴーレム", icon: "🤖", hp: 240, kind: "normal", line: "ビビビ ビーム！" },
    { id: "k-m09", name: "ほのお ドラコン", icon: "🐲", hp: 270, kind: "normal", line: "ほのお ブレス！" },
    { id: "k-m10", name: "ほしくい だいまおう", icon: "👹", hp: 700, kind: "boss", line: "ほしを ぜんぶ たべて やる〜！" },
  ],
  treasures: [
    { id: "k-t01", name: "げんき りんご", icon: "🍎", rarity: "N" },
    { id: "k-t02", name: "ほしの かけら", icon: "⭐", rarity: "N" },
    { id: "k-t03", name: "きんの コイン", icon: "🪙", rarity: "N" },
    { id: "k-t04", name: "にじいろ キャンディ", icon: "🍬", rarity: "N" },
    { id: "k-t05", name: "あおい ほうせき", icon: "💎", rarity: "R" },
    { id: "k-t06", name: "ひかりの たて", icon: "🛡️", rarity: "R" },
    { id: "k-t07", name: "ゆうきの すず", icon: "🔔", rarity: "R" },
    { id: "k-t08", name: "ぼうけん コンパス", icon: "🧭", rarity: "R" },
    { id: "k-t09", name: "おうさまの かんむり", icon: "👑", rarity: "SR" },
    { id: "k-t10", name: "でんせつの つるぎ", icon: "🗡️", rarity: "SR" },
    { id: "k-t11", name: "にじの つばさ", icon: "🪽", rarity: "SR" },
    { id: "k-t12", name: "ほしぞら オーブ", icon: "🔮", rarity: "SR" },
  ],
};

const ADULT: Dungeon = {
  name: "サイバー迷宮",
  floors: [
    { id: "a-m01", name: "スパムメーラー", icon: "📧", hp: 80, kind: "normal", line: "大量送信！" },
    { id: "a-m02", name: "フィッシャーマン", icon: "🎣", hp: 120, kind: "normal", line: "偽ログイン画面へ誘導！" },
    { id: "a-m03", name: "ワームクローラー", icon: "🐛", hp: 160, kind: "normal", line: "自己増殖！" },
    { id: "a-m04", name: "マクロウイルス", icon: "🦠", hp: 200, kind: "normal", line: "マクロを有効にしてください…" },
    { id: "a-m05", name: "ボットネット・ハイブ", icon: "🕸️", hp: 350, kind: "midboss", line: "DDoS 一斉攻撃！" },
    { id: "a-m06", name: "パケットスニッファー", icon: "🕵️", hp: 240, kind: "normal", line: "平文を盗聴！" },
    { id: "a-m07", name: "SQLインジェクター", icon: "💉", hp: 280, kind: "normal", line: "' OR 1=1 --" },
    { id: "a-m08", name: "なりすましファントム", icon: "🎭", hp: 320, kind: "normal", line: "セッションを乗っ取り！" },
    { id: "a-m09", name: "ランサムロッカー", icon: "🔒", hp: 360, kind: "normal", line: "ファイルを暗号化した！" },
    { id: "a-m10", name: "APTドラゴン ゼロデイ", icon: "🐉", hp: 900, kind: "boss", line: "未知の脆弱性を突く…！" },
  ],
  treasures: [
    { id: "a-t01", name: "アクセスキー", icon: "🔑", rarity: "N" },
    { id: "a-t02", name: "監査ログ", icon: "📜", rarity: "N" },
    { id: "a-t03", name: "セキュリティパッチ", icon: "🧩", rarity: "N" },
    { id: "a-t04", name: "オフラインバックアップ", icon: "💾", rarity: "N" },
    { id: "a-t05", name: "WAF の盾", icon: "🛡️", rarity: "R" },
    { id: "a-t06", name: "HSM の金庫", icon: "🔐", rarity: "R" },
    { id: "a-t07", name: "サンドボックス", icon: "🧪", rarity: "R" },
    { id: "a-t08", name: "IDS センサー", icon: "📡", rarity: "R" },
    { id: "a-t09", name: "ゼロトラストの王冠", icon: "👑", rarity: "SR" },
    { id: "a-t10", name: "脅威インテリジェンス", icon: "🧠", rarity: "SR" },
    { id: "a-t11", name: "インシデント対応の聖杯", icon: "🏆", rarity: "SR" },
    { id: "a-t12", name: "暗号の賢者の石", icon: "💠", rarity: "SR" },
  ],
};

export const DUNGEONS: Record<Mode, Dungeon> = { kid: KID, adult: ADULT };

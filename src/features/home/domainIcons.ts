/** 分野のアイコン（メニューのステージと出題画面で共通） */
const DOMAIN_ICON: Record<string, string> = {
  数と計算: "🔢",
  図形: "🔺",
  測定: "⏰",
  データの活用: "📊",
  漢字の読み: "📖",
  漢字の書き: "✏️",
  "暗号・認証": "🔐",
  ネットワーク: "🌐",
  攻撃手法: "💀",
  セキュア開発: "🛠️",
  マネジメント: "📋",
  法規: "⚖️",
};
export const domainIcon = (d: string): string => DOMAIN_ICON[d] ?? "⭐";

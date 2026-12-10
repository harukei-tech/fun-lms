-- サービス全体の設定（利用者ごとではない）。いまは、PC の問題生成サービスにつながる URL（Cloudflare Quick Tunnel）だけ
-- PC の generator が起動中に定期的に登録する（server/aiRelay.ts）
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

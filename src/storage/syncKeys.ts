/**
 * サーバーの DB に保存するキー（画面とサーバーで共通）。
 * 回答履歴は別のテーブルに1件ずつ入れるので、ここには含めない。
 * PIN（parent-pin）と音の設定（sound）は端末ごとのまま（PIN を忘れたときに端末側で消せるように）。
 */
export const SYNC_KEY_RE = /^(mastery-best:(kid|adult)|local-questions)$/;
export const SYNC_KEYS = ["mastery-best:kid", "mastery-best:adult", "local-questions"] as const;

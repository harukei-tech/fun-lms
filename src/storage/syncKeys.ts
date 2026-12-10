/**
 * サーバーの DB に保存するキー（画面とサーバーで共通）。
 * 回答履歴は別のテーブルに1件ずつ入れるので、ここには含めない。
 * adventure:* は ぼうけん（ダンジョン）の進み具合・ずかん・たからもの。
 * author-name は親ページで問題を公開するときの作成者の名前。
 * local-questions は親ページの下書き（公開した問題は共有の問題として別に保存する。storage/shared.ts）。
 * PIN（parent-pin）と音の設定（sound）は端末ごとのまま（PIN を忘れたときに端末側で消せるように）。
 */
export const SYNC_KEY_RE = /^(mastery-best:(kid|adult)|local-questions|adventure:(kid|adult)|author-name)$/;
export const SYNC_KEYS = ["mastery-best:kid", "mastery-best:adult", "local-questions", "adventure:kid", "adventure:adult", "author-name"] as const;

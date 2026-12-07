# 問題JSONの仕様

正となる定義は [src/schema/question.ts](../src/schema/question.ts) と [src/schema/figure.ts](../src/schema/figure.ts)（zod）。
この文書はそれを人が読むためにまとめたもの。食い違いがあればスキーマの方が正しい。

## ファイル
- `data/questions/*.json`：問題の配列（`[ {...}, {...} ]`）。ファイルを置くだけで読み込まれる。分け方は自由
- `data/domains.json`：`mode → subject → domain[]`。レーダーチャートの軸のマスター
- 確認コマンド：`npm run validate`（エラーがあれば終了コード1）

## 1問の項目
| 項目 | 必須 | 型・制約 |
|---|---|---|
| id | ○ | published は `k-0001`（kid）/ `a-0001`（adult）。draft は自由（例：`tmp-001`）。全ファイルで一意 |
| status | ○ | `draft` / `published`。published だけ出題する |
| mode | ○ | `kid` / `adult` |
| subject | ○ | `domains.json` の該当 mode にある教科 |
| domain | ○ | `domains.json[mode][subject]` にある値 |
| unit | ○ | 単元（自由記述。復習の絞り込みに使う） |
| tags | ○ | 文字列の配列（空でもよい）。副分野はここへ |
| difficulty | ○ | 整数 1〜3 |
| question | ○ | 問題文 |
| figure | | 下記 |
| choices | ○ | 文字列 2〜4個、重複なし。表示のたびにシャッフルされる |
| answer | ○ | choices のどれかと完全一致 |
| hint | | 不正解のときに出す。kid では推奨（ないと警告） |
| explanation | adultは○ | 解説 |

## figure
すべて `alt`（説明文）が必須。

| type | パラメータ | 制約 |
|---|---|---|
| clock | hour, minute | hour 1〜12、minute 0〜59（整数） |
| count | item, groups | groups は0以上の整数の配列、合計20以下。5こずつ並べて表示 |
| array | item, rows, cols | それぞれ 1〜9。1れつ = 横1行 |
| ruler | lengthMm | 10〜150 |
| shape | shape | triangle / square / rectangle / circle / box |
| bar | labels, values, unit | 項目は1〜5個、labels と values は同じ個数 |
| image | src | `public/` からの相対パス（例：`images/kid/measure-1L.png`）。外部URLは不可 |
| svg | svg | `<svg` で始まる文字列。表示時に DOMPurify でサニタイズし、script・イベント属性・image・use・a・foreignObject・style・href は取り除く。色は currentColor |

item：`apple` / `star` / `block` / `car` / `fish`

## エラーの扱い
- エラーのある問題は出題から外す（アプリは止めない）。開発中はコンソールに、親ページ（フェーズ4）には「どの問題のどの項目か」を表示する
- 警告（kid の hint なし など）は出題する

# まなびクエスト（fun-lms）

問題を JSON で追加できるクイズ学習アプリ。kid（小学生）と adult（情報処理安全確保支援士の受験者）の2モード。

## 使い方（すべて Docker コンテナ内で動かす。ホストに Node は不要）
```bash
docker compose up -d                              # 開発サーバー → http://localhost:5173
                                                  # （タブレットは http://<PCのIP>:5173）
docker compose run --rm app npm test              # テスト
docker compose run --rm app npm run validate      # data/questions/*.json の検証
docker compose run --rm app npm run build         # 型チェック + 本番ビルド（dist/）
docker compose --profile tools run --rm e2e       # 画面のスクリーンショット → screenshots/（up -d してから）
docker compose logs -f app                        # 開発サーバーのログ
docker compose down                               # 停止（-v を付けると node_modules のボリュームも消す）
```
- `node_modules` は名前付きボリュームに入る。ホストのディレクトリには作られない
- ファイルを保存しても画面が更新されないときは `VITE_POLL=1` を compose.yml の app の environment に足す

## 問題を増やす
- **ファイルで**：`data/questions/` に JSON ファイル（問題の配列）を置くだけ
- **AIで（おすすめ）**：ホーム下の「保護者・問題管理」→ PIN →「✨ AIで作る」。ほしい問題を文章で書くと、AIが問題・答え・ヒント・解説を作る。試して「公開する」
  - AI は **この PC の問題生成サービス**（compose の `generator`、http://localhost:8788）で動く。Claude Code をサブスクリプションのトークンで使う（API キー不要）
  - 準備：`.env.example` を `.env` にコピー → `docker compose run --rm --no-deps generator npx claude setup-token` で作ったトークンを `CLAUDE_CODE_OAUTH_TOKEN` に書く → `docker compose up -d generator`
  - 公開版の画面から使うときは、`.env` の `GENERATOR_ALLOWED_ORIGINS` に公開版の URL を書き、**この PC のブラウザで**開く（PC で generator が動いているときだけ使える）
  - スマホなどからも使うときは、Cloudflare Quick Tunnel をいっしょに動かす：`docker compose --profile tunnel up -d generator tunnel`（合言葉 `GENERATOR_TOKEN` などの準備は [docs/deploy.md](docs/deploy.md) の手順7）
  - AI を呼ばずに画面だけ試す：`MOCK_AI=1 docker compose up -d generator`（戻すときは `docker compose up -d generator`）
- **JSONで（上級者向け）**：「JSON取り込み」に問題のJSONを貼り付ける
- 親ページで「公開」した問題は、サーバーの DB に入り、**すべての端末で出題される**（作成者の名前と、だれが作ったかが記録される）。下書きは利用者ごと
  - 公開する前に、親ページの上の欄（または「設定」）で作成者の名前を決める
  - リポジトリにも残したいときは、「エクスポート」したファイルを `data/questions/` に置く

仕様は [docs/question-schema.md](docs/question-schema.md)。
AIに作らせるときは [docs/generator-prompt.md](docs/generator-prompt.md) を使う。

## 公開する
Cloudflare Workers（無料）に公開する。子ども用の画面はだれでも、親ページ（問題管理）は許可したIPからだけ使える。手順は [docs/deploy.md](docs/deploy.md)。
```bash
docker compose --profile tools run --rm deploy                          # ビルドして公開
docker compose --profile tools run --rm deploy npm run deploy:secrets   # 親ページを使ってよいIPを登録（.env.deploy から）
```

計画と決定事項：[docs/plan.md](docs/plan.md)

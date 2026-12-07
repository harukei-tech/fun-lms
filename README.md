# まなびクエスト（fun-lms）

問題を JSON で追加できるクイズ学習アプリ。kid（小学2年生）と adult（情報処理安全確保支援士）の2モード。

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
  - 準備：`.env.example` を `.env` にコピーして `ANTHROPIC_API_KEY` を書き、`docker compose up -d api`
  - お金をかけずに画面だけ試す：`MOCK_AI=1 docker compose up -d api`（戻すときは `docker compose up -d api`）
- **JSONで（上級者向け）**：「JSON取り込み」に問題のJSONを貼り付ける
- 公開した問題をほかの端末にも反映するには、「エクスポート」したファイルを `data/questions/` に置く

仕様は [docs/question-schema.md](docs/question-schema.md)。
AIに作らせるときは [docs/generator-prompt.md](docs/generator-prompt.md) を使う。

計画と決定事項：[docs/plan.md](docs/plan.md)

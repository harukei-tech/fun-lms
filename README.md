# まなびクエスト（fun-lms）

クイズ学習アプリ。
こども(小学生)とおとな(情報処理安全確保支援士の受験者)の2モードを用意中。

## 構成
サーバーは2か所。**Cloudflare**と、**ローカル PC**。ローカルPCはAIで問題を追加するときに使用している。

```mermaid
flowchart LR
  subgraph users["使う人の端末"]
    kid["子ども・大人の端末<br/>（どこからでも）"]
    parent["親ページを使う端末<br/>（許可したIPの回線）"]
  end

  subgraph cf["Cloudflare（無料枠・常時稼働）"]
    worker["Worker<br/>server/worker.ts<br/>画面（dist/）＋ /api"]
    d1[("D1<br/>進捗・公開中の問題")]
    qt["Quick Tunnel<br/>https://xxxx.trycloudflare.com"]
  end

  subgraph pc["ローカル PC（docker compose）"]
    browser["この PC のブラウザ"]
    gen["generator<br/>問題生成サービス<br/>:8788（この PC だけ）<br/>:8789（トンネル用）"]
    tunnel["tunnel<br/>cloudflared"]
  end

  claude["Claude<br/>（サブスクリプション）"]

  kid -- "画面・進捗<br/>（だれでも）" --> worker
  parent -- "問題の公開・変更<br/>AIで作る（/api/ai）<br/>（IP で制限）" --> worker
  worker --- d1
  worker -- "中継（合言葉つき）" --> qt
  qt --- tunnel
  tunnel --> gen
  gen -. "トンネルの URL を登録<br/>（合言葉）" .-> worker
  browser -- "直接<br/>localhost:8788" --> gen
  gen --> claude
```

| 場所 | 中身 | 動いている時間 |
|---|---|---|
| Cloudflare | Worker（画面と API）、D1（進捗と公開した問題） | いつでも。PC を付けっぱなしにしなくてよい |
| ローカル PC | `generator`（AI で問題を作る）、`tunnel`（スマホなどから generator に届く道） | 「AIで作る」を使うときだけ。止めても、AI で作る以外の機能はそのまま使える |

- AI の機能と Claude のトークンは PC だけに置く。Cloudflare には置かない
- 開発中は、すべて PC のコンテナで動く。`app`（画面、:5173）、`api`（進捗 API、SQLite）、`generator`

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
- ファイルを保存しても画面が更新されないときは、compose.yml の app の environment に `VITE_POLL=1` を足す

## 問題を増やす
| 方法 | やり方 | 反映先 |
|---|---|---|
| AIで作る | 親御さんページ（要IPアドレス許可）→「✨ AIで作る」。ほしい問題を文章で書き、試してから「公開する」 | すべての端末（D1） |
| JSON取り込み | 親ページ →「JSON取り込み」に問題の JSON を貼る→ 一覧で確認して公開する | すべての端末（D1） |
| ファイル | `data/questions/` に JSON ファイルを置き、デプロイする | すべての端末（リポジトリ） |

- 親ページで公開した問題をリポジトリにも残すときは、「エクスポート」したファイルを `data/questions/` に置く
- 問題の形式は [docs/question-schema.md](docs/question-schema.md)。ほかのAIに作らせるときのプロンプトは [docs/generator-prompt.md](docs/generator-prompt.md)

### AIで作る準備（ローカル PC）
1. `.env.example` を `.env` にコピーする
2. トークンを作り、`.env` の `CLAUDE_CODE_OAUTH_TOKEN` に書く。Claude のサブスクリプションで動くので、API キーはいらない
   ```bash
   docker compose run --rm --no-deps generator npx claude setup-token
   ```
3. 使う場所に合わせて起動する

| どこから使う | 設定（`.env`） | 起動 |
|---|---|---|
| 開発サーバー（localhost:5173） | なし | `docker compose up -d generator` |
| 公開版を **同PCのブラウザ** で開く(localhostとしてアクセス) | `GENERATOR_ALLOWED_ORIGINS` に公開版の URL | `docker compose up -d generator` |
| 公開版を別ネットワークから開く | 上に加えて `GENERATOR_TOKEN`・`PUBLIC_APP_URL`（[docs/deploy.md](docs/deploy.md) の手順7） | `docker compose --profile tunnel up -d generator tunnel` |

- AI を呼ばずに画面だけ試すとき：`MOCK_AI=1 docker compose up -d generator`（元に戻すときは `docker compose up -d generator`）

## 公開する
Cloudflare Workersでの公開を想定している。手順は [docs/deploy.md](docs/deploy.md)。
```bash
docker compose --profile tools run --rm deploy                          # ビルドして公開
docker compose --profile tools run --rm deploy npm run deploy:secrets   # 許可するIP・合言葉を登録し直す（.env.deploy から）
```

### 親御さんページは、許可したIPからだけ使える
こども用・おとな用の画面と進捗はだれでもアクセス可能だが、親御さんページ（問題管理）のAPIは、許可したIPの回線からのみ許可することでセキュリティを保っている。

**なぜIPで制限するのか**
- 利便性向上のため親御さんにログイン操作をさせたくないため
- 「AIで作る」はClaude Codeの使用を想定しており、不確定多数からのアクセスされたくないため

**IPを追加する場所**
1. 許可したい回線の端末で、公開版の親ページを開く。「この場所からは使えません。この端末のIP：○○」と出るので、そのIPを控える
2. `.env.deploy` の `ALLOWED_IPS` に書く（カンマ区切り。`.env.deploy` は git に入れない）
   ```
   ALLOWED_IPS=
   ```
   - IPv4：そのまま書く
   - IPv6：先頭4つ＋`::/64` で書く。末尾は端末や時間で変わるため
3. Cloudflare の secret に登録する（デプロイし直す必要はない）
   ```bash
   docker compose --profile tools run --rm deploy npm run deploy:secrets
   ```
- `ALLOWED_IPS` が空のときや書き間違いがあるときは、だれも親ページを使えない（安全側に倒している）

計画と決定事項：[docs/plan.md](docs/plan.md)

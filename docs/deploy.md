# 公開する（Cloudflare Workers・無料）

子ども用の画面はだれでも見られるように、親ページ（問題管理）は許可したIPからだけ使えるように公開する手順。PC を付けっぱなしにしなくてよい。

```
だれでも ──▶ https://fun-lms.<あなたのサブドメイン>.workers.dev
               └─ Worker（server/worker.ts）
                    ・画面（dist/）、進捗API（/api/me/...）、公開中の問題の一覧（GET /api/questions）→ だれでも
                    ・それ以外の /api（問題の公開・変更・取り消し、親ページの確認、AIで作るの中継 /api/ai）→ 接続元IPが ALLOWED_IPS にあるときだけ。違えば 403

スマホ・PC の親ページ ──/api/ai──▶ Worker ──合言葉付き──▶ https://xxxx.trycloudflare.com（Quick Tunnel）
                                                              └─▶ あなたの PC の問題生成サービス（compose の generator・tunnel）
この PC のブラウザ ──（直接）──▶ http://localhost:8788（tunnel を動かしていないときや開発中）
親ページの「AIで作る」は、あなたの PC で generator が動いているときだけ使える
```

- 料金：Workers・D1 とも無料枠（1日10万リクエスト、D1 は 5GB まで）。クレジットカード不要
- 作業はすべてコンテナ内（`deploy` サービス）。ホストには何も入れない

## 秘密の値の置き場所

| 値 | 置き場所 | git |
|---|---|---|
| 親ページを使ってよいIP（`ALLOWED_IPS`） | `.env.deploy` → Cloudflare の secret | 入れない |
| Claude Code のトークン（`CLAUDE_CODE_OAUTH_TOKEN`） | `.env`（この PC の generator にだけ渡る。Cloudflare には送らない） | 入れない |
| Worker と PC の合言葉（`GENERATOR_TOKEN`） | `.env` と `.env.deploy` に同じ値 → Cloudflare の secret | 入れない |
| Cloudflare の APIトークン | `.env.deploy`（deploy コンテナにだけ渡る。Worker には送らない） | 入れない |
| D1 の database_id、Worker の名前 | `wrangler.jsonc` | 入れてよい（秘密ではない） |

- `.env.deploy` は `.gitignore` 済み（`.env.*`。見本の `.env.deploy.example` だけ git に入る）
- 確認：`git check-ignore -v .env.deploy` で `.gitignore` の行が表示されれば OK
- secret は Cloudflare のダッシュボードでも値が見えない（上書き・削除だけできる）

## 最初の1回

### 1. Cloudflare の準備（ブラウザで）
1. https://dash.cloudflare.com/sign-up でアカウントを作る（無料）
2. 「Workers & Pages」を開き、workers.dev のサブドメインを決める（初回だけ聞かれる）。右側の **Account ID** を控える
3. 右上のアイコン → My Profile → API Tokens → Create Token
   - テンプレート「Edit Cloudflare Workers」を選び、権限に **Account / D1 / Edit** を足す
   - 対象のアカウントを自分のものだけにして作成。表示されたトークンを控える（1回しか表示されない）

### 2. `.env.deploy` を作る
```bash
cp .env.deploy.example .env.deploy
```
`CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` を書く。`ALLOWED_IPS` は手順5で書くので、今は空でよい。

### 3. D1（進捗のDB）を作る
```bash
docker compose --profile tools run --rm deploy npx wrangler d1 create fun-lms
```
表示された `database_id` を `wrangler.jsonc` の `"database_id"` に書きかえる。

### 4. デプロイ
```bash
docker compose --profile tools run --rm deploy
```
ビルド → DB のテーブル作成（初回は確認が出るので y）→ アップロード。最後に URL が表示される。
子ども用の画面はこの時点で使える。**ALLOWED_IPS が無いので、親ページはだれも使えない**（安全な状態）。

### 5. 親ページを使ってよいIPを登録
1. 親ページを使う端末（問題を管理する人の家など）で URL を開き、ホーム下の「保護者・問題管理」を押す
2. 「この場所からは、問題管理のページは使えません。この端末のIP：○○」と出るので、そのIPを控える
3. `.env.deploy` の `ALLOWED_IPS` に書く。複数の場所ならカンマ区切り
   - IPv4（`203.0.113.45` のような形）：そのまま書く
   - IPv6（`2001:db8:1234:5678:abcd:...` のような形）：**先頭4つ＋`::/64`** で書く（例：`2001:db8:1234:5678::/64`）。末尾は端末や時間で変わるため
4. 登録：
   ```bash
   docker compose --profile tools run --rm deploy npm run deploy:secrets
   ```
   すぐに反映される（デプロイし直し不要）

### 6. AIで問題を作る（あなたの PC）
公開版の Cloudflare には AI の機能も API キーも置かない。問題の生成は、あなたの PC の問題生成サービスが受け持つ。
1. `.env.example` を `.env` にコピー（まだなければ）
2. Claude Code のトークンを作る（Claude のサブスクリプションで動く。API キーは不要）：
   ```bash
   docker compose run --rm --no-deps generator npx claude setup-token
   ```
   表示された URL をブラウザで開いてログインし、表示されたコードを貼ると、トークンが出る。`.env` の `CLAUDE_CODE_OAUTH_TOKEN` に書く
3. `.env` の `GENERATOR_ALLOWED_ORIGINS` に公開版の URL（`https://fun-lms.<サブドメイン>.workers.dev`、最後の `/` なし）を書く
4. 起動：`docker compose up -d generator`（PC と Docker が動いていれば、次からは自動で起動する）
5. **この PC のブラウザで**公開版を開き、親ページ →「✨ AIで作る」
   - Chrome・Edge では最初に「ローカル ネットワーク上のデバイスへのアクセス」を聞かれることがある → 許可する
   - PC で generator が止まっているときは「つながりません」と出て、AIでは作れない（ほかの親ページの機能は使える）

### 7. スマホなどからも AI で作る（Cloudflare Quick Tunnel）
PC の生成サービスを、アカウント・ドメイン不要の Quick Tunnel で外とつなぎ、公開版の Worker が中継する。
使えるのは親ページと同じく、`ALLOWED_IPS` に登録した回線（問題を作る人の家の Wi-Fi など）につながっている端末。
生成はあなたの PC で動くので、あなたの PC で generator と tunnel が動いている必要がある。あなたの回線を `ALLOWED_IPS` に入れる必要はない（PC からの URL の登録は IP ではなく合言葉で確かめる）。
1. 合言葉を作る（32文字以上。値は画面に出さず、そのまま2つのファイルに書く）：
   ```bash
   docker compose run --rm --no-deps -T app node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))"
   ```
   出てきた値を **`.env` と `.env.deploy` の両方の `GENERATOR_TOKEN`** に書く。`.env` の `PUBLIC_APP_URL` に公開版の URL（`https://fun-lms.<サブドメイン>.workers.dev`）を書く
2. Worker に合言葉を登録して、デプロイ（URL を覚えておく表ができる）：
   ```bash
   docker compose --profile tools run --rm deploy npm run deploy:secrets
   docker compose --profile tools run --rm deploy
   ```
3. PC で起動：
   ```bash
   docker compose --profile tunnel up -d generator tunnel
   ```
   `docker compose logs generator` に「トンネルの URL を公開版に登録しました」と出れば準備完了（起動から30秒〜1分ほど）。PC と Docker が動いていれば、次からは自動で起動する
4. スマホで公開版を開き、親ページ →「✨ AIで作る」
- トンネルの URL は起動のたびに変わる。generator が自動で Worker に登録し直す（5分おき・変わったとき）
- PC を止めると、スマホでは「つながりません」と出る（止めてから最大15分は、試してから出る）
- 止める：`docker compose --profile tunnel down`（tunnel だけなら `docker compose stop tunnel`）
- 合言葉を変えるときは、`.env` と `.env.deploy` の両方を直して、`deploy:secrets` と `docker compose --profile tunnel up -d --force-recreate generator tunnel`

親ページで「公開」した問題は D1 に入り、すぐにすべての端末で出題される（デプロイし直し不要）。
- 公開する前に、作成者の名前を決める（親ページの上の欄、または「設定」）。一覧の「場所・作成者」に「みんな・作成：○○」と出て、作成者で絞り込める
- 作成者は名前のほかに、ブラウザの利用者（クッキー）でも見分けている。同じ名前の人がいても「自分の問題」は区別できる
- ほかの人が作った問題も直せる（確認が出る。「更新：○○」と記録される）。「公開をやめる」と出題されなくなり、内容は自分の下書きとして残る
- 公開をやめた問題の id は使い回さない（子どもの回答履歴と食いちがわないように）

## そのあと

| やりたいこと | コマンド |
|---|---|
| アプリを更新した | `docker compose --profile tools run --rm deploy` |
| 親ページを使ってよいIPを変えた | `.env.deploy` を直して `docker compose --profile tools run --rm deploy npm run deploy:secrets` |
| スマホからも AI で作れるようにする | `docker compose --profile tunnel up -d generator tunnel`（手順7） |
| アクセスのログを見る | ダッシュボード → Workers & Pages → fun-lms → Logs |

**親ページを使う家のIPが変わったとき**（ルーターの再起動などで変わることがある）：
親ページが「使えません」になったら、手順5と同じく画面に出ているIPを書きかえて `deploy:secrets`。

## 仕組みと注意
- IPの判定は Cloudflare が付ける `CF-Connecting-IP` を使う。利用者が書きかえることはできない
- IP で守っているのは **進捗API（/api/me）以外のすべての /api**（今後 API を足しても、何もしなければ制限される側に入る）
- 画面は HashRouter（`#/parent`）なので、サーバーからはどの画面を開いたか分からない。親ページは開くときに `/api/parent/access` に聞き、403 なら中に入れない。
  親ページのプログラム自体はだれにでも配られるが、問題の公開・変更・取り消し（POST/PUT/DELETE /api/questions）はサーバー側で IP を確認する。下書きは利用者ごと。AIでの生成は、あなたの PC の生成サービスにしかつながらない（Worker の中継 /api/ai も IP で守る）
- `ALLOWED_IPS` が空・未設定・書き間違い（読めない項目がある、`/0` のような広すぎる範囲）のときは **だれも親ページを使えない**。`deploy:secrets` も登録前に同じ検査をする
- 許可したIPの回線（`ALLOWED_IPS` に登録した家の Wi-Fi など）以外、たとえばスマホのモバイル回線からは、親ページも「AIで作る」も使えない
- 子ども用の画面は URL を知っていればだれでも開ける（検索には載らない）。進捗はブラウザごとに分かれるので、ほかの人の進捗は見えない
- 画面は検索エンジンに載らないようにしている（`X-Robots-Tag: noindex`）
- `.env.deploy` の Cloudflare トークンが漏れたら、ダッシュボードの API Tokens ですぐ削除（Roll）する
- 進捗DB（D1）はローカルの SQLite とは別物。ローカルの進捗は引き継がれない（公開版では最初から始まる）
- 問題生成サービスの守り（generator/service.ts）
  - この PC の `127.0.0.1:8788` にだけ公開（同じ LAN のほかの端末・インターネットからは届かない）
  - `GENERATOR_ALLOWED_ORIGINS` に書いた画面（と http://localhost:5173）からだけ受け付ける。ほかのサイトを開いていても、勝手にあなたのサブスクリプションで生成されることはない
  - Host が localhost 以外なら拒否（DNS リバインディング対策）。POST は JSON だけ（ブラウザが必ず事前確認をする）。同時に作るのは1件だけ
  - Claude Code にはツールを一切持たせない（`--tools ""`）。ソースは読み取り専用でマウント
- Quick Tunnel の守り（server/aiRelay.ts・generator/service.ts）
  - トンネルがつながるのは generator の専用の口（8789）だけ。この口は合言葉（`GENERATOR_TOKEN`）のない呼び出しをすべて 401 で断る。トンネルの URL を知られても生成はできない
  - 合言葉は Worker と PC だけが持つ。ブラウザには渡らない（スマホは Worker を呼び、Worker が合言葉を付けて PC へ送る）
  - Worker が中継するのは、生成サービスの決まった道（status・jobs）だけ。中継の入口 /api/ai は親ページと同じく IP で守る
  - PC からの URL の登録（/api/generator/register）は合言葉で確かめ、`https://….trycloudflare.com` 以外は受け付けない（ほかの場所への中継に使わせない）
  - 合言葉が未設定・32文字未満なら、トンネルの口も中継も動かない
  - Quick Tunnel は Cloudflare が「テスト用」としているもので、動作の保証はない。つながらなくなったら `docker compose restart tunnel`
  - トークンはサブスクリプションの本人用。人に渡したり、公開サーバーに置いたりしない

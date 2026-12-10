/**
 * .env.deploy の ALLOWED_IPS・GENERATOR_TOKEN を Cloudflare の secret として Worker に登録する（npm run deploy:secrets）。
 * 値は wrangler に標準入力で渡すので、コマンドラインやログには残らない。
 * compose の deploy サービスから動かす（.env.deploy は env_file で環境変数として渡る）。
 */
import { spawnSync } from "node:child_process";
import { parseAllowList } from "../server/ipAllow";
import { MIN_TOKEN_LENGTH, tokenUsable } from "../server/secret";

function put(name: string, value: string) {
  const r = spawnSync("npx", ["wrangler", "secret", "put", name], { input: value, stdio: ["pipe", "inherit", "inherit"] });
  if (r.status !== 0) {
    console.error(`${name} を登録できませんでした`);
    process.exit(1);
  }
}

const ips = process.env.ALLOWED_IPS?.trim() ?? "";
const list = parseAllowList(ips);
if (list.invalid.length) {
  console.error(`ALLOWED_IPS に読めない項目があります: ${list.invalid.join(", ")}`);
  console.error("（IPv4 は /8 以上、IPv6 は /32 以上の範囲だけ書けます）");
  process.exit(1);
}
if (!list.rules.length) {
  console.error("ALLOWED_IPS が空です。.env.deploy に親ページを使ってよいIPを書いてください（空のままだと、だれも親ページを使えません）");
  process.exit(1);
}
put("ALLOWED_IPS", ips);
// IP そのものは画面に出さない（ログの貼り付けなどで漏れないように）
console.log(`ALLOWED_IPS を登録しました（${list.rules.length} 件）`);


const token = process.env.GENERATOR_TOKEN?.trim() ?? "";
if (!token) {
  console.log("GENERATOR_TOKEN は空なので登録しません（AIで作れるのは、生成サービスが動いている PC のブラウザからだけ）");
} else if (!tokenUsable(token)) {
  console.error(`GENERATOR_TOKEN が短すぎます（${MIN_TOKEN_LENGTH}文字以上にしてください）`);
  process.exit(1);
} else {
  put("GENERATOR_TOKEN", token);
  console.log("GENERATOR_TOKEN を登録しました");
}

/** npm run validate：data/questions/*.json を検証する。エラーがあれば終了コード1 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DomainsSchema } from "../src/schema/question";
import { validateQuestions, type SourcedInput } from "../src/schema/validate";

const root = join(import.meta.dirname, "..");
const domains = DomainsSchema.parse(JSON.parse(readFileSync(join(root, "data/domains.json"), "utf8")));

const dir = join(root, "data/questions");
const inputs: SourcedInput[] = [];
let parseFailed = false;
for (const f of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
  const source = `data/questions/${f}`;
  try {
    inputs.push({ source, data: JSON.parse(readFileSync(join(dir, f), "utf8")) });
  } catch (e) {
    parseFailed = true;
    console.error(`✖ ${source}: JSONとして読めません — ${(e as Error).message}`);
  }
}

const { valid, issues } = validateQuestions(inputs, domains);
for (const i of issues) {
  const mark = i.level === "error" ? "✖" : "⚠";
  console.log(`${mark} ${i.source} ${i.questionRef} の ${i.field}: ${i.message}`);
}
const errors = issues.filter((i) => i.level === "error").length;
const count = (mode: string, status: string) => valid.filter((q) => q.mode === mode && q.status === status).length;
console.log(
  `\n問題 ${valid.length} 件が有効（kid 公開 ${count("kid", "published")} / 下書き ${count("kid", "draft")}、adult 公開 ${count("adult", "published")} / 下書き ${count("adult", "draft")}）`,
);
console.log(`エラー ${errors} 件、警告 ${issues.length - errors} 件`);
process.exit(errors > 0 || parseFailed ? 1 : 0);

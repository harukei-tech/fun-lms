/**
 * scripts/fixtures/ai-mock-response.json を作り直す（問題生成サービスのモックの応答）。
 * スクリーンショット（scripts/screenshots.mjs）で、生成サービスの代わりに使う。
 * 実行：docker compose run --rm --no-deps app npx tsx scripts/fixtures/make-ai-mock.ts
 */
import { writeFileSync } from "node:fs";
import domainsJson from "../../data/domains.json";
import { generateQuestions } from "../../generator/generate";
import { DomainsSchema } from "../../src/schema/question";

const r = await generateQuestions({ mode: "kid", request: "x", count: 3, difficulty: 0 }, DomainsSchema.parse(domainsJson), [], { mock: true });
writeFileSync(new URL("./ai-mock-response.json", import.meta.url), JSON.stringify(r, null, 2) + "\n");
console.log(`${r.items.length}問 → scripts/fixtures/ai-mock-response.json`);

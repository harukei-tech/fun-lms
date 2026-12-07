import domainsJson from "../../data/domains.json";
import { DomainsSchema, type Domains } from "../schema/question";
import { validateQuestions, type ValidationResult } from "../schema/validate";

/** data/questions/*.json を全部読む。ファイルを置くだけで問題が増える */
const files = import.meta.glob("../../data/questions/*.json", { eager: true, import: "default" });

export const domains: Domains = DomainsSchema.parse(domainsJson);

const inputs = Object.entries(files).map(([path, data]) => ({ source: path.replace(/^.*\/data\//, "data/"), data }));
const result: ValidationResult = validateQuestions(inputs, domains);

/** 有効な問題が、どのファイルから来たか */
const sources = new Map<string, string>();
for (const { source, data } of inputs) {
  if (!Array.isArray(data)) continue;
  for (const raw of data) {
    const id = (raw as { id?: unknown })?.id;
    if (typeof id === "string" && !sources.has(id)) sources.set(id, source);
  }
}

export const repoResult = { ...result, sources };

if (import.meta.env.DEV && result.issues.length) {
  console.warn("[問題データ] 検証で問題が見つかりました", result.issues);
}


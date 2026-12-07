import type { ValidationIssue } from "../../schema/validate";

/** 項目名を、エンジニアでなくてもわかる言葉にする */
const FIELD_JA: Record<string, string> = {
  id: "ID", status: "状態", mode: "対象", subject: "教科", domain: "分野", unit: "単元", tags: "タグ", grade: "学年",
  difficulty: "むずかしさ", question: "問題文", figure: "図", choices: "選択肢", answer: "正解",
  hint: "ヒント", explanation: "解説", "(全体)": "全体",
};
export const fieldJa = (field: string): string => {
  const head = field.split(/[.[]/)[0];
  const ja = FIELD_JA[head];
  if (!ja) return field;
  return head === field ? ja : `${ja}（${field.slice(head.length).replace(/^\./, "")}）`;
};

export function IssueList({ issues, showSource = false }: { issues: readonly ValidationIssue[]; showSource?: boolean }) {
  if (!issues.length) return null;
  return (
    <ul className="issue-list">
      {issues.map((i, n) => (
        <li key={n} className={i.level}>
          <span className="issue-level">{i.level === "error" ? "直すところ" : "おすすめ"}</span>
          {showSource && i.source && <span className="issue-source">{i.source}</span>}
          <code>{i.questionRef}</code> の <strong>{fieldJa(i.field)}</strong>：{i.message}
        </li>
      ))}
    </ul>
  );
}

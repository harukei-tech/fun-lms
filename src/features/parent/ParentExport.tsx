import { useMemo, useState } from "react";
import { toExportJson } from "../../engine/approve";
import { useBank } from "./useBank";

type Scope = "local" | "all";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
};

export function ParentExport() {
  const { bank } = useBank();
  const [scope, setScope] = useState<Scope>("local");
  const [copied, setCopied] = useState(false);

  const qs = useMemo(
    () =>
      bank.entries
        .filter((e) => e.state === "active" && e.question?.status === "published" && (scope === "all" || e.source !== "repo"))
        .map((e) => e.question!),
    [bank, scope],
  );
  const json = toExportJson(qs);
  const name = scope === "local" ? `approved-${stamp()}.json` : `all-published-${stamp()}.json`;

  return (
    <main className="screen">
      <h1>エクスポート</h1>
      <section className="panel">
        <fieldset className="plain">
          <label className="radio">
            <input type="radio" checked={scope === "local"} onChange={() => setScope("local")} />
            親ページで公開した問題だけ（みんなに公開中のもの。リポジトリにまだ無いもの。おすすめ）
          </label>
          <label className="radio">
            <input type="radio" checked={scope === "all"} onChange={() => setScope("all")} />
            公開中のすべての問題（リポジトリの問題も含む）
          </label>
        </fieldset>
        <p>{qs.length}問 → <code>{name}</code></p>
        <div className="button-row">
          <button type="button" className="primary-button" disabled={!qs.length} onClick={() => download(name, json)}>ダウンロード</button>
          <button
            type="button"
            className="secondary-button"
            disabled={!qs.length}
            onClick={() => navigator.clipboard?.writeText(json).then(() => setCopied(true), () => setCopied(false))}
          >
            {copied ? "コピーしました" : "クリップボードにコピー"}
          </button>
        </div>
        <ol className="small steps">
          <li>ダウンロードしたファイルを、リポジトリの <code>data/questions/</code> に置く</li>
          <li>リポジトリにある元の下書きを承認した場合は、元のファイルからその下書きを消す（同じ id が2つあるとエラーになります）</li>
          <li><code>docker compose run --rm app npm run validate</code> で確認する</li>
          <li>リポジトリに反映してデプロイすると、みんなに公開中の同じ id の問題は「反映済み」になり、リポジトリの方が使われる</li>
        </ol>
      </section>
      {qs.length > 0 && <pre className="json-preview">{json}</pre>}
    </main>
  );
}

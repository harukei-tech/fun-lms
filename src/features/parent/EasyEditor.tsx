import { domains } from "../../data/loadQuestions";

type Obj = Record<string, unknown>;

const FIGURE_LABEL: Record<string, string> = {
  clock: "とけい", count: "かずを数える絵", array: "ならんだ絵（かけ算）", ruler: "ものさし",
  shape: "かたち", bar: "ぼうグラフ", image: "画像", svg: "自由な図（SVG）",
};
const FIELD_LABEL: Record<string, string> = {
  hour: "時（1〜12）", minute: "分（0〜59）", item: "絵の種類", groups: "まとまりごとの数（カンマ区切り）",
  rows: "れつの数", cols: "1れつの数", lengthMm: "テープの長さ（mm）", shape: "かたち", labels: "項目（カンマ区切り）",
  values: "値（カンマ区切り）", unit: "単位", alt: "図の説明（読み上げ用）", src: "画像のパス", svg: "SVG",
};
const ITEM_OPTIONS = ["apple", "star", "block", "car", "fish"];
const ITEM_NAMES: Record<string, string> = { apple: "りんご", star: "ほし", block: "ブロック", car: "くるま", fish: "さかな" };
const SHAPE_OPTIONS: Record<string, string> = { triangle: "さんかく", square: "ましかく", rectangle: "ながしかく", circle: "まる", box: "はこ" };

const str = (v: unknown) => (typeof v === "string" ? v : "");
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

/** JSON を知らなくても問題を直せるフォーム。値の形は JSON と同じ（エラーはその場で検証される） */
export function EasyEditor({ value, onChange }: { value: Obj; onChange: (v: Obj) => void }) {
  const set = (k: string, v: unknown) => {
    const next = { ...value };
    if (v === undefined || v === "") delete next[k];
    else next[k] = v;
    onChange(next);
  };
  const mode = str(value.mode) === "adult" ? "adult" : "kid";
  // 分野を選ぶと教科（subject）も決まる（kid は さんすう・こくご の2教科）
  const domainList = Object.entries(domains[mode] ?? {}).flatMap(([subject, ds]) => ds.map((d) => ({ subject, d })));
  const setDomain = (d: string) => {
    const hit = domainList.find((x) => x.d === d);
    onChange({ ...value, domain: d, ...(hit ? { subject: hit.subject } : {}) });
  };
  const choices = arr(value.choices);
  const answerIdx = choices.indexOf(str(value.answer));
  const figure = value.figure && typeof value.figure === "object" ? (value.figure as Obj) : null;

  const setChoice = (i: number, text: string) => {
    const next = [...choices];
    next[i] = text;
    const patch: Obj = { ...value, choices: next };
    if (i === answerIdx) patch.answer = text; // 正解の選択肢を直したら、答えも一緒に直す
    onChange(patch);
  };
  const removeChoice = (i: number) => {
    const next = choices.filter((_, j) => j !== i);
    onChange({ ...value, choices: next, answer: i === answerIdx ? "" : value.answer });
  };

  return (
    <div className="easy-editor">
      <div className="form-grid">
        <label>
          対象
          <input type="text" value={mode === "kid" ? "小学生（kid）" : "おとな（adult）"} readOnly />
        </label>
        <label>
          分野
          <select value={str(value.domain)} onChange={(e) => setDomain(e.target.value)}>
            {!domainList.some((x) => x.d === str(value.domain)) && <option value={str(value.domain)}>{str(value.domain) || "（えらんでください）"}</option>}
            {domainList.map(({ subject, d }) => <option key={d} value={d}>{Object.keys(domains[mode] ?? {}).length > 1 ? `${subject} / ${d}` : d}</option>)}
          </select>
        </label>
        <label>
          単元
          <input type="text" value={str(value.unit)} onChange={(e) => set("unit", e.target.value)} />
        </label>
        {mode === "kid" && (
          <label>
            学年
            <select value={Number(value.grade) || ""} onChange={(e) => set("grade", Number(e.target.value) || undefined)}>
              {!value.grade && <option value="">（えらんでください）</option>}
              {[1, 2, 3, 4, 5, 6].map((g) => <option key={g} value={g}>小学{g}年</option>)}
            </select>
          </label>
        )}
        <label>
          {mode === "kid" ? "むずかしさ（学年の中で）" : "むずかしさ"}
          <select value={Number(value.difficulty) || 1} onChange={(e) => set("difficulty", Number(e.target.value))}>
            <option value={1}>1（やさしい）</option>
            <option value={2}>2（ふつう）</option>
            <option value={3}>3（むずかしい）</option>
          </select>
        </label>
      </div>

      <label className="field">
        問題文
        <textarea rows={2} value={str(value.question)} onChange={(e) => set("question", e.target.value)} />
      </label>

      <fieldset className="choices-edit">
        <legend>選択肢（正解に ◉ をつける）</legend>
        {choices.map((c, i) => (
          <div key={i} className={`choice-row${i === answerIdx ? " is-answer" : ""}`}>
            <input type="radio" name="answer" aria-label={`${i + 1}番目を正解にする`} checked={i === answerIdx} onChange={() => set("answer", c)} />
            <input type="text" value={c} onChange={(e) => setChoice(i, e.target.value)} aria-label={`選択肢${i + 1}`} />
            <button type="button" className="secondary-button small-button" disabled={choices.length <= 2} onClick={() => removeChoice(i)}>消す</button>
          </div>
        ))}
        {choices.length < 4 && (
          <button type="button" className="secondary-button small-button" onClick={() => set("choices", [...choices, ""])}>＋ 選択肢を足す</button>
        )}
        {answerIdx < 0 && <p className="form-error small">正解をえらんでください</p>}
      </fieldset>

      <label className="field">
        ヒント（まちがえたときに出す{mode === "kid" ? "。小学生向けには必ず書く" : "。なくてもよい"}）
        <textarea rows={2} value={str(value.hint)} onChange={(e) => set("hint", e.target.value)} />
      </label>
      <label className="field">
        解説（回答のあとに出す{mode === "adult" ? "。おとな向けには必ず書く" : "。なくてもよい"}）
        <textarea rows={3} value={str(value.explanation)} onChange={(e) => set("explanation", e.target.value)} />
      </label>
      <label className="field">
        タグ（カンマ区切り）
        <input
          type="text"
          value={arr(value.tags).join("、")}
          onChange={(e) => set("tags", e.target.value.split(/[,、]/).map((t) => t.trim()).filter(Boolean))}
        />
      </label>

      {figure && <FigureFields figure={figure} onChange={(f) => set("figure", f)} />}
    </div>
  );
}

function FigureFields({ figure, onChange }: { figure: Obj; onChange: (f: Obj | undefined) => void }) {
  const type = str(figure.type);
  const set = (k: string, v: unknown) => onChange({ ...figure, [k]: v });
  return (
    <fieldset className="figure-edit">
      <legend>図：{FIGURE_LABEL[type] ?? type}</legend>
      <div className="form-grid">
        {Object.entries(figure)
          .filter(([k]) => k !== "type")
          .map(([k, v]) => {
            const label = FIELD_LABEL[k] ?? k;
            if (k === "item")
              return (
                <label key={k}>{label}
                  <select value={str(v)} onChange={(e) => set(k, e.target.value)}>
                    {ITEM_OPTIONS.map((o) => <option key={o} value={o}>{ITEM_NAMES[o]}</option>)}
                  </select>
                </label>
              );
            if (k === "shape")
              return (
                <label key={k}>{label}
                  <select value={str(v)} onChange={(e) => set(k, e.target.value)}>
                    {Object.entries(SHAPE_OPTIONS).map(([o, n]) => <option key={o} value={o}>{n}</option>)}
                  </select>
                </label>
              );
            if (typeof v === "number")
              return (
                <label key={k}>{label}
                  <input type="number" value={v} onChange={(e) => set(k, Number(e.target.value))} />
                </label>
              );
            if (Array.isArray(v)) {
              const numeric = v.every((x) => typeof x === "number");
              return (
                <label key={k}>{label}
                  <input
                    type="text"
                    defaultValue={v.join(", ")}
                    onBlur={(e) => {
                      const parts = e.target.value.split(/[,、]/).map((t) => t.trim()).filter(Boolean);
                      set(k, numeric ? parts.map(Number) : parts);
                    }}
                  />
                </label>
              );
            }
            if (k === "svg")
              return (
                <label key={k} className="span-all">{label}
                  <textarea rows={4} value={str(v)} onChange={(e) => set(k, e.target.value)} />
                </label>
              );
            return (
              <label key={k} className={k === "alt" ? "span-all" : undefined}>{label}
                <input type="text" value={str(v)} onChange={(e) => set(k, e.target.value)} />
              </label>
            );
          })}
      </div>
      <button type="button" className="secondary-button small-button" onClick={() => onChange(undefined)}>図を消す</button>
    </fieldset>
  );
}

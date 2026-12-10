// 画面確認用：kid / adult を通しで操作してスクリーンショットを screenshots/ に保存する
// 実行：docker compose --profile tools run --rm e2e
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const out = "screenshots";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// 問題文 → 正解（adult を狙って正解・不正解させるため）
const ANSWERS = new Map();
for (const f of readdirSync("data/questions").filter((f) => f.endsWith(".json"))) {
  for (const q of JSON.parse(readFileSync(`data/questions/${f}`, "utf8"))) ANSWERS.set(q.question, q);
}

const browser = await chromium.launch();
let failed = false;
const shot = (page, name, opts = {}) => page.screenshot({ path: `${out}/${name}.png`, ...opts });

async function newPage(scheme, viewport = { width: 820, height: 1180 }) {
  const page = await browser.newPage({ viewport, colorScheme: scheme, reducedMotion: "reduce" });
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && page.errors.push(m.text()));
  return page;
}
function report(label, page) {
  console.log(`${label}: errors =`, page.errors);
  if (page.errors.length) failed = true;
}

/** kid：正解するまで左から順に押す */
async function kidAnswer(page) {
  await page.waitForSelector(".choice");
  const choices = page.locator(".choice");
  const n = await choices.count();
  for (let i = 0; i < n && !(await page.locator(".next-button").count()); i++) {
    const c = choices.nth(i);
    if (!(await c.isDisabled())) {
      await c.click();
      await page.waitForTimeout(80);
    }
  }
}

for (const scheme of ["light", "dark"]) {
  // ---- kid：通しのセッション ----
  const page = await newPage(scheme);
  await page.goto(`${BASE}/#/`);
  await page.waitForSelector(".home-card");
  await shot(page, `${scheme}-home`);
  await page.goto(`${BASE}/#/kid`);
  await page.waitForSelector(".rec-list");
  await shot(page, `${scheme}-kid-home`);
  // ぼうけんは「モンスターを2体たおす」まで続く（問題の数では終わらない）
  await page.click(".start-button");
  let kq = 0;
  while (!(await page.locator(".result-screen").count())) {
    await kidAnswer(page);
    if (kq === 0) await shot(page, `${scheme}-kid-battle`);
    kq++;
    await page.click(".next-button");
    await page.waitForTimeout(50);
  }
  console.log(`${scheme} kid run: ${kq}問`);
  await page.waitForSelector(".result-screen");
  // 経験値によっては Lv が上がらないこともあるので、出たときだけ撮る
  if (await page.waitForSelector(".levelup-overlay", { timeout: 6000 }).catch(() => null)) {
    await shot(page, `${scheme}-kid-levelup`);
    await page.click(".levelup-card .big-button");
  }
  await page.waitForTimeout(1200);
  await shot(page, `${scheme}-kid-result`, { fullPage: true });
  await page.goto(`${BASE}/#/kid/growth`);
  await page.waitForSelector(".radar-chart svg");
  await shot(page, `${scheme}-kid-growth`, { fullPage: true });
  report(`${scheme} kid`, page);
  await page.close();

  // ---- 図のテンプレート（問題を指定して表示） ----
  const figs = await newPage(scheme);
  for (const id of ["k-0001", "k-0002", "k-0003", "k-0004", "k-0005", "k-0006"]) {
    await figs.goto(`${BASE}/#/kid/play?ids=${id}`);
    await figs.waitForSelector(".figure");
    await shot(figs, `${scheme}-fig-${id}`, { clip: { x: 0, y: 0, width: 820, height: 760 } });
  }
  report(`${scheme} figures`, figs);
  await figs.close();

  // ---- adult：ホーム → 出題（正解・不正解・コンボ）→ 結果（レベルアップ）→ 成績 ----
  const ad = await newPage(scheme);
  await ad.goto(`${BASE}/#/`);
  // あと少しで Lv2 になる履歴を入れておく（40 XP）
  await ad.evaluate(() => {
    const ids = ["a-0001", "a-0002", "a-0003", "a-0004"];
    const t = Date.now() - 3 * 86400000;
    localStorage.setItem("fun-lms:v1:history:adult", JSON.stringify(ids.map((qid, i) => ({ qid, firstTry: true, attempts: 1, at: t + i }))));
  });
  await ad.goto(`${BASE}/#/adult`);
  await ad.waitForSelector(".adult-home");
  await shot(ad, `${scheme}-adult-home`, { fullPage: true });
  await ad.click(".start-button");
  let qi = 0;
  while (true) {
    await ad.waitForSelector(".choice:not([disabled])");
    const text = await ad.locator(".qcard-question").innerText();
    const q = ANSWERS.get(text.trim());
    const choices = await ad.locator(".choice-text").allInnerTexts();
    const right = choices.indexOf(q.answer);
    // 2問目だけわざと間違える。1問目はキーボードで回答
    const pickIdx = qi === 1 ? (right + 1) % choices.length : right;
    if (qi === 0) await ad.keyboard.press(String(pickIdx + 1));
    else await ad.locator(".choice").nth(pickIdx).click();
    await ad.waitForSelector(".adult-feedback");
    await shot(ad, `${scheme}-adult-q${qi + 1}`, { fullPage: true });
    qi++;
    await ad.keyboard.press("Enter");
    await ad.waitForTimeout(100);
    if (await ad.locator(".result-screen").count()) break;
  }
  await ad.waitForSelector(".levelup-overlay");
  await shot(ad, `${scheme}-adult-levelup`);
  await ad.click(".levelup-card .big-button");
  await ad.waitForTimeout(1200);
  await shot(ad, `${scheme}-adult-result`, { fullPage: true });
  await ad.goto(`${BASE}/#/adult/stats`);
  await ad.waitForSelector(".radar-chart svg");
  await shot(ad, `${scheme}-adult-stats`, { fullPage: true });
  report(`${scheme} adult (${qi}問)`, ad);
  await ad.close();
}

// ---- 親ページ：PIN設定 → 貼り付け → 編集・プレビュー → 承認 → エクスポート → 出題される ----
{
  const PASTE = "AIの出力です\n```json\n" + JSON.stringify([
    { id: "tmp-001", status: "draft", mode: "kid", subject: "さんすう", domain: "測定", unit: "時こくと時間", tags: ["とけい"], difficulty: 1, grade: 1,
      question: "とけいは なんじ？", figure: { type: "clock", hour: 10, minute: 0, alt: "10じの とけい" },
      choices: ["10じ", "12じ50ぷん", "2じ"], answer: "10じ", hint: "みじかい はりを 見てみよう。" },
    { id: "tmp-002", status: "draft", mode: "adult", subject: "セキュリティ", domain: "暗号", unit: "ハッシュ", tags: [], difficulty: 1,
      question: "ハッシュ関数の性質はどれか。", choices: ["衝突困難性", "可逆性"], answer: "可逆" },
  ], null, 2) + "\n```";

  const pg = await newPage("light", { width: 1280, height: 900 });
  // 問題生成サービスは、決まった応答で代わりをする（サブスクリプションを使わない）。
  // 公開版と同じく Worker の中継（/api/ai）経由でつながる形にする
  const AI_MOCK = JSON.parse(readFileSync("scripts/fixtures/ai-mock-response.json", "utf8"));
  let polls = 0;
  await pg.route("**/api/ai/**", (route) => {
    const r = route.request();
    const path = new URL(r.url()).pathname;
    if (path === "/api/ai/status") return route.fulfill({ json: { ready: true, mock: true } });
    if (path === "/api/ai/jobs" && r.method() === "POST") return route.fulfill({ status: 202, json: { id: "job-1" } });
    // 1回目は「作っているところ」、2回目にできあがる
    if (path === "/api/ai/jobs/job-1") return route.fulfill({ json: polls++ % 2 === 0 ? { state: "running", startedAt: 0 } : { state: "done", result: AI_MOCK } });
    return route.fulfill({ status: 404, json: { error: "not found" } });
  });
  // みんなの問題は、開発用の DB に書かずに、ここ（ブラウザの中）だけで持つ
  const shared = new Map();
  const usedIds = new Set();
  await pg.route("**/api/questions**", (route) => {
    const r = route.request();
    const id = decodeURIComponent(new URL(r.url()).pathname.replace(/^\/api\/questions\/?/, ""));
    if (r.method() === "GET") return route.fulfill({ json: { questions: [...shared.values()], usedIds: [...usedIds] } });
    const body = r.postDataJSON() ?? {};
    if (r.method() === "DELETE") {
      shared.delete(id);
      return route.fulfill({ json: { ok: true } });
    }
    const qid = body.question?.id;
    if (r.method() === "POST" && usedIds.has(qid)) return route.fulfill({ status: 409, json: { error: `id ${qid} はもう使われています` } });
    const entry = { question: body.question, authorName: body.author, authorKey: "screenshot", mine: true, createdAt: 0, updatedByName: body.author, updatedAt: 0 };
    shared.set(qid, entry);
    usedIds.add(qid);
    return route.fulfill({ status: r.method() === "POST" ? 201 : 200, json: entry });
  });
  await pg.goto(`${BASE}/#/`);
  await pg.click(".parent-link");
  await pg.waitForSelector(".pin-form");
  await shot(pg, "parent-pin-setup");
  const pins = pg.locator(".pin-form input");
  await pins.nth(0).fill("2468");
  await pins.nth(1).fill("2468");
  await pg.click(".pin-form button[type=submit]");
  await pg.waitForSelector(".parent-home");
  await shot(pg, "parent-list", { fullPage: true });
  // 作成者の名前（公開した問題に記録される）
  await pg.fill(".author-form input", "スクショ");
  await pg.click(".author-form button[type=submit]");
  await pg.waitForSelector(".author-line");
  await shot(pg, "parent-author");

  // ---- AIで作る（生成サービスは上の route で代わりをする） ----
  await pg.click(".parent-header >> text=AIで作る");
  await pg.waitForSelector(".ai-form");
  await pg.waitForTimeout(300);
  await pg.locator(".example-chip").first().click();
  await shot(pg, "parent-ai-form", { fullPage: true });
  await pg.click("button.primary-button:has-text(\"問題を作る\")");
  await pg.waitForSelector(".ai-card", { timeout: 120000 });
  await shot(pg, "parent-ai-result", { fullPage: true });
  await pg.locator(".ai-card").nth(0).locator("text=公開する").click();
  await pg.waitForSelector(".ai-card >> text=公開しました");
  console.log("ai publish:", await pg.locator(".ai-card .badge-good").first().innerText());
  // エラーのある3問目を、かんたん編集で直して公開
  await pg.locator(".ai-card").nth(2).locator("text=手直しする").click();
  await pg.waitForSelector(".easy-editor");
  await shot(pg, "parent-easy-edit-error", { fullPage: true });
  await pg.locator(".easy-editor select").first().selectOption("図形");
  await pg.waitForSelector(".ok-line");
  await shot(pg, "parent-easy-edit-fixed", { fullPage: true });
  await pg.click("text=保存して承認");
  await pg.waitForSelector(".flash");
  console.log("easy edit approve:", await pg.locator(".flash").innerText());
  await pg.click(".parent-header >> text=一覧");

  await pg.click(".parent-header >> text=JSON取り込み");
  await pg.fill(".json-input", PASTE);
  await pg.waitForSelector(".import-list");
  await shot(pg, "parent-import", { fullPage: true });
  await pg.click("text=下書きとして追加（2問）");
  await pg.waitForSelector(".parent-home");
  await pg.selectOption("select[aria-label=状態]", "draft");
  await shot(pg, "parent-list-drafts", { fullPage: true });

  // エラーのある adult の下書きを開いて直す
  await pg.locator("tr", { hasText: "ハッシュ関数" }).locator("text=開く").click();
  await pg.click("text=JSON（上級者向け）");
  await pg.waitForSelector(".json-edit");
  await shot(pg, "parent-edit-error", { fullPage: true });
  const fixed = JSON.stringify({ id: "tmp-002", status: "draft", mode: "adult", subject: "セキュリティ", domain: "暗号・認証", unit: "ハッシュ関数", tags: [], difficulty: 1,
    question: "暗号学的ハッシュ関数に求められる性質として、適切なものはどれか。", choices: ["衝突困難性", "可逆性", "鍵が必要であること", "出力長が入力長に比例すること"],
    answer: "衝突困難性", explanation: "同じハッシュ値になる2つの入力を見つけるのが困難であること（衝突困難性）が求められる。ハッシュ関数は一方向で、鍵は不要、出力は固定長。" }, null, 2);
  await pg.fill(".json-edit", fixed);
  await pg.waitForSelector(".ok-line");
  await pg.locator(".preview-frame .choice").first().click();
  await shot(pg, "parent-edit-preview-adult", { fullPage: true });
  await pg.click("text=保存して承認");
  await pg.waitForSelector(".flash");
  console.log("adult approve:", await pg.locator(".flash").innerText());

  // kid の下書きをプレビューで試して承認
  await pg.click("text=← 一覧");
  await pg.locator("tr", { hasText: "とけいは なんじ？" }).filter({ hasText: "この端末" }).locator("text=開く").click();
  await pg.waitForSelector(".preview-frame");
  await pg.locator(".preview-frame").getByRole("button", { name: "2じ", exact: true }).click();
  await shot(pg, "parent-edit-preview-kid", { fullPage: true });
  await pg.click("text=承認して公開");
  await pg.waitForSelector(".flash");
  const kidMsg = await pg.locator(".flash").innerText();
  console.log("kid approve:", kidMsg);
  const kidId = /k-\d{4}/.exec(kidMsg)?.[0];

  // リポジトリの下書き k-0007 を承認
  await pg.click("text=← 一覧");
  await pg.locator("tr", { hasText: "1Lは なんdL" }).locator("text=開く").click();
  await pg.waitForSelector(".preview-frame img");
  await shot(pg, "parent-edit-repo-draft", { fullPage: true });
  await pg.click("text=承認して公開");
  await pg.waitForSelector(".flash");
  console.log("repo draft approve:", await pg.locator(".flash").innerText());

  await pg.click(".parent-header >> text=一覧");
  await shot(pg, "parent-list-after", { fullPage: true });
  await pg.click(".parent-header >> text=エクスポート");
  await pg.waitForSelector(".json-preview");
  await shot(pg, "parent-export", { fullPage: true });
  console.log("export ids:", JSON.parse(await pg.locator(".json-preview").innerText()).map((q) => q.id).join(","));

  // 承認した問題が kid で出題される
  await pg.goto(`${BASE}/#/kid/play?ids=${kidId},k-0007`);
  await pg.waitForSelector(".choice");
  console.log("kid play (承認した問題):", await pg.locator(".qcard-question").innerText());

  // ロック → 間違ったPIN → 正しいPIN
  await pg.goto(`${BASE}/#/parent`);
  await pg.click("text=ロックして戻る");
  await pg.waitForSelector(".home-card");
  await pg.goto(`${BASE}/#/parent`);
  await pg.waitForSelector(".pin-form");
  await pg.fill(".pin-form input", "1111");
  await pg.click(".pin-form button[type=submit]");
  await pg.waitForSelector(".form-error");
  await shot(pg, "parent-pin-wrong");
  console.log("wrong pin:", await pg.locator(".form-error").innerText());
  await pg.fill(".pin-form input", "2468");
  await pg.click(".pin-form button[type=submit]");
  await pg.waitForSelector(".parent-home");
  console.log("unlock with correct pin: ok");
  report("parent", pg);
  await pg.close();
}

// ---- スマホ幅 ----
for (const path of ["", "kid", "kid/growth", "kid/play?ids=k-0004", "adult", "adult/stats", "adult/play?ids=a-0002"]) {
  const phone = await newPage("light", { width: 375, height: 740 });
  await phone.goto(`${BASE}/#/${path}`);
  await phone.waitForTimeout(400);
  const name = `phone-${path.replace(/[^a-z0-9]+/gi, "_") || "home"}`;
  await shot(phone, name, { fullPage: true });
  const sw = await phone.evaluate(() => document.documentElement.scrollWidth);
  console.log(`${name}: scrollWidth = ${sw}`);
  if (sw > 375) failed = true;
  report(name, phone);
  await phone.close();
}

await browser.close();
process.exit(failed ? 1 : 0);

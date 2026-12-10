import { useEffect, useState } from "react";
import { SetupPin } from "./PinGate";
import { subscribeSync, syncStatus, type SyncStatus } from "../../storage/sync";
import { FAST_UP, LEVEL_DOWN, LEVEL_UP } from "../../engine/level";
import { loadHistory } from "../../storage/progress";
import { kidLevels } from "../kid/kidData";
import { AuthorNameForm } from "./AuthorName";

const SYNC_TEXT: Record<SyncStatus, string> = {
  synced: "✅ サーバーのデータベースに保存しています。",
  offline: "⚠️ サーバーにつながっていません。この端末に保存しておき、つながったら送ります。",
  disabled: "この端末にだけ保存しています。",
};

export function ParentSettings() {
  const [done, setDone] = useState(false);
  const [sync, setSync] = useState(syncStatus);
  useEffect(() => subscribeSync(setSync), []);
  return (
    <main className="screen">
      <KidLevelPanel />
      <section className="panel">
        <h2>作成者の名前</h2>
        <p className="muted small">
          問題を公開・変更すると、この名前が記録され、問題の一覧に「作成：○○」と表示されます。
          名前のほかに、このブラウザの利用者（クッキー）でも見分けているので、同じ名前の人がいても「自分の問題」は区別できます。
        </p>
        <AuthorNameForm />
      </section>
      {done ? <p className="flash">PINを変更しました。</p> : <SetupPin title="PINの変更" onDone={() => setDone(true)} />}
      <section className="panel">
        <h2>学習データの保存</h2>
        <p>{SYNC_TEXT[sync]}</p>
        <p className="muted small">
          ログインは使わず、このブラウザのクッキーで利用者を見分けています（同じブラウザなら、こども・おとなの進捗はそれぞれ続きから）。
          ブラウザのクッキーを消したり別のブラウザで開いたりすると、新しい利用者として最初から始まります。
          PINと音の設定は、この端末にだけ保存されます。
        </p>
      </section>
    </main>
  );
}

/** 小学生モードの、教科ごとのいまの位置（自動で決まる。保護者の操作はいらない） */
function KidLevelPanel() {
  const levels = kidLevels(loadHistory("kid"));
  return (
    <section className="panel">
      <h2>小学生モードのいまの学習レベル</h2>
      <p className="muted small">
        操作は不要です。教科ごとに小1のいちばん易しい問題から始め、正誤に合わせて自動で上下します（1年ステップ1〜3 → 2年ステップ1〜3 → …）。
        いまの段の問題を{FAST_UP}問つづけて、または直近{LEVEL_UP.window}問中{LEVEL_UP.need}問、1回目で正解すると1段上へ。
        直近{LEVEL_DOWN.window}問中{LEVEL_DOWN.max}問以下なら1段下へ戻ります。出題はいまの段が7割、同じ学年の下のステップの復習が3割で、学年はまたぎません。
      </p>
      <ul className="level-list">
        {Object.entries(levels).map(([s, lv]) => {
          const ok = lv.recent.filter(Boolean).length;
          return (
            <li key={s}>
              <span className="level-subject">{s}</span>
              <span className="level-step">
                小学<strong>{lv.grade}</strong>年・ステップ <strong>{lv.step}</strong>
                <span className="muted small">（{lv.index + 1} / {lv.rungs} 段目）</span>
              </span>
              <span className="muted small">
                直近：{lv.recent.length ? `${lv.recent.length}問中 ${ok}問 正解` : "まだなし"}
                {lv.next ? `・あと${lv.toNext}問つづけて正解で 小${lv.next.grade}ステップ${lv.next.step}へ` : "・いちばん上の段"}
                ・答えた数 {lv.answered}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

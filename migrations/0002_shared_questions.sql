-- みんなで共有する公開済みの問題。親ページで公開すると入る（server/sharedQuestions.ts）
-- 作成者・最後に更新した人は、クッキーの利用者（users.id）と、親ページで設定した名前で記録する
-- 公開をやめても行は消さない（deleted_at を入れる）。同じ id が別の問題に使われると、回答履歴と食いちがうため
CREATE TABLE IF NOT EXISTS shared_questions (
  id              TEXT PRIMARY KEY,   -- k-0001 / a-0001
  mode            TEXT NOT NULL CHECK (mode IN ('kid', 'adult')),
  data            TEXT NOT NULL,      -- 問題の JSON（検証済み）
  author_id       TEXT NOT NULL,
  author_name     TEXT NOT NULL,
  created_at      INTEGER NOT NULL,
  updated_by_id   TEXT NOT NULL,
  updated_by_name TEXT NOT NULL,
  updated_at      INTEGER NOT NULL,
  deleted_at      INTEGER
);

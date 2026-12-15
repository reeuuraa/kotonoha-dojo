-- ことのは道場：クラウドアカウント保存＆パブリックランキング用テーブル
CREATE TABLE IF NOT EXISTS kotonoha_users (
  username TEXT PRIMARY KEY,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '🌸',
  goal TEXT NOT NULL DEFAULT '',
  xp INTEGER NOT NULL DEFAULT 0,
  blitz_best INTEGER NOT NULL DEFAULT 0,
  perfect_tests INTEGER NOT NULL DEFAULT 0,
  mastered_count INTEGER NOT NULL DEFAULT 0,
  progress_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kotonoha_sessions (
  token TEXT PRIMARY KEY,
  username TEXT NOT NULL REFERENCES kotonoha_users(username) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kotonoha_users_xp ON kotonoha_users (xp DESC);
CREATE INDEX IF NOT EXISTS idx_kotonoha_users_blitz ON kotonoha_users (blitz_best DESC);
CREATE INDEX IF NOT EXISTS idx_kotonoha_users_perfect ON kotonoha_users (perfect_tests DESC);

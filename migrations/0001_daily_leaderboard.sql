CREATE TABLE IF NOT EXISTS daily_tickets (
  ticket_id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  player_hash TEXT NOT NULL,
  rule_id TEXT NOT NULL,
  hero_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  UNIQUE(date, player_hash)
);

CREATE TABLE IF NOT EXISTS daily_scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  player_hash TEXT NOT NULL,
  ticket_id TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL,
  hero_id TEXT NOT NULL,
  stage_reached INTEGER NOT NULL,
  score INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL,
  kills INTEGER NOT NULL,
  weapons_json TEXT NOT NULL,
  client_version TEXT NOT NULL,
  submitted_at INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  UNIQUE(date, player_hash)
);

CREATE INDEX IF NOT EXISTS idx_daily_scores_rank
  ON daily_scores(date, hidden, score DESC, stage_reached DESC, duration_sec ASC, submitted_at ASC);

CREATE INDEX IF NOT EXISTS idx_daily_scores_player
  ON daily_scores(date, player_hash);

CREATE INDEX IF NOT EXISTS idx_daily_tickets_lookup
  ON daily_tickets(date, player_hash);

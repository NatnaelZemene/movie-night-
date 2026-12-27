CREATE TABLE IF NOT EXISTS app_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  voting_open INTEGER NOT NULL DEFAULT 1 CHECK (voting_open IN (0, 1)),
  vote_epoch INTEGER NOT NULL DEFAULT 0 CHECK (vote_epoch >= 0)
);
INSERT OR IGNORE INTO app_settings (id, voting_open, vote_epoch) VALUES (1, 1, 0);
CREATE TABLE IF NOT EXISTS admin_sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS admin_login_limits (ip_hash TEXT PRIMARY KEY, failures INTEGER NOT NULL DEFAULT 0, reset_at INTEGER NOT NULL);

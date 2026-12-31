-- Cloudflare D1 schema for the University of Gondar Informatics movie night.
-- Private attendee details are only accessed by the Pages Function.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_stats (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  attendee_count INTEGER NOT NULL DEFAULT 0 CHECK (attendee_count >= 0)
);

INSERT OR IGNORE INTO app_stats (id, attendee_count) VALUES (1, 0);

CREATE TABLE IF NOT EXISTS attendees (
  client_key TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 60),
  department TEXT NOT NULL DEFAULT '' CHECK (length(department) <= 80),
  telegram_username TEXT NOT NULL DEFAULT '' CHECK (
    telegram_username = '' OR (
      length(telegram_username) BETWEEN 5 AND 32
      AND telegram_username NOT GLOB '*[^A-Za-z0-9_]*'
    )
  ),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TRIGGER IF NOT EXISTS attendees_increment_total
AFTER INSERT ON attendees
BEGIN
  UPDATE app_stats SET attendee_count = attendee_count + 1 WHERE id = 1;
END;

CREATE TABLE IF NOT EXISTS voter_receipts (
  voter_key TEXT PRIMARY KEY,
  movie_id TEXT NOT NULL CHECK (movie_id IN (
    'social-network', 'imitation-game', 'the-martian', 'mitchells-machines',
    'hidden-figures', 'yewendoch-guday', 'balageru', 'adisu-sew', 'kezkazaw-tornet'
  )),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS movie_votes (
  movie_id TEXT PRIMARY KEY CHECK (movie_id IN (
    'social-network', 'imitation-game', 'the-martian', 'mitchells-machines',
    'hidden-figures', 'yewendoch-guday', 'balageru', 'adisu-sew', 'kezkazaw-tornet'
  )),
  vote_count INTEGER NOT NULL DEFAULT 0 CHECK (vote_count >= 0)
);

INSERT OR IGNORE INTO movie_votes (movie_id, vote_count) VALUES
  ('social-network', 0),
  ('imitation-game', 0),
  ('the-martian', 0),
  ('mitchells-machines', 0),
  ('hidden-figures', 0),
  ('yewendoch-guday', 0),
  ('balageru', 0),
  ('adisu-sew', 0),
  ('kezkazaw-tornet', 0);

CREATE TRIGGER IF NOT EXISTS votes_increment_movie_total
AFTER INSERT ON voter_receipts
BEGIN
  INSERT INTO movie_votes (movie_id, vote_count)
  VALUES (NEW.movie_id, 1)
  ON CONFLICT (movie_id) DO UPDATE SET vote_count = vote_count + 1;
END;

CREATE TABLE IF NOT EXISTS app_settings (id INTEGER PRIMARY KEY CHECK (id = 1), voting_open INTEGER NOT NULL DEFAULT 1 CHECK (voting_open IN (0, 1)), vote_epoch INTEGER NOT NULL DEFAULT 0 CHECK (vote_epoch >= 0));
INSERT OR IGNORE INTO app_settings (id, voting_open, vote_epoch) VALUES (1, 1, 0);
CREATE TABLE IF NOT EXISTS admin_sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS admin_login_limits (ip_hash TEXT PRIMARY KEY, failures INTEGER NOT NULL DEFAULT 0, reset_at INTEGER NOT NULL);

CREATE TRIGGER IF NOT EXISTS attendees_decrement_total
AFTER DELETE ON attendees
BEGIN
  UPDATE app_stats
  SET attendee_count = CASE WHEN attendee_count > 0 THEN attendee_count - 1 ELSE 0 END
  WHERE id = 1;
END;

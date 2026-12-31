-- Add the Amharic film "Kezkazaw Tornet" (ቀዝቃዛው ጦርነት) to the allowed movie ids.
-- SQLite cannot change a CHECK constraint, so rebuild the two vote tables.

DROP TRIGGER IF EXISTS votes_increment_movie_total;

CREATE TABLE voter_receipts_new (
  voter_key TEXT PRIMARY KEY,
  movie_id TEXT NOT NULL CHECK (movie_id IN (
    'social-network', 'imitation-game', 'the-martian', 'mitchells-machines',
    'hidden-figures', 'yewendoch-guday', 'balageru', 'adisu-sew', 'kezkazaw-tornet'
  )),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO voter_receipts_new (voter_key, movie_id, created_at)
  SELECT voter_key, movie_id, created_at FROM voter_receipts;
DROP TABLE voter_receipts;
ALTER TABLE voter_receipts_new RENAME TO voter_receipts;

CREATE TABLE movie_votes_new (
  movie_id TEXT PRIMARY KEY CHECK (movie_id IN (
    'social-network', 'imitation-game', 'the-martian', 'mitchells-machines',
    'hidden-figures', 'yewendoch-guday', 'balageru', 'adisu-sew', 'kezkazaw-tornet'
  )),
  vote_count INTEGER NOT NULL DEFAULT 0 CHECK (vote_count >= 0)
);
INSERT INTO movie_votes_new (movie_id, vote_count)
  SELECT movie_id, vote_count FROM movie_votes;
INSERT OR IGNORE INTO movie_votes_new (movie_id, vote_count) VALUES ('kezkazaw-tornet', 0);
DROP TABLE movie_votes;
ALTER TABLE movie_votes_new RENAME TO movie_votes;

CREATE TRIGGER IF NOT EXISTS votes_increment_movie_total
AFTER INSERT ON voter_receipts
BEGIN
  INSERT INTO movie_votes (movie_id, vote_count)
  VALUES (NEW.movie_id, 1)
  ON CONFLICT (movie_id) DO UPDATE SET vote_count = vote_count + 1;
END;

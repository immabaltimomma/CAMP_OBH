-- CAMP OBH Stage 2: Fantasy Jacket.
-- Members pick eight songs before each MMJ set and assign each a point
-- value from 8 down to 1, every value used exactly once. After the set the
-- administrator enters what was actually played and the night scores itself.

-- The song pool. Seeded from the merged catalogue in 0006, editable by the
-- administrator afterwards. Not sample data.
CREATE TABLE IF NOT EXISTS fantasy_songs (
  id            INTEGER PRIMARY KEY,
  title         TEXT NOT NULL UNIQUE,
  browse_group  TEXT NOT NULL,                  -- album, Covers, or rarities
  browse_order  INTEGER NOT NULL DEFAULT 99,    -- group order, chronological
  category      TEXT NOT NULL,
  plays         INTEGER NOT NULL DEFAULT 0,     -- lifetime performances
  retired       INTEGER NOT NULL DEFAULT 0,     -- hidden from the picker
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_fantasy_songs_group
  ON fantasy_songs (browse_order, title);

-- One row per night of the trip that has an MMJ set to guess.
CREATE TABLE IF NOT EXISTS fantasy_nights (
  id          INTEGER PRIMARY KEY,
  label       TEXT NOT NULL,
  day         TEXT NOT NULL,                    -- YYYY-MM-DD, venue calendar
  lock_at     TEXT NOT NULL,                    -- ISO with offset; picks close
  prize       TEXT,
  status      TEXT NOT NULL DEFAULT 'open'
              CHECK (status IN ('open', 'closed')),
  sort_order  INTEGER NOT NULL DEFAULT 0,       -- drives the lock-out order
  closed_at   TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- A member's eight picks for one night.
--
-- The primary key is what enforces "each point value used exactly once":
-- a member cannot hold two 8s on the same night because the row would
-- collide. The unique index below enforces the other half, that the same
-- song cannot be picked twice at different values. Both rules are in the
-- schema rather than in a handler, so no code path can bypass them.
CREATE TABLE IF NOT EXISTS fantasy_picks (
  night_id    INTEGER NOT NULL REFERENCES fantasy_nights(id) ON DELETE CASCADE,
  member_id   TEXT    NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  song_id     INTEGER NOT NULL REFERENCES fantasy_songs(id),
  points      INTEGER NOT NULL CHECK (points BETWEEN 1 AND 8),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (night_id, member_id, points)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_fantasy_picks_song
  ON fantasy_picks (night_id, member_id, song_id);
CREATE INDEX IF NOT EXISTS idx_fantasy_picks_night
  ON fantasy_picks (night_id);

-- What the band actually played, entered by the administrator after the set.
CREATE TABLE IF NOT EXISTS fantasy_setlist (
  night_id    INTEGER NOT NULL REFERENCES fantasy_nights(id) ON DELETE CASCADE,
  song_id     INTEGER NOT NULL REFERENCES fantasy_songs(id),
  position    INTEGER,                          -- place in the set, if known
  PRIMARY KEY (night_id, song_id)
);

-- The three MMJ nights. Dates and the 21:00 lock come from the brief; the
-- administrator can change the label, the lock time, and the prize, and can
-- add or remove a night, so nothing here is hardcoded in the app.
INSERT OR IGNORE INTO fantasy_nights (id, label, day, lock_at, sort_order) VALUES
  (1, 'Night One',   '2027-01-14', '2027-01-14T21:00:00-05:00', 1),
  (2, 'Night Two',   '2027-01-15', '2027-01-15T21:00:00-05:00', 2),
  (3, 'Night Three', '2027-01-17', '2027-01-17T21:00:00-05:00', 3);

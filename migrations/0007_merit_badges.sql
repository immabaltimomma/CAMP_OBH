-- Merit badges and crew role tags.
--
-- Badges are awarded by hand from the Camp Office rather than earned by the
-- app watching for things. That is deliberate: "earned the Cenote badge"
-- means Candace decided it did, which is how a summer camp works and is a
-- great deal more fun than a rule engine.
--
-- Additive only. Nothing existing is altered except one new nullable column
-- on members, which every current row simply leaves empty.

-- ---------------------------------------------------------------- badges
-- The eight definitions. art_key names the export in public/js/art.js that
-- draws the medallion; tone picks its ring colour and must stay inside the
-- four graphic colours the palette allows for artwork.
CREATE TABLE IF NOT EXISTS merit_badges (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slug       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  blurb      TEXT,
  art_key    TEXT NOT NULL,
  tone       TEXT NOT NULL DEFAULT 'green'
             CHECK (tone IN ('green','burgundy','terracotta','lagoon')),
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- ------------------------------------------------------------ the awards
-- One row per person per badge. The primary key is what stops a badge being
-- awarded twice, the same way the Fantasy Jacket rules are enforced by the
-- schema rather than by code that can be bypassed.
CREATE TABLE IF NOT EXISTS member_badges (
  member_id  TEXT    NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  badge_id   INTEGER NOT NULL REFERENCES merit_badges(id) ON DELETE CASCADE,
  awarded_at TEXT    NOT NULL DEFAULT (datetime('now')),
  awarded_by TEXT    REFERENCES members(id),
  note       TEXT,
  is_sample  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (member_id, badge_id)
);

CREATE INDEX IF NOT EXISTS idx_member_badges_badge ON member_badges (badge_id);

-- ------------------------------------------------------------- role tags
-- The fun title under someone's name on the roster: Camp Chief, Taco
-- Patrol, Setlist Master. Free text rather than a fixed list, because the
-- joke is the point and a dropdown would kill it.
ALTER TABLE members ADD COLUMN role_tag TEXT;

-- ----------------------------------------------------------------- seeds
-- Reference data, not sample data: these eight exist for every trip and are
-- not cleared by the Camp Office's CLEAR confirmation.
INSERT OR IGNORE INTO merit_badges (slug, name, blurb, art_key, tone, sort_order) VALUES
  ('campfire', 'Campfire',  'Showed up for the first night and stayed for the encore.',        'badgeCampfire', 'green',      1),
  ('cenote',   'Cenote',    'Went in the water. All the way in.',                              'badgeCenote',   'lagoon',     2),
  ('night-owl','Night Owl', 'Still standing for the late set.',                                'badgeNightOwl', 'burgundy',   3),
  ('setlist',  'Setlist',   'Called a song before the band played it.',                        'badgeSetlist',  'terracotta', 4),
  ('agave',    'Agave',     'Tried the good stuff and lived to describe it.',                  'badgeAgave',    'lagoon',     5),
  ('palms',    'Palms',     'Did absolutely nothing for an entire afternoon, on purpose.',     'badgePalms',    'green',      6),
  ('traveler', 'Traveler',  'Got everyone, and everyone''s bags, from CUN to the room block.',  'badgeTraveler', 'burgundy',   7),
  ('sunburst', 'Sunburst',  'Saw the sun come up over the water at least once.',                'badgeSunburst', 'terracotta', 8);

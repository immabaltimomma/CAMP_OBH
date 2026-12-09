-- CAMP OBH / stage 1 schema
-- Every table that holds seedable content carries is_sample so the admin
-- "clear sample data" action can remove all of it in one pass.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------- settings
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ------------------------------------------------------------------- trip
-- One editable record. A future trip edits this row rather than the code.
CREATE TABLE IF NOT EXISTS trip (
  id                 INTEGER PRIMARY KEY CHECK (id = 1),
  brand_name         TEXT NOT NULL,
  tagline            TEXT NOT NULL,
  event_name         TEXT NOT NULL,
  start_date         TEXT NOT NULL,          -- YYYY-MM-DD, first day
  end_date           TEXT NOT NULL,          -- YYYY-MM-DD, last day
  countdown_target   TEXT NOT NULL,          -- ISO datetime with offset
  venue_name         TEXT NOT NULL,
  venue_city         TEXT NOT NULL,
  venue_country      TEXT NOT NULL,
  timezone           TEXT NOT NULL,
  arrival_airport    TEXT NOT NULL,
  organizer_name     TEXT NOT NULL,
  venmo_handle       TEXT NOT NULL,
  medical_line       TEXT,
  consulate_name     TEXT,
  consulate_phone    TEXT,
  consulate_address  TEXT,
  disclaimer         TEXT NOT NULL,
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ----------------------------------------------------------------- stages
CREATE TABLE IF NOT EXISTS stages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  blurb      TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_sample  INTEGER NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------- members
CREATE TABLE IF NOT EXISTS members (
  id              TEXT PRIMARY KEY,
  display_name    TEXT NOT NULL,
  role            TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
  pronouns        TEXT,
  photo_key       TEXT,                     -- R2 object key, null = monogram
  avatar_tone     TEXT NOT NULL DEFAULT 'green',
  favorite_songs  TEXT,
  about           TEXT,
  room_number     TEXT,
  arrival_note    TEXT,
  departure_note  TEXT,
  share_room      INTEGER NOT NULL DEFAULT 1,
  share_flights   INTEGER NOT NULL DEFAULT 1,
  share_itinerary INTEGER NOT NULL DEFAULT 1,
  claimed_at      TEXT,
  last_seen_at    TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  is_sample       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_members_name ON members(display_name);

-- ----------------------------------------------------------------- events
-- Everything that appears on the schedule, field trips included.
CREATE TABLE IF NOT EXISTS events (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  title         TEXT NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN
                  ('set','artist_activity','resort_experience','field_trip','meetup')),
  stage_id      INTEGER REFERENCES stages(id) ON DELETE SET NULL,
  location_text TEXT,
  day           TEXT NOT NULL,              -- YYYY-MM-DD
  start_time    TEXT,                       -- HH:MM, 24h, null = time TBA
  end_time      TEXT,
  description   TEXT,
  created_by    TEXT REFERENCES members(id) ON DELETE SET NULL,
  is_sample     INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_events_day ON events(day, start_time);

-- Cost and capacity facts that only field trips carry.
CREATE TABLE IF NOT EXISTS field_trip_details (
  event_id        INTEGER PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
  price_cents     INTEGER NOT NULL DEFAULT 0,
  capacity        INTEGER,                  -- null = uncapped
  signup_deadline TEXT,                     -- YYYY-MM-DD
  meeting_point   TEXT
);

CREATE TABLE IF NOT EXISTS event_rsvps (
  event_id   INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  member_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  status     TEXT NOT NULL CHECK (status IN ('going','interested','maybe')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (event_id, member_id)
);

CREATE TABLE IF NOT EXISTS field_trip_signups (
  event_id     INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  member_id    TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  signed_up_at TEXT NOT NULL DEFAULT (datetime('now')),
  withdrawn_at TEXT,
  PRIMARY KEY (event_id, member_id)
);

-- Venmo cannot report back, so payment state is recorded by the organizer.
CREATE TABLE IF NOT EXISTS payments (
  event_id         INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  member_id        TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  status           TEXT NOT NULL DEFAULT 'unpaid'
                     CHECK (status IN ('unpaid','partial','paid')),
  amount_paid_cents INTEGER NOT NULL DEFAULT 0,
  paid_on          TEXT,
  note             TEXT,
  updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (event_id, member_id)
);

-- ---------------------------------------------------------------- packing
CREATE TABLE IF NOT EXISTS packing_templates (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  label      TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT 'General',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_sample  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS packing_group_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  label      TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT 'General',
  owner_id   TEXT REFERENCES members(id) ON DELETE SET NULL,
  checked    INTEGER NOT NULL DEFAULT 0,
  checked_by TEXT REFERENCES members(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_sample  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS packing_personal_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  label      TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT 'General',
  checked    INTEGER NOT NULL DEFAULT 0,
  origin     TEXT NOT NULL DEFAULT 'custom'
               CHECK (origin IN ('preloaded','custom','campfire')),
  origin_ref INTEGER,                        -- campfire night, for stage 2
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_personal_items ON packing_personal_items(member_id);

-- ---------------------------------------------------------------- flights
CREATE TABLE IF NOT EXISTS flights (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id      TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  direction      TEXT NOT NULL CHECK (direction IN ('arrival','departure')),
  airline        TEXT,
  flight_number  TEXT,
  airport        TEXT NOT NULL DEFAULT 'CUN',
  scheduled_at   TEXT,                       -- YYYY-MM-DDTHH:MM local
  share_transfer INTEGER NOT NULL DEFAULT 0,
  notes          TEXT,
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  is_sample      INTEGER NOT NULL DEFAULT 0,
  UNIQUE (member_id, direction)
);

-- ---------------------------------------------------------- status board
CREATE TABLE IF NOT EXISTS statuses (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  preset     TEXT NOT NULL,
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_sample  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_statuses_recent ON statuses(created_at DESC);

-- ------------------------------------------------------- group comms
CREATE TABLE IF NOT EXISTS announcements (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  pinned     INTEGER NOT NULL DEFAULT 0,
  created_by TEXT REFERENCES members(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_sample  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS polls (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  question   TEXT NOT NULL,
  multi      INTEGER NOT NULL DEFAULT 0,
  is_closed  INTEGER NOT NULL DEFAULT 0,
  created_by TEXT REFERENCES members(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_sample  INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS poll_options (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  poll_id    INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  label      TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS poll_votes (
  poll_id    INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  option_id  INTEGER NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
  member_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (poll_id, option_id, member_id)
);

-- --------------------------------------------------------- trip reference
CREATE TABLE IF NOT EXISTS info_blocks (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  section    TEXT NOT NULL,   -- resort | dining | emergency | tips | spanish
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_sample  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_info_section ON info_blocks(section, sort_order);

CREATE TABLE IF NOT EXISTS dining_reservations (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  restaurant  TEXT NOT NULL,
  reserved_at TEXT,                          -- YYYY-MM-DDTHH:MM
  party_note  TEXT,
  dress_code  TEXT,
  created_by  TEXT REFERENCES members(id) ON DELETE SET NULL,
  is_sample   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS shared_notes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id  TEXT REFERENCES members(id) ON DELETE SET NULL,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_sample  INTEGER NOT NULL DEFAULT 0
);

-- ------------------------------------------------------------ activity
CREATE TABLE IF NOT EXISTS activity (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id  TEXT REFERENCES members(id) ON DELETE SET NULL,
  kind       TEXT NOT NULL,
  summary    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_sample  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_activity_recent ON activity(created_at DESC);

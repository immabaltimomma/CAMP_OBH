-- Sample content for CAMP OBH. Every row here carries is_sample = 1 and is
-- removed by the one-tap "Clear sample data" action in the admin dashboard.
-- Deliberately NOT seeded: the artist lineup and official set times. Stage
-- rows and placeholder slots exist so the schedule layout is visible, but no
-- performance is attributed to any artist at any time.

-- Candace's own row is is_sample = 0 so clearing samples never deletes the
-- administrator.
INSERT OR IGNORE INTO members (id, display_name, role, avatar_tone, claimed_at, is_sample)
VALUES ('m-candace', 'Candace', 'admin', 'burgundy', datetime('now'), 0);

INSERT INTO members (id, display_name, role, avatar_tone, favorite_songs, room_number, share_room, is_sample) VALUES
 ('s-mem-01','Alex','member','green','',        '2114', 1, 1),
 ('s-mem-02','Bri','member','marigold','',      '2116', 1, 1),
 ('s-mem-03','Cam','member','mustard','',        '2118', 1, 1),
 ('s-mem-04','Dev','member','charcoal','',    '2120', 0, 1),
 ('s-mem-05','Elena','member','burgundy','',    '2122', 1, 1),
 ('s-mem-06','Flo','member','green','',         '2124', 1, 1),
 ('s-mem-07','Gus','member','marigold','',      '2126', 1, 1),
 ('s-mem-08','Harper','member','mustard','',     '2128', 1, 1),
 ('s-mem-09','Ira','member','charcoal','',    '2130', 1, 1);

-- The three stages, from the event's own published description of the venue.
-- is_sample = 0: these are the event's three real stages, and the app needs
-- them to survive a sample-data clear.
INSERT INTO stages (name, blurb, sort_order, is_sample) VALUES
 ('Beach Stage','Daytime and sunset shows on the sand. Bring a floatie.',1,0),
 ('Concert Courtyard Main Stage','Evening headline sets. Bars and food steps away.',2,0),
 ('Stairway to Heaven','Late night, under the stars.',3,0);

-- Placeholder slots only. Titles name a slot, never an artist.
INSERT INTO events (title, kind, stage_id, day, start_time, end_time, description, is_sample) VALUES
 ('Afternoon slot (to be filled in)','set',1,'2027-01-15','15:00','16:30','Placeholder so the Beach Stage column is visible. Replace with the real set.',1),
 ('Sunset slot (to be filled in)','set',1,'2027-01-15','17:30','19:00','Placeholder. Replace with the real set.',1),
 ('Evening headline slot (to be filled in)','set',2,'2027-01-15','21:30','23:30','Placeholder. Replace with the real set.',1),
 ('Late night slot (to be filled in)','set',3,'2027-01-16','00:30','02:30','Placeholder. Replace with the real set.',1);

-- Activity types the event has publicly described offering.
INSERT INTO events (title, kind, location_text, day, start_time, end_time, description, is_sample) VALUES
 ('Beachfront yoga','resort_experience','Beach, north end','2027-01-15','08:00','09:00','Mats provided. Go early, it fills up.',1),
 ('Poolside bingo','resort_experience','Main pool','2027-01-15','13:00','14:00','Cards at the pool bar.',1),
 ('Cornhole tournament','resort_experience','Concert Courtyard lawn','2027-01-16','11:00','13:00','Sign up as a pair.',1),
 ('Artist Q&A','artist_activity','Hacienda lounge','2027-01-16','12:00','13:00','Artist-hosted. Seating is limited.',1),
 ('Fan Jam','artist_activity','Hacienda lounge','2027-01-17','14:00','16:00','Bring an instrument or borrow one.',1),
 ('Beer Share','artist_activity','Central Bar','2027-01-17','17:00','18:30','Bring something from home to pour.',1),
 ('Crew breakfast','meetup','Buffet, back left tables','2027-01-15','09:30','10:30','Standing crew table. Come when you surface.',1),
 ('Sunset photo on the pier','meetup','Pier','2027-01-16','17:15','17:45','Ten minutes, everybody in one frame.',1),
 ('Pool pong, crew bracket','meetup','Main pool','2027-01-16','13:30','14:30','Deliberately overlaps the cenote trip so the conflict flag is visible.',1);

-- Field trips. Prices are placeholders for the payment flow, not quotes.
INSERT INTO events (title, kind, location_text, day, start_time, end_time, description, is_sample) VALUES
 ('Catamaran sail and snorkel','field_trip','Lobby, meet at the bell desk','2027-01-15','10:00','15:00','Half day on the water with a snorkel stop. Open bar on board.',1),
 ('Cenote swim','field_trip','Lobby, meet at the bell desk','2027-01-16','09:00','15:00','Freshwater cenote inland. Reef-safe sunscreen only, and shower before you swim.',1),
 ('Jungle zipline and ATV','field_trip','Lobby, meet at the bell desk','2027-01-17','09:30','14:30','Closed shoes required. Not for anyone who should avoid jolting.',1),
 ('Archaeological site day trip','field_trip','Lobby, meet at the bell desk','2027-01-18','07:30','16:00','Long day, lots of walking and full sun. Hat, water, real shoes.',1);

INSERT INTO field_trip_details (event_id, price_cents, capacity, signup_deadline, meeting_point)
SELECT id,
       CASE title
         WHEN 'Catamaran sail and snorkel' THEN 13500
         WHEN 'Cenote swim' THEN 9500
         WHEN 'Jungle zipline and ATV' THEN 12000
         WHEN 'Archaeological site day trip' THEN 15500
       END,
       CASE title
         WHEN 'Catamaran sail and snorkel' THEN 12
         WHEN 'Cenote swim' THEN 10
         WHEN 'Jungle zipline and ATV' THEN 8
         WHEN 'Archaeological site day trip' THEN 10
       END,
       CASE title
         WHEN 'Catamaran sail and snorkel' THEN '2026-12-20'
         WHEN 'Cenote swim' THEN '2026-12-27'
         WHEN 'Jungle zipline and ATV' THEN '2027-01-03'
         WHEN 'Archaeological site day trip' THEN '2027-01-03'
       END,
       'Hard Rock lobby, by the bell desk'
FROM events WHERE kind = 'field_trip' AND is_sample = 1;

-- A few sign-ups and payment states so the roster and balances have content.
INSERT INTO field_trip_signups (event_id, member_id)
SELECT e.id, m.id FROM events e, members m
WHERE e.is_sample = 1 AND e.title = 'Cenote swim'
  AND m.id IN ('m-candace','s-mem-01','s-mem-02','s-mem-03','s-mem-05');

INSERT INTO field_trip_signups (event_id, member_id)
SELECT e.id, m.id FROM events e, members m
WHERE e.is_sample = 1 AND e.title = 'Catamaran sail and snorkel'
  AND m.id IN ('m-candace','s-mem-01','s-mem-04','s-mem-07','s-mem-08');

INSERT INTO payments (event_id, member_id, status, amount_paid_cents, paid_on, note)
SELECT e.id, 's-mem-01', 'paid', 9500, '2026-11-30', 'Venmo, same day'
FROM events e WHERE e.is_sample = 1 AND e.title = 'Cenote swim';
INSERT INTO payments (event_id, member_id, status, amount_paid_cents, paid_on, note)
SELECT e.id, 's-mem-02', 'partial', 5000, '2026-12-01', 'Said she would send the rest Friday'
FROM events e WHERE e.is_sample = 1 AND e.title = 'Cenote swim';

-- RSVPs so "who else is going" is populated.
INSERT INTO event_rsvps (event_id, member_id, status)
SELECT e.id, m.id, 'going' FROM events e, members m
WHERE e.is_sample = 1 AND e.title = 'Sunset photo on the pier'
  AND m.id IN ('m-candace','s-mem-01','s-mem-02','s-mem-03','s-mem-04','s-mem-06');
INSERT INTO event_rsvps (event_id, member_id, status)
SELECT e.id, m.id, 'interested' FROM events e, members m
WHERE e.is_sample = 1 AND e.title = 'Fan Jam' AND m.id IN ('s-mem-05','s-mem-07');
INSERT INTO event_rsvps (event_id, member_id, status)
SELECT e.id, 'm-candace', 'going' FROM events e
WHERE e.is_sample = 1 AND e.title = 'Pool pong, crew bracket';
INSERT INTO event_rsvps (event_id, member_id, status)
SELECT e.id, 'm-candace', 'going' FROM events e
WHERE e.is_sample = 1 AND e.title = 'Beachfront yoga';

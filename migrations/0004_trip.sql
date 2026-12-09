-- The single editable trip record. Dates, venue and handles live here, not in
-- the code, so next year's trip is an edit rather than a rewrite.
INSERT OR REPLACE INTO trip (
  id, brand_name, tagline, event_name, start_date, end_date, countdown_target,
  venue_name, venue_city, venue_country, timezone, arrival_airport,
  organizer_name, venmo_handle, medical_line, consulate_name, consulate_phone,
  consulate_address, disclaimer
) VALUES (
  1,
  'CAMP OBH',
  'ONE BIG HOLIDAY',
  'One Big Holiday',
  '2027-01-14',
  '2027-01-18',
  '2027-01-14T00:00:00-05:00',
  'Hard Rock Hotel Riviera Maya',
  'Puerto Aventuras, Quintana Roo',
  'Mexico',
  'America/Cancun',
  'CUN',
  'Candace',
  'immabaltimomma',
  'Dial the operator from any room phone and ask for the medical office.',
  'U.S. Consular Agency, Playa del Carmen',
  'From Mexico 999 316 7168 / From the U.S. 1-844-528-6611',
  'Plaza Progreso, Local 33, Carretera Federal Puerto Juarez-Chetumal, Mz. 293 Lt. 1, 77710 Playa del Carmen, Quintana Roo',
  'CAMP OBH is an unofficial, fan-made app made by and for a group of friends. It has no affiliation with, and is not endorsed by, My Morning Jacket, the organizers of One Big Holiday, or Hard Rock Hotels.'
);

INSERT OR IGNORE INTO settings (key, value) VALUES ('schema_version','1');
INSERT OR IGNORE INTO settings (key, value) VALUES ('sample_data_loaded','1');

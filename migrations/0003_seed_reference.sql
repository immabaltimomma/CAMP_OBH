-- Packing templates: pre-loaded onto every member's personal list when they
-- claim a roster spot. Festival-specific, per the brief.
-- is_sample = 0: the brief asks for these to be pre-loaded, so they are real
-- content and stay put when sample data is cleared.
INSERT INTO packing_templates (label, category, sort_order, is_sample) VALUES
 ('Reef-safe sunscreen (required at cenotes)','Sun and water',1,0),
 ('Earplugs (high fidelity, not foam)','Shows',2,0),
 ('Refillable water bottle','Sun and water',3,0),
 ('Swimwear, at least two','Sun and water',4,0),
 ('Rash guard or long-sleeve sun shirt','Sun and water',5,0),
 ('Hat with a brim','Sun and water',6,0),
 ('Sunglasses','Sun and water',7,0),
 ('Pool floatie (deflated)','Shows',8,0),
 ('Passport','Travel documents',9,0),
 ('Printed event confirmation','Travel documents',10,0),
 ('Copy of travel insurance details','Travel documents',11,0),
 ('Phone charger and cable','Power',12,0),
 ('Portable battery','Power',13,0),
 ('Waterproof phone pouch','Power',14,0),
 ('Closed-toe shoes (zipline and ruins require them)','Field trips',15,0),
 ('Quick-dry towel','Field trips',16,0),
 ('Small bills for tips','Money',17,0),
 ('Bug spray','Health',18,0),
 ('Aloe or after-sun','Health',19,0),
 ('Any prescriptions in original packaging','Health',20,0),
 ('Long-sleeve layer for late night','Clothes',21,0),
 ('Something for the courtyard dress code','Clothes',22,0);

-- Group items with a named owner.
INSERT INTO packing_group_items (label, category, owner_id, checked, sort_order, is_sample) VALUES
 ('Bluetooth speaker for the room','Shared kit','m-candace',0,1,1),
 ('First aid kit','Shared kit','s-mem-03',1,2,1),
 ('Spare earplugs for the crew','Shared kit','s-mem-01',0,3,1),
 ('Card games','Shared kit','s-mem-05',0,4,1),
 ('Extension cord and multi-plug','Shared kit','s-mem-04',0,5,1),
 ('Beach cornhole set','Shared kit',NULL,0,6,1),
 ('Group photo tripod','Shared kit','s-mem-08',0,7,1),
 ('Electrolyte packets','Shared kit','s-mem-02',0,8,1);

-- Flights, enough overlap to demonstrate transfer matching.
INSERT INTO flights (member_id, direction, airline, flight_number, airport, scheduled_at, share_transfer, notes, is_sample) VALUES
 ('m-candace','arrival','Southwest','1123','CUN','2027-01-14T12:40',1,'Happy to wait for anyone close behind',1),
 ('m-candace','departure','Southwest','1180','CUN','2027-01-18T14:15',1,NULL,1),
 ('s-mem-01','arrival','Southwest','1123','CUN','2027-01-14T12:40',1,'Same flight as Candace',1),
 ('s-mem-02','arrival','American','2210','CUN','2027-01-14T13:25',1,NULL,1),
 ('s-mem-03','arrival','United','1455','CUN','2027-01-14T11:55',1,NULL,1),
 ('s-mem-04','arrival','Delta','908','CUN','2027-01-14T18:30',0,'Booked a private car already',1),
 ('s-mem-05','arrival','JetBlue','1291','CUN','2027-01-14T13:05',1,NULL,1),
 ('s-mem-06','arrival','Frontier','771','CUN','2027-01-15T09:10',1,'Coming in a day late',1),
 ('s-mem-02','departure','American','2211','CUN','2027-01-18T15:00',1,NULL,1),
 ('s-mem-03','departure','United','1456','CUN','2027-01-18T14:40',1,NULL,1);

-- Status board history.
INSERT INTO statuses (member_id, preset, note, created_at, is_sample) VALUES
 ('s-mem-02','at_the_pool','Shady side, left of the swim-up bar', datetime('now','-14 minutes'), 1),
 ('s-mem-05','getting_food','Buffet, back left tables',          datetime('now','-32 minutes'), 1),
 ('s-mem-01','at_the_beach','Floaties out past the second buoy',  datetime('now','-51 minutes'), 1),
 ('s-mem-03','looking_for_the_crew','Anybody at the courtyard yet', datetime('now','-70 minutes'), 1),
 ('s-mem-07','back_at_the_room','Napping before the late set',    datetime('now','-95 minutes'), 1);

INSERT INTO announcements (title, body, pinned, created_by, is_sample) VALUES
 ('Cenote trip deposits are due','If you are on the cenote list, send your share through the Field Trips tab so I can lock the booking. The Venmo link prefills the amount and the note for you.',1,'m-candace',1),
 ('Put your flights in','Once your flight is in, the app shows you everyone landing within ninety minutes who also wants to split a van. That is how we avoid the group text.',0,'m-candace',1),
 ('Courtyard dress code','The courtyard restaurants want closed shoes and no tank tops after six. Pack one thing you can throw on.',0,'m-candace',1);

INSERT INTO polls (id, question, multi, created_by, is_sample) VALUES
 (1,'Which night do we do the group costume?',0,'m-candace',1),
 (2,'Pick the field trips you actually want to do',1,'m-candace',1);
INSERT INTO poll_options (poll_id, label, sort_order) VALUES
 (1,'Thursday',1),(1,'Friday',2),(1,'Saturday',3),(1,'Sunday',4),
 (2,'Catamaran sail and snorkel',1),(2,'Cenote swim',2),(2,'Jungle zipline and ATV',3),(2,'Archaeological site day trip',4);
INSERT INTO poll_votes (poll_id, option_id, member_id) VALUES
 (1,3,'s-mem-01'),(1,3,'s-mem-02'),(1,2,'s-mem-03'),(1,3,'s-mem-05'),
 (2,5,'s-mem-01'),(2,6,'s-mem-01'),(2,6,'s-mem-02'),(2,7,'s-mem-03');

-- Trip reference content. is_sample = 0: tipping guidance, Spanish phrases and
-- emergency contacts are requested features, not filler, so they survive a clear.
INSERT INTO info_blocks (section, title, body, sort_order, is_sample) VALUES
 ('resort','Where we are','Hard Rock Hotel Riviera Maya, Puerto Aventuras, Quintana Roo. The property is split down the middle by the Concert Courtyard, with the Heaven side to one end and the Hacienda side to the other. Everything is walkable, but it is bigger than it looks on the map.',1,0),
 ('resort','Getting around','Shuttle carts run the main paths. Allow fifteen minutes end to end on foot, more at night when the courtyard is full.',2,0),
 ('resort','Wifi','Resort wifi gets congested when everyone is in the courtyard. This app keeps the schedule, your itinerary, the packing list and the trip info readable with no signal at all, so do not panic when it drops.',3,0),
 ('dining','Reservations','Some restaurants take reservations and some are walk-up. Put anything you book in the reservations list below so the crew can find you.',1,0),
 ('dining','Dress codes','Courtyard restaurants: closed shoes, no tank tops, no wet swimwear, generally after six. Beach and buffet: come as you are. Check the specific restaurant, they are not uniform.',2,0),
 ('emergency','Resort medical','The resort has an on-site medical office. Dial the operator from any room phone and ask for medical. For anything serious, Hospiten and Costamed both have hospitals in Playa del Carmen, about twenty minutes north.',1,0),
 ('emergency','Emergency number in Mexico','911 works nationwide and operators in Quintana Roo generally have English speakers available.',2,0),
 ('emergency','Nearest U.S. consular help','U.S. Consular Agency, Playa del Carmen: Plaza Progreso, Local 33, Carretera Federal Puerto Juarez-Chetumal, Mz. 293 Lt. 1, 77710 Playa del Carmen. From Mexico 999 316 7168. From the U.S. 1-844-528-6611. Open weekday mornings, appointment needed for most services. Listed on the State Department Mexico travel advisory; worth confirming the hours before you travel.',3,0),
 ('emergency','If you lose your passport','Report it to the consular agency above and to the resort front desk. Having a photo of the passport page on your phone speeds it up a great deal. Do not put the number in this app.',4,0),
 ('tips','Tipping, roughly','All-inclusive does not mean no tipping. Rough local practice: 20 to 50 pesos a round at the bar or per bag with a porter, 50 to 100 pesos a day for housekeeping left in the room, 10 to 15 percent on an excursion guide, more if they were excellent. Small bills matter more than the exact number.',1,0),
 ('tips','Money','Pesos go further than dollars almost everywhere, and change given on a dollar is usually a poor rate. Cards work at the resort. Bring more small bills than you think you need.',2,0),
 ('tips','Sun and water','The sun here is stronger than it feels with a sea breeze. Reef-safe sunscreen is required at cenotes and many will ask you to rinse off before entering the water. Drink more water than you want to.',3,0),
 ('spanish','Basics','Hola, buenos dias / buenas tardes / buenas noches. Por favor. Gracias. De nada. Si. No. Perdon, to get past someone. Disculpe, to get someone attention.',1,0),
 ('spanish','Useful at the resort','La cuenta, por favor: the check, please. Sin hielo: no ice. Otra ronda: another round. Agua mineral: sparkling water. Agua natural: still water. Donde esta el bano: where is the bathroom. Un poquito de espanol: a little Spanish.',2,0),
 ('spanish','If something is wrong','Necesito ayuda: I need help. Llame a un medico: call a doctor. Me siento mal: I feel unwell. Soy alergico a: I am allergic to. Donde esta el hospital: where is the hospital. Perdi mi pasaporte: I lost my passport.',3,0),
 ('spanish','Being pleasant','Mucho gusto: pleased to meet you. Esta delicioso: this is delicious. Quedate con el cambio: keep the change. Que tengas buen dia: have a good day. Salud: cheers.',4,0);

INSERT INTO dining_reservations (restaurant, reserved_at, party_note, dress_code, created_by, is_sample) VALUES
 ('Ipanema (Brazilian)','2027-01-15T19:30','Table for 6, under Doane','Closed shoes, no tank tops','m-candace',1),
 ('Ciao (Italian)','2027-01-17T20:00','Table for 8, under Doane','Closed shoes, no tank tops','m-candace',1),
 ('Zen (Japanese)','2027-01-16T18:45','Teppanyaki, 4 seats','Resort casual','s-mem-05',1);

INSERT INTO shared_notes (member_id, body, is_sample) VALUES
 ('s-mem-03','The swim-up bar on the Heaven side is the least crowded one before noon.',1),
 ('s-mem-01','Bring your own good earplugs. The ones they hand out at the courtyard are foam and they kill the top end.',1),
 ('m-candace','If you are late to a field trip meet, call my cell rather than texting the group. Van will not wait long.',1);

INSERT INTO activity (member_id, kind, summary, created_at, is_sample) VALUES
 ('s-mem-02','status','Bri is at the pool',                        datetime('now','-14 minutes'),1),
 ('s-mem-01','signup','Alex signed up for Catamaran sail and snorkel', datetime('now','-2 hours'),1),
 ('s-mem-05','rsvp','Elena is interested in Fan Jam',               datetime('now','-5 hours'),1),
 ('m-candace','announcement','Candace posted: Cenote trip deposits are due', datetime('now','-1 day'),1),
 ('s-mem-03','flight','Cam added an arrival flight',                 datetime('now','-2 days'),1);

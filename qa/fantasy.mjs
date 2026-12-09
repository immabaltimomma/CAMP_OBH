/* End-to-end test of the Fantasy Jacket rules against a running Worker.
   Each Session keeps its own cookie jar, so three sessions behave like three
   different phones. */
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS  ' : 'FAIL  ') + msg); cond ? pass++ : fail++; };

class Session {
  constructor(name) { this.name = name; this.jar = new Map(); }
  cookie() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '); }
  async req(method, path, body) {
    const headers = { cookie: this.cookie() };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(BASE + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual',
    });
    for (const raw of res.headers.getSetCookie?.() || []) {
      const [pair] = raw.split(';');
      const i = pair.indexOf('=');
      const k = pair.slice(0, i).trim(), v = pair.slice(i + 1).trim();
      if (v === '') this.jar.delete(k); else this.jar.set(k, v);
    }
    const text = await res.text();
    let json = {};
    try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 200) }; }
    return { status: res.status, ...json };
  }
  get(p) { return this.req('GET', p); }
  post(p, b = {}) { return this.req('POST', p, b); }
  put(p, b = {}) { return this.req('PUT', p, b); }
  del(p, b = {}) { return this.req('DELETE', p, b); }
  patch(p, b = {}) { return this.req('PATCH', p, b); }
}

const sheet = (songIds) => songIds.map((id, i) => ({ song_id: id, points: 8 - i }));

const admin = new Session('admin');
const bee = new Session('bee');
const cal = new Session('cal');

// -------------------------------------------------------------------- setup
let r = await admin.post('/api/setup', {
  group_passcode: 'campobh2027', admin_passcode: 'officeonly', display_name: 'Candace',
});
if (r.status === 409) {
  await admin.post('/api/gate', { passcode: 'campobh2027' });
  const roster = await admin.get('/api/roster');
  const row = roster.roster.find((m) => m.display_name === 'Candace') || roster.roster[0];
  await admin.post('/api/claim', { member_id: row.id });
  await admin.post('/api/admin-unlock', { passcode: 'officeonly' });
}
ok(!!admin.jar.get('camp_member'), 'admin signed in');

for (const [s, name] of [[bee, 'Bee Tester'], [cal, 'Cal Tester']]) {
  await s.post('/api/gate', { passcode: 'campobh2027' });
  const c = await s.post('/api/claim', { display_name: name });
  ok(c.ok === true, `${name} joined`);
}

// --------------------------------------------------------------- song pool
let f = await admin.get('/api/fantasy');
ok(f.ok === true, 'GET /api/fantasy works');
ok(f.songs.length === 410, `pool seeded with 410 songs (got ${f.songs.length})`);
ok(f.nights.length === 3, `three nights seeded (got ${f.nights.length})`);
ok(f.point_values.join(',') === '8,7,6,5,4,3,2,1', 'point values 8 down to 1');
const groups = [...new Set(f.songs.map((s) => s.browse_group))];
ok(groups.length === 16, `16 browse groups (got ${groups.length})`);
ok(f.songs[0].browse_group === 'The Tennessee Fire', 'pool ordered chronologically by release');

const n1 = f.nights[0], n2 = f.nights[1];
const ids = f.songs.map((s) => s.id);
const A = ids.slice(0, 8);                       // Bee's eight
const B = [ids[0], ids[1], ids[2], ids[3], ids[8], ids[9], ids[10], ids[11]];

// --------------------------------------------------------- pick validation
r = await bee.put('/api/fantasy/picks', { night_id: n1.id, picks: sheet(A).slice(0, 7) });
ok(r.ok === false && /exactly 8/.test(r.error), 'rejects a sheet of seven');

r = await bee.put('/api/fantasy/picks', {
  night_id: n1.id, picks: sheet([ids[0], ids[0], ...ids.slice(1, 7)]),
});
ok(r.ok === false && /only be picked once/.test(r.error), 'rejects the same song twice');

r = await bee.put('/api/fantasy/picks', {
  night_id: n1.id, picks: A.map((id) => ({ song_id: id, points: 5 })),
});
ok(r.ok === false && /each point value/i.test(r.error), 'rejects reused point values');

r = await bee.put('/api/fantasy/picks', {
  night_id: n1.id, picks: A.map((id, i) => ({ song_id: id, points: i + 2 })),
});
ok(r.ok === false, 'rejects a point range that is not 8 down to 1');

r = await bee.put('/api/fantasy/picks', { night_id: n1.id, picks: sheet([...A.slice(0, 7), 999999]) });
ok(r.ok === false && /no longer in the pool/.test(r.error), 'rejects an unknown song');

// ---------------------------------------------------------- happy path
r = await bee.put('/api/fantasy/picks', { night_id: n1.id, picks: sheet(A) });
ok(r.ok === true, 'Bee saves a valid sheet');
r = await cal.put('/api/fantasy/picks', { night_id: n1.id, picks: sheet(B) });
ok(r.ok === true, 'Cal saves a valid sheet');

f = await bee.get('/api/fantasy');
let night = f.nights.find((n) => n.id === n1.id);
ok(night.i_entered === true, 'Bee is marked as entered');
ok(night.my_picks.length === 8, 'Bee gets her own eight back');
ok(night.my_picks[0].points === 8 && night.my_picks[0].song_id === A[0],
   'top pick carries 8 points');
ok(night.entrant_count === 2, `two entrants counted (got ${night.entrant_count})`);
ok(night.all_picks.length === 0, 'nobody can see other sheets before the lock');

// Re-saving replaces rather than appends.
r = await bee.put('/api/fantasy/picks', { night_id: n1.id, picks: sheet([...A].reverse()) });
f = await bee.get('/api/fantasy');
night = f.nights.find((n) => n.id === n1.id);
ok(night.my_picks.length === 8, 'resaving replaces, does not duplicate');
ok(night.my_picks[0].song_id === A[7], 'resave reordered the sheet');
await bee.put('/api/fantasy/picks', { night_id: n1.id, picks: sheet(A) });

// ------------------------------------------------------- setlist + scoring
const played = [A[0], A[4], ids[8]];      // Bee hits 8 and 4; Cal hits 8 and 4
r = await admin.post(`/api/admin/fantasy/nights/${n1.id}/close`, {});
ok(r.ok === false && /before you close/.test(r.error), 'refuses to close with no setlist');

r = await admin.put(`/api/admin/fantasy/nights/${n1.id}/setlist`, { song_ids: played });
ok(r.ok === true && r.count === 3, 'setlist saved');
r = await admin.put(`/api/admin/fantasy/nights/${n1.id}/setlist`, { song_ids: [...played, played[0]] });
ok(r.ok === true && r.count === 3, 'setlist de-duplicates a repeated song');

r = await admin.post(`/api/admin/fantasy/nights/${n1.id}/close`, {});
ok(r.ok === true, 'night closes once a setlist is in');

f = await bee.get('/api/fantasy');
night = f.nights.find((n) => n.id === n1.id);
ok(night.status === 'closed', 'night reads as closed');
ok(night.all_picks.length === 16, `all sheets visible after the lock (got ${night.all_picks.length})`);
const board = night.board;
ok(board.length === 2, 'two people on the board');
const beeRow = board.find((x) => x.points === 12 && x.hits === 2);
ok(!!beeRow, 'scored 12 points from an 8 and a 4');
ok(board.every((x) => x.place === 1), 'an exact tie on points and hits is a shared win');

// A third sheet that beats them both, to prove the tie-break only applies on
// a genuine tie and that places are not just row numbers.
const dee = new Session('dee');
await dee.post('/api/gate', { passcode: 'campobh2027' });
await dee.post('/api/claim', { display_name: 'Dee Tester' });
await admin.post(`/api/admin/fantasy/nights/${n1.id}/reopen`, {});
r = await dee.put('/api/fantasy/picks', {
  night_id: n1.id, picks: sheet([A[4], A[0], ...A.slice(1, 4), A[5], A[6], A[7]]),
});
ok(r.ok === true, 'Dee enters after a reopen');
await admin.post(`/api/admin/fantasy/nights/${n1.id}/close`, {});
f = await dee.get('/api/fantasy');
night = f.nights.find((n) => n.id === n1.id);
const sorted = [...night.board].sort((a, b) => a.place - b.place);
ok(sorted[0].points === 15 && sorted[0].place === 1, 'higher total takes first alone');
ok(sorted[1].place === 2 && sorted[2].place === 2, 'the two tied sheets share second');

// -------------------------------------------------------------- lock-out
f = await bee.get('/api/fantasy');
const night2 = f.nights.find((n) => n.id === n2.id);
ok(night2.locked_out_song_ids.length === 3,
   `night two locks out the three songs already played (got ${night2.locked_out_song_ids.length})`);
r = await bee.put('/api/fantasy/picks', {
  night_id: n2.id, picks: sheet([A[0], ...ids.slice(20, 27)]),
});
ok(r.ok === false && /earlier night/.test(r.error), 'refuses a song played on an earlier night');
r = await bee.put('/api/fantasy/picks', { night_id: n2.id, picks: sheet(ids.slice(20, 28)) });
ok(r.ok === true, 'accepts eight songs that have not been played');

// ------------------------------------------------------------- hard lock
r = await admin.put(`/api/admin/fantasy/nights/${n2.id}`, {
  lock_at: '2020-01-01T21:00:00-05:00',
});
ok(r.ok === true, 'admin can move the lock time');
r = await cal.put('/api/fantasy/picks', { night_id: n2.id, picks: sheet(ids.slice(30, 38)) });
ok(r.ok === false && /locked/i.test(r.error), 'the clock alone locks picks, with no admin action');
f = await cal.get('/api/fantasy');
ok(f.nights.find((n) => n.id === n2.id).locked === true, 'past lock time reads as locked');
ok(f.nights.find((n) => n.id === n2.id).all_picks.length > 0,
   'sheets become visible once the clock passes the lock');

// ------------------------------------------------------------- standings
ok(f.standings.length === 3, `standings cover all three entrants (got ${f.standings.length})`);
ok(f.standings[0].nights_won >= 1, 'standings count nights won');

// ---------------------------------------------------------- admin guards
r = await bee.post(`/api/admin/fantasy/nights/${n1.id}/close`, {});
ok(r.ok === false && r.status === 403, 'a member cannot close a night');
r = await bee.put(`/api/admin/fantasy/nights/${n1.id}/setlist`, { song_ids: [] });
ok(r.ok === false && r.status === 403, 'a member cannot enter a setlist');
r = await bee.post('/api/admin/fantasy/songs', { title: 'Nope' });
ok(r.ok === false && r.status === 403, 'a member cannot add a song');

// ------------------------------------------------------- pool management
r = await admin.post('/api/admin/fantasy/songs', {
  title: 'Brand New Rarity', browse_group: 'Peacelands',
});
ok(r.ok === true, 'admin adds a song to the pool');
r = await admin.post('/api/admin/fantasy/songs', { title: 'brand new rarity' });
ok(r.ok === false && /already in the pool/.test(r.error), 'rejects a duplicate title, case ignored');
const newId = (await admin.get('/api/fantasy')).songs.find((s) => s.title === 'Brand New Rarity').id;
r = await admin.patch(`/api/admin/fantasy/songs/${newId}`, { retired: true });
ok(r.ok === true, 'admin retires a song');
f = await admin.get('/api/fantasy');
ok(f.songs.find((s) => s.id === newId).retired === 1, 'retired flag is set');

// ------------------------------------------------------------ home screen
const home = await bee.get('/api/home');
ok('fantasy_next' in home, 'home screen carries the next fantasy night');
ok(home.fantasy_next && home.fantasy_next.id === f.nights[2].id,
   'home points at the next night still open, skipping the locked ones');
ok(typeof home.fantasy_next.lock_at === 'string', 'home has a lock time for the countdown');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

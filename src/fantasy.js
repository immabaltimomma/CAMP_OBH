// Fantasy Jacket: the setlist guessing game.
//
// Each night with an MMJ set, every member picks eight songs and assigns
// each a point value from 8 down to 1, using every value exactly once. When
// the set is over the administrator enters what was actually played and the
// night scores itself: you bank the points you assigned to each song that
// turned up. Nightly winner is the highest total, and a tie goes to whoever
// hit the most songs. Still tied after that and they share it.
import { fail, ok } from './http/responses.js';
import { sanitizeText } from './util.js';
import { logActivity } from './queries.js';

export const POINT_VALUES = [8, 7, 6, 5, 4, 3, 2, 1];
export const PICKS_PER_NIGHT = POINT_VALUES.length;

// A night stops accepting picks when the administrator closes it or when its
// lock time passes, whichever comes first. The clock is the real gate: it
// means nobody can pick during the set even if Candace is watching the show
// rather than watching the admin screen.
export function nightIsLocked(night, now = Date.now()) {
  if (night.status === 'closed') return true;
  const lock = Date.parse(night.lock_at);
  return Number.isFinite(lock) && now >= lock;
}

// Songs already played on an EARLIER night are out of the running, so the
// same safe pick cannot win twice. Only closed nights contribute, because an
// unclosed night has no confirmed setlist yet.
function lockedOutFor(night, nights, setlist) {
  const earlier = new Set(
    nights.filter((n) => n.sort_order < night.sort_order && n.status === 'closed')
          .map((n) => n.id));
  return [...new Set(setlist.filter((s) => earlier.has(s.night_id))
                            .map((s) => s.song_id))];
}

function rank(rows) {
  // Highest points wins; most songs hit breaks the tie; anything still level
  // is a shared win, which is why place is computed from the value and not
  // from the row index.
  const sorted = [...rows].sort((a, b) => b.points - a.points || b.hits - a.hits);
  let place = 0, seen = 0, prev = null;
  return sorted.map((r) => {
    seen += 1;
    const key = `${r.points}:${r.hits}`;
    if (key !== prev) { place = seen; prev = key; }
    return { ...r, place };
  });
}

export async function loadFantasy(env, memberId) {
  const [nightsRes, songsRes, picksRes, setlistRes] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM fantasy_nights ORDER BY sort_order, day, id'),
    // Within an album the songs they actually play come first, so the
    // likely picks are at the top rather than buried alphabetically.
    env.DB.prepare(`SELECT id, title, browse_group, browse_order, category, plays,
                           retired FROM fantasy_songs
                    ORDER BY browse_order, plays DESC, title`),
    env.DB.prepare('SELECT * FROM fantasy_picks'),
    env.DB.prepare('SELECT * FROM fantasy_setlist'),
  ]);
  const nights = nightsRes.results;
  const songs = songsRes.results;
  const picks = picksRes.results;
  const setlist = setlistRes.results;
  const now = Date.now();

  const played = new Map();            // night_id -> Set(song_id)
  for (const s of setlist) {
    if (!played.has(s.night_id)) played.set(s.night_id, new Set());
    played.get(s.night_id).add(s.song_id);
  }

  const overall = new Map();
  const nightViews = nights.map((night) => {
    const locked = nightIsLocked(night, now);
    const mine = picks.filter((p) => p.night_id === night.id && p.member_id === memberId)
                      .sort((a, b) => b.points - a.points)
                      .map((p) => ({ song_id: p.song_id, points: p.points }));
    const entrants = [...new Set(picks.filter((p) => p.night_id === night.id)
                                      .map((p) => p.member_id))];
    const hit = played.get(night.id) || new Set();

    // Scores only exist once the night is closed and a setlist is in.
    let board = null;
    if (night.status === 'closed') {
      const byMember = new Map();
      for (const p of picks.filter((x) => x.night_id === night.id)) {
        const e = byMember.get(p.member_id) || { member_id: p.member_id, points: 0, hits: 0 };
        if (hit.has(p.song_id)) { e.points += p.points; e.hits += 1; }
        byMember.set(p.member_id, e);
      }
      board = rank([...byMember.values()]);
      for (const r of board) {
        const o = overall.get(r.member_id)
          || { member_id: r.member_id, points: 0, hits: 0, nights_won: 0 };
        o.points += r.points;
        o.hits += r.hits;
        if (r.place === 1) o.nights_won += 1;
        overall.set(r.member_id, o);
      }
    }

    return {
      ...night,
      locked,
      picks_in: mine.length,
      my_picks: mine,
      entrant_count: entrants.length,
      i_entered: mine.length === PICKS_PER_NIGHT,
      locked_out_song_ids: lockedOutFor(night, nights, setlist),
      setlist_song_ids: night.status === 'closed'
        ? setlist.filter((s) => s.night_id === night.id)
                 .sort((a, b) => (a.position ?? 999) - (b.position ?? 999))
                 .map((s) => s.song_id)
        : [],
      // Everybody's picks stay private until the night locks, otherwise the
      // last person to enter could simply copy the best sheet.
      all_picks: locked
        ? picks.filter((p) => p.night_id === night.id)
               .map((p) => ({ member_id: p.member_id, song_id: p.song_id, points: p.points }))
        : [],
      board,
    };
  });

  return {
    nights: nightViews,
    songs,
    point_values: POINT_VALUES,
    picks_per_night: PICKS_PER_NIGHT,
    standings: rank([...overall.values()]),
  };
}

// --------------------------------------------------------- member routes
export async function handleFantasy({ env, ctx, body, method, p }) {
  const rest = p.replace('/api/fantasy', '') || '/';

  if (rest === '/' && method === 'GET') {
    return ok(await loadFantasy(env, ctx.member.id));
  }

  if (rest === '/picks' && method === 'PUT') {
    const nightId = Number(body.night_id);
    const night = await env.DB.prepare('SELECT * FROM fantasy_nights WHERE id = ?')
      .bind(nightId).first();
    if (!night) return fail('That night does not exist');
    if (nightIsLocked(night)) {
      return fail('Picks for that night are locked. The set has started.', 409);
    }

    const picks = Array.isArray(body.picks) ? body.picks : null;
    if (!picks || picks.length !== PICKS_PER_NIGHT) {
      return fail(`Pick exactly ${PICKS_PER_NIGHT} songs before you save`);
    }
    const songIds = picks.map((x) => Number(x.song_id));
    const points = picks.map((x) => Number(x.points));
    if (songIds.some((n) => !Number.isInteger(n))) return fail('Bad song in your picks');
    if (new Set(songIds).size !== songIds.length) return fail('Each song can only be picked once');
    const wanted = [...POINT_VALUES].sort((a, b) => a - b).join(',');
    if ([...points].sort((a, b) => a - b).join(',') !== wanted) {
      return fail(`Use each point value from ${PICKS_PER_NIGHT} down to 1 exactly once`);
    }

    // Validate against the live pool rather than trusting the client: a song
    // that is retired, nonexistent, or already played on an earlier night is
    // refused here even if a stale screen still offers it.
    const [allNights, setlist, poolRes] = await Promise.all([
      env.DB.prepare('SELECT * FROM fantasy_nights').all(),
      env.DB.prepare('SELECT * FROM fantasy_setlist').all(),
      env.DB.prepare(
        `SELECT id, title FROM fantasy_songs WHERE retired = 0 AND id IN (${
          songIds.map(() => '?').join(',')})`).bind(...songIds).all(),
    ]);
    if (poolRes.results.length !== songIds.length) {
      return fail('One of those songs is no longer in the pool. Reload and try again.');
    }
    const blocked = new Set(lockedOutFor(night, allNights.results, setlist.results));
    const clash = poolRes.results.find((s) => blocked.has(s.id));
    if (clash) {
      return fail(`${clash.title} was played on an earlier night, so it is out of the running.`);
    }

    const steps = [
      env.DB.prepare('DELETE FROM fantasy_picks WHERE night_id = ? AND member_id = ?')
        .bind(nightId, ctx.member.id),
      ...picks.map((x) => env.DB.prepare(
        `INSERT INTO fantasy_picks (night_id, member_id, song_id, points)
         VALUES (?, ?, ?, ?)`).bind(nightId, ctx.member.id, Number(x.song_id), Number(x.points))),
    ];
    await env.DB.batch(steps);
    await logActivity(env, ctx.member.id, 'fantasy_picks',
      `locked in a Fantasy Jacket sheet for ${night.label}`);
    return ok(await loadFantasy(env, ctx.member.id));
  }

  return fail('No such endpoint', 404);
}

// ---------------------------------------------------------- admin routes
export async function handleFantasyAdmin({ env, ctx, body, method, rest }) {
  let m;

  if (rest === '/fantasy/nights' && method === 'POST') {
    const label = sanitizeText(body.label, 60);
    const day = sanitizeText(body.day, 10);
    const lockAt = sanitizeText(body.lock_at, 40);
    if (!label || !day || !lockAt) return fail('Give the night a label, a date, and a lock time');
    if (!Number.isFinite(Date.parse(lockAt))) {
      return fail('Lock time needs to be a full date and time with an offset');
    }
    const next = await env.DB.prepare(
      'SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM fantasy_nights').first();
    const res = await env.DB.prepare(
      `INSERT INTO fantasy_nights (label, day, lock_at, prize, sort_order)
       VALUES (?, ?, ?, ?, ?)`)
      .bind(label, day, lockAt, sanitizeText(body.prize, 200), next.n).run();
    return ok({ id: res.meta.last_row_id });
  }

  if ((m = rest.match(/^\/fantasy\/nights\/(\d+)$/))) {
    const nightId = Number(m[1]);
    if (method === 'PUT') {
      const night = await env.DB.prepare('SELECT * FROM fantasy_nights WHERE id = ?')
        .bind(nightId).first();
      if (!night) return fail('No such night', 404);
      const lockAt = body.lock_at === undefined
        ? night.lock_at : sanitizeText(body.lock_at, 40);
      if (lockAt && !Number.isFinite(Date.parse(lockAt))) {
        return fail('Lock time needs to be a full date and time with an offset');
      }
      await env.DB.prepare(
        `UPDATE fantasy_nights SET label = ?, day = ?, lock_at = ?, prize = ?,
                                   sort_order = ? WHERE id = ?`)
        .bind(
          body.label === undefined ? night.label : sanitizeText(body.label, 60),
          body.day === undefined ? night.day : sanitizeText(body.day, 10),
          lockAt,
          body.prize === undefined ? night.prize : sanitizeText(body.prize, 200),
          body.sort_order === undefined ? night.sort_order : Number(body.sort_order),
          nightId).run();
      return ok();
    }
    if (method === 'DELETE') {
      // Picks and setlist rows hang off the night, so clear them in the same
      // batch rather than leaving orphans behind if the second call fails.
      await env.DB.batch([
        env.DB.prepare('DELETE FROM fantasy_picks WHERE night_id = ?').bind(nightId),
        env.DB.prepare('DELETE FROM fantasy_setlist WHERE night_id = ?').bind(nightId),
        env.DB.prepare('DELETE FROM fantasy_nights WHERE id = ?').bind(nightId),
      ]);
      return ok();
    }
  }

  // The actual setlist. Replaces whatever was there, so a typo is fixed by
  // sending the corrected list rather than by unpicking rows one at a time.
  if ((m = rest.match(/^\/fantasy\/nights\/(\d+)\/setlist$/)) && method === 'PUT') {
    const nightId = Number(m[1]);
    const night = await env.DB.prepare('SELECT * FROM fantasy_nights WHERE id = ?')
      .bind(nightId).first();
    if (!night) return fail('No such night', 404);
    const ids = (Array.isArray(body.song_ids) ? body.song_ids : [])
      .map(Number).filter(Number.isInteger);
    const unique = [...new Set(ids)];
    if (unique.length) {
      const known = await env.DB.prepare(
        `SELECT id FROM fantasy_songs WHERE id IN (${unique.map(() => '?').join(',')})`)
        .bind(...unique).all();
      if (known.results.length !== unique.length) return fail('One of those songs is unknown');
    }
    await env.DB.batch([
      env.DB.prepare('DELETE FROM fantasy_setlist WHERE night_id = ?').bind(nightId),
      ...unique.map((songId, i) => env.DB.prepare(
        'INSERT INTO fantasy_setlist (night_id, song_id, position) VALUES (?, ?, ?)')
        .bind(nightId, songId, i + 1)),
    ]);
    return ok({ count: unique.length });
  }

  if ((m = rest.match(/^\/fantasy\/nights\/(\d+)\/(close|reopen)$/)) && method === 'POST') {
    const nightId = Number(m[1]);
    const closing = m[2] === 'close';
    if (closing) {
      const n = await env.DB.prepare(
        'SELECT COUNT(*) AS n FROM fantasy_setlist WHERE night_id = ?').bind(nightId).first();
      if (!n.n) return fail('Enter what the band played before you close the night');
    }
    await env.DB.prepare(
      `UPDATE fantasy_nights SET status = ?, closed_at = ? WHERE id = ?`)
      .bind(closing ? 'closed' : 'open', closing ? new Date().toISOString() : null, nightId)
      .run();
    const night = await env.DB.prepare('SELECT label FROM fantasy_nights WHERE id = ?')
      .bind(nightId).first();
    if (closing && night) {
      await logActivity(env, ctx.member.id, 'fantasy_closed',
        `scored ${night.label} in Fantasy Jacket`);
    }
    return ok();
  }

  if (rest === '/fantasy/songs' && method === 'POST') {
    const title = sanitizeText(body.title, 120);
    if (!title) return fail('Give the song a title');
    const group = sanitizeText(body.browse_group, 60) || 'Added by hand';
    const existing = await env.DB.prepare(
      'SELECT id FROM fantasy_songs WHERE lower(title) = lower(?)').bind(title).first();
    if (existing) return fail('That song is already in the pool');
    const res = await env.DB.prepare(
      `INSERT INTO fantasy_songs (title, browse_group, browse_order, category, plays)
       VALUES (?, ?, 98, ?, ?)`)
      .bind(title, group, sanitizeText(body.category, 40) || 'MMJ original',
            Number(body.plays) || 0).run();
    return ok({ id: res.meta.last_row_id });
  }

  if ((m = rest.match(/^\/fantasy\/songs\/(\d+)$/)) && method === 'PATCH') {
    // Retiring rather than deleting, because a song may already sit in
    // somebody's saved sheet and in a scored night's setlist.
    await env.DB.prepare('UPDATE fantasy_songs SET retired = ? WHERE id = ?')
      .bind(body.retired ? 1 : 0, Number(m[1])).run();
    return ok();
  }

  return null;   // not a fantasy route; let the admin router carry on
}

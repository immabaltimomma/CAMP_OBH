/* The composed home payload, app state, and the schedule read.

   Takes the request context and returns a Response, or null when none of
   its routes match, so the table in index.js can carry on down the list. */

import { loadBadges } from './badges.js';
import { json, ok } from '../http/responses.js';
import { id, phaseFor, slotMinutes, venueSlotNow, venueToday } from '../util.js';
import {
  loadBalances, loadSchedule, publicMember, tripRow,
} from '../queries.js';
import { requireMember } from '../auth/session.js';
import { nightIsLocked } from '../fantasy.js';

export async function handleHome({ request, env, url, ctx, body, method, p }) {
  if (p === '/api/state' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    await env.DB.prepare('UPDATE members SET last_seen_at = datetime(\'now\') WHERE id = ?')
      .bind(ctx.member.id).run();
    const trip = await tripRow(env);
    const [members, balances] = await Promise.all([
      env.DB.prepare('SELECT * FROM members ORDER BY display_name').all(),
      loadBalances(env),
    ]);
    return json({
      ok: true,
      trip,
      phase: phaseFor(trip),
      today: venueToday(trip?.timezone),
      me: await publicMember(env, ctx.member, true),
      now_next: await nowNext(env, trip),
      badges: await loadBadges(env, ctx.member.id),
      is_admin: ctx.admin,
      photo_uploads: !!env.PHOTOS,
      members: await Promise.all(members.results.map((m) => publicMember(env, m, m.id === ctx.member.id))),
      my_balance: balances[ctx.member.id] || { owed_cents: 0, paid_cents: 0, balance_cents: 0 },
    });
  }

  if (p === '/api/home' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    const trip = await tripRow(env);
    const phase = phaseFor(trip);
    const today = venueToday(trip?.timezone);
    const me = ctx.member.id;

    const rows = await env.DB.batch([
      env.DB.prepare(`SELECT
          SUM(CASE WHEN checked = 1 THEN 1 ELSE 0 END) AS done, COUNT(*) AS total
        FROM packing_personal_items WHERE member_id = ?`).bind(me),
      env.DB.prepare(`SELECT
          SUM(CASE WHEN checked = 1 THEN 1 ELSE 0 END) AS done, COUNT(*) AS total
        FROM packing_group_items`),
      env.DB.prepare('SELECT COUNT(DISTINCT member_id) AS n FROM flights'),
      env.DB.prepare('SELECT COUNT(*) AS n FROM members'),
      env.DB.prepare(`SELECT e.id, e.title, e.day, e.start_time, e.end_time, e.is_sample,
               d.price_cents, d.capacity, d.signup_deadline,
               (SELECT COUNT(*) FROM field_trip_signups s
                 WHERE s.event_id = e.id AND s.withdrawn_at IS NULL) AS signed_up_count
        FROM events e JOIN field_trip_details d ON d.event_id = e.id
        WHERE e.kind = 'field_trip'
        ORDER BY (d.signup_deadline IS NULL), d.signup_deadline, e.day`),
      env.DB.prepare(`SELECT e.*, s.name AS stage_name,
               (SELECT status FROM event_rsvps r WHERE r.event_id = e.id AND r.member_id = ?) AS my_rsvp,
               (SELECT COUNT(*) FROM field_trip_signups f
                 WHERE f.event_id = e.id AND f.member_id = ? AND f.withdrawn_at IS NULL) AS my_signup
        FROM events e LEFT JOIN stages s ON s.id = e.stage_id
        WHERE e.day = ? ORDER BY (e.start_time IS NULL), e.start_time`).bind(me, me, today),
      env.DB.prepare(`SELECT a.*, m.display_name AS author FROM announcements a
        LEFT JOIN members m ON m.id = a.created_by
        ORDER BY a.pinned DESC, a.created_at DESC LIMIT 3`),
      env.DB.prepare(`SELECT s.member_id, s.preset, s.note, s.created_at,
               m.display_name, m.avatar_tone, m.photo_key
        FROM statuses s JOIN members m ON m.id = s.member_id
        JOIN (SELECT member_id, MAX(created_at) AS t FROM statuses GROUP BY member_id) l
          ON l.member_id = s.member_id AND l.t = s.created_at
        ORDER BY s.created_at DESC LIMIT 5`),
      env.DB.prepare(`SELECT
          (SELECT COUNT(*) FROM event_rsvps WHERE member_id = ?) AS picks,
          (SELECT COUNT(*) FROM field_trip_signups
            WHERE member_id = ? AND withdrawn_at IS NULL) AS trips`).bind(me, me),
      // The next Fantasy Jacket night still taking picks, so the home screen
      // can show the deadline countdown on show days.
      env.DB.prepare(`SELECT n.id, n.label, n.day, n.lock_at, n.prize,
               (SELECT COUNT(*) FROM fantasy_picks p
                 WHERE p.night_id = n.id AND p.member_id = ?) AS my_picks,
               (SELECT COUNT(DISTINCT p.member_id) FROM fantasy_picks p
                 WHERE p.night_id = n.id) AS entrants
        FROM fantasy_nights n WHERE n.status = 'open'
        ORDER BY n.sort_order, n.day LIMIT 5`).bind(me),
    ]);

    const [personal, group, flights, crew, trips, todayEvents, notes, statuses, mine,
           nextNight] = rows;
    const first = (r) => (r.results && r.results[0]) || {};
    return json({
      ok: true, trip, phase, today,
      packing: {
        personal_done: first(personal).done || 0, personal_total: first(personal).total || 0,
        group_done: first(group).done || 0, group_total: first(group).total || 0,
      },
      flights_in: first(flights).n || 0,
      crew_total: first(crew).n || 0,
      field_trips: trips.results.map((t) => ({
        ...t,
        spots_left: t.capacity === null ? null : Math.max(0, t.capacity - t.signed_up_count),
      })),
      today_events: todayEvents.results.map((e) => ({
        ...e, my_status: e.my_signup ? 'signed_up' : e.my_rsvp || null,
      })),
      announcements: notes.results,
      statuses: statuses.results,
      my_totals: first(mine),
      fantasy_next: nextNight.results.find((n) => !nightIsLocked(n)) || null,
    });
  }

  if (p === '/api/schedule' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    const data = await loadSchedule(env, ctx.member.id);
    return json({ ok: true, ...data });
  }

  return null;
}

/* What is on now, and what is next.

   Lives in /api/state rather than /api/home because the strip that shows it
   sits on every screen, and the shell already loads state on every route.
   Putting it anywhere else would mean a second request per navigation.

   Returns at most two rows and only the fields the strip prints. */
async function nowNext(env, trip) {
  const { day, slot } = venueSlotNow(trip?.timezone);
  const tomorrow = new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

  const { results } = await env.DB.prepare(
    `SELECT e.id, e.title, e.kind, e.day, e.start_time, e.end_time, s.name AS stage_name
       FROM events e LEFT JOIN stages s ON s.id = e.stage_id
      WHERE e.day IN (?, ?)
      ORDER BY e.day, e.start_time`,
  ).bind(day, tomorrow).all();

  let now = null, next = null;
  for (const e of results) {
    const start = slotMinutes(e.day, e.start_time);
    if (start === null) continue;
    const end = e.end_time ? slotMinutes(e.day, e.end_time) : start + 60;
    if (start <= slot && slot < end) { if (!now) now = e; }
    else if (start > slot && (!next || start < slotMinutes(next.day, next.start_time))) next = e;
  }
  return { at: slot, now, next };
}

/* Itinerary, RSVPs, field trip sign-ups, and crew meetups.

   Takes the request context and returns a Response, or null when none of
   its routes match, so the table in index.js can carry on down the list. */

import { sign } from '../auth/crypto.js';
import { fail, json, ok } from '../http/responses.js';
import { id, sanitizeText, venueToday } from '../util.js';
import {
  RSVP_STATUSES, findConflicts, loadBalances, loadSchedule, logActivity, tripRow,
} from '../queries.js';
import { requireMember } from '../auth/session.js';

export async function handleSchedule({ request, env, url, ctx, body, method, p }) {
  let m;   // captures from a path-pattern route
  if (p === '/api/itinerary' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    const { events } = await loadSchedule(env, ctx.member.id);
    const picks = events.filter((e) => e.my_status);
    return json({ ok: true, picks, conflicts: findConflicts(picks) });
  }

  if ((m = p.match(/^\/api\/events\/(\d+)\/rsvp$/)) && method === 'POST') {
    const guard = requireMember(ctx); if (guard) return guard;
    const eventId = Number(m[1]);
    const status = body.status === null ? null : sanitizeText(body.status, 20);
    const ev = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(eventId).first();
    if (!ev) return fail('That event is gone', 404);
    if (ev.kind === 'field_trip') return fail('Field trips use sign-up, not RSVP');
    if (status === null) {
      await env.DB.prepare('DELETE FROM event_rsvps WHERE event_id = ? AND member_id = ?')
        .bind(eventId, ctx.member.id).run();
    } else {
      if (!RSVP_STATUSES.includes(status)) return fail('Unknown RSVP status');
      await env.DB.prepare(
        `INSERT INTO event_rsvps (event_id, member_id, status, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(event_id, member_id) DO UPDATE SET status = excluded.status,
           updated_at = excluded.updated_at`).bind(eventId, ctx.member.id, status).run();
      await logActivity(env, ctx.member.id,
        'rsvp', `${ctx.member.display_name} is ${status === 'going' ? 'going to' : `${status} in`} ${ev.title}`);
    }
    return ok();
  }

  if ((m = p.match(/^\/api\/fieldtrips\/(\d+)\/signup$/)) && method === 'POST') {
    const guard = requireMember(ctx); if (guard) return guard;
    const eventId = Number(m[1]);
    const row = await env.DB.prepare(`
      SELECT e.*, d.capacity, d.signup_deadline, d.price_cents
      FROM events e JOIN field_trip_details d ON d.event_id = e.id
      WHERE e.id = ? AND e.kind = 'field_trip'`).bind(eventId).first();
    if (!row) return fail('That field trip is gone', 404);

    const today = venueToday();
    const pastDeadline = row.signup_deadline && today > row.signup_deadline;
    if (pastDeadline && !ctx.admin) {
      return fail(`Sign-up closed on ${row.signup_deadline}. Message Candace if you still want in.`);
    }

    if (body.join === false) {
      await env.DB.prepare(
        `UPDATE field_trip_signups SET withdrawn_at = datetime('now')
         WHERE event_id = ? AND member_id = ? AND withdrawn_at IS NULL`)
        .bind(eventId, ctx.member.id).run();
      await logActivity(env, ctx.member.id, 'signup', `${ctx.member.display_name} withdrew from ${row.title}`);
      return ok({ joined: false });
    }

    const count = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM field_trip_signups WHERE event_id = ? AND withdrawn_at IS NULL')
      .bind(eventId).first();
    const already = await env.DB.prepare(
      'SELECT * FROM field_trip_signups WHERE event_id = ? AND member_id = ?')
      .bind(eventId, ctx.member.id).first();
    if (!already && row.capacity !== null && count.n >= row.capacity) {
      return fail('That one is full. Message Candace to go on the waiting list.');
    }
    await env.DB.prepare(
      `INSERT INTO field_trip_signups (event_id, member_id, signed_up_at, withdrawn_at)
       VALUES (?, ?, datetime('now'), NULL)
       ON CONFLICT(event_id, member_id) DO UPDATE SET withdrawn_at = NULL,
         signed_up_at = datetime('now')`).bind(eventId, ctx.member.id).run();
    await env.DB.prepare(
      `INSERT INTO payments (event_id, member_id) VALUES (?, ?)
       ON CONFLICT(event_id, member_id) DO NOTHING`).bind(eventId, ctx.member.id).run();
    await logActivity(env, ctx.member.id, 'signup', `${ctx.member.display_name} signed up for ${row.title}`);
    return ok({ joined: true });
  }

  if (p === '/api/fieldtrips' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    const trip = await tripRow(env);
    const { events } = await loadSchedule(env, ctx.member.id);
    const trips = events.filter((e) => e.kind === 'field_trip');
    const { results: pays } = await env.DB.prepare('SELECT * FROM payments').all();
    const balances = await loadBalances(env);
    return json({
      ok: true,
      venmo_handle: trip?.venmo_handle,
      organizer_name: trip?.organizer_name,
      trips,
      payments: pays,
      my_balance: balances[ctx.member.id] || { owed_cents: 0, paid_cents: 0, balance_cents: 0 },
    });
  }

  if (p === '/api/meetups' && method === 'POST') {
    const guard = requireMember(ctx); if (guard) return guard;
    const title = sanitizeText(body.title, 120);
    const day = sanitizeText(body.day, 10);
    if (!title) return fail('Give the meetup a name');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return fail('Pick a day');
    const res = await env.DB.prepare(
      `INSERT INTO events (title, kind, location_text, day, start_time, end_time, description, created_by)
       VALUES (?, 'meetup', ?, ?, ?, ?, ?, ?)`)
      .bind(title, sanitizeText(body.location_text, 160), day,
            sanitizeText(body.start_time, 5), sanitizeText(body.end_time, 5),
            sanitizeText(body.description, 1000), ctx.member.id).run();
    const newId = res.meta.last_row_id;
    await env.DB.prepare(
      `INSERT INTO event_rsvps (event_id, member_id, status) VALUES (?, ?, 'going')`)
      .bind(newId, ctx.member.id).run();
    await logActivity(env, ctx.member.id, 'meetup', `${ctx.member.display_name} added a meetup: ${title}`);
    return ok({ id: newId });
  }

  if ((m = p.match(/^\/api\/meetups\/(\d+)$/)) && method === 'DELETE') {
    const guard = requireMember(ctx); if (guard) return guard;
    const row = await env.DB.prepare(
      `SELECT * FROM events WHERE id = ? AND kind = 'meetup'`).bind(Number(m[1])).first();
    if (!row) return fail('That meetup is gone', 404);
    if (row.created_by !== ctx.member.id) return fail('Only the person who added it can remove it', 403);
    await env.DB.prepare('DELETE FROM events WHERE id = ?').bind(row.id).run();
    return ok();
  }

  return null;
}

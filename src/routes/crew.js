/* The roster view and the live status board.

   Takes the request context and returns a Response, or null when none of
   its routes match, so the table in index.js can carry on down the list. */

import { loadBadges } from './badges.js';
import { fail, json, ok } from '../http/responses.js';
import { id, sanitizeText } from '../util.js';
import {
  STATUS_PRESETS, loadBalances, loadSchedule, logActivity, publicMember,
} from '../queries.js';
import { requireMember } from '../auth/session.js';

export async function handleCrew({ request, env, url, ctx, body, method, p }) {
  if (p === '/api/crew' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    const [members, latest, balances] = await Promise.all([
      env.DB.prepare('SELECT * FROM members ORDER BY display_name').all(),
      env.DB.prepare(`
        SELECT s.* FROM statuses s
        JOIN (SELECT member_id, MAX(created_at) AS t FROM statuses GROUP BY member_id) l
          ON l.member_id = s.member_id AND l.t = s.created_at`).all(),
      loadBalances(env),
    ]);
    // Who has which badge, keyed by member, so the roster can show them
    // without a second request per person.
    const awarded = await env.DB.prepare(`
      SELECT mb.member_id, b.slug, b.name, b.blurb, b.art_key, b.tone
        FROM member_badges mb JOIN merit_badges b ON b.id = mb.badge_id
       ORDER BY b.sort_order`).all();
    const badgesBy = {};
    for (const a of awarded.results) (badgesBy[a.member_id] ||= []).push(a);
    const statusBy = {};
    for (const s of latest.results) statusBy[s.member_id] = s;
    const { events } = await loadSchedule(env, ctx.member.id);
    return json({
      ok: true,
      members: await Promise.all(members.results.map(async (mm) => ({
        ...(await publicMember(env, mm, mm.id === ctx.member.id)),
        status: statusBy[mm.id] || null,
        badges: badgesBy[mm.id] || [],
        balance: balances[mm.id] || { owed_cents: 0, paid_cents: 0, balance_cents: 0 },
        itinerary: (mm.share_itinerary || mm.id === ctx.member.id)
          ? events.filter((e) => e.going.includes(mm.id) || e.signed_up.includes(mm.id))
              .map((e) => ({ id: e.id, title: e.title, day: e.day, start_time: e.start_time }))
          : null,
      }))),
    });
  }

  if (p === '/api/statuses' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    const { results } = await env.DB.prepare(`
      SELECT s.*, m.display_name, m.avatar_tone, m.photo_key
      FROM statuses s JOIN members m ON m.id = s.member_id
      ORDER BY s.created_at DESC LIMIT 60`).all();
    return json({ ok: true, statuses: results, presets: STATUS_PRESETS, server_time: new Date().toISOString() });
  }

  if (p === '/api/statuses' && method === 'POST') {
    const guard = requireMember(ctx); if (guard) return guard;
    const preset = sanitizeText(body.preset, 40);
    if (!STATUS_PRESETS.includes(preset)) return fail('Pick one of the status buttons');
    await env.DB.prepare('INSERT INTO statuses (member_id, preset, note) VALUES (?, ?, ?)')
      .bind(ctx.member.id, preset, sanitizeText(body.note, 140)).run();
    await logActivity(env, ctx.member.id, 'status',
      `${ctx.member.display_name} is ${preset.replace(/_/g, ' ')}`);
    return ok();
  }

  return null;
}

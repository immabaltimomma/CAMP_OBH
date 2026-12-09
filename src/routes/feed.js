/* Announcements, polls, and the activity log.

   Takes the request context and returns a Response, or null when none of
   its routes match, so the table in index.js can carry on down the list. */

import { fail, json, ok } from '../http/responses.js';
import { id } from '../util.js';
import { requireMember } from '../auth/session.js';

export async function handleFeed({ request, env, url, ctx, body, method, p }) {
  let m;   // captures from a path-pattern route
  if (p === '/api/announcements' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    const { results } = await env.DB.prepare(`
      SELECT a.*, m.display_name AS author FROM announcements a
      LEFT JOIN members m ON m.id = a.created_by
      ORDER BY a.pinned DESC, a.created_at DESC`).all();
    return json({ ok: true, announcements: results });
  }

  if (p === '/api/polls' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    const [polls, options, votes] = await Promise.all([
      env.DB.prepare('SELECT * FROM polls ORDER BY created_at DESC').all(),
      env.DB.prepare('SELECT * FROM poll_options ORDER BY sort_order, id').all(),
      env.DB.prepare('SELECT * FROM poll_votes').all(),
    ]);
    return json({
      ok: true,
      polls: polls.results.map((poll) => ({
        ...poll,
        options: options.results.filter((o) => o.poll_id === poll.id).map((o) => ({
          ...o,
          votes: votes.results.filter((v) => v.option_id === o.id).length,
          mine: votes.results.some((v) => v.option_id === o.id && v.member_id === ctx.member.id),
        })),
        voters: new Set(votes.results.filter((v) => v.poll_id === poll.id).map((v) => v.member_id)).size,
      })),
    });
  }

  if ((m = p.match(/^\/api\/polls\/(\d+)\/vote$/)) && method === 'POST') {
    const guard = requireMember(ctx); if (guard) return guard;
    const pollId = Number(m[1]);
    const poll = await env.DB.prepare('SELECT * FROM polls WHERE id = ?').bind(pollId).first();
    if (!poll) return fail('That poll is gone', 404);
    if (poll.is_closed) return fail('That poll is closed');
    const optionId = Number(body.option_id);
    const option = await env.DB.prepare('SELECT * FROM poll_options WHERE id = ? AND poll_id = ?')
      .bind(optionId, pollId).first();
    if (!option) return fail('Unknown option');
    const existing = await env.DB.prepare(
      'SELECT * FROM poll_votes WHERE poll_id = ? AND option_id = ? AND member_id = ?')
      .bind(pollId, optionId, ctx.member.id).first();
    if (existing) {
      await env.DB.prepare(
        'DELETE FROM poll_votes WHERE poll_id = ? AND option_id = ? AND member_id = ?')
        .bind(pollId, optionId, ctx.member.id).run();
      return ok({ voted: false });
    }
    if (!poll.multi) {
      await env.DB.prepare('DELETE FROM poll_votes WHERE poll_id = ? AND member_id = ?')
        .bind(pollId, ctx.member.id).run();
    }
    await env.DB.prepare('INSERT INTO poll_votes (poll_id, option_id, member_id) VALUES (?, ?, ?)')
      .bind(pollId, optionId, ctx.member.id).run();
    return ok({ voted: true });
  }

  if (p === '/api/activity' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    const { results } = await env.DB.prepare(`
      SELECT a.*, m.display_name, m.avatar_tone FROM activity a
      LEFT JOIN members m ON m.id = a.member_id
      ORDER BY a.created_at DESC LIMIT 50`).all();
    return json({ ok: true, activity: results });
  }

  return null;
}

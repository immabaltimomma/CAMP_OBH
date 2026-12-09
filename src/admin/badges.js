/* Camp Office: awarding merit badges and setting crew titles.

   Awarding is a single insert, and giving the same badge twice is stopped
   by the primary key on member_badges rather than by a check here, the same
   way the Fantasy Jacket rules are enforced by the schema. OR IGNORE turns
   a second award into a no-op instead of an error, since pressing the
   button twice should not be a failure. */

import { ok, fail, json } from '../http/responses.js';
import { logActivity } from '../queries.js';
import { sanitizeText } from '../util.js';

export async function handleBadges({ env, ctx, body, method, rest }) {
  let m;

  if (rest === '/badges' && method === 'GET') {
    const [defs, awards] = await Promise.all([
      env.DB.prepare('SELECT * FROM merit_badges ORDER BY sort_order, id').all(),
      env.DB.prepare(`
        SELECT mb.member_id, mb.badge_id, mb.awarded_at, mb.note
          FROM member_badges mb ORDER BY mb.awarded_at`).all(),
    ]);
    const members = await env.DB.prepare(
      'SELECT id, display_name, role_tag FROM members ORDER BY display_name').all();
    return json({ ok: true, badges: defs.results, awards: awards.results, members: members.results });
  }

  if (rest === '/badges/award' && method === 'POST') {
    const memberId = sanitizeText(body.member_id, 80);
    const badgeId = Number(body.badge_id);
    if (!memberId || !Number.isFinite(badgeId)) return fail('Pick a camper and a badge');

    const [member, badge] = await Promise.all([
      env.DB.prepare('SELECT display_name FROM members WHERE id = ?').bind(memberId).first(),
      env.DB.prepare('SELECT name FROM merit_badges WHERE id = ?').bind(badgeId).first(),
    ]);
    if (!member) return fail('No such camper', 404);
    if (!badge) return fail('No such badge', 404);

    await env.DB.prepare(`
      INSERT OR IGNORE INTO member_badges (member_id, badge_id, awarded_by, note)
      VALUES (?, ?, ?, ?)`)
      .bind(memberId, badgeId, ctx.member.id, sanitizeText(body.note, 200) || null).run();
    await logActivity(env, ctx.member.id, 'badge',
      `${member.display_name} earned the ${badge.name} badge`);
    return ok();
  }

  if ((m = rest.match(/^\/badges\/award\/([\w-]+)\/(\d+)$/)) && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM member_badges WHERE member_id = ? AND badge_id = ?')
      .bind(m[1], Number(m[2])).run();
    return ok();
  }

  return null;
}

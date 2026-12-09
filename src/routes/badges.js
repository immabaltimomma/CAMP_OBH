/* Merit badges, read side.

   Badges are awarded by hand from the Camp Office rather than detected by
   the app, so this is a plain read of two tables: the eight definitions,
   and who has been given which.

   Returns every badge whether or not anyone has earned it, because the
   unearned ones are the point: a strip of empty rings is what makes the
   earned ones worth something. */

import { json } from '../http/responses.js';
import { requireMember } from '../auth/session.js';

export async function handleBadges({ env, ctx, method, p }) {
  if (p === '/api/badges' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    return json({ ok: true, ...(await loadBadges(env, ctx.member.id)) });
  }
  return null;
}

export async function loadBadges(env, memberId) {
  const [defs, awards] = await Promise.all([
    env.DB.prepare('SELECT * FROM merit_badges ORDER BY sort_order, id').all(),
    env.DB.prepare(`
      SELECT mb.badge_id, mb.member_id, mb.awarded_at, mb.note, m.display_name
        FROM member_badges mb JOIN members m ON m.id = mb.member_id
       ORDER BY mb.awarded_at`).all(),
  ]);

  const byBadge = new Map();
  for (const a of awards.results) {
    if (!byBadge.has(a.badge_id)) byBadge.set(a.badge_id, []);
    byBadge.get(a.badge_id).push({ member_id: a.member_id, display_name: a.display_name });
  }

  const badges = defs.results.map((b) => {
    const earned = byBadge.get(b.id) || [];
    return { ...b, earned_by: earned, earned_count: earned.length,
             mine: earned.some((e) => e.member_id === memberId) };
  });

  return {
    badges,
    earned: badges.filter((b) => b.mine).length,
    total: badges.length,
  };
}

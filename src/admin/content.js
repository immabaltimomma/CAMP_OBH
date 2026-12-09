/* Camp Office: announcements, polls, info blocks, and packing templates.

   Every route here runs behind the admin guard in admin/index.js. Each
   returns a Response, or null when none of its routes match. */

import { fail, ok } from '../http/responses.js';
import { bool, id, sanitizeText } from '../util.js';
import {
  logActivity,
} from '../queries.js';

export async function handleContent({ request, env, url, ctx, body, method, rest }) {
  let m;   // captures from a path-pattern route
  if (rest === '/announcements' && method === 'POST') {
    const title = sanitizeText(body.title, 160);
    const text = sanitizeText(body.body, 4000);
    if (!title || !text) return fail('Needs a title and a message');
    await env.DB.prepare(
      'INSERT INTO announcements (title, body, pinned, created_by) VALUES (?, ?, ?, ?)')
      .bind(title, text, bool(body.pinned), ctx.member.id).run();
    await logActivity(env, ctx.member.id, 'announcement',
      `${ctx.member.display_name} posted: ${title}`);
    return ok();
  }

  if ((m = rest.match(/^\/announcements\/(\d+)$/))) {
    const annId = Number(m[1]);
    if (method === 'PATCH') {
      await env.DB.prepare('UPDATE announcements SET pinned = ? WHERE id = ?')
        .bind(bool(body.pinned), annId).run();
      return ok();
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM announcements WHERE id = ?').bind(annId).run();
      return ok();
    }
  }

  if (rest === '/polls' && method === 'POST') {
    const question = sanitizeText(body.question, 300);
    const options = Array.isArray(body.options)
      ? body.options.map((o) => sanitizeText(o, 160)).filter(Boolean) : [];
    if (!question) return fail('Ask a question');
    if (options.length < 2) return fail('Give at least two options');
    const res = await env.DB.prepare(
      'INSERT INTO polls (question, multi, created_by) VALUES (?, ?, ?)')
      .bind(question, bool(body.multi), ctx.member.id).run();
    const pollId = res.meta.last_row_id;

    /* The options went in one at a time, so a failure partway left a poll
       with some of its choices, or none, and no way to tell from the
       outside. D1 has no interactive transaction and a batch cannot use an
       id generated inside itself, so the poll row has to be written first.
       The options then go in as one batch, and if that fails the poll is
       removed rather than left half built. */
    try {
      await env.DB.batch(options.map((label, i) => env.DB
        .prepare('INSERT INTO poll_options (poll_id, label, sort_order) VALUES (?, ?, ?)')
        .bind(pollId, label, i + 1)));
    } catch (err) {
      await env.DB.prepare('DELETE FROM polls WHERE id = ?').bind(pollId).run();
      throw err;
    }
    return ok({ id: pollId });
  }

  if ((m = rest.match(/^\/polls\/(\d+)$/))) {
    const pollId = Number(m[1]);
    if (method === 'PATCH') {
      await env.DB.prepare('UPDATE polls SET is_closed = ? WHERE id = ?')
        .bind(bool(body.is_closed), pollId).run();
      return ok();
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM poll_votes WHERE poll_id = ?').bind(pollId).run();
      await env.DB.prepare('DELETE FROM poll_options WHERE poll_id = ?').bind(pollId).run();
      await env.DB.prepare('DELETE FROM polls WHERE id = ?').bind(pollId).run();
      return ok();
    }
  }

  if (rest === '/info-blocks' && method === 'POST') {
    const section = sanitizeText(body.section, 40);
    const title = sanitizeText(body.title, 160);
    const text = sanitizeText(body.body, 4000);
    if (!section || !title || !text) return fail('Needs a section, a title and some text');
    await env.DB.prepare(`
      INSERT INTO info_blocks (section, title, body, sort_order)
      VALUES (?, ?, ?, (SELECT COALESCE(MAX(sort_order),0)+1 FROM info_blocks WHERE section = ?))`)
      .bind(section, title, text, section).run();
    return ok();
  }

  if ((m = rest.match(/^\/info-blocks\/(\d+)$/))) {
    const blockId = Number(m[1]);
    if (method === 'PUT') {
      const title = sanitizeText(body.title, 160);
      const text = sanitizeText(body.body, 4000);
      if (!title || !text) return fail('Needs a title and some text');
      await env.DB.prepare('UPDATE info_blocks SET title = ?, body = ? WHERE id = ?')
        .bind(title, text, blockId).run();
      return ok();
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM info_blocks WHERE id = ?').bind(blockId).run();
      return ok();
    }
  }

  if (rest === '/packing-templates' && method === 'POST') {
    const label = sanitizeText(body.label, 160);
    if (!label) return fail('Name the item');
    await env.DB.prepare(`
      INSERT INTO packing_templates (label, category, sort_order)
      VALUES (?, ?, (SELECT COALESCE(MAX(sort_order),0)+1 FROM packing_templates))`)
      .bind(label, sanitizeText(body.category, 60) || 'General').run();
    return ok();
  }

  if ((m = rest.match(/^\/packing-templates\/(\d+)$/)) && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM packing_templates WHERE id = ?').bind(Number(m[1])).run();
    return ok();
  }

  return null;
}

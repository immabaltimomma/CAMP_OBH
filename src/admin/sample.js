/* Camp Office: loading and clearing the tagged sample data.

   Every route here runs behind the admin guard in admin/index.js. Each
   returns a Response, or null when none of its routes match. */

import { EVENT_CHILDREN, MEMBER_CHILDREN, SAMPLE_TABLES } from './tables.js';
import { fail, ok } from '../http/responses.js';
import { putSetting } from '../db/settings.js';
import { id } from '../util.js';

// Child rows hanging off a sample member, and off a sample event.

export async function handleSample({ request, env, url, ctx, body, method, rest }) {
  if (rest === '/load-sample' && method === 'POST') {
    const existing = await env.DB.prepare('SELECT COUNT(*) AS n FROM trip').first();
    if (existing.n > 0 && body.force !== 'REPLACE') {
      return fail('This app already has a trip record. Loading sample data would sit on top of it.');
    }
    const batch = SEED_STATEMENTS.map((sql) => env.DB.prepare(sql));
    await env.DB.batch(batch);
    await putSetting(env, 'sample_data_loaded', '1');
    const counts = await env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM members) AS members,
              (SELECT COUNT(*) FROM events) AS events,
              (SELECT COUNT(*) FROM stages) AS stages`).first();
    return ok({ loaded: SEED_STATEMENTS.length, counts });
  }

  if (rest === '/clear-sample' && method === 'POST') {
    if (body.confirm !== 'CLEAR') return fail('Confirmation text did not match');

    // One batch, so the clear either happens completely or not at all. A
    // half-cleared app with orphaned sign-ups would be worse than no clear.
    const steps = [];
    const label = [];

    for (const child of MEMBER_CHILDREN) {
      steps.push(env.DB.prepare(
        `DELETE FROM ${child} WHERE member_id IN (SELECT id FROM members WHERE is_sample = 1)`));
      label.push(`${child} (sample members)`);
    }
    for (const child of EVENT_CHILDREN) {
      steps.push(env.DB.prepare(
        `DELETE FROM ${child} WHERE event_id IN (SELECT id FROM events WHERE is_sample = 1)`));
      label.push(`${child} (sample listings)`);
    }
    // Poll options and votes belong to a sample poll but carry no flag.
    steps.push(env.DB.prepare(
      'DELETE FROM poll_votes WHERE poll_id IN (SELECT id FROM polls WHERE is_sample = 1)'));
    label.push('poll_votes');
    steps.push(env.DB.prepare(
      'DELETE FROM poll_options WHERE poll_id IN (SELECT id FROM polls WHERE is_sample = 1)'));
    label.push('poll_options');

    for (const table of SAMPLE_TABLES) {
      steps.push(env.DB.prepare(`DELETE FROM ${table} WHERE is_sample = 1`));
      label.push(table);
    }

    const results = await env.DB.batch(steps);
    const removed = {};
    results.forEach((res, index) => {
      const changes = (res.meta && res.meta.changes) || 0;
      if (changes) removed[label[index]] = (removed[label[index]] || 0) + changes;
    });
    await putSetting(env, 'sample_data_loaded', '0');
    return ok({ removed });
  }

  return null;
}

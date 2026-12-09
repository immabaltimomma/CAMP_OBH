/* Camp Office: CSV exports, one table at a time or all of them at once.

   Every route here runs behind the admin guard in admin/index.js. Each
   returns a Response, or null when none of its routes match. */

import { EXPORTABLE } from './tables.js';
import { csvResponse, fail } from '../http/responses.js';

// Tables that actually carry an is_sample column. Child rows such as
// event_rsvps and payments do not: they are cleared via their parent member
// or event below.

export async function handleExports({ request, env, url, ctx, body, method, rest }) {
  if (rest === '/export' && method === 'GET') {
    const table = url.searchParams.get('table');
    if (!table || !EXPORTABLE.includes(table)) {
      return fail(`Unknown table. Available: ${EXPORTABLE.join(', ')}`);
    }
    const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all();
    return csvResponse(`camp-obh-${table}.csv`, results);
  }

  if (rest === '/export-all' && method === 'GET') {
    const parts = [];
    for (const table of EXPORTABLE) {
      const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all();
      parts.push(`# table: ${table} (${results.length} rows)`);
      if (results.length) {
        const cols = [...new Set(results.flatMap((r) => Object.keys(r)))];
        const cell = (v) => {
          if (v === null || v === undefined) return '';
          const s = String(v);
          return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        parts.push(cols.join(','));
        for (const r of results) parts.push(cols.map((c) => cell(r[c])).join(','));
      }
      parts.push('');
    }
    return new Response(parts.join('\r\n'), {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="camp-obh-everything.csv"',
        'cache-control': 'no-store',
      },
    });
  }

  return null;
}

/* Turning values into Responses.

   json() exists because init.headers may be a plain object or a Headers
   instance, and spreading a Headers instance into an object literal yields
   an empty object: Headers keeps its values internally and has no own
   enumerable properties. The old spread silently dropped every header
   passed that way, which is how /api/setup came to set no cookies and
   /api/signout came to clear none of them. */

export const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

export function json(data, init = {}) {
  // init.headers may be a plain object OR a Headers instance. Spreading a
  // Headers instance into an object literal yields {}, because Headers keeps
  // its values internally and has no own enumerable properties, so the old
  // spread silently dropped every header passed that way. That is how
  // /api/setup came to return no cookies and /api/signout came to clear
  // none of them. Copy entry by entry instead, and append set-cookie so
  // several cookies in one response all survive.
  const headers = new Headers({ ...JSON_HEADERS, 'cache-control': 'no-store' });
  const extra = init.headers;
  if (extra instanceof Headers) {
    for (const [key, value] of extra) {
      if (key.toLowerCase() !== 'set-cookie') headers.set(key, value);
    }
    // getSetCookie keeps multiple cookies separate; plain iteration would
    // join them into one comma-separated string.
    for (const cookie of (extra.getSetCookie ? extra.getSetCookie() : [])) {
      headers.append('set-cookie', cookie);
    }
  } else if (extra) {
    for (const [key, value] of Object.entries(extra)) headers.set(key, value);
  }
  return new Response(JSON.stringify(data), { ...init, headers });
}
export const ok = (data = {}) => json({ ok: true, ...data });
export const fail = (message, status = 400) => json({ ok: false, error: message }, { status });

// -------------------------------------------------------------------- csv
export function toCsv(rows) {
  if (!rows || rows.length === 0) return '';
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
}

export function csvResponse(filename, rows) {
  return new Response(toCsv(rows), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  });
}

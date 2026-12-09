/* Entry point and route table.

   This file used to be the entire API. It now does three things: hand
   non-API requests to the static assets binding, work out who is asking,
   and walk a table of handlers until one of them answers.

   Each handler returns a Response, or null when none of its routes match.
   Order matters in exactly two places: the admin prefix is checked before
   anything that could swallow it, and the table ends in a 404. */

import { fail } from './http/responses.js';
import { buildContext, requireMember } from './auth/session.js';
import { handleAdmin } from './admin/index.js';
import { handleFantasy } from './fantasy.js';
import { servePhoto } from './routes/photos.js';
import { handleSession } from './routes/session.js';
import { handleMe } from './routes/me.js';
import { handleHome } from './routes/home.js';
import { handleSchedule } from './routes/schedule.js';
import { handleCrew } from './routes/crew.js';
import { handlePacking } from './routes/packing.js';
import { handleTrip } from './routes/trip.js';
import { handleFeed } from './routes/feed.js';
import { handleBadges } from './routes/badges.js';

const TABLE = [
  handleSession,
  handleMe,
  handleHome,
  handleSchedule,
  handleCrew,
  handlePacking,
  handleTrip,
  handleFeed,
  handleBadges,
];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (!pathname.startsWith('/api/') && !pathname.startsWith('/img/')) {
      return env.ASSETS.fetch(request);
    }

    try {
      /* Photos are crew data, so they are gated like crew data. This used to
         sit above the try and above any session check, which made every
         member photo readable by anyone holding the URL. A key is
         members/{id}/{timestamp} and member ids are already visible in the
         app's own paths, so the timestamp was the only thing standing
         between a face and the open internet. */
      if (pathname.startsWith('/img/')) {
        const ctx = await buildContext(request, env);
        const guard = requireMember(ctx);
        if (guard) return guard;
        return await servePhoto(request, env, pathname.slice(5));
      }

      return await route(request, env, url);
    } catch (err) {
      console.error('API error', pathname, err && err.stack);
      return fail('Something went wrong on the server. Nothing was saved.', 500);
    }
  },
};

async function route(request, env, url) {
  const p = url.pathname.replace(/\/+$/, '') || '/api';
  const method = request.method;
  const ctx = await buildContext(request, env);

  // A multipart body is a stream the handler reads for itself. Everything
  // else is parsed once here, and a malformed body becomes {} not a crash.
  const isMultipart = (request.headers.get('content-type') || '').includes('multipart/form-data');
  const body = !isMultipart && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)
    ? await request.json().catch(() => ({})) : {};

  const c = { request, env, url, ctx, body, method, p };

  // Note the trailing slash: /api/admin-unlock must NOT land in here, since
  // that is the route that grants the admin cookie in the first place.
  if (p.startsWith('/api/admin/')) return handleAdmin(c);

  if (p === '/api/fantasy' || p.startsWith('/api/fantasy/')) {
    const guard = requireMember(ctx); if (guard) return guard;
    return handleFantasy({ env, ctx, body, method, p });
  }

  for (const handler of TABLE) {
    const response = await handler(c);
    if (response) return response;
  }

  return fail('No such endpoint', 404);
}

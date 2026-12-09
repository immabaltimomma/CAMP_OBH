/* The Camp Office guard and its route table.

   Everything behind /api/admin/ passes through here first. Two checks run
   before any handler sees the request: you must be signed in as a camper,
   and you must have unlocked the Camp Office with the separate admin
   passcode. The admin cookie is also re-checked against the member's
   current role in auth/session.js, so a cookie issued before someone was
   demoted is worth nothing.

   Each handler returns a Response, or null when none of its routes match. */

import { fail } from '../http/responses.js';
import { handleFantasyAdmin } from '../fantasy.js';
import { handleTrip } from './trip.js';
import { handleEvents } from './events.js';
import { handleMembers } from './members.js';
import { handleContent } from './content.js';
import { handleSample } from './sample.js';
import { handleExports } from './exports.js';
import { handleBadges } from './badges.js';

const TABLE = [
  handleTrip,
  handleEvents,
  handleMembers,
  handleContent,
  handleSample,
  handleExports,
  handleBadges,
];

export async function handleAdmin({ request, env, url, ctx, body, method, p }) {
  if (!ctx.member) return fail('Pick your name first', 401);
  if (!ctx.admin) return fail('Admin code required', 403);

  const rest = p.replace('/api/admin', '') || '/';

  // Fantasy Jacket keeps its admin routes in its own module. It returns null
  // for anything that is not one of them, so the table below still runs.
  if (rest.startsWith('/fantasy')) {
    const handled = await handleFantasyAdmin({ env, ctx, body, method, rest });
    if (handled) return handled;
  }

  const c = { request, env, url, ctx, body, method, rest };
  for (const handler of TABLE) {
    const response = await handler(c);
    if (response) return response;
  }

  return fail('No such admin endpoint', 404);
}

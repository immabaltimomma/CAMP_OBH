/* Who is asking.

   Three signed cookies, none of them forgeable without the app secret: the
   gate cookie says the group passcode was entered, the member cookie says
   which camper this is, and the admin cookie says the Camp Office was
   unlocked. The admin cookie is bound to a member id and is checked against
   that member's current role as well, so a cookie issued before someone was
   demoted grants nothing afterwards. */

import { unsign } from './crypto.js';
import { appSecret } from '../db/settings.js';
import { readCookies } from '../http/cookies.js';
import { fail } from '../http/responses.js';

export const GATE_COOKIE = 'camp_gate';
export const MEMBER_COOKIE = 'camp_member';
export const ADMIN_COOKIE = 'camp_admin';

export async function buildContext(request, env) {
  const secret = await appSecret(env);
  const cookies = readCookies(request);
  const ctx = { secret, gate: false, member: null, admin: false };

  ctx.gate = (await unsign(secret, cookies[GATE_COOKIE])) === 'gate';

  const memberPayload = await unsign(secret, cookies[MEMBER_COOKIE] || '');
  if (memberPayload) {
    const memberId = memberPayload.replace(/^member:/, '');
    ctx.member = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(memberId).first();
  }
  if (ctx.member) {
    ctx.admin = (await unsign(secret, cookies[ADMIN_COOKIE] || '')) === `admin:${ctx.member.id}`;
    if (ctx.member.role !== 'admin') ctx.admin = false;
  }
  return ctx;
}

export const requireGate = (ctx) => (ctx.gate ? null : fail('Group passcode required', 401));

export const requireMember = (ctx) =>
  !ctx.gate ? fail('Group passcode required', 401)
            : !ctx.member ? fail('Pick your name first', 401) : null;

/* The settings table, and the app secret that lives in it.

   appSecret() mints a secret on first use and stores it, so a fresh
   deployment signs its own cookies without anyone configuring anything. */

import { b64 } from '../auth/crypto.js';

// --------------------------------------------------------------- settings
export async function getSetting(env, key) {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  return row ? row.value : null;
}
export async function putSetting(env, key, value) {
  await env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).bind(key, value).run();
}

export async function appSecret(env) {
  let secret = await getSetting(env, 'app_secret');
  if (!secret) {
    secret = b64(crypto.getRandomValues(new Uint8Array(32)));
    await putSetting(env, 'app_secret', secret);
  }
  return secret;
}

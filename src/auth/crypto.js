/* Passcode hashing and cookie signing.

   PBKDF2-SHA256 for the two shared passcodes, and HMAC signatures for the
   cookies that say who is asking. Comparisons are timing-safe, and the
   iteration count is read back out of each stored hash rather than assumed,
   so it can be raised later without invalidating anyone's passcode. */

// ---------------------------------------------------------------- crypto
const enc = new TextEncoder();
export const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Workers rejects PBKDF2 above 100000 iterations ("iteration counts above
// 100000 are not supported"), which is its hard ceiling. Verification reads
// the count back out of each stored hash, so this can be raised later if the
// platform limit moves, without invalidating existing passcodes.
const PBKDF2_ITERATIONS = 100000;

export async function hashPasscode(passcode) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(passcode), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' }, key, 256);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${b64(salt)}$${b64(bits)}`;
}

export async function verifyPasscode(passcode, stored) {
  if (!stored) return false;
  const [scheme, iterStr, saltB64, hashB64] = stored.split('$');
  if (scheme !== 'pbkdf2') return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(passcode), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: unb64(saltB64), iterations: Number(iterStr), hash: 'SHA-256' }, key, 256);
  return timingSafeEqual(b64(bits), hashB64);
}

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

export async function sign(secret, payload) {
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(payload));
  return `${payload}.${b64(sig).replace(/=+$/, '')}`;
}

export async function unsign(secret, token) {
  if (!token || !token.includes('.')) return null;
  const idx = token.lastIndexOf('.');
  const payload = token.slice(0, idx);
  const expected = await sign(secret, payload);
  if (!timingSafeEqual(expected, token)) return null;
  return payload;
}

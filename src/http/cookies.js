/* Reading and writing cookies.

   Everything this sets is HttpOnly, Secure, and SameSite=Lax. The values
   themselves are signed elsewhere, in auth/crypto.js, so nothing here needs
   to know what a cookie means. */

// --------------------------------------------------------------- cookies
export function readCookies(request) {
  const out = {};
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const ONE_YEAR = 60 * 60 * 24 * 365;

export function setCookie(name, value, { maxAge = ONE_YEAR } = {}) {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}
export const clearCookie = (name) =>
  `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

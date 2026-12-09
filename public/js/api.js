/* Thin fetch wrapper.

   Reading offline is the service worker's job: it keeps the last good copy
   of the endpoints listed at the foot of this file. Writing offline is
   handled here, by core/queue.js, but only for the writes that are safe to
   replay later. Everything else still fails loudly, which is the honest
   answer when a change cannot be saved. */

import { isQueueable, enqueue, all, remove, count } from './core/queue.js';

let onlineListeners = [];
let queueListeners = [];

export function onConnectionChange(fn) {
  onlineListeners.push(fn);
  return () => { onlineListeners = onlineListeners.filter((f) => f !== fn); };
}
function broadcast(online) { onlineListeners.forEach((fn) => fn(online)); }

export function onQueueChange(fn) {
  queueListeners.push(fn);
  return () => { queueListeners = queueListeners.filter((f) => f !== fn); };
}
function broadcastQueue(status) { queueListeners.forEach((fn) => fn(status)); }

window.addEventListener('online', () => { broadcast(true); flush(); });
window.addEventListener('offline', () => broadcast(false));

export class ApiError extends Error {
  constructor(message, status, offline = false) {
    super(message);
    this.status = status;
    this.offline = offline;
  }
}

async function request(method, path, body, { formData = false, replay = false } = {}) {
  const init = { method, headers: {}, credentials: 'same-origin' };
  if (formData) init.body = body;
  else if (body !== undefined) {
    init.headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(path, init);
  } catch (err) {
    broadcast(false);
    // A write that is safe to replay is held rather than lost. The caller
    // gets a success, because from the person's side the change has been
    // made: it is on the device and it will reach the server. A write that
    // is not safe to replay still throws, so nobody is told their Fantasy
    // Jacket picks are in when they are not.
    if (!replay && method !== 'GET' && !formData && isQueueable(method, path)) {
      const waiting = await enqueue({ method, path, body });
      broadcastQueue({ waiting, syncing: false });
      return { ok: true, queued: true };
    }
    throw new ApiError(
      method === 'GET'
        ? 'You are offline and this part has not been saved for offline use yet.'
        : 'You are offline, so that change was not saved. Try again when you have signal.',
      0, true);
  }
  // The service worker stamps x-camp-offline on anything it served from
  // cache because the network was gone. Without this check a cached reply
  // looks exactly like a live one and the offline banner never appears.
  const servedFromCache = res.headers.get('x-camp-offline') === '1';
  broadcast(navigator.onLine && !servedFromCache);

  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const payload = isJson ? await res.json().catch(() => ({})) : {};
  if (!res.ok || payload.ok === false) {
    throw new ApiError(payload.error || `Request failed (${res.status})`, res.status);
  }
  return payload;
}

/* Send everything that has been waiting, oldest first.

   Stops at the first network failure and leaves the rest queued, since the
   connection has clearly gone again. A write the server rejects outright is
   dropped rather than retried forever: replaying a 4xx would never succeed,
   and the person's screen already shows what they intended. */
let flushing = false;

export async function flush() {
  if (flushing || !navigator.onLine) return;
  const entries = await all();
  if (!entries.length) return;

  flushing = true;
  broadcastQueue({ waiting: entries.length, syncing: true });
  let rejected = 0;
  try {
    for (const entry of entries) {
      try {
        await request(entry.method, entry.path, entry.body, { replay: true });
        await remove(entry.id);
      } catch (err) {
        if (err instanceof ApiError && err.status >= 400) {
          await remove(entry.id);
          rejected += 1;
        } else {
          break;                       // offline again; keep the rest
        }
      }
    }
  } finally {
    flushing = false;
    broadcastQueue({ waiting: await count(), syncing: false, rejected });
  }
}

export const api = {
  get:    (path) => request('GET', path),
  post:   (path, body) => request('POST', path, body),
  put:    (path, body) => request('PUT', path, body),
  patch:  (path, body) => request('PATCH', path, body),
  del:    (path, body) => request('DELETE', path, body),
  upload: (path, formData) => request('POST', path, formData, { formData: true }),
};

/* Marks the API responses the service worker should keep for offline use. */
export const OFFLINE_ENDPOINTS = [
  '/api/home', '/api/state', '/api/schedule', '/api/itinerary', '/api/packing',
  '/api/trip-info', '/api/fieldtrips', '/api/announcements', '/api/fantasy',
];

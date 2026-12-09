/* Writes made with no signal, held until there is some.

   The resort wifi dies. Someone ticks the sunscreen off the packing list,
   the request fails, and the tick springs back. That is the behaviour this
   replaces: the change is written to IndexedDB instead, the tick stays, and
   it goes to the server the moment the connection returns.

   Only some writes may be held. A queued write is replayed later, possibly
   much later, so it has to be one where replaying it is still the right
   thing to do. Setting a value is safe, because the last write wins and the
   person meant that value. Creating a row is not, because a retry would
   make a second one. Deleting is not, because the row may be gone. Anything
   with a deadline is not: a Fantasy Jacket pick replayed after the night
   locks would be silently wrong, so those still fail loudly and the person
   can see that they did not land.

   Nothing here is a substitute for being online. It covers the small
   state-setting taps, which is most of what anyone does at a festival. */

const DB_NAME = 'camp-obh';
const STORE = 'pending-writes';

/* method + path patterns that are safe to replay. */
const QUEUEABLE = [
  ['PATCH', /^\/api\/packing\/(group|personal)\/[^/]+$/],
  ['PATCH', /^\/api\/me$/],
  ['POST',  /^\/api\/statuses$/],
  ['POST',  /^\/api\/events\/[^/]+\/rsvp$/],
  ['POST',  /^\/api\/fieldtrips\/[^/]+\/signup$/],
  ['POST',  /^\/api\/polls\/[^/]+\/vote$/],
  ['PUT',   /^\/api\/flights$/],
];

export const isQueueable = (method, path) =>
  QUEUEABLE.some(([m, re]) => m === method && re.test(path.split('?')[0]));

/* IndexedDB is unavailable in some private browsing modes. Rather than
   throw, fall back to memory: the queue then lasts for the session only,
   which is still better than losing the tap. */
let memory = [];
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    let request;
    try { request = indexedDB.open(DB_NAME, 1); } catch { return resolve(null); }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
  return dbPromise;
}

async function tx(mode, run) {
  const db = await openDb();
  if (!db) return run(null);
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const result = run(t.objectStore(STORE));
    t.oncomplete = () => resolve(result && result.value !== undefined ? result.value : result);
    t.onerror = () => reject(t.error);
  });
}

export async function enqueue(entry) {
  const record = { ...entry, at: Date.now() };
  await tx('readwrite', (store) => {
    if (!store) { memory.push({ ...record, id: Date.now() + Math.random() }); return; }
    store.add(record);
  });
  return count();
}

export async function all() {
  return tx('readonly', (store) => {
    if (!store) return [...memory];
    const req = store.getAll();
    return { get value() { return req.result || []; } };
  });
}

export async function remove(id) {
  return tx('readwrite', (store) => {
    if (!store) { memory = memory.filter((e) => e.id !== id); return; }
    store.delete(id);
  });
}

export async function count() {
  const entries = await all();
  return entries.length;
}

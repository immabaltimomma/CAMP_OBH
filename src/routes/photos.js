/* Member photos out of R2.

   Callers reach this only after the session check in index.js, so by the
   time anything here runs the request came from a camper who is signed in.

   If the R2 binding is missing this answers 503 rather than throwing, which
   is what lets the front end hide the upload control and fall back to
   monograms without needing to know anything about the binding. */

export async function servePhoto(request, env, key) {
  if (!env.PHOTOS) return new Response('Photo storage is not enabled', { status: 503 });
  const object = await env.PHOTOS.get(decodeURIComponent(key));
  if (!object) return new Response('Not found', { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  // private: the response is specific to one signed-in camper, so no shared
  // cache in between should keep a copy. The browser and the service worker
  // still cache it, which is where the saving actually matters.
  headers.set('cache-control', 'private, max-age=31536000, immutable');
  return new Response(object.body, { headers });
}

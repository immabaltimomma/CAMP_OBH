# CAMP OBH: brief for whoever picks this up next

Paste this whole file as your first message to the model, with the zip attached.

---

You are taking over a working, deployed app. Read this before writing anything.

## What it is

CAMP OBH is a private, mobile-first progressive web app for about ten friends going to
My Morning Jacket's One Big Holiday, 13 to 18 January 2027, at the Hard Rock Hotel
Riviera Maya in Puerto Aventuras, Mexico. It is live at
`https://camp-obh.candace-n-doane.workers.dev` and currently serves a real trip with
real people on it. It is not a prototype. Treat production data as production data.

The owner is Candace Doane. She uses it herself through a "Camp Office" admin area.

## How it is built

Cloudflare Workers (module syntax), D1 for the database, R2 for member photos, Wrangler
to deploy. No framework, no build step, no bundler. Plain ES modules served straight to
the browser.

```
src/              the Worker. index.js is the entry and route table.
  auth/ http/ db/ routes/ admin/      27 files, about 2,500 lines
public/           everything served to the browser
  js/             views, ui components, core helpers, art.js
  css/app.css     the entire design system, one file
  fonts/ icons/   assets, all precached
  sw.js           service worker, versioned cache
migrations/       0001 through 0007, applied by hand with wrangler d1 execute
qa/               15 Playwright suites, 410 checks
attic/            code removed from the app but kept on purpose, not served
```

The front end has no state library. `public/js/app.js` holds a `state` object, a route
table, and `render()`. Views are functions returning DOM built with `el()`.

## The rules the owner set, which are not negotiable

- **No em dashes anywhere.** In code comments, in UI copy, in your replies to her.
- **Always the Oxford comma.**
- **WCAG 2.1 AA on everything**, and she expects it verified rather than asserted.
  The suites check contrast by walking every rendered text node and computing relative
  luminance, sweep focus rings using real Tab presses, and test reflow at 320px with
  200% text. Hold that standard.
- **Propose and wait.** Do not create files, deploy, change live data, or touch her
  connected accounts without her saying go. Lay out the options and the trade-offs,
  then stop. She will tell you.
- **Flag what you could not do**, especially anything that could not be made accessible.

On tone: she told a previous assistant "the argue note was uncalled for because I can't
argue with a computer." Be plain, be short, present trade-offs rather than verdicts, and
treat her questions as her deciding rather than disputing.

## What is already built and working

Trail Map (the schedule) with per-day tabs and a one-tap Going toggle on every row.
Your Itinerary. Crew roster and camper cards. Trip organizer with Packing, Flights,
Field Trips, and Resort Info. Fantasy Jacket, a setlist prediction game. Merit badges,
eight of them, awarded by hand from the Camp Office, with embroidered patch artwork and
a tap-for-description panel. Member photos with a round cropper that crops in the
browser before upload. An activity feed. Announcements and polls. An offline mutation
queue backed by IndexedDB with an endpoint allowlist.

## What is left, in the order she wants it

### 1. Caching: serve reads from cache while they refresh

**The problem.** Every screen waits on the network before it shows anything. In January
these people will be on resort wifi in Mexico. `sw.js` currently uses `networkFirst` for
the endpoints in `CACHEABLE_API`.

**What to build.** Stale-while-revalidate: answer immediately from cache, fetch in the
background, update the cache, and tell the page fresh data arrived.

**Why this is the hardest thing on the list, and it is not the caching.** The screen has
already drawn from old data. You need a channel from the service worker to the page, and
then every view has to cope with being redrawn underneath someone who may be mid-scroll
or typing into a field. Get that wrong and you will corrupt an in-progress edit, which is
worse than a slow screen.

Specific things to respect:
- `render()` in `app.js` calls `window.scrollTo(0, 0)`. A background refresh must never
  go through it. The Trail Map's Going button already solves this by updating its row in
  place; follow that pattern.
- The offline queue replays writes on reconnect. A revalidation must not race it and
  overwrite a queued change with a stale server copy.
- `cacheFirst` only caches `response.ok`, so a 401 is never stored. Keep that property.
- Do not cache `/api/admin/export` or `/img/`. Photos have their own path.

### 2. The Songbook

**Why it is next.** The app already promises it. On the camper card, under the songs
field, it says "These carry over into the Songbook when it is built." You are honouring
an outstanding promise, not adding a feature.

**The data already exists.** `members.favorite_songs` is a TEXT column holding one song
per line. No migration needed.

**What to build.** A read-only view that gathers everyone's lines, groups identical
songs, and shows who is hoping for each. Reached from More. Consider showing which ones
actually got played by joining against the fantasy setlist data in `src/fantasy.js`,
but only after the trip, and only if it does not complicate the first version.

Normalise for grouping, since people will type the same song differently. Case and
punctuation at least. Show the original spelling, group on the normalised form.

### 3. The Yearbook

Needs photos, and there are none until the trip happens. R2 is switched on and working,
so the storage half is done. Build this in late January, not now.

### 4. The interactive resort guide

Overlaps the Trip Info tab, which already holds resort blocks. Work out what it adds
before building it, or fold it into what exists.

### 5. Campfire Nights

**Do not build this.** It is a name on a list in `public/js/views/more.js` and nowhere
else in the codebase. There is no specification. Ask her what it is.

## Traps this codebase has already sprung

These are not hypotheticals. Each one shipped or nearly shipped.

**`Node.append()` turns a null into the text "null".** `el()` filters nulls for you; the
raw DOM call does not. This has bitten twice, and the second time it printed
"nullnullnullnull" on the Trail Map. Any time you write `node.append(...)` with
conditional children, spread a `.filter(Boolean)` array. The palette audit suite now
sweeps all 22 screens for stray `null`, `undefined`, and `NaN`. Keep that check.

**`.visually-hidden` is `position: absolute`.** Without a positioned ancestor it anchors
to the page instead of its parent. Inside a horizontally scrolling strip this dragged the
whole document 470px wide and broke reflow. If you add one, make sure its parent is
positioned.

**A 200 from this Worker does not mean the file exists.** Missing files get the SPA
fallback, which is `index.html` with a 200. Verify a deploy by comparing the served bytes
against your local copy, not by status code.

**The edge cache can serve the previous version for a minute after a deploy.** Append a
cache-busting query string when verifying, or you will diagnose a problem that is not
there. This happened and looked exactly like a failed deploy.

**Playwright's `.focus()` does not match `:focus-visible` in Chromium.** Testing a focus
ring after a programmatic focus tests nothing. Walk there with real Tab presses.

**Disabling a focused button hands focus back to the body.** A keyboard user loses their
place. Use a busy flag and `aria-busy` instead.

**The test runners each apply a hardcoded list of migrations** and `rm -rf
.wrangler/state` first. The lists are deliberate: some suites want sample data and some
want a clean database. When you add a migration, add its name to each list. Do not
replace them with a glob. Someone did, and it flooded suites that depend on being empty.

**Test suites write screenshots relative to the process working directory**, and the
runners `cd` into the repo first. Use `new URL('name.png', import.meta.url).pathname` or
you will litter the app directory, and the images you look at will be stale copies.

**D1 has no interactive transactions.** `env.DB.batch()` is a transaction, but a batch
cannot use an id generated inside itself. Where a child row needs a parent's id, write
the parent, batch the children, and delete the parent if the batch fails. See the poll
handler in `src/admin/content.js`.

**`public/css/app.css` is append-only below its original base.** Every addition since has
been a new numbered section at the end. There are now eleven. Do not edit the base.

**Bump `VERSION` in `public/sw.js` when any precached asset changes**, or installed
phones keep serving the old file from cache. Do not bump it when only `src/` changes,
since that makes every phone re-download the app for nothing. It is at v31.

**Never print the app's gate passcode inside the app.** Her explicit instruction.

## Testing and deploying

```bash
# local
npx wrangler dev --port 8787 --local
# each suite wipes and reseeds; run from the qa directory
bash qa/run-ui.sh        # and the other fourteen
# deploy
npx wrangler deploy
```

Verify every deploy three ways: read the live `sw.js` for the version string,
diff the served files against local byte for byte with a cache-busting query, and import
the changed modules in a real browser past the gate to confirm they parse and export.

All 15 suites must pass before you propose a deploy. They are the reason this app does
not have obvious bugs in it, and several of them exist because a check caught something
that review did not.

## State of the live data, as of 9 December 2026

Six people on the roster, two have claimed their spots. One field trip, "Cenotes and
Coba" on 16 January, signup deadline 12 January. One merit badge awarded. No role tags
set. The real set times are entered but should be checked against the published OBH
lineup. She is deliberately not sending the app to the group until she considers it
finished, so do not push her to.

## Things she still needs to decide, not you

Whether the cenote signup deadline should move so people can mark themselves going after
they arrive. What Campfire Nights is. Whether the resort room block has a code worth
putting in Trip Info, labelled clearly as a room-block code and never confused with the
app passcode.

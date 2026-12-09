# CAMP OBH

A private companion app for the One Big Holiday 2027 crew.
Unofficial and fan-made. No affiliation with My Morning Jacket, the event
organizers, or Hard Rock Hotels.

Live: https://camp-obh.candace-n-doane.workers.dev

## What is running where

| Piece        | Where it lives                                    |
|--------------|---------------------------------------------------|
| App + API    | Cloudflare Worker `camp-obh`                      |
| Static files | Worker assets, served from `public/`              |
| Data         | Cloudflare D1 `camp-obh` (`414c7cf0-…`)           |
| Photos       | Cloudflare R2 `camp-obh-photos` — NOT YET ENABLED |

## First run

Open the link. The app asks you to set two codes: the group passcode you
share with the crew, and a separate admin code for the Camp Office. There are
no accounts, no email addresses and no password resets, so write them down.

The codes are hashed with PBKDF2-SHA256 at 100,000 iterations, which is the
most Cloudflare Workers allows. Nothing can show you a code again, including
the admin screen. You can change either one at Camp Office → Data.

## Turning photos on

Profile photos (and the Yearbook, later) need R2, which is an account-level
switch:

1. Cloudflare dashboard → R2 → Enable.
2. `npx wrangler r2 bucket create camp-obh-photos`
3. Uncomment the three `[[r2_buckets]]` lines in `wrangler.toml`
4. `npx wrangler deploy`

Until then the app hides the upload control and everyone gets a monogram.
There is no broken button anywhere.

## Sample data

The app ships with clearly-tagged sample content: nine sample crew, placeholder
listings, sign-ups, payments, statuses, announcements, polls and group kit.
Every one of them shows a "Sample" tag in the interface.

- Clear it: Camp Office → Data → Clear sample data (type CLEAR to confirm).
- Reload it: `POST /api/admin/load-sample` while unlocked as admin.

Clearing removes the tagged rows in a single transaction and leaves a working
app behind: your own account, the three real stages, the 22 pre-loaded packing
items, and the trip reference text on tipping, Spanish and emergencies.

## The lineup is deliberately empty

Nothing in this app invents who plays when. The four "slot" listings are
placeholders that name a time and a stage and no artist. When the real
schedule is published, use Camp Office → Schedule → Bulk entry and paste it:

```
day | start | end | kind | stage | title | location | description | price | cap | deadline
2027-01-15 | 21:30 | 23:30 | set | Concert Courtyard Main Stage | Headliner
```

Tab-separated also works, so you can paste straight from a spreadsheet. Bad
lines are reported with their line number and the good ones still go in.

## The schedule reads as one timeline

A day is a single list in time order, not one section per type and not one
card per stage. The type and the stage ride on each row as badges, so you can
see what is actually happening at four in the afternoon without reading three
sections to find out.

Sorting goes through `byTime` in `util.js`, which mirrors `slotMinutes` on the
server: anything starting before 05:00 belongs to the night before, so a set
at 00:30 sorts after one at 23:00 instead of to the top of the day. The
personal itinerary uses the same helper; it was sorting time strings, which
had the same bug.

`qa/run-order.sh` covers it: the whole day in one list, types interleaved, the
after-midnight case, an unstaged set sorting by its time, and reflow at 320px
with 200% text.

## Editing a listing

Camp Office → Schedule. Every listing has an Edit button that opens a
pre-filled form inside its own card, so you stay on the day you were looking
at. Add and edit share one `eventForm` helper rather than two copies of the
same eleven fields; `prefix` keeps the element ids unique so several editors
can be open at once with their labels still pointing at the right inputs.
Changing the type to Field Trip reveals the price, cap, deadline and meeting
point, and clearing it away removes the field trip row.

A set with no stage assigned now says so on its card. That was the cause of
the "Stage to be confirmed" report: a bulk paste with a blank stage column
left fifteen sets with no stage and nothing on screen said so.

`qa/run-edit.sh` covers it with 29 checks: pre-filling every field, Cancel
changing nothing, saving a rename, a retime and a stage assignment, the field
trip values round-tripping through the database, and two editors open at once
keeping their ids and labels separate.

## Fantasy Jacket

The setlist guessing game, at `/fantasy`. Members pick eight songs before
each MMJ set and rank them, top pick worth 8 points down to 1, each value
used exactly once. After the set the administrator enters what was played and
the night scores itself.

**The rules, and where each one lives.**

- Eight picks, values 8 to 1, each used once. Enforced by the primary key on
  `fantasy_picks (night_id, member_id, points)` and the unique index on
  `(night_id, member_id, song_id)`, so no code path can produce a sheet with
  two 8s or the same song twice. The handler checks the same things and
  returns a readable message first.
- Picks lock at the night's `lock_at`, whether or not anyone closes the
  night. The clock alone is the gate, so nobody can pick during the set.
- Nobody sees another member's sheet until the night locks.
- A song played on an earlier *closed* night drops out of the pool for the
  nights that follow. Enforced server-side, not just hidden in the picker.
- Nightly winner is the highest total. A tie goes to whoever hit the most
  songs. Still level and the win is shared, which is why places are computed
  from the score and not from the row number.
- Overall standings add up every closed night.

**Picking.** A sheet is eight autocomplete fields, one per point value.
Type a few letters and choose from the suggestions; there is no album
browse, because with 410 songs an accordion is slower than typing three
letters. Focusing an empty field offers their eight most played songs, so
the list is never blank to start with. A song already on the sheet is not
suggested again, and neither is anything played on an earlier night. Each
suggestion shows how many times they have played it, or says the song has
never been played live. The fields are real comboboxes: arrow keys move
through the list, Enter picks, Escape closes without committing a
half-typed title, and the arrows beside each slot swap songs between point
values.

**The song pool** is 410 songs, in `migrations/0006_fantasy_songs.sql`:
every song the band have played live or released, merged from the release
export, setlist.fm play counts, setlist.fm's complete covers list, and the
members' solo discographies. Six entries from that merge are left out
because they are not songs anybody could guess (a guitar solo, two untitled
fragments, an intro, an alternate ending, and a medley whose two halves are
both in the pool already).

Two fields describe each song and they are deliberately different.
`category` is what the song IS: an MMJ original, a cover, a solo or side
project song, or origin unconfirmed. `browse_group` is where somebody would
LOOK for it, which is why a cover the band released on one of their own
records is filed under that record rather than in the 157-song Covers list.
The home album is the EARLIEST studio release: the export runs newest first,
so taking the first album filed I'm Amazed under Peacelands, a 2026
re-recording, instead of Evil Urges, and Bermuda Highway under a 2004
compilation instead of At Dawn.

`plays` is lifetime performances. Within each album the picker sorts by it,
so the songs they actually play sit at the top and the deep cuts are below
rather than scattered alphabetically. Songs they have never played say so.

A song played live that sits on no release and does not appear on
setlist.fm's covers list is recorded as an unreleased band original. The
absence is the evidence: if it were somebody else's song, the covers page
would say so. That leaves exactly two songs under "Origin unconfirmed",
I Can't Wait and It's Now or Never, each played once.

The pool is reference data, not sample data, so `clear-sample` never touches
it. Candace can add a song or retire one from the admin screen, and retiring
is preferred to deleting because a song may already sit in a saved sheet.

**Running the night.** Camp Office, Fantasy tab. Each night has its name,
date, lock time and prize. After the set, paste the setlist in (numbers,
brackets and encore markers are stripped, and any line that does not match is
named so it can be added), or search song by song. Saving replaces the whole
list, so a mistake is fixed by sending the corrected one. Then close the
night, which refuses to run until there is a setlist to score against. A
night can be reopened if something was entered wrongly.

**Tests.** `qa/run-fantasy.sh` runs 54 rule checks against a clean database:
every validation path, the scoring, the tie-break, the lock-out, the clock
lock, and the admin guards. `qa/run-ui.sh` drives the real screens in a
browser for 44 more: filling a sheet, reordering with the arrows, contrast,
keyboard focus on every control, and reflow at 320px with 200% text.

## Next year

Everything that changes between trips is in one editable record at
Camp Office → Trip: dates, venue, timezone, airport, Venmo handle, consulate
details, the countdown target and the footer disclaimer. Editing that is the
whole migration.

## Local development

```
npm install
npx wrangler d1 execute camp-obh --local --file=migrations/0001_stage1.sql
npx wrangler d1 execute camp-obh --local --file=migrations/0002_seed_sample.sql
npx wrangler d1 execute camp-obh --local --file=migrations/0003_seed_reference.sql
npx wrangler d1 execute camp-obh --local --file=migrations/0004_trip.sql
npx wrangler dev --local
```

Deploying needs a Cloudflare API token with Workers edit scope in
`CLOUDFLARE_API_TOKEN`. Note that the token used to deploy this did not carry
D1 permissions, so `wrangler d1 execute --remote` failed; the live schema was
applied through the Cloudflare MCP connection instead. If you mint a token for
this, include D1:Edit and it will all work from one place.

## Files

```
src/index.js     member API, routing, auth
src/admin.js     administrator API
src/queries.js   shared database queries
src/lib.js       hashing, signed cookies, CSV, date handling
src/seed.js      generated sample content (see migrations/)
public/          app shell: one HTML file, CSS, ES modules, fonts, icons
public/js/art.js all original artwork as inline SVG
migrations/      schema and seed, the source of truth for src/seed.js
```

## Getting it onto phones

There is no app store. CAMP OBH is a progressive web app: people open the link,
add it to their home screen, and it runs full screen with its own icon and
works offline. It updates itself on redeploy, so nobody reinstalls.

- **Android / Chrome** qualifies automatically and Chrome offers to install.
  The Add to Your Phone screen also has a real button, wired to the
  `beforeinstallprompt` event captured in `app.js`.
- **iPhone / Safari** never offers and never prompts. The only route is
  Share then Add to Home Screen, which nobody finds unaided, so that screen
  spells it out with the Share glyph drawn inline. The four `apple-*` and
  `mobile-web-app-capable` meta tags in `index.html` are what make it open
  full screen rather than in a Safari window.
- **Chrome or Firefox on iPhone** cannot install at all. That case is detected
  and tells the person to open the link in Safari.

Members reach it at **More → Add to your phone**, and a dismissible nudge
appears on the home screen for anyone still in a browser tab. Dismissal is
remembered per device in localStorage.

To invite people: **Camp Office → Data → Invite the crew** builds the message
with the link, the passcode and the iPhone instructions, ready to paste.
The passcode is stored only as a hash, so the app cannot read it back; you
type it into that box and it is not saved anywhere.

That message carries the passcode, so it is only as private as wherever it is
pasted. Change the passcode on the same screen if it gets somewhere it should
not.

A watchdog in `index.html` catches a half-finished load, which is likely on
resort wifi, and shows a reload prompt instead of leaving a spinner forever.

## The logo

`public/icons/` holds the badge Candace supplied and everything derived from it:

| File | What it is |
|------|-----------|
| `badge.webp` | the full badge, 512px, 23 KB. Used on the sign-in screen, About, and the admin unlock |
| `mark.webp` | a circular crop of the tent-and-sunburst scene, used in the top bar |
| `icon-*.png` | app and favicon sizes, all cut from the mark |

The full badge is not legible below about 48px, which is why the icons use the
mark instead. Everything is quantised to 32 flat colours and saved as lossless
WebP: that suits a screen-print design and took the hero from 564 KB to 23 KB.

To swap the logo again, replace `badge.webp` and regenerate the sizes. The only
code that references it is `logoBadge` and `logoMark` in `public/js/art.js`.

Bump `VERSION` in `public/sw.js` when you change any of this, or installed
copies keep serving the old one from cache.

## Accessibility

Built to WCAG 2.1 AA and verified, not assumed. See the contrast contract at
the top of `public/css/app.css`: the palette is split into text-safe and
decoration-only roles, because four of the eight brand colours cannot legally
carry a sentence on Canvas. There is no token that puts Marigold or Mustard
type on the background.

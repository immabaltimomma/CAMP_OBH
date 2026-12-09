/* The now strip: what is on, what is next, and nothing at all when the day
   is empty. Builds its own listings against the venue clock the server
   reports, so it does not depend on the trip dates in the seed. */
import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on('pageerror', (e) => { fail++; console.log('FAIL pageerror ' + e.message); });

await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.fill('#gate-pass', 'campobh2027');
await page.click('button[type=submit]');
await page.waitForTimeout(1200);
await page.click('button:has-text("Candace")');
await page.waitForTimeout(1600);

ok(await page.locator('#now-strip').isHidden(), 'nothing on, so the strip takes no space at all');

await page.evaluate(() => fetch('/api/admin-unlock', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ code: 'officeonly' }),
}));
await page.evaluate(() => fetch('/api/admin/stages', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ name: 'Beach Stage' }),
}));

/* Build the two listings from the venue clock the server just reported, so
   this works whatever day the suite runs on. */
const { day, at } = await page.evaluate(() => fetch('/api/state').then((r) => r.json())
  .then((d) => ({ day: d.today, at: d.now_next.at })));
const hhmm = (slot) => {
  const mins = ((slot % 1440) + 1440) % 1440;
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
};
const post = (body) => page.evaluate((b) => fetch('/api/admin/events', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b),
}).then((r) => r.json()), body);

const live = await post({ title: 'Soundcheck', kind: 'set', day,
  start_time: hhmm(at - 10), end_time: hhmm(at + 50) });
await post({ title: 'Headliner', kind: 'set', day,
  start_time: hhmm(at + 95), end_time: hhmm(at + 215) });
ok(live.ok, 'a listing covering right now was created');

await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);

/* Home carries the fuller live card instead of the strip, so the same fact
   is never stated twice on one screen. */
const card = page.locator('.live-card');
ok(await card.isVisible(), 'home shows the live camp status card');
ok(await page.locator('#now-strip').isHidden(), 'and the strip stands down there');
const text = (await card.innerText()).replace(/\n+/g, ' ');
ok(/On now/i.test(text), `the card leads with the live flag: "${text}"`);
ok(/soundcheck/i.test(text), `it names what is on: "${text}"`);
ok(/headliner/i.test(text), 'and names what follows it');

/* Everywhere else the strip does the job, and it belongs to the shell. */
await page.goto(`${B}/crew`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
const strip = page.locator('#now-strip');
ok(await strip.isVisible(), 'the strip is there on another screen');
const box = await strip.locator('a').boundingBox();
ok(box && box.height >= 44, `the whole band is the tap target (${Math.round(box?.height || 0)}px tall)`);
ok(await page.locator('#now-strip a[href="/schedule"]').count() === 1,
   'tapping it goes to the schedule');

/* With nothing on, it should fall back to the next thing and count down. */
await page.evaluate((id) => fetch(`/api/admin/events/${id}`, { method: 'DELETE' }), live.id);
await page.goto(`${B}/crew`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
const next = (await page.locator('#now-strip').innerText()).replace(/\n+/g, ' ');
ok(/Up next/i.test(next), `with nothing on it switches to the next thing: "${next}"`);
ok(/headliner/i.test(next), 'and names it');
ok(/in \d+ (min|hr)/.test(next), 'and counts down to it rather than printing a bare clock time');

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);

/* The after-the-trip screen. Nobody sees it until 19 January 2027, which is
   exactly why it drifted: it listed Merit Badges as unbuilt for a day after
   they shipped, and a Song Hunt leaderboard that was never built at all.
   This moves the trip into the past so the screen can actually be read. */
import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); c ? pass++ : fail++; };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#gate-pass'); await page.fill('#gate-pass', 'campobh2027');
await page.click('button[type=submit]');
await page.waitForSelector('button:has-text("Candace")'); await page.click('button:has-text("Candace")');
await page.waitForSelector('.nav');

/* photo storage is on locally, so the Camp Office notice should be absent */
await page.goto(`${B}/admin?tab=overview`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
const code = page.locator('#admin-code');
if (await code.count()) {
  await code.fill('officeonly');
  await page.getByRole('button', { name: /unlock|enter/i }).first().click();
  await page.waitForTimeout(1800);
}
const office = await page.locator('body').innerText();
ok(!/photo storage is off/i.test(office),
   'with R2 working, the Camp Office says nothing about photo storage');

/* move the trip into the past */
await page.evaluate(async () => {
  await fetch('/api/admin/trip', { method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ start_date: '2026-11-10', end_date: '2026-11-15' }) });
});
await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
const home = await page.locator('body').innerText();

ok(/still to come/i.test(home), 'the after-the-trip screen is showing');
ok(!/song hunt/i.test(home), 'it no longer mentions a Song Hunt leaderboard, which never existed');
ok(!/merit badge results/i.test(home), 'and no longer calls Merit Badges unbuilt, since they shipped');
ok(/yearbook/i.test(home) && /songbook/i.test(home),
   'the two things that genuinely are unbuilt are still named');
ok(!/\b(null|undefined|NaN)\b/.test(home), 'no stray value printed on the screen');
ok(/your run/i.test(home), 'the run summary is still there');
await page.locator('.card--sunk').last().screenshot({
  path: new URL('AFTER-card.png', import.meta.url).pathname });

/* put it back, so the fixture is not left lying about the trip dates */
await page.evaluate(async () => {
  await fetch('/api/admin/trip', { method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ start_date: '2027-01-13', end_date: '2027-01-18' }) });
});
await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1400);
ok(!/still to come/i.test(await page.locator('body').innerText()),
   'and the card is hidden again before the trip');

ok(errs.length === 0, `no console or page errors${errs.length ? ': ' + errs.slice(0, 3) : ''}`);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

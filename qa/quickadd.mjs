/* The Going button on the Trail Map. The point of it is that marking
   something takes one tap from the day list instead of three, so most of
   this checks that the tap works from there and that the screen does not
   jump out from under you while you use it. */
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

await page.evaluate(async () => {
  await fetch('/api/admin-unlock', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: 'officeonly' }) });
  const mk = (b) => fetch('/api/admin/events', { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  // a full day, so the button can be used on a row well down the page
  for (let i = 0; i < 9; i++) {
    await mk({ title: `Band ${i + 1}`, kind: 'set', day: '2027-01-16',
      start_time: `${String(10 + i).padStart(2, '0')}:00`, end_time: `${String(11 + i).padStart(2, '0')}:00`,
      location_text: 'Beach Stage' });
  }
  await mk({ title: 'Cenotes and Coba', kind: 'field_trip', day: '2027-01-16',
    start_time: '07:45', end_time: '15:00', location_text: 'Off site',
    price_cents: 0, capacity: null, signup_deadline: '2027-01-12',
    meeting_point: 'Hard Rock Convention Center Lobby' });
  await mk({ title: 'Full Trip', kind: 'field_trip', day: '2027-01-16',
    start_time: '08:00', end_time: '12:00', location_text: 'Off site',
    price_cents: 0, capacity: 0, signup_deadline: '2027-06-01' });
});

await page.goto(`${B}/schedule?day=2027-01-16`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);

/* ------------------------------------------------------------ the shape */
const rows = page.locator('.listing-row');
ok(await rows.count() === 11, `the day lists everything (${await rows.count()} rows)`);
ok(await page.locator('.listing-row__add').count() === 11, 'every row carries its own button');
ok(await page.locator('.listing-row a button, .listing-row button a').count() === 0,
   'no button nested inside a link, which is the reason the card stopped being one');
ok(await page.locator('.listing-row__link').first().getAttribute('href') !== null,
   'the title is still a link to the listing');

const band3 = page.locator('.listing-row').filter({ hasText: 'Band 3' });
const btn3 = band3.locator('.listing-row__add');
ok(await btn3.getAttribute('aria-pressed') === 'false', 'it starts unpressed');
ok(/going to band 3/i.test(await btn3.getAttribute('aria-label')),
   `and names what it adds (${await btn3.getAttribute('aria-label')})`);

/* ------------------------------------------------ one tap, from the list */
await btn3.click();
await page.waitForTimeout(900);
ok(await btn3.getAttribute('aria-pressed') === 'true', 'one tap marks it going');
ok(/1 going/i.test(await band3.innerText()), 'and the row says one person is going');
ok(await page.evaluate(async () => {
     const d = await (await fetch('/api/schedule')).json();
     return (d.events.find((e) => e.title === 'Band 3') || {}).my_status === 'going';
   }), 'the server agrees');

ok(await page.evaluate(() => location.pathname + location.search) === '/schedule?day=2027-01-16',
   'and it did not navigate away to the listing page');

/* -------------------------------------------- the screen stays put */
/* Scroll it into view first and let that settle, so what is measured is
   the app's behaviour rather than Playwright scrolling to reach the
   button itself. */
const band8 = page.locator('.listing-row').filter({ hasText: 'Band 8' });
await band8.locator('.listing-row__add').scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
const before = await page.evaluate(() => Math.round(window.scrollY));
ok(before > 300, `starting well down the page (scrollY ${before})`);
await band8.locator('.listing-row__add').click();
await page.waitForTimeout(900);
const after = await page.evaluate(() => Math.round(window.scrollY));
ok(Math.abs(after - before) < 40,
   `tapping a row far down does not throw you back to the top (${before} to ${after})`);
ok(await band8.locator('.listing-row__add').getAttribute('aria-pressed') === 'true',
   'and that row is marked');

/* ------------------------------------------------------------- undoing */
await btn3.click();
await page.waitForTimeout(900);
ok(await btn3.getAttribute('aria-pressed') === 'false', 'tapping again takes it off');
ok(!/1 going/i.test(await band3.innerText()), 'and the count goes back');

/* ------------------------------------------------------- field trips */
const cenote = page.locator('.listing-row').filter({ hasText: 'Cenotes and Coba' });
const cbtn = cenote.locator('.listing-row__add');
ok((await cbtn.innerText()).trim().toLowerCase().includes('sign up'),
   'a field trip says Sign up rather than Going');
await cbtn.click();
await page.waitForTimeout(900);
ok(await cbtn.getAttribute('aria-pressed') === 'true', 'and signs you up in one tap');
ok(/1 signed up/i.test(await cenote.innerText()), 'the row counts it');

const fullTrip = page.locator('.listing-row').filter({ hasText: 'Full Trip' });
const fbtn = fullTrip.locator('.listing-row__add');
ok(await fbtn.isDisabled(), 'a trip with no spots left cannot be joined from the row');
ok(/is full/i.test(await fbtn.getAttribute('aria-label') || ''),
   `and says why (${await fbtn.getAttribute('aria-label')})`);

/* ------------------------------------------------------ keyboard path */
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);
await page.locator('body').click({ position: { x: 2, y: 2 } });
let reached = false;
for (let i = 0; i < 120 && !reached; i++) {
  await page.keyboard.press('Tab');
  reached = await page.evaluate(() =>
    !!document.activeElement && document.activeElement.classList.contains('listing-row__add'));
}
ok(reached, 'the button is reachable on Tab');
const ring = await page.evaluate(() => {
  const cs = getComputedStyle(document.activeElement);
  return { w: parseFloat(cs.outlineWidth) || 0, style: cs.outlineStyle };
});
ok(ring.w >= 2 && ring.style !== 'none', `and shows a focus ring (${ring.w}px ${ring.style})`);
const pressedBefore = await page.evaluate(() => document.activeElement.getAttribute('aria-pressed'));
await page.keyboard.press('Enter');
await page.waitForTimeout(900);
const afterKey = await page.evaluate(() => ({
  pressed: document.activeElement.getAttribute('aria-pressed'),
  stillOnTheButton: document.activeElement.classList.contains('listing-row__add'),
}));
ok(afterKey.stillOnTheButton,
   'focus stays on the button through the request, so a keyboard user keeps their place');
ok(pressedBefore !== afterKey.pressed,
   `Enter toggles it (${pressedBefore} to ${afterKey.pressed})`);

/* ------------------------------------------------------------- it fits */
for (const w of [390, 320]) {
  await page.setViewportSize({ width: w, height: 844 });
  await page.waitForTimeout(500);
  ok((await page.evaluate(() => Math.max(0,
     document.documentElement.scrollWidth - window.innerWidth))) === 0,
     `the day list fits a ${w}px screen`);
}
await page.addStyleTag({ content: 'html{font-size:200%!important}' });
await page.waitForTimeout(600);
ok((await page.evaluate(() => Math.max(0,
   document.documentElement.scrollWidth - window.innerWidth))) === 0,
   'and at 320px with 200% text');
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${B}/schedule?day=2027-01-16`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1400);
await page.locator('.listing-row').first().screenshot({ path: new URL('ROW-plain.png', import.meta.url).pathname });
await page.locator('.listing-row').filter({ hasText: 'Cenotes and Coba' }).screenshot({ path: new URL('ROW-signed.png', import.meta.url).pathname });
await page.screenshot({ path: new URL('ROW-day.png', import.meta.url).pathname, fullPage: true });

ok(errs.length === 0, `no console or page errors${errs.length ? ': ' + errs.slice(0, 3) : ''}`);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

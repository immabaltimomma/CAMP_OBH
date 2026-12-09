/* Member photos. The binding is live now, so this checks the thing that was
   wrong before it was: /img/ used to answer before any session check ran. */
import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); c ? pass++ : fail++; };
const browser = await chromium.launch();
const errs = [];

/* ---------------------------------------------------- nobody signed in */
const anon = await browser.newContext();
let r = await anon.request.get(`${B}/img/members/m-candace/1`);
ok(r.status() === 401, `a stranger gets 401, not a photo (${r.status()})`);

/* ------------------------------------------- passcode but no name yet */
const gated = await browser.newContext();
await gated.request.post(`${B}/api/gate`, { data: { passcode: 'campobh2027' } });
r = await gated.request.get(`${B}/img/members/m-candace/1`);
ok(r.status() === 401, `the passcode alone is not enough either (${r.status()})`);

/* ------------------------------------------------------- a real camper */
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#gate-pass'); await page.fill('#gate-pass', 'campobh2027');
await page.click('button[type=submit]');
await page.waitForSelector('button:has-text("Candace")'); await page.click('button:has-text("Candace")');
await page.waitForSelector('.nav');

const st = await page.evaluate(async () => (await (await fetch('/api/state')).json()));
ok(st.photo_uploads === true, 'the app now reports that photo storage exists');

await page.goto(`${B}/profile`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
ok(await page.locator('#photo-file').count() === 1, 'the upload control appears on your camper card');
/* A file input sizes itself to its own button and will not shrink, which is
   how it pushed the page 84px wide at 320. */
for (const w of [390, 320]) {
  await page.setViewportSize({ width: w, height: 844 });
  await page.waitForTimeout(400);
  ok((await page.evaluate(() => Math.max(0,
     document.documentElement.scrollWidth - window.innerWidth))) === 0,
     `the camper card fits a ${w}px screen with the photo picker on it`);
}
await page.setViewportSize({ width: 320, height: 844 });
await page.addStyleTag({ content: 'html{font-size:200%!important}' });
await page.waitForTimeout(600);
ok((await page.evaluate(() => Math.max(0,
   document.documentElement.scrollWidth - window.innerWidth))) === 0,
   'and at 320px with 200% text');
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${B}/profile`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1000);
ok(await page.locator('#photo-file').evaluate((n) => {
     const r = n.getBoundingClientRect();
     return r.height >= 44;
   }), 'the picker is a big enough target to tap');
ok(!/not switched on/i.test(await page.locator('body').innerText()),
   'and the "not switched on" message is gone');

/* a real 1x1 PNG, uploaded the way the form does it */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64');
await page.setInputFiles('#photo-file', { name: 'me.png', mimeType: 'image/png', buffer: PNG });
const up = page.getByRole('button', { name: /upload|save photo|use this/i }).first();
if (await up.count()) { await up.click(); await page.waitForTimeout(2000); }
const key = await page.evaluate(async () => (await (await fetch('/api/state')).json()).me.photo_key);
ok(!!key, `the upload landed in R2 (${key || 'no key'})`);

if (key) {
  const url = `${B}/img/${key}`;
  const mine = await page.request.get(url);
  ok(mine.status() === 200, `the camper who uploaded it can fetch it (${mine.status()})`);
  ok((mine.headers()['content-type'] || '').startsWith('image/'),
     `and it comes back as an image (${mine.headers()['content-type']})`);
  ok(/private/.test(mine.headers()['cache-control'] || ''),
     `cached privately, not publicly (${mine.headers()['cache-control']})`);

  const stranger = await browser.newContext();
  const theirs = await stranger.request.get(url);
  ok(theirs.status() === 401, `a stranger with the exact URL still gets 401 (${theirs.status()})`);

  await page.goto(`${B}/crew`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  ok(await page.locator(`img[src*="/img/"]`).count() > 0, 'the photo renders on the crew roster');
  const broken = await page.evaluate(() =>
    [...document.querySelectorAll('img[src*="/img/"]')].filter((i) => !i.complete || i.naturalWidth === 0).length);
  ok(broken === 0, `no broken avatar on the roster (${broken} broken)`);
}

ok(errs.length === 0, `no console or page errors${errs.length ? ': ' + errs.slice(0,3) : ''}`);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

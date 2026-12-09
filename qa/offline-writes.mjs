/* Offline writes: tick things with the network cut, then restore it and
   prove the server actually received them. */
import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); };

const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
page.on('pageerror', (e) => { fail++; console.log('FAIL pageerror ' + e.message); });

await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.fill('#gate-pass', 'campobh2027');
await page.click('button[type=submit]');
await page.waitForTimeout(1200);
await page.click('button:has-text("Candace")');
await page.waitForTimeout(1500);

// Make the fixture rather than depend on whichever seed the runner applied.
await page.evaluate(() => fetch('/api/packing/group', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ label: 'Reef-safe sunscreen' }),
}));
await page.goto(`${B}/trip`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
await page.click('[role=tab][data-key=packing]');
await page.waitForTimeout(1800);
const boxes = page.locator('#trip-panel input[type=checkbox]');
const n = await boxes.count();
ok(n > 0, `packing list rendered (${n} checkboxes)`);

const before = await page.evaluate(() => fetch('/api/packing').then((r) => r.json()));
const firstId = before.group?.[0]?.id;
ok(!!firstId, 'a group packing row exists to tick');

await ctx.setOffline(true);
await page.waitForTimeout(400);

const box = boxes.first();
const wasChecked = await box.isChecked();
await box.setChecked(!wasChecked);
await page.waitForTimeout(1200);

ok(await box.isChecked() === !wasChecked, 'the tick stays put with no network');
const banner = (await page.locator('#offline').innerText()).toLowerCase();
ok(/saved on this phone|waiting to save/.test(banner), `banner explains the hold: "${banner.slice(0, 60)}"`);

const queued = await page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('camp-obh', 1);
  r.onsuccess = () => {
    const g = r.result.transaction('pending-writes').objectStore('pending-writes').getAll();
    g.onsuccess = () => res(g.result.map((e) => `${e.method} ${e.path}`));
  };
  r.onerror = () => res([]);
}));
ok(queued.length === 1, `exactly one write is held, not more: ${JSON.stringify(queued)}`);

await ctx.setOffline(false);
await page.evaluate(() => window.dispatchEvent(new Event('online')));
await page.waitForTimeout(2500);

const after = await page.evaluate(() => fetch('/api/packing').then((r) => r.json()));
const row = after.group?.find((g) => g.id === firstId);
ok(!!row && !!row.checked === !wasChecked, 'the server now has the value that was ticked offline');

const left = await page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('camp-obh', 1);
  r.onsuccess = () => {
    const g = r.result.transaction('pending-writes').objectStore('pending-writes').getAll();
    g.onsuccess = () => res(g.result.length);
  };
  r.onerror = () => res(-1);
}));
ok(left === 0, `the queue is empty again (${left} left)`);

// A write that must not be held: Fantasy picks have a deadline.
await ctx.setOffline(true);
const threw = await page.evaluate(async () => {
  try { await fetch('/api/fantasy/picks', { method: 'PUT' }); return 'no'; }
  catch { return 'yes'; }
});
ok(threw === 'yes', 'a deadline write is not quietly queued');
await ctx.setOffline(false);

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);

import { chromium } from 'playwright';
const B = process.env.TARGET;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
await page.goto(B, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2500);
if (await page.$('#gate-pass')) {
  await page.fill('#gate-pass', 'marigold2027'); await page.click('button[type=submit]');
  await page.waitForTimeout(3000); await page.click('button:has-text("Candace")'); await page.waitForTimeout(4000);
}
for (const p of ['/', '/schedule', '/schedule/mine', '/trip?tab=packing', '/trip?tab=info', '/trip?tab=fieldtrips', '/crew']) {
  await page.goto(B + p, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(2500);
}
const keys = await page.evaluate(async () => {
  const c = await caches.open('camp-obh-v1-data');
  return (await c.keys()).map((r) => new URL(r.url).pathname + new URL(r.url).search);
});
console.log('cached API responses:');
for (const k of keys.sort()) console.log('  ', k);
console.log('\nnavigator.onLine while offline:');
await ctx.setOffline(true);
await page.waitForTimeout(500);
console.log('  ', await page.evaluate(() => navigator.onLine));
const hdr = await page.evaluate(async () => {
  try { const r = await fetch('/api/home'); return r.headers.get('x-camp-offline'); }
  catch (e) { return 'threw: ' + e.message; }
});
console.log('  x-camp-offline header on a cache-served response:', hdr);
await ctx.setOffline(false);
await browser.close();

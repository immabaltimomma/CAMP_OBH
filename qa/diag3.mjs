import { chromium } from 'playwright';
const B = process.env.TARGET;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message, '\n', e.stack));
page.on('console', (m) => { if (m.type()==='error') console.log('[console]', m.text()); });
await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
if (await page.$('#gate-pass')) {
  await page.fill('#gate-pass', 'marigold2027');
  await page.click('button[type=submit]'); await page.waitForTimeout(3000);
  await page.click('button:has-text("Candace")'); await page.waitForTimeout(4000);
}
const payload = await page.evaluate(async () => {
  const r = await fetch('/api/home', { credentials: 'same-origin' });
  const d = await r.json();
  return Object.fromEntries(Object.entries(d).map(([k, v]) =>
    [k, Array.isArray(v) ? `array(${v.length})` : (v && typeof v === 'object' ? 'object' : v)]));
});
console.log('\n/api/home keys as the browser sees them:');
console.log(JSON.stringify(payload, null, 1));
console.log('\nbody text:', (await page.textContent('#main')).slice(0, 200));
await browser.close();

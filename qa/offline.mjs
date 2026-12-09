import { chromium } from 'playwright';
const B = process.env.TARGET;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();

await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
if (await page.$('#gate-pass')) {
  await page.fill('#gate-pass', 'marigold2027');
  await page.click('button[type=submit]'); await page.waitForTimeout(3000);
  await page.click('button:has-text("Candace")'); await page.waitForTimeout(4000);
}
// visit the screens that should survive a signal drop, so they get cached
// Only the home screen is visited. Everything else must be there because
// the app warmed the cache in the background, which is the real test.
await page.goto(B + '/', { waitUntil: 'domcontentloaded' }).catch(() => {});
await page.waitForTimeout(12000);
const sw = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return { registered: false };
  const names = await caches.keys();
  const counts = {};
  for (const n of names) counts[n] = (await (await caches.open(n)).keys()).length;
  return { registered: true, active: !!reg.active, caches: counts };
});
console.log('service worker:', JSON.stringify(sw));

console.log('\n--- going offline ---');
await ctx.setOffline(true);

for (const [name, p] of [['home','/'], ['schedule','/schedule'], ['my picks','/schedule/mine'],
                         ['packing','/trip?tab=packing'], ['trip info','/trip?tab=info'],
                         ['field trips','/trip?tab=fieldtrips']]) {
  try {
    await page.goto(B + p, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(2600);
    const text = (await page.textContent('#main')) || '';
    const broke = await page.$$eval('#main > .card > h2', ns => ns.some(n => /That did not load|No signal/i.test(n.textContent))).catch(() => false);
    const banner = await page.$eval('#offline', (e) => !e.hidden).catch(() => false);
    console.log(`  ${name.padEnd(12)} ${broke ? 'FAILED to render' : 'renders'}  | offline banner: ${banner} | ${text.replace(/\s+/g,' ').trim().slice(0, 56)}`);
  } catch (e) {
    console.log(`  ${name.padEnd(12)} ERROR ${e.message.split('\n')[0]}`);
  }
}

console.log('\n--- a write while offline should refuse honestly, not pretend ---');
await page.goto(B + '/crew?tab=board', { waitUntil: 'domcontentloaded' }).catch(() => {});
await page.waitForTimeout(2200);
console.log('  board screen shows:', (await page.textContent('#main')).replace(/\s+/g,' ').trim().slice(0, 150));
// and a cached screen where a write IS reachable
await page.goto(B + '/trip?tab=packing', { waitUntil: 'domcontentloaded' }).catch(()=>{});
await page.waitForTimeout(3000);
try {
  await page.click('input[type=checkbox][id^="p-"]', { timeout: 8000 });
  await page.waitForTimeout(2500);
  const err = await page.$eval('.form-error:not([hidden])', (e) => e.textContent).catch(() => null);
  console.log('  ticking a packing box offline says:', err || '(no message)');
} catch (e) { console.log('  packing click failed:', e.message.split('\n')[0]); }

await ctx.setOffline(false);
await browser.close();

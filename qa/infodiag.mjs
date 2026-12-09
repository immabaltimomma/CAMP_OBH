import { chromium } from 'playwright';
const B = process.env.TARGET;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(B, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2500);
if (await page.$('#gate-pass')) {
  await page.fill('#gate-pass', 'marigold2027'); await page.click('button[type=submit]');
  await page.waitForTimeout(3000); await page.click('button:has-text("Candace")'); await page.waitForTimeout(4000);
}
await page.goto(B + '/', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(9000);
await ctx.setOffline(true);
await page.goto(B + '/trip?tab=info', { waitUntil: 'domcontentloaded' }).catch(()=>{});
await page.waitForTimeout(4000);
console.log('\nfull #main text offline:');
console.log((await page.textContent('#main')).replace(/\s+/g,' ').slice(0, 700));
console.log('\nrequests the info panel makes:');
const reqs = [];
page.on('request', r => { if (r.url().includes('/api/')) reqs.push(r.url()); });
await page.click('[role=tab]:has-text("Info")').catch(()=>{});
await page.waitForTimeout(3000);
console.log(' ', reqs.map(u => new URL(u).pathname).join(', ') || '(none)');
await ctx.setOffline(false); await browser.close();

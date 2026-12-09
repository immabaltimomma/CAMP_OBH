import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(B, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
if (await page.$('#gate-pass')) {
  await page.fill('#gate-pass', 'marigold2027');
  await page.click('button[type=submit]'); await page.waitForTimeout(1200);
  await page.click('button:has-text("Candace")'); await page.waitForSelector('.nav', { timeout: 10000 });
}
await page.goto(`${B}/event/14`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
const badge = await page.$('.badge--sample');
if (!badge) { console.log('no sample badge on this page'); await browser.close(); process.exit(0); }
await badge.screenshot({ path: '/home/claude/qa/badge-sample.png' });
const box = await badge.boundingBox();
console.log('badge box:', JSON.stringify(box));
console.log('computed background-image:', (await badge.evaluate(e => getComputedStyle(e).backgroundImage)).slice(0, 90));
console.log('computed color:', await badge.evaluate(e => getComputedStyle(e).color));
await browser.close();

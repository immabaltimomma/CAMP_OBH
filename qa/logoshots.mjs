import { chromium } from 'playwright';
const B = process.env.TARGET || 'http://127.0.0.1:8787';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
page.on('requestfailed', r => { const f = r.failure(); if (f && !/ERR_ABORTED/.test(f.errorText)) errs.push(`404/fail: ${new URL(r.url()).pathname}`); });
page.on('response', r => { if (r.status() >= 400) errs.push(`${r.status()} ${new URL(r.url()).pathname}`); });

await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await page.screenshot({ path: '/home/claude/qa/L1-gate.png' });

if (await page.$('#set-group')) {
  await page.fill('#set-group', 'marigold2027'); await page.fill('#set-admin', 'campoffice77');
  await page.click('button[type=submit]');
} else {
  await page.fill('#gate-pass', 'marigold2027'); await page.click('button[type=submit]');
  await page.waitForTimeout(2500); await page.click('button:has-text("Candace")');
}
await page.waitForSelector('.nav', { timeout: 30000 });
await page.waitForTimeout(3000);
await page.screenshot({ path: '/home/claude/qa/L2-home-topbar.png' });

// crop just the topbar so I can judge the small mark
const bar = await page.$('#topbar');
if (bar) await bar.screenshot({ path: '/home/claude/qa/L3-topbar.png' });

await page.goto(B + '/about', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await page.screenshot({ path: '/home/claude/qa/L4-about.png', fullPage: true });

await page.goto(B + '/more', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await page.screenshot({ path: '/home/claude/qa/L5-more.png', fullPage: true });

console.log(errs.length ? 'PROBLEMS:\n  ' + [...new Set(errs)].join('\n  ') : 'no errors, no failed requests');
await browser.close();

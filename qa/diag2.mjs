import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
page.on('console', (m) => console.log(`  [${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => console.log(`  [pageerror] ${e.message}`));
page.on('response', (r) => { if (r.url().includes('/api/')) console.log(`  [net] ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });

await page.goto(B, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);

console.log('\n1. submit the group passcode');
await page.fill('#gate-pass', 'marigold2027');
await page.click('button[type=submit]');
await page.waitForTimeout(2500);

console.log('\n   cookies now:', (await ctx.cookies()).map(c => `${c.name}(secure=${c.secure})`).join(', ') || 'NONE');
console.log('   h1 on screen:', await page.$$eval('h1', n => n.map(x => x.textContent)));
console.log('   error text:', await page.$$eval('.form-error', n => n.map(x => x.textContent)).catch(()=>[]));
await page.screenshot({ path: '/home/claude/qa/diag-after-gate.png', fullPage: true });
await browser.close();

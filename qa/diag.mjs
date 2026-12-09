import { chromium } from 'playwright';
const B = process.env.TARGET || 'http://127.0.0.1:8787';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
const log = [];
page.on('console', (m) => log.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => log.push(`[pageerror] ${e.message}`));
page.on('response', (r) => { if (r.url().includes('/api/')) log.push(`[net] ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });

await page.goto(B, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
console.log('--- network + console ---');
console.log(log.join('\n'));
console.log('\n--- what is on screen ---');
console.log('h1:', await page.$$eval('h1', n => n.map(x => x.textContent)));
console.log('inputs:', await page.$$eval('input', n => n.map(x => x.id || x.type)));
console.log('buttons:', await page.$$eval('button', n => n.map(x => x.textContent.trim().slice(0,30))));
console.log('\nbootstrap says:', await page.evaluate(async () => {
  const r = await fetch('/api/bootstrap'); const d = await r.json();
  return { needs_setup: d.needs_setup, gate: d.gate, me: d.me ? d.me.display_name : null };
}));
await browser.close();

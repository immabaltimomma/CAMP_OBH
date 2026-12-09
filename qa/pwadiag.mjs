import { chromium } from 'playwright';
const B = 'https://camp-obh.candace-n-doane.workers.dev';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
page.on('pageerror', e => console.log('[pageerror]', e.message));
page.on('console', m => { if (m.type()==='error') console.log('[console]', m.text()); });
const resp = await page.goto(B, { waitUntil: 'domcontentloaded' });
console.log('navigation status:', resp && resp.status(), '| url:', page.url());
await page.waitForTimeout(8000);
const r = await page.evaluate(() => ({
  title: document.title,
  metas: [...document.querySelectorAll('meta[name]')].map(m => m.getAttribute('name')),
  headHtmlLen: document.head.innerHTML.length,
  swSupported: 'serviceWorker' in navigator,
  controller: !!navigator.serviceWorker?.controller,
}));
console.log('title:', r.title);
console.log('meta names found:', r.metas.join(', '));
console.log('head html length:', r.headHtmlLen);
console.log('sw supported:', r.swSupported, '| controller:', r.controller);
const reg = await page.evaluate(async () => {
  const g = await navigator.serviceWorker.getRegistration();
  return g ? { scope: g.scope, active: !!g.active, installing: !!g.installing, waiting: !!g.waiting } : null;
});
console.log('registration:', JSON.stringify(reg));
await browser.close();

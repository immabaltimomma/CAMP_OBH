import { chromium } from 'playwright';
const B = 'https://camp-obh.candace-n-doane.workers.dev';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6000);
const r = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  const link = document.querySelector('link[rel=manifest]');
  let man = null;
  try { man = await (await fetch(link.href)).json(); } catch {}
  const icons = man ? man.icons.map(i => i.sizes + ' ' + (i.purpose || 'any')) : [];
  return {
    https: location.protocol === 'https:',
    swRegistered: !!reg,
    swActive: !!(reg && reg.active),
    scope: reg ? new URL(reg.scope).pathname : null,
    manifest: !!man,
    display: man && man.display,
    has192: icons.some(s => s.startsWith('192x192')),
    has512: icons.some(s => s.startsWith('512x512')),
    hasMaskable: icons.some(s => s.includes('maskable')),
    appleCapable: !!document.querySelector('meta[name="apple-mobile-web-app-capable"]'),
    mobileCapable: !!document.querySelector('meta[name="mobile-web-app-capable"]'),
    appleStatusBar: !!document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]'),
    appleTitle: !!document.querySelector('meta[name="apple-mobile-web-app-title"]'),
    appleTouchIcon: !!document.querySelector('link[rel="apple-touch-icon"]'),
  };
});
const tick = (b) => b ? 'yes' : 'NO';
console.log('Android / Chrome install requirements');
for (const k of ['https','swRegistered','swActive','manifest','has192','has512','hasMaskable'])
  console.log(`  ${k.padEnd(16)} ${tick(r[k])}`);
console.log(`  display          ${r.display}`);
console.log(`  sw scope         ${r.scope}`);
console.log('\niPhone / Safari extras');
for (const k of ['appleTouchIcon','appleCapable','mobileCapable','appleStatusBar','appleTitle'])
  console.log(`  ${k.padEnd(16)} ${tick(r[k])}`);
await browser.close();

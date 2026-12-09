/* Walks every screen and checks each rendered text node against its real
   background. Any brand colour used as body text will show up here. */
import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); c ? pass++ : fail++; };

const AUDIT = `(() => {
  const srgb = (c) => { c /= 255; return c <= 0.03928 ? c/12.92 : Math.pow((c+0.055)/1.055, 2.4); };
  const lum = ([r,g,b]) => 0.2126*srgb(r) + 0.7152*srgb(g) + 0.0722*srgb(b);
  const parse = (s) => (s.match(/[\\d.]+/g) || []).slice(0,3).map(Number);
  const ratio = (a,b) => { const [x,y] = [lum(a),lum(b)].sort((p,q)=>q-p); return (x+0.05)/(y+0.05); };
  const bgOf = (node) => {
    let el = node;
    while (el && el !== document.documentElement) {
      const bg = getComputedStyle(el).backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
        const a = (bg.match(/[\\d.]+/g) || [])[3];
        if (a === undefined || Number(a) > 0.85) return parse(bg);
      }
      el = el.parentElement;
    }
    return [255, 249, 236];
  };
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const text = n.textContent.trim();
    if (!text) continue;
    const el = n.parentElement;
    if (!el || el.closest('svg') || el.closest('.visually-hidden')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.3) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const size = parseFloat(cs.fontSize), weight = Number(cs.fontWeight) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3 : 4.5;
    const got = ratio(parse(cs.color), bgOf(el));
    if (got < need - 0.01) out.push({
      text: text.slice(0, 40), got: Math.round(got*100)/100, need,
      colour: cs.color, bg: getComputedStyle(el).backgroundColor,
      size: Math.round(size), cls: (el.className || '').toString().slice(0, 28),
    });
  }
  return out;
})()`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));

await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#gate-pass', { timeout: 20000 });
// The gate screen is the one place nobody is signed in, so audit it first.
let bad = await page.evaluate(AUDIT);
ok(bad.length === 0, `gate screen${bad.length ? ': ' + JSON.stringify(bad.slice(0,3)) : ''}`);

await page.fill('#gate-pass', 'campobh2027');
await page.click('button[type=submit]');
await page.waitForSelector('button:has-text("Candace")', { timeout: 25000 });
bad = await page.evaluate(AUDIT);
ok(bad.length === 0, `name picker${bad.length ? ': ' + JSON.stringify(bad.slice(0,3)) : ''}`);
await page.click('button:has-text("Candace")');
await page.waitForSelector('.nav', { timeout: 25000 });

await page.goto(`${B}/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(900);
const code = page.locator('#admin-code');
if (await code.count()) {
  await code.fill('officeonly');
  await page.getByRole('button', { name: /unlock|enter/i }).first().click();
  await page.waitForTimeout(1800);
}

const screens = [
  ['/', 'home'], ['/schedule', 'schedule'], ['/schedule/mine', 'itinerary'],
  ['/crew', 'crew'], ['/trip', 'trip organizer'], ['/fantasy', 'fantasy overview'],
  ['/fantasy/1', 'fantasy picker'], ['/more', 'more'], ['/profile', 'camper card'],
  ['/install', 'install'], ['/about', 'about'],
  ['/admin?tab=overview', 'admin overview'], ['/admin?tab=schedule', 'admin schedule'],
  ['/admin?tab=money', 'admin money'], ['/admin?tab=roster', 'admin roster'],
  ['/admin?tab=notices', 'admin notices'], ['/admin?tab=fantasy', 'admin fantasy'],
  ['/admin?tab=content', 'admin content'], ['/admin?tab=trip', 'admin trip'],
  ['/admin?tab=data', 'admin data'],
];
let total = 0;
for (const [path, name] of screens) {
  await page.goto(B + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const nodes = await page.evaluate(
    '(() => { let n=0; const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);'
    + ' while(w.nextNode()) n++; return n; })()');
  total += nodes;
  bad = await page.evaluate(AUDIT);
  ok(bad.length === 0, `${name} (${nodes} text nodes)`
     + (bad.length ? ` -> ${JSON.stringify(bad.slice(0, 3))}` : ''));
}
console.log(`\n   ${total} text nodes checked across ${screens.length + 2} screens`);

/* A stray null printed on screen is the commonest way this codebase breaks
   in public: Node.append() stringifies anything that is not a node, and
   half the rows in this app are built from conditional pieces. It has
   happened twice. Since this suite already walks every screen, it may as
   well look. */
const STRAY = `(() => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const t = n.textContent;
    if (!/\\b(null|undefined|NaN)\\b/.test(t)) continue;
    const el = n.parentElement;
    if (!el || el.closest('.visually-hidden') || el.closest('script')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    out.push({ text: t.trim().slice(0, 50), cls: String(el.className).slice(0, 30) });
  }
  return out;
})()`;
let strays = 0;
for (const [path, name] of screens) {
  await page.goto(B + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  const found = await page.evaluate(STRAY);
  if (found.length) {
    strays += found.length;
    console.log(`      ${name}: ${JSON.stringify(found.slice(0, 3))}`);
  }
}
ok(strays === 0, `no screen prints a stray null, undefined or NaN (${strays} found)`);
ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0,2) : ''}`);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

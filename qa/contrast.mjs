/* Walks every rendered text node on every screen and computes the real
   contrast ratio against the real painted background. */
import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';

const AUDIT = `(() => {
  const srgb = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = ([r, g, b]) => 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
  const parse = (s) => (s.match(/[\\d.]+/g) || []).slice(0, 3).map(Number);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

  const bgOf = (node) => {
    let el = node;
    while (el && el !== document.documentElement) {
      const cs = getComputedStyle(el);
      const bg = cs.backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
        const a = (bg.match(/[\\d.]+/g) || [])[3];
        if (a === undefined || Number(a) > 0.85) return parse(bg);
      }
      el = el.parentElement;
    }
    return [242, 232, 211];
  };

  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    const text = n.textContent.trim();
    if (!text) continue;
    const el = n.parentElement;
    if (!el || el.closest('svg')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.3) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const size = parseFloat(cs.fontSize);
    const weight = Number(cs.fontWeight) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const cr = ratio(parse(cs.color), bgOf(el));
    const need = large ? 3 : 4.5;
    if (cr < need) {
      out.push({ text: text.slice(0, 48), colour: cs.color, bg: 'rgb(' + bgOf(el).join(', ') + ')',
                 size: size + 'px', weight, large, ratio: Math.round(cr * 100) / 100, need });
    }
  }
  return out;
})()`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();

await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(800);
if (await page.$('#gate-pass')) {
  await page.fill('#gate-pass', 'marigold2027');
  await page.click('button[type=submit]');
  await page.waitForTimeout(1200);
  await page.click('button:has-text("Candace")');
  await page.waitForSelector('.nav', { timeout: 10000 });
}
await page.goto(`${B}/admin`, { waitUntil: 'domcontentloaded' });
if (await page.$('#admin-code')) {
  await page.fill('#admin-code', 'campoffice77');
  await page.click('button[type=submit]:has-text("Unlock")');
  await page.waitForTimeout(1800);
}

const PAGES = [
  ['home', '/'], ['schedule', '/schedule'], ['itinerary', '/schedule/mine'],
  ['event', '/event/14'], ['crew', '/crew'], ['crew-board', '/crew?tab=board'],
  ['crew-polls', '/crew?tab=polls'], ['crew-feed', '/crew?tab=feed'],
  ['trip-trips', '/trip?tab=fieldtrips'], ['trip-packing', '/trip?tab=packing'],
  ['trip-flights', '/trip?tab=flights'], ['trip-info', '/trip?tab=info'],
  ['more', '/more'], ['profile', '/profile'], ['about', '/about'], ['install', '/install'],
  ['admin-overview', '/admin?tab=overview'], ['admin-schedule', '/admin?tab=schedule'],
  ['admin-money', '/admin?tab=money'], ['admin-roster', '/admin?tab=roster'],
  ['admin-notices', '/admin?tab=notices'], ['admin-content', '/admin?tab=content'],
  ['admin-trip', '/admin?tab=trip'], ['admin-data', '/admin?tab=data'],
];

let total = 0;
const seen = new Set();
for (const [name, path] of PAGES) {
  await page.goto(B + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1100);
  const fails = await page.evaluate(AUDIT);
  if (fails.length) {
    console.log(`\n${name} (${path}):`);
    for (const f of fails) {
      const key = `${f.colour}|${f.bg}|${f.size}`;
      if (seen.has(key)) continue;
      seen.add(key);
      console.log(`   ${f.ratio}:1 (needs ${f.need}) ${f.size} w${f.weight} ${f.colour} on ${f.bg}`);
      console.log(`      "${f.text}"`);
    }
    total += fails.length;
  }
}
console.log(total === 0 ? '\nNo contrast failures on any screen.' : `\n${total} failing text nodes, ${seen.size} distinct colour pairings.`);
await browser.close();

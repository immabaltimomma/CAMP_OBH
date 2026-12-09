/* Where do merit badges actually appear? Walks every screen signed in as a
   camper who has earned two of the eight, and reports what each one shows. */
import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));

await p.goto(B, { waitUntil: 'domcontentloaded' });
await p.waitForSelector('#gate-pass'); await p.fill('#gate-pass', 'campobh2027');
await p.click('button[type=submit]');
await p.waitForSelector('button:has-text("Candace")'); await p.click('button:has-text("Candace")');
await p.waitForSelector('.nav');

const me = await p.evaluate(async () => {
  await fetch('/api/admin-unlock', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: 'officeonly' }) });
  const s = await (await fetch('/api/state')).json();
  for (const id of [1, 4]) await fetch('/api/admin/badges/award', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ member_id: s.me.id, badge_id: id }) });
  await fetch(`/api/admin/members/${s.me.id}`, { method: 'PATCH',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role_tag: 'Camp Chief' }) });
  return s.me.id;
});

const screens = [
  ['/', 'Home'], ['/schedule', 'Schedule'], ['/schedule/mine', 'Your Itinerary'],
  ['/crew', 'Crew roster'], [`/crew/${me}`, 'Camper card (someone)'],
  ['/trip', 'Trip'], ['/fantasy', 'Fantasy Jacket'], ['/more', 'More'],
  ['/profile', 'Your Camper Card'], ['/about', 'About'], ['/install', 'Install'],
  ['/admin?tab=overview', 'Office: overview'], ['/admin?tab=roster', 'Office: roster'],
  ['/admin?tab=badges', 'Office: badges'],
];
console.log('screen                      patches  names  blurbs  roletag');
console.log('------------------------------------------------------------');
for (const [path, name] of screens) {
  await p.goto(B + path, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1400);
  const r = await p.evaluate(() => {
    const txt = document.body.innerText;
    return {
      patches: document.querySelectorAll('.merit-badge').length,
      names: /campfire/i.test(txt) ? 1 : 0,
      blurbs: /(showed up for the first night|called a song before)/i.test(txt) ? 1 : 0,
      roletag: /camp chief/i.test(txt) ? 1 : 0,
    };
  });
  console.log(`${name.padEnd(27)} ${String(r.patches).padStart(5)}  ${r.names ? '  yes' : '   no'}  ${r.blurbs ? '   yes' : '    no'}  ${r.roletag ? '    yes' : '     no'}`);
}
console.log(errs.length ? '\nPAGE ERRORS: ' + errs.slice(0,3) : '\nno page errors');
await b.close();

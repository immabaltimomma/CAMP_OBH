/* Poll creation. It used to write the poll, then its options one at a time,
   so a failure partway left a poll with some choices or none. */
import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); c ? pass++ : fail++; };
const b = await chromium.launch();
const p = await b.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));

await p.goto(B, { waitUntil: 'domcontentloaded' });
await p.waitForSelector('#gate-pass'); await p.fill('#gate-pass', 'campobh2027');
await p.click('button[type=submit]');
await p.waitForSelector('button:has-text("Candace")'); await p.click('button:has-text("Candace")');
await p.waitForSelector('.nav');
await p.evaluate(async () => {
  await fetch('/api/admin-unlock', { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'officeonly' }) });
});

const post = (body) => p.evaluate(async (bd) => {
  const r = await fetch('/api/admin/polls', { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(bd) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}, body);
const polls = () => p.evaluate(async () => (await (await fetch('/api/polls')).json()));

const made = await post({ question: 'Cenote or pool?', options: ['Cenote', 'Pool', 'Both'] });
ok(made.status === 200 && made.body.id, `a poll is created (${made.status})`);

const list = await polls();
const mine = (list.polls || []).find((x) => x.id === made.body.id);
ok(!!mine, 'and comes back in the list');
ok(mine && mine.options.length === 3, `with all three options, not some of them (${mine?.options.length})`);
ok(mine && mine.options.map((o) => o.label).join(',') === 'Cenote,Pool,Both',
   'in the order they were given');
ok(mine && mine.options.every((o, i) => o.sort_order === i + 1),
   'and numbered from one');

/* the rules that stop a half-built poll existing in the first place */
const noQ = await post({ question: '', options: ['a', 'b'] });
ok(noQ.status !== 200, `a poll with no question is refused (${noQ.status})`);
const oneOpt = await post({ question: 'Only one?', options: ['just this'] });
ok(oneOpt.status !== 200, `a poll with one option is refused (${oneOpt.status})`);

const after = await polls();
ok((after.polls || []).length === 1,
   `neither refusal left a stray poll behind (${(after.polls || []).length} total)`);

/* a long option list is where a one-at-a-time loop would be most likely to
   give up partway */
const big = await post({ question: 'Which nights?',
  options: Array.from({ length: 12 }, (_, i) => `Night ${i + 1}`) });
const bigPoll = ((await polls()).polls || []).find((x) => x.id === big.body.id);
ok(bigPoll && bigPoll.options.length === 12,
   `twelve options all land together (${bigPoll?.options.length})`);

ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 2) : ''}`);
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

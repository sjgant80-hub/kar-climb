// page.test.mjs — the page is exactly its build; it meets the house standard; nothing on it is dead; and what it
// SAYS follows what the records show. The last part is tested on made-up records in a scratch folder: an estate that
// learns, and one that does not. Made-up records never leave the scratch folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { page, stateNow, KERNELS, BAKED, body } from '../scripts/make-page.mjs';
import STANDARD from '../vendor/house/standard.mjs';
import { createHash as browserHash } from '../page/sha256.mjs';
import { now, BEACON, AHEAD, roundAt, roundDue } from '../proof/seal-rules.mjs';
import { seeds } from '../proof/judge.mjs';
import { run } from '../proof/trial.mjs';
import { estate, LEARNS, FLAT } from '../proof/made-up.mjs';

const root = new URL('..', import.meta.url), ROOT = fileURLToPath(root).replace(/[\\/]$/, '');
const read = (p) => readFileSync(new URL(p, root), 'utf8').split('\r\n').join('\n');
const html = read('index.html');
// what a reader is given: the body, without the script
const seen = (h) => h.slice(h.indexOf('<body>'), h.indexOf('<script type="module">'));
const shown = (h) => h.slice(h.indexOf('<body>'), h.indexOf('<script type="module">')).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

test('index.html is exactly the build of page/ and the kernels, baked from the records on file', async () => {
  assert.equal(read('data/state.json'), stateNow(ROOT), 'run node scripts/make-page.mjs');
  assert.equal(html, await page(ROOT), 'run node scripts/make-page.mjs');
});

test('every kernel is inlined byte for byte', () => {
  for (const [ns, file] of KERNELS) assert.ok(html.includes(`const ${ns} = (() => {\n${body(read(file), file).code}\n`), `${file} is not inlined as built`);
  assert.ok(!/from 'node:/.test(html.slice(html.indexOf('<script type="module">'))), 'nothing in the page asks for a part of Node');
});

test('the browser\'s SHA-256 is the real one', () => {
  for (const x of ['', 'abc', 'Kar', 'a longer line, with a comma and 12345', 'é ü ñ', 'x'.repeat(300)]) assert.equal(browserHash('sha256').update(x).digest('hex'), createHash('sha256').update(x).digest('hex'), JSON.stringify(x.slice(0, 12)));
  assert.equal(browserHash('sha256').update('a').update('bc').digest('hex'), createHash('sha256').update('abc').digest('hex'));
});

test('the page meets the house standard: the ship gate', () => {
  const r = STANDARD.check(html);
  assert.equal(r.pass, true, r.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.name}: ${x.why}`).join(' | '));
});

test('nothing on the page is dead: every button is wired, every link has somewhere to go, every baked part is there', () => {
  const template = read('page/template.html'), app = read('page/app.js'), ids = [...template.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  for (const m of template.matchAll(/<button[^>]*\sid="([^"]+)"/g)) assert.ok(app.includes(`$('${m[1]}').addEventListener('click'`), `the button #${m[1]} does nothing`);
  for (const m of template.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(m[1]), `a link goes to #${m[1]}, which is not on the page`);
  for (const id of BAKED) assert.ok(ids.includes(id), `the build bakes #${id}, which is not on the page`);
  for (const m of app.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(m[1]), `the script asks for #${m[1]}, which is not on the page`);
  const visible = html.slice(html.indexOf('<body>'), html.indexOf('<script type="module">'));
  for (const m of visible.matchAll(/href="([^"#][^"]*)"/g)) if (!/^https?:/.test(m[1])) assert.ok(existsSync(new URL(m[1], root)), `a link goes to ${m[1]}, which is not in the repository`);
});

test('the page as it stands says no more than the records on file', () => {
  const s = JSON.parse(read('data/state.json')), text = shown(html);
  if (!s.seal) { assert.ok(text.includes('No run that counts has been made yet.') && text.includes('The seal is not made yet.')); assert.ok(!text.includes('tests passed') && !text.includes('So it taught itself') && !seen(html).includes('href="proof/SEAL.json"')); assert.ok(seen(html).includes('class="tag gd"')); }
  for (const v of s.verdicts) assert.ok(text.includes(v.name) && text.includes(v.result), `${v.id} is on the page with its result`);
  if (s.verdicts.some((v) => v.pass === false)) assert.ok(text.includes('fail · kept'), 'a failed test is shown as failed');
  assert.ok(!/\bkar-(ask|mind)\b|si-didy/i.test(text), 'no private name is on the page');
});

// a scratch copy of the build, sealed, with a made-up random number and three made-up runs of the seeds those two give
const SEALED_AT = '2026-01-03T10:00:00.000Z', RANDOM = 'c0ffee'.repeat(10) + 'beef';
async function rehearse(skill, change = () => {}, { withRandom = true, withRuns = true, pushedAt = '2026-01-03T10:04:30Z', noteOn = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'rsi-page-'));
  for (const d of ['proof', 'page', 'vendor/house']) cpSync(join(ROOT, d), join(dir, d), { recursive: true, filter: (src) => !/[\\/](\.kept|runs|practice|again)([\\/]|$)/.test(src) && !/SEAL\.json$|BEACON\.json$|seal-pushed\.json$|earlier-seals\.json$/.test(src) });
  writeFileSync(join(dir, 'ledger.jsonl'), '{"night":"20260101","kept":null,"why":"made up"}\n{"night":"20260102","kept":{"who":"x"},"why":"made up"}\n');
  const seal = now(dir), b = JSON.parse(readFileSync(join(dir, 'proof/bodies.json'), 'utf8')), name = { [b.small[0]]: 's0', [b.small[1]]: 's1', [b.big]: 'big' };
  const round = roundAt(Date.parse(SEALED_AT)) + AHEAD;
  writeFileSync(join(dir, 'proof/SEAL.json'), JSON.stringify({ ...seal, sealed: SEALED_AT, beacon: { name: BEACON.name, chain: BEACON.chain, round, due: roundDue(round), url: `${BEACON.api}/${BEACON.chain}/public/${round}` } }));
  if (withRandom) writeFileSync(join(dir, 'proof/BEACON.json'), JSON.stringify({ round, randomness: RANDOM }));
  writeFileSync(join(dir, 'proof/seal-pushed.json'), JSON.stringify({ commit: 'abc', run: 1, created: pushedAt, url: 'https://github.com/sjgant80-hub/kar-climb/actions/runs/1' }));
  mkdirSync(join(dir, 'proof/runs'), { recursive: true });
  for (const seed of withRuns ? seeds(seal.sha256, RANDOM) : []) {
    const stub = estate(seed, { skill }), rec = await run((model, sys, q) => stub(name[model], sys, q), seed, { small: b.small, big: b.big });
    rec.meta = { mode: 'sealed', made: 'made up', replies: 1234, byModel: { [b.small[0]]: { asked: 100, seconds: 150 }, [b.small[1]]: { asked: 100, seconds: 200 }, [b.big]: { asked: 10, seconds: 95 } } };
    change(rec);
    writeFileSync(join(dir, 'proof/runs', seed + '.json'), JSON.stringify(rec));
  }
  if (noteOn !== null) writeFileSync(join(dir, 'proof/run-notes.json'), JSON.stringify({ note: 'made up', [seeds(seal.sha256, RANDOM)[noteOn]]: { said: 'Something made up happened on the laptop during this run.', evidence: 'made up' }, 999: { said: 'A note on a run that is not on file.', evidence: 'made up' } }));
  else rmSync(join(dir, 'proof/run-notes.json'), { force: true });
  mkdirSync(join(dir, 'data'), { recursive: true });
  writeFileSync(join(dir, 'data/state.json'), stateNow(dir));
  return { dir, html: await page(dir), state: JSON.parse(stateNow(dir)) };
}

test('with made-up runs of an estate that learns, the page says what they show, and still meets the standard', async () => {
  const r = await rehearse(LEARNS);
  try {
    const text = shown(r.html), s = r.state, add = (f) => s.runs.reduce((t, x) => t + f(x), 0);
    assert.deepEqual(s.verdicts.map((v) => v.pass), Array(10).fill(true), JSON.stringify(s.verdicts.filter((v) => !v.pass).map((v) => [v.id, v.result])));
    assert.equal(s.seal.holds, true);
    const none = add((x) => x.exam.noMemory.all), est = add((x) => x.exam.estate.all), pair = add((x) => x.exam.lonePair.all);
    assert.ok(text.includes('3 sealed runs. Nobody picked the questions. 10 of the ten tests passed. Every reply is on file'));
    assert.ok(text.includes(`With no memory the smallest model was right on ${none} of 300 exam questions. With the estate's own memory, ${est}.`));
    assert.ok(text.includes(`right on ${pair} of 300, against ${none} with none. So it taught itself from nothing.`));
    assert.ok(text.includes('So it kept improving alone.') && text.includes('So the small one with the estate did better.'));
    assert.ok(text.includes('10 tests passed · 0 failed and kept · 0 not ruled on'));
    assert.ok(!seen(r.html).includes('class="tag gd"') && !text.includes('Sealing now') && !text.includes('did not pass the test') && !text.includes('fail · kept'), 'nothing is still being sealed, and nothing failed');
    assert.ok(seen(r.html).includes('href="proof/SEAL.json"'), 'the seal is linked once it is on file');
    assert.ok(text.includes(`Sealed on 2026-01-03 at 10:00 UTC (seal ${s.seal.sha256.slice(0, 12)}). The questions were set by the seal and by a public random number that came out after it, on 2026-01-03 at 10:30 UTC. So nobody could pick them.`));
    assert.ok(seen(r.html).includes('href="proof/BEACON.json"') && seen(r.html).includes(`href="${s.seal.beacon.url}"`) && text.includes(`The runs that count are seeds ${s.seal.seeds[0]}, ${s.seal.seeds[1]} and ${s.seal.seeds[2]}.`), 'our copy of the random number, and where anyone can read the same number');
    assert.deepEqual(s.seal.seeds, seeds(s.seal.sha256, RANDOM));
    assert.ok(text.includes('By GitHub\'s own clock the seal reached GitHub on 2026-01-03 at 10:04 UTC, 25 minutes before that number came out') && seen(r.html).includes('href="https://github.com/sjgant80-hub/kar-climb/actions/runs/1"'));
    for (const x of s.runs) assert.ok(text.includes(`Run ${x.seed} `) && seen(r.html).includes(`href="proof/runs/${x.seed}.json"`), 'each run is on the page with a link to its replies');
    assert.ok(text.includes('One question, followed through a real run') && text.includes('Phase 2, the big model gone.') && text.includes(s.trace.learnt.q) && text.includes(s.trace.exam.q));
    assert.ok(text.includes('about 1.5 seconds from the smallest model and 9.5 from the big one, loading included. Against the big model alone.'), 'no run was noted, so the times are not called rough');
    assert.deepEqual(r.state.notes, {});
    assert.ok(text.includes('Its record is one line a night, in the ledger') && !text.includes('nights on file'), 'the nightly ledger is not baked: it grows every night and is read live');
    assert.ok(text.includes(`node proof/run.mjs --again ${s.seal.seeds[0]}`));
    assert.ok(text.includes('small models you own can teach themselves that job'));
    const gate = STANDARD.check(r.html);
    assert.equal(gate.pass, true, gate.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.name}: ${x.why}`).join(' | '));
    // every receipt is a count from the records
    for (const [was, to] of [[none, est], [none, pair], [add((x) => x.exam.frozenTwin.fresh), add((x) => x.exam.estate.fresh)], [add((x) => x.phase1.bigFirst), add((x) => x.phase1.bigSecond)]]) assert.ok(seen(r.html).includes(`<span class="was">${was}</span><span class="arrow">→</span><span class="now">${to}</span>`), `${was} → ${to}`);
  } finally { rmSync(r.dir, { recursive: true, force: true }); }
});

test('with made-up runs of an estate that does not learn, the page says so in red and claims nothing', async () => {
  const r = await rehearse(FLAT);
  try {
    const text = shown(r.html), s = r.state, failed = s.verdicts.filter((v) => v.pass === false).map((v) => v.id);
    for (const k of ['K1', 'K2', 'K3', 'K4', 'K5']) assert.ok(failed.includes(k), `${k} fails for an estate that does not learn`);
    assert.ok(text.includes(`${10 - failed.length} of the ten tests passed, and ${failed.length} failed.`));
    assert.ok(text.includes(`Failed, and kept here in red: ${failed.slice(0, -1).join(', ')} and ${failed[failed.length - 1]}.`) && text.includes('fail · kept'));
    assert.ok(!text.includes('So it taught itself') && !text.includes('So it kept improving') && !text.includes('can teach themselves that job'));
    assert.ok(text.includes('That did not pass the test.') && text.includes('Do not build on the ones in red.'));
    assert.equal((seen(r.html).match(/class="srow red"/g) || []).length, failed.length, 'each failed test is a red row');
    assert.ok(text.includes('one of its questions is followed here') || s.trace !== null, 'with nothing gained there may be no question to follow, and the page says so');
    const gate = STANDARD.check(r.html);
    assert.equal(gate.pass, true, gate.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.name}: ${x.why}`).join(' | '));
  } finally { rmSync(r.dir, { recursive: true, force: true }); }
});

test('a record that was changed after the run shows on the page as a broken test, not as a result', async () => {
  let n = 0;
  const r = await rehearse(LEARNS, (rec) => { if (n++ === 0) rec.phase2D[0].by = 'nobody'; }, { noteOn: 1 });
  try {
    const k10 = r.state.verdicts.find((v) => v.id === 'K10');
    assert.equal(k10.pass, false); assert.ok(k10.result.endsWith('1 mismatches'));
    assert.ok(shown(r.html).includes('Mismatches: 1.') && (seen(r.html).match(/class="srow red"/g) || []).length >= 2, 'the run with the mismatch and the failed test are both red');
    // a note on a run is shown beside that run, and the times are then called rough; a note on a run not on file is not shown
    const text = shown(r.html);
    assert.deepEqual(Object.keys(r.state.notes), [String(r.state.seal.seeds[1])]);
    assert.ok(text.includes('A note on this run. Something made up happened on the laptop during this run.') && text.includes('One run was disturbed while being made, so read the times as rough.') && !text.includes('A note on a run that is not on file.'));
  } finally { rmSync(r.dir, { recursive: true, force: true }); }
});

test('sealed, but the public random number is not out yet: the page says nobody knows the questions, and claims nothing', async () => {
  const r = await rehearse(LEARNS, () => {}, { withRandom: false, withRuns: false, pushedAt: '2026-01-03T10:30:00Z' });
  try {
    const text = shown(r.html), s = r.state;
    assert.deepEqual([s.seal.holds, s.seal.random, s.seal.seeds], [true, null, []]);
    assert.ok(s.verdicts.every((v) => v.pass === null && v.result === 'the public random number that sets the questions is not out yet'));
    assert.ok(text.includes('The questions are set by the seal and by a public random number that is not out yet: it is due on 2026-01-03 at 10:30 UTC. Until then nobody knows them.'));
    assert.ok(text.includes('The trial is sealed. 0 of its 3 runs are on file.') && !text.includes('tests passed') && seen(r.html).includes('class="tag gd"'));
    assert.ok(!seen(r.html).includes('href="proof/BEACON.json"') && seen(r.html).includes('href="proof/SEAL.json"') && text.includes('--again &lt;seed&gt;'));
    assert.ok(text.includes('the seal did NOT reach GitHub before that number was due') && !text.includes('minutes before that number'), 'a seal that reached GitHub at or after the round is said to have, in so many words');
    const gate = STANDARD.check(r.html);
    assert.equal(gate.pass, true, gate.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.name}: ${x.why}`).join(' | '));
  } finally { rmSync(r.dir, { recursive: true, force: true }); }
});

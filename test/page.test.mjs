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
import { page, stateNow, stateNow2, stateNow3, KERNELS, BAKED, body, rewrite } from '../scripts/make-page.mjs';
import STANDARD from '../vendor/house/standard.mjs';
import { createHash as browserHash } from '../page/sha256.mjs';
import { now, BEACON, AHEAD, roundAt, roundDue } from '../proof/seal-rules.mjs';
import { now as now2 } from '../proof2/seal-rules.mjs';
import { seeds } from '../proof/judge.mjs';
import { run } from '../proof/trial.mjs';
import { run as run2 } from '../proof2/trial.mjs';
import { estate, LEARNS, FLAT } from '../proof/made-up.mjs';

const root = new URL('..', import.meta.url), ROOT = fileURLToPath(root).replace(/[\\/]$/, '');
const read = (p) => readFileSync(new URL(p, root), 'utf8').split('\r\n').join('\n');
const html = read('index.html');
// what a reader is given: the body, without the script
const seen = (h) => h.slice(h.indexOf('<body>'), h.indexOf('<script type="module">'));
// as the page escapes text (page/app.js esc)
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shown = (h) => h.slice(h.indexOf('<body>'), h.indexOf('<script type="module">')).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

test('index.html is exactly the build of page/ and the kernels, baked from the records on file', async () => {
  assert.equal(read('data/state.json'), stateNow(ROOT), 'run node scripts/make-page.mjs');
  assert.equal(read('data/state2.json'), stateNow2(ROOT), 'run node scripts/make-page.mjs');
  assert.equal(read('data/state3.json'), stateNow3(ROOT), 'run node scripts/make-page.mjs');
  assert.equal(html, await page(ROOT), 'run node scripts/make-page.mjs');
});

test('every kernel is inlined byte for byte', () => {
  for (const [ns, file] of KERNELS) assert.ok(html.includes(`const ${ns} = (() => {\n${body(read(file), file).code}\n`), `${file} is not inlined as built`);
  assert.ok(!/from 'node:/.test(html.slice(html.indexOf('<script type="module">'))), 'nothing in the page asks for a part of Node');
});

test('an import reads the kernel at its own path, even when two kernels share a file name', () => {
  assert.equal(rewrite("import J, { read, seeds } from '../proof/judge.mjs';", 'proof2/judge.mjs'), 'const J = JUDGE; const { read, seeds } = JUDGE;');
  assert.equal(rewrite("import { verdicts } from '../proof2/judge.mjs';", 'page/x.mjs'), 'const { verdicts } = JUDGE2;');
  assert.equal(rewrite("import { verdicts } from './judge.mjs';", 'proof/check.mjs'), 'const { verdicts } = JUDGE;');
  assert.equal(rewrite("import { a as b } from './trial.mjs';", 'proof/x.mjs'), 'const { a: b } = TRIAL;');
  assert.equal(rewrite('const x = 1;', 'proof/x.mjs'), null);
  const j2 = body(read('proof2/judge.mjs'), 'proof2/judge.mjs');
  assert.deepEqual(j2.names, ['K11', 'CLAIMS', 'rule', 'verdicts', 'practice']);
  assert.ok(!/^export\b|^\{ read/m.test(j2.code), 'a line that only passes names on is dropped, and nothing is left exported');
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
  // round 2: every test with its result, each run with its note, and nothing ruled on before all three runs are in
  const s2 = JSON.parse(read('data/state2.json'));
  assert.equal(s2.verdicts.length, 11);
  if (s2.seal) for (const v of s2.verdicts) assert.ok(text.includes(v.name) && text.includes(v.result), `round 2's ${v.id} is on the page with its result`);
  for (const [seed, note] of Object.entries(s2.notes)) assert.ok(text.includes(`Run ${seed} `) && text.includes(note), `round 2's note on run ${seed} is beside it`);
  if (s2.verdicts.every((v) => v.pass === null)) assert.ok(!text.includes('of the eleven tests passed'), 'round 2 claims nothing until it is ruled on');
  // what leans on one run (the reader's check), the run asked again, and the credits
  for (const [seed, ids] of Object.entries(s2.leans)) { assert.ok(text.includes(`Without run ${seed}`), `what falls without run ${seed}`); for (const id of ids) assert.ok(text.includes(id)); }
  if (Object.values(s2.leans).some((ids) => ids.length)) assert.ok(text.includes('Narrow: '), 'a pass that leans on one run is said to, before any click');
  for (const a of s2.again.filter((x) => x.sameReplies)) assert.ok(text.includes(`${a.sameReplies.same} of its ${a.sameReplies.of} replies came back word for word`) && (!s2.againNotes[a.seed] || text.includes(s2.againNotes[a.seed])), `round 2's run ${a.seed} asked again`);
  assert.ok(text.includes('Powered by the Konomi architecture, created by Thomas Frumkin.'));
  // the form of a reply (the reader's check), both rounds: in view, with what fails when it is forgiven
  for (const st of [s, s2]) {
    if (!st.form || !st.form.bare.C) continue;
    const fails = Object.keys(st.form.tests).filter((id) => st.form.tests[id].pass === false && st.verdicts.find((v) => v.id === id).pass === true);
    const line = `left out the “TOOL:” it was told to use (${st.form.bare.C} times): marked wrong. Forgive only that: ${st.form.forgiven.C} of 300, against the estate's ${st.form.forgiven.A}`;
    assert.ok(text.includes(line) && (!fails.length || text.includes(`${line}; ${fails.join(' and ')} then fail`)), `the form of a reply, round ${st === s ? 1 : 2}`);
  }
  if (s2.form && s2.form.tests.K4.pass === false) assert.ok(text.includes("with the reply's form forgiven, K4 fails"), 'the top of the page says it');
  // round 1 in its own words: self-improvement and the recursive part
  const v1 = Object.fromEntries(s.verdicts.map((v) => [v.id, v]));
  if (v1.K3.pass === false) assert.ok(text.includes('the recursive part (K2, K3 and K4) did not: K3 failed.'));
  if (s.form && s.form.tests.K4.pass === false && v1.K4.pass) assert.ok(text.includes("By the sealed marks it kept improving alone; with the reply's form forgiven, it did not.") && !text.includes('So it kept improving alone.'), 'K4 is not said to hold plainly when the form check breaks it');
  // round 1's tests in view: a pass shows its name and tag; a failure keeps its result; every result is behind the click
  const stackHTML = html.slice(html.indexOf('id="claimStack"'), html.indexOf('<details', html.indexOf('id="claimStack"')));
  for (const v of s.verdicts.filter((x) => x.pass !== null)) assert.equal(stackHTML.includes(esc(v.result)), v.pass === false, `${v.id}: its result is in view only when it failed`);
  // round 3: the rule it breaks on purpose is said in view, and its five tests are on the page, word for word
  const s3 = JSON.parse(read('data/state3.json'));
  assert.ok(text.includes("Two of its four arms break the gate's two-makers rule, on purpose: one small model paired with itself. That is never the estate's rule."));
  for (const c of s3.claims) assert.ok(text.includes(`${c.id} · ${c.name}.`) && text.includes(c.bar.slice(1)), `round 3's ${c.id}`);
  if (!s3.seal) assert.ok(text.includes('Five tests, written down and pushed before any run, each with what we expect. Not sealed yet.'));
  if (s3.seal && s3.verdicts.every((v) => v.pass !== null)) {
    const R = s3.runs, sum = (f) => R.reduce((x, r) => x + f(r), 0), moved = R.filter((r) => r.exam.KA !== r.exam.K);
    assert.ok(text.includes(`Copies wrote ${sum((r) => r.wrong.K)} wrong lines in ${sum((r) => r.lines.K)} (the diverse pair ${sum((r) => r.wrong.D)} in ${sum((r) => r.lines.D)}), yet their memory scored ${sum((r) => r.exam.K)} of 300 on the exam, the diverse pair's ${sum((r) => r.exam.D)}`), 'what R1 and R2 found, in view');
    for (const r of moved) assert.ok(text.includes(`${r.seed}: the anchor stopped ${r.vetoes.KA} line`) && text.includes(`the exam went ${r.exam.K} to ${r.exam.KA}`), "where R3's difference comes from, in view");
    for (const v of s3.verdicts.filter((x) => x.pass === false)) assert.ok(seen(html).includes(`Failed, and kept in red: `) && text.includes(v.id), `round 3's ${v.id} is said to have failed`);
    assert.ok(text.includes(`R2 then ${s3.form.R2.pass ? 'passes' : 'still fails'} (${s3.form.R2.wins} wins to ${s3.form.R2.losses})`), 'the form check for round 3');
    for (const r of R) assert.ok(text.includes(`Run ${r.seed}: lines (wrong) diverse ${r.lines.D} (${r.wrong.D})`));
  }
  // nothing on the page says every run stayed on one laptop
  for (const x of ['no cloud', 'all on one laptop', 'No question and no answer is sent anywhere', 'No question and no answer leaves the machine']) assert.ok(!text.includes(x), x);
  assert.ok(text.includes('Draws on Distributed Synthetic Intelligence (DSI): Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC — “NEXUS — Distributed Synthetic Intelligence: Architecture, Ethics, and the GEP-Native Mind,” 2026. Open Defensive Prior Art (Creative Commons).'), 'Gary W. Floyd is credited in full: name, company, paper and date');
});

// a scratch copy of the build, sealed, with a made-up random number and three made-up runs of the seeds those two give
const SEALED_AT = '2026-01-03T10:00:00.000Z', RANDOM = 'c0ffee'.repeat(10) + 'beef';
async function rehearse(skill, change = () => {}, { withRandom = true, withRuns = true, pushedAt = '2026-01-03T10:04:30Z', noteOn = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'rsi-page-'));
  // round 2's files come too (the page inlines its judge), without its seal or runs: in this copy round 2 is not sealed
  for (const d of ['proof', 'proof2', 'page', 'vendor/house']) cpSync(join(ROOT, d), join(dir, d), { recursive: true, filter: (src) => !/[\\/](\.kept|runs|practice|again)([\\/]|$)/.test(src) && !/SEAL\.json$|BEACON\.json$|seal-pushed\.json$|earlier-seals\.json$/.test(src) });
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
    assert.ok(!text.includes("Much of the gain is the reply's form."), 'no reply here lost its mark on form alone, so nothing is said about form');
    assert.ok(text.includes("By the page of claims' own words: self-improvement (K1 and K5) passed; the recursive part (K2, K3 and K4) passed."));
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

// a scratch copy with ROUND 2 sealed (round 1 left unsealed in it), a made-up random number, and made-up round-2 runs
async function rehearse2(skill, { runs = 3, noteOn = null, again = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'rsi-page2-'));
  for (const d of ['proof', 'proof2', 'page', 'vendor/house']) cpSync(join(ROOT, d), join(dir, d), { recursive: true, filter: (src) => !/[\\/](\.kept|runs|practice|again)([\\/]|$)/.test(src) && !/SEAL\.json$|BEACON\.json$|seal-pushed\.json$|earlier-seals\.json$|run-notes\.json$/.test(src) });
  const seal = now2(dir), b = JSON.parse(readFileSync(join(dir, 'proof/bodies.json'), 'utf8')), name = { [b.small[0]]: 's0', [b.small[1]]: 's1', [b.big]: 'big' };
  const round = roundAt(Date.parse(SEALED_AT)) + AHEAD;
  writeFileSync(join(dir, 'proof2/SEAL.json'), JSON.stringify({ ...seal, sealed: SEALED_AT, beacon: { name: BEACON.name, chain: BEACON.chain, round, due: roundDue(round), url: `${BEACON.api}/${BEACON.chain}/public/${round}` } }));
  writeFileSync(join(dir, 'proof2/BEACON.json'), JSON.stringify({ round, randomness: RANDOM }));
  mkdirSync(join(dir, 'proof2/runs'), { recursive: true });
  const all = seeds(seal.sha256, RANDOM);
  for (const seed of all.slice(0, runs)) {
    const stub = estate(seed, { skill }), rec = await run2((model, sys, q) => stub(name[model], sys, q), seed, { small: b.small, big: b.big });
    writeFileSync(join(dir, 'proof2/runs', seed + '.json'), JSON.stringify(rec));
  }
  if (noteOn !== null) writeFileSync(join(dir, 'proof2/run-notes.json'), JSON.stringify({ note: 'made up', [all[noteOn]]: { said: 'This made-up run was made on another machine.', evidence: 'made up' } }));
  rmSync(join(dir, 'proof2/again-notes.json'), { force: true });
  if (again) {   // the second run, asked again: the same replies, word for word, with a made-up note on where
    mkdirSync(join(dir, 'proof2/again'), { recursive: true });
    cpSync(join(dir, 'proof2/runs', `${all[1]}.json`), join(dir, 'proof2/again', `${all[1]}.json`));
    writeFileSync(join(dir, 'proof2/again-notes.json'), JSON.stringify({ note: 'made up', [all[1]]: { said: 'This made-up run was asked again on another machine.', evidence: 'made up' } }));
  }
  mkdirSync(join(dir, 'data'), { recursive: true });
  writeFileSync(join(dir, 'data/state.json'), stateNow(dir));
  writeFileSync(join(dir, 'data/state2.json'), stateNow2(dir));
  return { dir, html: await page(dir), state2: JSON.parse(stateNow2(dir)) };
}

test('round 2, with made-up runs: the page says what its eleven tests found, shows its reds, and notes a run made elsewhere', async () => {
  const r = await rehearse2(FLAT, { noteOn: 2, again: true });
  try {
    const text = shown(r.html), s = r.state2, V = s.verdicts, of = (id) => V.find((v) => v.id === id);
    assert.equal(s.seal.holds, true, s.seal.wrong.join('; '));
    assert.equal(V.length, 11); assert.ok(V.every((v) => v.pass !== null), 'all eleven are ruled on');
    const pass = V.filter((v) => v.pass).length, fail = V.filter((v) => v.pass === false).map((v) => v.id);
    assert.ok(fail.length > 0, 'an estate that does not learn fails some of round 2\'s tests');
    assert.ok(text.includes(`3 sealed runs. Nobody picked the questions. ${pass} of the eleven tests passed, and ${fail.length} failed. Failed, and kept here in red: `));
    for (const v of V) assert.ok(text.includes(v.name) && text.includes(v.result), `${v.id} is on the page with its result`);
    assert.ok(text.includes(`K3, red in round 1, ${of('K3').pass ? 'passed' : 'failed again'}: ${of('K3').result}.`));
    assert.ok(text.includes(`K11, the test the change is aimed at, ${of('K11').pass ? 'passed' : 'failed'}: ${of('K11').result}.`));
    const narrowIds = V.map((v) => v.id).filter((id) => Object.values(s.leans).some((ids) => ids.includes(id))), andList = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs.join(''));
    assert.ok(text.includes(`Round 2: ${pass} of 11 passed${narrowIds.length ? `, ${andList(narrowIds)} narrowly` : ''}`), 'the top of the page says it too, narrow passes included');
    assert.ok(seen(r.html).includes(`<span class="fail">Failed, and kept here in red: `), 'the reds are named in red before any click');
    assert.equal((seen(r.html).match(/class="srow red"/g) || []).length, fail.length, 'each failed round-2 test is a red row (round 1 is not sealed in this copy)');
    for (const seed of s.seal.seeds) assert.ok(seen(r.html).includes(`href="proof2/runs/${seed}.json"`), 'each round-2 run links its replies');
    assert.ok(seen(r.html).includes('href="proof2/SEAL.json"') && seen(r.html).includes('href="proof2/BEACON.json"'), 'round 2\'s own seal and random number are linked');
    assert.ok(text.includes('Round 2: Sealed on 2026-01-03 at 10:00 UTC'));
    assert.deepEqual(Object.keys(s.notes), [String(s.seal.seeds[2])]);
    assert.ok(text.includes('A note on this run. This made-up run was made on another machine.'), 'the note is beside its run');
    // the reader's check: what falls with each run taken out, and the line before any click when any pass leans
    for (const seed of s.seal.seeds) assert.ok(text.includes(`Without run ${seed}${seed === s.seal.seeds[2] ? ' (see its note)' : ''}: `), `what falls without run ${seed}`);
    const leaning = Object.values(s.leans).some((ids) => ids.length);
    assert.ok(leaning ? text.includes('Narrow: ') : text.includes('No pass leans on one run'), 'the page says whether a pass leans on one run');
    assert.ok(text.includes("A reader's check, not a verdict: only the three runs together count."));
    // the run asked again: every reply the same, and the note on where it was asked
    const n = s.again[0].sameReplies.of;
    assert.ok(n > 0 && s.again[0].sameReplies.same === n);
    assert.ok(text.includes(`Run ${s.seal.seeds[1]} was asked again from nothing. This made-up run was asked again on another machine. ${n} of its ${n} replies came back word for word.`));
    const gate = STANDARD.check(r.html);
    assert.equal(gate.pass, true, gate.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.name}: ${x.why}`).join(' | '));
  } finally { rmSync(r.dir, { recursive: true, force: true }); }
});

test('round 2 with one of its three runs on file: it says so, and rules on nothing', async () => {
  const r = await rehearse2(LEARNS, { runs: 1 });
  try {
    const text = shown(r.html), s = r.state2;
    assert.ok(s.verdicts.every((v) => v.pass === null));
    assert.ok(text.includes('Round 2 is sealed and running. 1 of its 3 runs is on file. Nothing is ruled on until all of them are.'));
    assert.ok(text.includes('Round 2 is running: 1 of 3 runs on file.'));
    assert.ok(!text.includes('Narrow:') && text.includes('When all three runs are ruled on, this line says whether any pass leans on one run.'), 'nothing is said to lean before all three runs are ruled on');
    assert.ok(!text.includes('of the eleven tests passed') && !text.includes('failed again') && seen(r.html).includes('running now'));
    assert.ok(seen(r.html).includes(`href="proof2/runs/${s.seal.seeds[0]}.json"`));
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

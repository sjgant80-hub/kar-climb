// files.test.mjs — the papers of the RSI trial: the claims as written say what the judge rules by; the vendored
// files are the files they say they are; and the seal catches a change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEALED, BEACON, AHEAD, roundAt, roundDue, nameRound, beaconFault, fileHash, sealHash, now, random, check } from './seal-rules.mjs';
import { summary, trace, sameReplies } from './tell.mjs';
import { state } from './check.mjs';
import { plan } from './trial.mjs';
import { call } from './made-up.mjs';
import { CLAIMS, NEED, seeds, read } from './judge.mjs';
import { SIZES, kinds, run } from './trial.mjs';
import { estate, BODIES } from './made-up.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..');
const text = (f) => readFileSync(join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');

test('the claims as written are the claims the judge rules by, word for word', () => {
  const md = text('proof/CLAIMS.md');
  for (const c of CLAIMS) assert.ok(md.includes(`| ${c.id} | ${c.name} | ${c.bar} |`), `${c.id} is not written as the judge has it`);
  assert.equal(md.match(/^\| K\d+ \|/gm).length, CLAIMS.length, 'no claim is written that the judge does not rule on');
  const b = JSON.parse(text('proof/bodies.json'));
  for (const m of [...b.small, b.big]) assert.ok(md.includes('`' + m + '`'), `the page of claims names ${m}`);
  const old = Math.ceil(kinds().length / 2);
  assert.ok(md.includes(`${old * SIZES.perOld} questions of five OLD kinds`) && md.includes(`${kinds().length * SIZES.perPhase2} questions of all ten kinds`) && md.includes(`${kinds().length * SIZES.perExam} fresh questions, ten of each kind`));
  assert.deepEqual([old, kinds().length, NEED.runs], [5, 10, 3]); assert.ok(md.includes('Three runs'));
  assert.ok(md.includes('The models\' weights never change in this trial.'));
});

test('the models of the trial: two different small ones and a big one, each with the hash of its file', () => {
  const b = JSON.parse(text('proof/bodies.json'));
  assert.equal(b.small.length, 2); assert.notEqual(b.small[0], b.small[1]); assert.ok(typeof b.big === 'string' && !b.small.includes(b.big));
  for (const m of [...b.small, b.big]) assert.match(b.digests[m], /^[0-9a-f]{12}$/);
  assert.deepEqual(Object.keys(b.digests).sort(), [...b.small, b.big].sort());
  assert.equal(b.options.temperature, 0); assert.ok(Number.isInteger(b.options.seed));
});

test('the copied-in files are byte for byte the files their record names', () => {
  const p = JSON.parse(text('proof/vendor/PROVENANCE.json')), all = { ...p.files, ...p.also.files };
  assert.deepEqual(Object.keys(all).sort(), ['proof/vendor/climb/keep.mjs', 'proof/vendor/reach/chambers.mjs', 'proof/vendor/reach/kernel.mjs', 'proof/vendor/reach/tasks.mjs']);
  for (const [f, rec] of Object.entries(all)) assert.equal(fileHash(text(f)), rec.sha256, f);
  for (const f of Object.keys(all)) assert.ok(SEALED.includes(f), `${f} is under the seal`);
});

test('the two sums of the seal', () => {
  assert.equal(fileHash('a\r\nb\r\n'), fileHash('a\nb\n'), 'line ends are made the same on every machine');
  assert.notEqual(fileHash('a\nb\n'), fileHash('a\nb'));
  assert.equal(fileHash('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sealHash({ b: '2', a: '1' }), sealHash({ a: '1', b: '2' }), 'the order the files are listed in does not matter');
  assert.equal(sealHash({ a: '1', b: '2' }), fileHash('a 1\nb 2'));
  assert.notEqual(sealHash({ a: '1', b: '2' }), sealHash({ a: '1', b: '3' })); assert.notEqual(sealHash({ a: '1', b: '2' }), sealHash({ a: '1', c: '2' }));
});

test('the beacon\'s rounds: one every 30 seconds, and the seal names one half an hour ahead', () => {
  const g = BEACON.genesis * 1000;
  assert.deepEqual([BEACON.period, AHEAD, BEACON.chain.length], [30, 60, 64]);
  assert.deepEqual([roundAt(g), roundAt(g + 29999), roundAt(g + 30000), roundAt(g + 59999), roundAt(g + 60000)], [1, 1, 2, 2, 3]);
  assert.deepEqual([roundDue(1), roundDue(2), roundDue(6691224)], ['2020-07-22T15:17:30.000Z', '2020-07-22T15:18:00.000Z', '2026-12-01T23:29:00.000Z']);
  for (const t of [g + 1, Date.parse('2026-12-02T08:05:07Z'), Date.parse('2030-01-01T00:00:00Z')]) { const r = roundAt(t); assert.ok(Date.parse(roundDue(r)) <= t && t < Date.parse(roundDue(r + 1)), 'the round current at a time came out at or before it, and the next has not'); }
  // the later of what the beacon says and what the clock says, and then 60 rounds more
  const at = Date.parse('2026-12-02T10:00:00Z'), cur = roundAt(at);
  assert.deepEqual([nameRound(cur, at), nameRound(cur - 5, at), nameRound(cur + 5, at), nameRound(0, at)], [cur + 60, cur + 60, cur + 65, cur + 60]);
  assert.ok(Date.parse(roundDue(nameRound(cur, at))) - at > 29 * 60 * 1000, 'about half an hour ahead');
});

test('the number the beacon gives is kept only when it is the named round\'s, and only once that round is out', () => {
  const round = 7000000, due = roundDue(round), seal = { beacon: { round, due } }, good = { round, randomness: 'a'.repeat(64) }, t = Date.parse(due);
  assert.equal(beaconFault(seal, good, t), '', 'at the very second it is due'); assert.equal(beaconFault(seal, good, t + 5000), '');
  assert.equal(beaconFault(seal, good, t - 1), `round ${round} is not out until ${due}`); assert.equal(beaconFault(seal, null, t - 1), `round ${round} is not out until ${due}`);
  for (const got of [null, undefined, {}, { round: round + 1, randomness: 'a'.repeat(64) }, { round, randomness: 'short' }, { round, randomness: 'A'.repeat(64) }, { round }, { randomness: 'a'.repeat(64) }]) assert.equal(beaconFault(seal, got, t), 'the beacon did not give that round\'s number');
  for (const s of [null, undefined, {}, { beacon: null }]) assert.equal(beaconFault(s, good, t), 'the beacon did not give that round\'s number', 'a seal that names no round can be given no number');
});

test('the seal: it holds when nothing moved, and says what moved when something did', () => {
  const root = mkdtempSync(join(tmpdir(), 'rsi-seal-'));
  try {
    for (const f of SEALED) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text(f)); }
    assert.deepEqual(check(root), ['there is no seal on file']); assert.equal(random(root), null);
    const made = now(root), file = join(root, 'proof/SEAL.json'), keptFile = join(root, 'proof/BEACON.json'), put = (o) => writeFileSync(file, JSON.stringify(o));
    const sealed = '2026-01-03T10:00:07.000Z', current = roundAt(Date.parse(sealed)), round = current + AHEAD;
    const beacon = { name: BEACON.name, chain: BEACON.chain, round, due: roundDue(round), url: 'x' }, good = { ...made, sealed, beacon };
    assert.deepEqual(Object.keys(made.files), SEALED); assert.equal(made.sha256, sealHash(made.files)); assert.equal(made.seeds, undefined, 'a seal alone names no questions');
    assert.deepEqual(made.bodies, { small: JSON.parse(text('proof/bodies.json')).small, big: JSON.parse(text('proof/bodies.json')).big });
    assert.ok(SEALED.includes('proof/seal-rules.mjs') && SEALED.includes('proof/seal.mjs') && SEALED.includes('proof/CLAIMS.md') && !SEALED.includes('proof/SEAL.json'));
    writeFileSync(file, '{ not json'); assert.deepEqual(check(root), ['the seal on file cannot be read']);
    put(good); assert.deepEqual(check(root), []);
    // the same files with the other kind of line end are the same files
    writeFileSync(join(root, 'proof/trial.mjs'), text('proof/trial.mjs').replace(/\n/g, '\r\n')); assert.deepEqual(check(root), []);
    // one letter of one sealed file
    writeFileSync(join(root, 'proof/trial.mjs'), text('proof/trial.mjs') + ' ');
    assert.deepEqual(check(root), ['proof/trial.mjs has changed since the seal', 'the seal\'s hash is not the hash of its files']);
    writeFileSync(join(root, 'proof/trial.mjs'), text('proof/trial.mjs')); assert.deepEqual(check(root), []);
    for (const f of SEALED) { const was = text(f); writeFileSync(join(root, f), was + '\n\n'); assert.ok(check(root).includes(`${f} has changed since the seal`), f); writeFileSync(join(root, f), was); }
    assert.deepEqual(check(root), []);
    // a sealed file that is gone, or cannot be read
    writeFileSync(join(root, 'proof/bodies.json'), '{ not json'); assert.deepEqual(check(root), ['a sealed file is missing or cannot be read']);
    writeFileSync(join(root, 'proof/bodies.json'), text('proof/bodies.json')); rmSync(join(root, 'proof/ask.mjs')); assert.deepEqual(check(root), ['a sealed file is missing or cannot be read']);
    writeFileSync(join(root, 'proof/ask.mjs'), text('proof/ask.mjs')); assert.deepEqual(check(root), []);
    // a seal that says something its files do not
    put({ ...good, sha256: 'f'.repeat(64) }); assert.deepEqual(check(root), ['the seal\'s hash is not the hash of its files']);
    put({ ...good, bodies: { small: made.bodies.small, big: 'another' } }); assert.deepEqual(check(root), ['the models on the seal are not the models in bodies.json']);
    const fewer = { ...made.files }; delete fewer['proof/judge.mjs'];
    put({ ...good, files: fewer }); assert.deepEqual(check(root), ['proof/judge.mjs has changed since the seal', 'the seal does not cover the files it should']);
    put({ ...good, files: { ...made.files, 'proof/extra.mjs': 'x' } }); assert.deepEqual(check(root), ['the seal does not cover the files it should']);
    // the round it names: one of this beacon's, and one that was still to come when the seal was made
    for (const b of [undefined, null, { ...beacon, chain: 'another chain' }, { ...beacon, round: 'x' }, { ...beacon, round: round + 0.5 }, { chain: BEACON.chain }]) { put({ ...good, beacon: b }); assert.deepEqual(check(root), ['the seal does not name a round of the beacon']); }
    put({ ...good, beacon: { ...beacon, round: current } }); assert.deepEqual(check(root), ['the random number the seal names was already out when the seal was made'], 'the round current at the seal: its number was public');
    put({ ...good, beacon: { ...beacon, round: current - 1000 } }); assert.deepEqual(check(root), ['the random number the seal names was already out when the seal was made']);
    put({ ...good, sealed: roundDue(current + 1), beacon: { ...beacon, round: current + 1 } }); assert.deepEqual(check(root), ['the random number the seal names was already out when the seal was made'], 'a round that came out the very second of the seal is not one that was still to come');
    put({ ...good, beacon: { ...beacon, round: current + 1 } }); assert.deepEqual(check(root), [], 'the next round was still to come');
    put({ ...good, sealed: 'not a time' }); assert.deepEqual(check(root), ['the random number the seal names was already out when the seal was made'], 'a seal with no time cannot show its round was still to come');
    // the number on file must be that round's
    put(good); writeFileSync(keptFile, JSON.stringify({ round, randomness: 'e'.repeat(64) })); assert.deepEqual(check(root), []); assert.equal(random(root), 'e'.repeat(64));
    writeFileSync(keptFile, JSON.stringify({ round: round + 1, randomness: 'e'.repeat(64) })); assert.deepEqual(check(root), ['the random number on file is not the one the seal named']);
    writeFileSync(keptFile, JSON.stringify({ round, randomness: 'short' })); assert.deepEqual(check(root), ['the random number on file is not the one the seal named']); assert.equal(random(root), null);
    writeFileSync(keptFile, JSON.stringify({ round, randomness: 'E'.repeat(64) })); assert.equal(random(root), null);
    writeFileSync(keptFile, '{ not json'); assert.deepEqual(check(root), ['the random number on file is not the one the seal named']); assert.equal(random(root), null);
    rmSync(keptFile);
    put({ v: 1 }); assert.equal(check(root).length, SEALED.length + 4, 'an empty seal is wrong in every way');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the summary of a run says what the judge read, by the names the page uses', async () => {
  const rec = await run(estate(1001), 1001, BODIES), s = summary(rec), m = read(rec), n = (xs) => xs.filter(Boolean).length;
  assert.deepEqual([s.seed, s.smallest, s.other, s.big, s.questions], [1001, 's0', 's1', 'big', { phase1: 40, phase2: 60, exam: 100 }]);
  assert.deepEqual([s.exam.estate.all, s.exam.frozenTwin.all, s.exam.noMemory.all, s.exam.lonePair.all, s.exam.bigRaw.all], [n(m.exams.A.s0), n(m.exams.B.s0), n(m.exams.C.s0), n(m.exams.D.s0), n(m.raw)]);
  for (const arm of ['estate', 'frozenTwin', 'noMemory', 'lonePair', 'bigRaw']) assert.equal(s.exam[arm].fresh + s.exam[arm].old, s.exam[arm].all);
  assert.equal(s.exam.estate.fresh, n(m.exams.A.s0.filter((_, i) => m.examFresh[i])), 'the new kinds are counted apart');
  assert.equal(s.exam.estate.old, n(m.exams.A.s0.filter((_, i) => !m.examFresh[i])));
  assert.deepEqual([s.examOther.estate.all, s.examOther.frozenTwin.all, s.examOther.noMemory.all, s.examOther.lonePair.all], [n(m.exams.A.s1), n(m.exams.B.s1), n(m.exams.C.s1), n(m.exams.D.s1)]);
  assert.deepEqual(s.phase2.wrong, { headStart: 0, fromNothing: 0, writingNothing: 0 });
  assert.deepEqual([s.phase2.headStart.all, s.phase2.fromNothing.all, s.phase2.writingNothing.all], [n(m.phase2.A), n(m.phase2.D), n(m.phase2.E)]);
  assert.equal(s.phase2.headStart.fresh, n(m.phase2.A.filter((_, i) => m.phase2Fresh[i])));
  assert.deepEqual([s.lines, s.wrongLines, s.mismatches, s.phase1, s.meta], [m.lines, m.wrongLines, 0, m.phase1, null]);
  assert.deepEqual([s.old, s.fresh], [rec.old, rec.fresh]);
  for (const x of [null, {}, 7, { seed: 1 }]) assert.equal(summary(x), null);
  assert.deepEqual(summary({ ...rec, meta: { made: 'then' } }).meta, { made: 'then' });
});

test('one question followed through a run: learnt by the two small models alone, then used on the exam', async () => {
  const rec = await run(estate(1001), 1001, BODIES), t = trace(rec), p = plan(1001), m = read(rec);
  assert.ok(p.fresh.includes(t.kind), 'it is one of the NEW kinds'); assert.equal(t.seed, 1001);
  const i = p.phase2.findIndex((x) => x.q === t.learnt.q), row = rec.phase2A[i];
  assert.ok(i >= 0 && p.phase2[i].tool === t.kind && m.phase2.A[i] === true, 'a phase-2 question of that kind, agreed and right');
  assert.deepEqual(t.learnt.fired, row.fired); assert.equal(t.learnt.line, row.call); assert.equal(t.learnt.line, call(p.phase2[i])); assert.equal(t.learnt.toolSaid, p.phase2[i].answer);
  assert.ok(t.learnt.fired.every((f) => f.chamber !== 'big'), 'no big model was in the room');
  const j = p.exam.findIndex((x) => x.q === t.exam.q);
  assert.ok(j >= 0 && p.exam[j].tool === t.kind && m.exams.A.s0[j] === true && m.exams.C.s0[j] === false, 'an exam question of the same kind: right with the memory, wrong without');
  assert.deepEqual([t.exam.body, t.exam.withMemory, t.exam.noMemory, t.exam.toolSaid], ['s0', rec.exams.A.s0[j].reply, rec.exams.C.s0[j].reply, p.exam[j].answer]);
  assert.ok(t.exam.shown.length >= 1 && t.exam.shown.length <= SIZES.k && t.exam.shown.every((x) => rec.memories.A.some((l) => l.q === x.q && l.call === x.call)), 'what it was shown is lines of the estate\'s own memory');
  // it is the FIRST such question of the run, and a run with none gives nothing
  const first = p.phase2.findIndex((x, n) => p.fresh.includes(x.tool) && m.phase2.A[n] && p.exam.some((e, k) => e.tool === x.tool && m.exams.A.s0[k] && !m.exams.C.s0[k]));
  assert.equal(i, first);
  const flat = await run(estate(1001, { skill: { s0: [0.2, 0.2, 0.2], s1: [0.45, 0.45, 0.45] } }), 1001, BODIES);
  assert.equal(trace(flat), null, 'an estate that gained nothing from its memory has no such question');
  for (const x of [null, {}, 7, { seed: 1 }]) assert.equal(trace(x), null);
});

test('the same run twice: how many replies came back word for word', async () => {
  const rec = await run(estate(1001), 1001, BODIES), all = sameReplies(rec, rec);
  const replies = [rec.phase1, rec.phase2A, rec.phase2D, rec.phase2E].flat().reduce((t, r) => t + r.fired.length, 0) + 8 * 100 + 100;
  assert.deepEqual(all, { same: replies, of: replies });
  const two = structuredClone(rec); two.exams.A.s0[3].reply = 'something else'; two.raw.big[0].reply = 'x'; two.phase1[0].fired[0].reply = 'y';
  assert.deepEqual(sameReplies(rec, two), { same: replies - 3, of: replies });
  // the same words from another model, or to another question, are not the same reply
  const swapped = structuredClone(rec); [swapped.exams.B.s0[0].reply, swapped.exams.B.s0[1].reply] = ['one thing', 'another thing']; [swapped.exams.B.s0[1].reply, swapped.exams.B.s0[0].reply] = ['one thing', 'another thing'];
  assert.equal(sameReplies(rec, swapped).same, replies - 2);
  const other = await run(estate(1002), 1002, BODIES);
  assert.equal(sameReplies(rec, other), null, 'two runs of different seeds are not the same run twice');
  for (const x of [null, {}, 7]) { assert.equal(sameReplies(rec, x), null); assert.equal(sameReplies(x, rec), null); }
});

test('the state of the trial, read from what is on file', () => {
  const s = state();
  assert.deepEqual([s.v, s.claims.length, s.need.runs, s.kinds.length, s.sizes.perExam], ['kar-climb-rsi-state/1', 10, 3, 10, 10]);
  assert.equal(s.verdicts.length, 10); assert.equal(s.unread, 0);
  assert.ok(s.runs.every((r) => r !== null && r.mismatches === 0), 'every record on file reads, and says what the tools and the gate say');
  if (s.seal) { assert.equal(s.seal.holds, true, s.seal.wrong.join('; ')); assert.ok(s.runs.every((r) => s.seal.seeds.includes(r.seed))); }
  else assert.ok(s.verdicts.every((v) => v.pass === null && v.result === 'the trial is not sealed'));
  if (s.seal && !s.seal.random) assert.ok(s.seal.seeds.length === 0 && s.verdicts.every((v) => v.result === 'the public random number that sets the questions is not out yet'), 'sealed, and the questions are not known yet');
  assert.ok(s.practice.runs.every((r) => r !== null));
  assert.equal(s.nights, undefined, 'the nightly ledger grows every night, so nothing built from this state may count it');
});

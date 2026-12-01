// files.test.mjs — the papers of the RSI trial: the claims as written say what the judge rules by; the vendored
// files are the files they say they are; and the seal catches a change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEALED, fileHash, sealHash, now, check } from './seal.mjs';
import { summary } from './check.mjs';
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

test('the seal: it holds when nothing moved, and says what moved when something did', () => {
  const root = mkdtempSync(join(tmpdir(), 'rsi-seal-'));
  try {
    for (const f of SEALED) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text(f)); }
    assert.deepEqual(check(root), ['there is no seal on file']);
    const made = now(root), file = join(root, 'proof/SEAL.json'), put = (o) => writeFileSync(file, JSON.stringify(o));
    assert.deepEqual(Object.keys(made.files), SEALED); assert.equal(made.sha256, sealHash(made.files)); assert.deepEqual(made.seeds, seeds(made.sha256));
    assert.equal(made.seeds.length, 3); assert.deepEqual(made.bodies, { small: JSON.parse(text('proof/bodies.json')).small, big: JSON.parse(text('proof/bodies.json')).big });
    writeFileSync(file, '{ not json'); assert.deepEqual(check(root), ['the seal on file cannot be read']);
    put({ ...made, sealed: 'a time' }); assert.deepEqual(check(root), []);
    // the same files with the other kind of line end are the same files
    writeFileSync(join(root, 'proof/trial.mjs'), text('proof/trial.mjs').replace(/\n/g, '\r\n')); assert.deepEqual(check(root), []);
    // one letter of one sealed file
    writeFileSync(join(root, 'proof/trial.mjs'), text('proof/trial.mjs') + ' ');
    assert.deepEqual(check(root), ['proof/trial.mjs has changed since the seal', 'the seal\'s hash is not the hash of its files', 'the seeds on the seal are not the seeds its hash gives']);
    writeFileSync(join(root, 'proof/trial.mjs'), text('proof/trial.mjs')); assert.deepEqual(check(root), []);
    for (const f of SEALED) { const was = text(f); writeFileSync(join(root, f), was + '\n\n'); assert.ok(check(root).includes(`${f} has changed since the seal`), f); writeFileSync(join(root, f), was); }
    assert.deepEqual(check(root), []);
    // a sealed file that is gone, or cannot be read
    writeFileSync(join(root, 'proof/bodies.json'), '{ not json'); assert.deepEqual(check(root), ['a sealed file is missing or cannot be read']);
    writeFileSync(join(root, 'proof/bodies.json'), text('proof/bodies.json')); rmSync(join(root, 'proof/ask.mjs')); assert.deepEqual(check(root), ['a sealed file is missing or cannot be read']);
    writeFileSync(join(root, 'proof/ask.mjs'), text('proof/ask.mjs')); assert.deepEqual(check(root), []);
    // a seal that says something its files do not
    put({ ...made, sha256: 'f'.repeat(64) }); assert.deepEqual(check(root), ['the seal\'s hash is not the hash of its files']);
    put({ ...made, seeds: [1, 2, 3] }); assert.deepEqual(check(root), ['the seeds on the seal are not the seeds its hash gives']);
    put({ ...made, seeds: made.seeds.slice(0, 2) }); assert.deepEqual(check(root), ['the seeds on the seal are not the seeds its hash gives']);
    put({ ...made, bodies: { small: made.bodies.small, big: 'another' } }); assert.deepEqual(check(root), ['the models on the seal are not the models in bodies.json']);
    const fewer = { ...made.files }; delete fewer['proof/judge.mjs'];
    put({ ...made, files: fewer }); assert.deepEqual(check(root), ['proof/judge.mjs has changed since the seal', 'the seal does not cover the files it should']);
    put({ ...made, files: { ...made.files, 'proof/extra.mjs': 'x' } }); assert.deepEqual(check(root), ['the seal does not cover the files it should']);
    put({ v: 1 }); assert.equal(check(root).length, SEALED.length + 4, 'an empty seal is wrong in every way');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the summary of a run says what the judge read, by the names the page uses', async () => {
  const rec = await run(estate(1001), 1001, BODIES), s = summary(rec), m = read(rec), n = (xs) => xs.filter(Boolean).length;
  assert.deepEqual([s.seed, s.smallest, s.other, s.big, s.questions], [1001, 's0', 's1', 'big', { phase1: 40, phase2: 60, exam: 100 }]);
  assert.deepEqual([s.exam.estate.all, s.exam.frozenTwin.all, s.exam.noMemory.all, s.exam.lonePair.all, s.exam.bigRaw], [n(m.exams.A.s0), n(m.exams.B.s0), n(m.exams.C.s0), n(m.exams.D.s0), n(m.raw)]);
  for (const arm of ['estate', 'frozenTwin', 'noMemory', 'lonePair']) assert.equal(s.exam[arm].fresh + s.exam[arm].old, s.exam[arm].all);
  assert.deepEqual([s.examOther.estate, s.examOther.noMemory], [n(m.exams.A.s1), n(m.exams.C.s1)]);
  assert.deepEqual([s.phase2.headStart.all, s.phase2.fromNothing.all, s.phase2.writingNothing.all], [n(m.phase2.A), n(m.phase2.D), n(m.phase2.E)]);
  assert.equal(s.phase2.headStart.fresh, n(m.phase2.A.filter((_, i) => m.phase2Fresh[i])));
  assert.deepEqual([s.lines, s.wrongLines, s.mismatches, s.phase1, s.meta], [m.lines, m.wrongLines, 0, m.phase1, null]);
  assert.deepEqual([s.old, s.fresh], [rec.old, rec.fresh]);
  for (const x of [null, {}, 7, { seed: 1 }]) assert.equal(summary(x), null);
});

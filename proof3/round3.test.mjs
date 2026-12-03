// round3.test.mjs — round 3: its arms, its anchor, its judge (R1 to R5), and its papers. On a made-up estate and on
// made-up counts only: no model, and no made-up record ever leaves this file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import T, { ARMS, EXAMS, ANCHOR, CLONE, modelOf, anchored, phase, pairs, run, plan, blind } from './trial.mjs';
import J, { CLAIMS, read, rule, practice, verdicts, seeds } from './judge.mjs';
import { SEALED } from './seal-rules.mjs';
import { estate, BODIES, LEARNS } from '../proof/made-up.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..');
const text = (f) => readFileSync(join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
const made = async (seed) => { const stub = estate(seed, { skill: LEARNS }); return run((m, s, q) => stub(m, s, q), seed, BODIES); };
const RECS = await Promise.all([21, 22, 23].map(made));
const copy = (x) => JSON.parse(JSON.stringify(x));

test('the arms: four phase-2 pairs, five exams, and the clone pair is one model in two chambers', () => {
  assert.deepEqual(ARMS, ['D', 'K', 'KA', 'DA']); assert.deepEqual(EXAMS, ['C', 'D', 'K', 'KA', 'DA']);
  assert.deepEqual(pairs(['a', 'b']), { D: ['a', 'b'], K: ['a', 'a#2'], KA: ['a', 'a#2'], DA: ['a', 'b'] });
  assert.equal(CLONE, '#2'); assert.equal(modelOf('qwen2.5:0.5b#2'), 'qwen2.5:0.5b'); assert.equal(modelOf('llama3.2:1b'), 'llama3.2:1b'); assert.equal(modelOf(7), '7');
  assert.equal(ANCHOR.share, 0.15);
  for (const k of ['SIZES', 'kinds', 'ARMS', 'EXAMS', 'ANCHOR', 'CLONE', 'modelOf', 'plan', 'blind', 'system', 'gate', 'exam', 'anchored', 'phase', 'pairs', 'run']) assert.ok(k in T, k);
});

test('a run needs two different small models and a big one that is neither, each case on its own', async () => {
  const stub = estate(21, { skill: LEARNS }), ask = (m, s, q) => stub(m, s, q);
  for (const bodies of [{ small: ['s0'], big: 'big' }, { small: ['s0', 's0'], big: 'big' }, { small: ['s0', 's1'], big: 5 }, { small: ['s0', 's1'], big: '' }, { small: ['s0', 's1'], big: 's1' }, {}, null])
    await assert.rejects(run(ask, 21, bodies), /a run needs two different small models and a big one/, JSON.stringify(bodies));
});

test('the anchor: 9 of the 60 phase-2 questions, set by the seed alone', () => {
  const a = anchored(101), ids = new Set(plan(101).phase2.map((t) => t.id));
  assert.equal(a.length, 9); assert.equal(new Set(a).size, 9); assert.ok(a.every((x) => ids.has(x)));
  assert.deepEqual(anchored(101), a, 'the same seed, the same questions');
  assert.deepEqual([...a].sort(), a, 'in order');
  assert.notDeepEqual(anchored(102), a.map((x) => x.replace(/^1012/, '1022')), 'another seed deals other questions');
  assert.deepEqual(anchored('101'), anchored(101)); assert.deepEqual(anchored(-5), anchored(1));
});

test('phase: on an anchored question a wrong agreed call is stopped and a right one written; elsewhere both are written', async () => {
  const p = plan(31), tasks = p.phase2.slice(0, 4), [t0, t1, t2, t3] = tasks;
  const wrong = 'TOOL: add(1000001, 1)', right = (t) => `TOOL: ${t.tool}(${t.args.join(', ')})`;
  const say = { [t0.q]: wrong, [t1.q]: right(t1), [t2.q]: wrong, [t3.q]: 'no call' };
  const asked = [], ask = async (m, s, q) => { asked.push(m); return say[q]; };
  const anchor = new Set([t0.id, t1.id]), key = new Map(tasks.map((t) => [t.id, t.answer]));
  const out = await phase(ask, blind(tasks), ['m', 'm#2'], { anchor, key });
  assert.deepEqual(out.rows.map((r) => [r.vetoed, r.call !== null, r.by, r.with]), [[true, false, 'm#2', 'm'], [false, true, 'm#2', 'm'], [false, true, 'm#2', 'm'], [false, false, null, null]]);
  assert.deepEqual(out.memory.map((l) => l.q), [t1.q, t2.q]);
  assert.ok(asked.every((m) => m === 'm'), 'the second chamber asks the same model');
  const plain = await phase(ask, blind(tasks), ['m', 'm#2']);
  assert.deepEqual(plain.rows.map((r) => r.vetoed), [false, false, false, false], 'with no anchor nothing is stopped');
  assert.equal(plain.memory.length, 3);
  const none = await phase(async () => 'no call', blind(tasks.slice(0, 1)), ['m', 'm#2'], { anchor, key });
  assert.deepEqual(none.rows[0], { id: t0.id, fired: [{ chamber: 'm', reply: 'no call' }, { chamber: 'm#2', reply: 'no call' }], by: null, with: null, call: null, vetoed: false });
});

test('a whole run of a made-up estate: the judge replays it exactly, and copies write the wrong lines', () => {
  for (const r of RECS) {
    const m = read(r);
    assert.ok(m, 'it reads'); assert.equal(m.mismatches, 0);
    assert.equal(r.v, 'kar-climb-rsi-trial/3'); assert.deepEqual(r.anchor, anchored(r.seed)); assert.deepEqual(Object.keys(r.exams), EXAMS);
    assert.deepEqual(m.questions, { phase2: 60, exam: 100, anchored: 9 });
    assert.equal(m.wrong.D, 0, 'in this made-up world two makers never miss the same way');
    assert.ok(m.wrong.K > 0 && m.lines.K >= m.lines.KA && m.wrong.K >= m.wrong.KA);
    assert.equal(m.vetoes.D + m.vetoes.K, 0, 'only an anchored arm stops a line');
    assert.ok(m.vetoes.KA > 0 && m.vetoes.KA <= 9 && m.wrong.K - m.wrong.KA <= m.vetoes.KA + m.lines.K);
    assert.equal(m.sameDA, true);
    assert.deepEqual(Object.keys(m.exams), EXAMS); assert.ok(EXAMS.every((a) => m.exams[a].length === 100));
  }
});

test('the judge rules R1 to R5 on the made-up runs, and its words say its counts', () => {
  const v = Object.fromEntries(practice(RECS).map((x) => [x.id, x])), ms = RECS.map(read), tot = (f) => ms.reduce((t, m) => t + f(m), 0);
  assert.deepEqual(CLAIMS.map((c) => c.id), ['R1', 'R2', 'R3', 'R4', 'R5']);
  assert.equal(v.R1.pass, true); assert.ok(v.R1.result.includes(`the clone pair's memory holds ${tot((m) => m.lines.K)} lines, ${tot((m) => m.wrong.K)} of them wrong`));
  assert.ok(v.R3.result.endsWith(`the anchor stopped ${tot((m) => m.vetoes.KA)} of the clone pair's lines`));
  assert.equal(v.R4.pass, true); assert.ok(v.R4.result.startsWith('in 3 of 3 runs'));
  assert.equal(v.R5.pass, true); assert.ok(v.R5.result.endsWith('0 mismatches'));
  assert.ok(/^the exam, s0 alone: the diverse pair's memory right on \d+ of 300, the clone pair's memory on \d+; it won \d+ and lost \d+ of the questions where they differed$/.test(v.R2.result), v.R2.result);
  assert.equal(J.rule, rule); assert.equal(J.read, read); assert.equal(J.verdicts, verdicts); assert.equal(J.seeds, seeds);
});

// made-up counts for rule(): one run of n exam questions, with each arm right on the first so many
const row = (n, k) => Array.from({ length: n }, (_, i) => i < k);
const counts = (seed, { C = 0, D = 0, K = 0, KA = 0, DA = 0, lines = { D: 10, K: 100, KA: 90, DA: 10 }, wrong = { D: 0, K: 3, KA: 2, DA: 0 }, vetoes = { D: 0, K: 0, KA: 1, DA: 0 }, sameDA = true, mismatches = 0 } = {}) =>
  ({ seed, small: ['s0', 's1'], big: 'b', questions: { phase2: 60, exam: 100, anchored: 9 }, exams: { C: row(100, C), D: row(100, D), K: row(100, K), KA: row(100, KA), DA: row(100, DA) }, lines, wrong, vetoes, sameDA, mismatches });

test('the bars, at their edges', () => {
  const three = (o) => [1, 2, 3].map((s) => counts(s, o)), V = (o) => Object.fromEntries(rule(three(o)).map((x) => [x.id, x]));
  assert.equal(V({ wrong: { D: 0, K: 2, KA: 2, DA: 0 } }).R1.pass, false, '2 in 100 is not more than 2');
  assert.equal(V({ wrong: { D: 0, K: 3, KA: 2, DA: 0 } }).R1.pass, true);
  assert.equal(V({ lines: { D: 0, K: 0, KA: 0, DA: 0 }, wrong: { D: 0, K: 0, KA: 0, DA: 0 } }).R1.pass, false, 'no lines, nothing wrong');
  assert.equal(V({ K: 10, D: 12 }).R2.pass, true, '6 to 0 over three runs: 1 in 64');
  assert.equal(V({ K: 10, D: 11 }).R2.pass, false, '3 to 0: 1 in 8');
  assert.equal(V({ K: 10, D: 10 }).R2.pass, false);
  assert.equal(V({ K: 10, KA: 12 }).R3.pass, true); assert.equal(V({ K: 12, KA: 10 }).R3.pass, false);
  assert.equal(rule([counts(1), counts(2), counts(3, { sameDA: false })]).find((x) => x.id === 'R4').pass, false, 'one run where the anchor stopped a diverse line');
  assert.equal(rule([counts(1), counts(2), counts(3, { mismatches: 1 })]).find((x) => x.id === 'R5').pass, false);
  assert.equal(V({}).R1.result, "the clone pair's memory holds 300 lines, 9 of them wrong; the diverse pair's holds 30, 0 of them wrong");
});

test('nothing is ruled on before three whole runs of the same models, and garbage never throws', () => {
  const why = (x) => { const v = rule(x); assert.ok(v.every((c) => c.pass === null)); return v[0].result; };
  assert.equal(why([]), 'the runs have not been made'); assert.equal(why(null), 'the runs have not been made');
  assert.equal(why([counts(1), counts(2)]), '2 of 3 runs are on file');
  assert.equal(why([counts(1), counts(1), counts(2)]), 'the same run is on file twice');
  assert.equal(why([counts(1), null, counts(2)]), 'a record on file is not a whole run');
  assert.equal(why([counts(1), counts(2), { ...counts(3), big: 'other' }]), 'the runs were not made by the same models');
  assert.equal(why([counts(1), counts(2), { seed: 3 }]), 'a record on file is not a whole run');
  for (const g of [null, undefined, 5, 'x', {}, [], { seed: 21 }, { ...RECS[0], bodies: { small: ['s0', 's0'], big: 'big' } }, { ...RECS[0], seed: 99 }]) assert.equal(read(g), null);
  assert.equal(verdicts(RECS, null)[0].result, 'the trial is not sealed');
  assert.equal(verdicts(RECS, { sha256: 'a'.repeat(64), random: null })[0].result, 'the public random number that sets the questions is not out yet');
  assert.equal(verdicts(RECS, { sha256: 'a'.repeat(64), random: 'b'.repeat(64), bodies: BODIES })[0].result, 'a run on file is not one the seal named');
});

test('the exam is marked as round 1 marks it: right only when a tool call ran and landed on the answer', () => {
  // in the made-up world a reply is the right call, or a call that runs and is wrong: so right means "is the right call"
  for (const r of RECS) {
    const m = read(r), key = plan(r.seed).exam, call = (t) => `TOOL: ${t.tool}(${t.args.join(', ')})`;
    for (const arm of EXAMS) assert.deepEqual(m.exams[arm], r.exams[arm].map((x, i) => x.reply === call(key[i])), `${r.seed} ${arm}`);
  }
  const t = copy(RECS[0]), key = plan(t.seed).exam, right = `TOOL: ${key[0].tool}(${key[0].args.join(', ')})`;
  t.exams.C[0].reply = `ANSWER: ${key[0].answer}`; t.exams.C[1].reply = 'TOOL: nosuch(1)'; t.exams.C[2].reply = 'TOOL: is_prime(not a number)'; t.exams.C[3].reply = right;
  assert.deepEqual(read(t).exams.C.slice(0, 4), [false, false, false, key[3].answer === key[0].answer], 'an answer without a tool, no such tool, a tool that fails: all wrong');
});

test('read() refuses a record that is not a whole run of its seed, each way on its own', () => {
  const bad = [
    (r) => { r.bodies.small = ['s0']; }, (r) => { r.bodies.small = ['s0', '']; }, (r) => { r.bodies.small = ['s0', 's0']; },
    (r) => { r.bodies.big = ''; }, (r) => { r.bodies.big = 's1'; }, (r) => { r.seed = r.seed + 0.5; },
    (r) => { r.old = r.old.slice(1); }, (r) => { r.fresh = r.fresh.slice(1); },
    (r) => { r.phase2.D[0].id = 'x'; }, (r) => { r.phase2.K[0].fired = []; }, (r) => { r.exams.C[0].id = 'x'; },
  ];
  for (const [i, change] of bad.entries()) { const r = copy(RECS[0]); change(r); assert.equal(read(r), null, `case ${i}`); }
  assert.ok(read(copy(RECS[0])), 'and the record as made reads');
});

test('read() refuses wrong models by its own check, even when every reply matches the chambers those models give', () => {
  // a record shaped to the given models: each question answered once, by the arm's first chamber, so nothing is agreed,
  // nothing is written, and the replay finds nothing wrong. Only the check of the models can refuse it.
  const shaped = (bodies) => {
    const r = copy(RECS[0]), ch = pairs(bodies.small);
    r.bodies = bodies;
    for (const arm of ARMS) r.phase2[arm] = plan(r.seed).phase2.map((t) => ({ id: t.id, fired: [{ chamber: ch[arm][0], reply: 'no call' }], by: null, with: null, call: null, vetoed: false }));
    r.memories = { C: [], D: [], K: [], KA: [], DA: [] };
    return r;
  };
  assert.ok(read(shaped({ small: ['s0', 's1'], big: 'big' })), 'with the right models the shaped record reads');
  for (const bodies of [{ small: ['s0'], big: 'big' }, { small: ['s0', 's1', 's2'], big: 'big' }, { small: ['s0', ''], big: 'big' }, { small: ['', 's1'], big: 'big' },
    { small: ['s0', 's0'], big: 'big' }, { small: ['s0', 's1'], big: '' }, { small: ['s0', 's1'], big: 's0' }, { small: ['s0', 's1'], big: 's1' }])
    assert.equal(read(shaped(bodies)), null, JSON.stringify(bodies));
});

test('rule(): a run that is not a read() result is "not a whole run"; one that breaks the count "cannot be read"', () => {
  const ok = [counts(1), counts(2)], why = (x) => rule(x)[0].result;
  assert.equal(why([...ok, { ...counts(3), lines: undefined }]), 'a record on file is not a whole run', 'no lines');
  assert.equal(why([...ok, { ...counts(3), exams: undefined }]), 'a record on file is not a whole run', 'no exams');
  assert.equal(why([...ok, 'x']), 'a record on file is not a whole run');
  assert.equal(why([...ok, { ...counts(3), exams: {} }]), 'a record on file is not a whole run', 'exams with nothing in them');
  assert.equal(why([...ok, { ...counts(3), wrong: { D: 0, K: 1 } }]), 'a record on file is not a whole run', 'a count missing');
  assert.equal(why([...ok, { ...counts(3), vetoes: { D: 0, K: 0, KA: 0.5, DA: 0 } }]), 'a record on file is not a whole run', 'a count that is not whole');
  assert.equal(why([1, 2, 3].map((x) => ({ ...counts(x), small: undefined }))), 'a record on file cannot be read', 'whole in shape, but with no models to name');
});

test('a record changed after the run is caught: as a mismatch, or as not a whole run', () => {
  const r = copy(RECS[0]), m0 = read(r);
  r.anchor = r.anchor.slice(1); assert.equal(read(r).mismatches, m0.mismatches + 1, 'the anchor\'s questions');
  const k = copy(RECS[0]); k.phase2.K[0].call = 'TOOL: add(1, 1)'; assert.equal(read(k).mismatches, 1, 'a line the gate did not write');
  const v = copy(RECS[0]), at = v.phase2.KA.findIndex((x) => x.vetoed); v.phase2.KA[at].vetoed = false; assert.equal(read(v).mismatches, 1, 'a stop the record hides');
  const mem = copy(RECS[0]); mem.memories.D.push({ q: 'x', call: 'TOOL: add(1, 1)' }); assert.equal(read(mem).mismatches, 1);
  const c = copy(RECS[0]); c.memories.C = [{ q: 'x' }]; assert.equal(read(c).mismatches, 1, 'the no-memory exam had a memory');
  const swap = copy(RECS[0]); swap.phase2.D[0].fired[0].chamber = 's1'; assert.equal(read(swap), null, 'a reply from a chamber not in the arm');
  const cut = copy(RECS[0]); cut.phase2.DA.pop(); assert.equal(read(cut), null);
  const ex = copy(RECS[0]); ex.exams.K.pop(); assert.equal(read(ex), null);
  const ex2 = copy(RECS[0]); ex2.exams.KA[0].reply = 5; assert.equal(read(ex2), null);
  const long = copy(RECS[0]); long.phase2.K[0].fired.push({ chamber: 's0#3', reply: 'x' }); assert.equal(read(long), null, 'more replies than the arm has chambers');
});

test('round 3\'s papers: every claim on the page of claims, word for word; the rule broken on purpose is said; every run on Kaggle', () => {
  const claims = text('proof3/CLAIMS.md');
  for (const c of CLAIMS) assert.ok(claims.includes(`| ${c.id} | ${c.name} | ${c.bar} |`), c.id);
  assert.ok(claims.includes('**The clone pair BREAKS the gate\'s two-makers rule, on purpose.** It is never the estate\'s rule'));
  assert.ok(claims.includes('**Every round-3 run is made on Kaggle\'s free GPU (a Tesla T4), practice runs included.**'));
  assert.ok(claims.includes('**The anchor is a teacher\'s check.**') && claims.includes('## Changes after practice'));
  for (const f of SEALED) assert.ok(existsSync(join(ROOT, f)), `${f} is sealed and on file`);
  for (const f of ['proof3/CLAIMS.md', 'proof3/trial.mjs', 'proof3/judge.mjs', 'proof3/run.mjs', 'proof3/seal.mjs', 'proof3/seal-rules.mjs', 'proof2/trial.mjs', 'proof2/recall.mjs']) assert.ok(SEALED.includes(f), `${f} is sealed`);
  for (const f of readdirSync(HERE).filter((x) => /\.(mjs|md)$/.test(x) && x !== 'round3.test.mjs')) assert.ok(!/torus|[κφ◊]/i.test(text(`proof3/${f}`)), `${f} carries no private word`);
});

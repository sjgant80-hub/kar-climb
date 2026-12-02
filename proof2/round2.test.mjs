// round2.test.mjs — round 2's one change (recall.mjs), its judge (K11 added to round 1's ten), and its papers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import R, { THRESHOLD, alike, recall } from './recall.mjs';
import * as T2 from './trial.mjs';
import * as T1 from '../proof/trial.mjs';
import J2, { CLAIMS, K11, rule, verdicts, practice } from './judge.mjs';
import J1 from '../proof/judge.mjs';
import { SEALED } from './seal-rules.mjs';
import { estate, BODIES, FLAT } from '../proof/made-up.mjs';
import { recall as recall1 } from '../proof/vendor/reach/chambers.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..');
const text = (f) => readFileSync(join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');

test('alike: the share of words two questions have in common', () => {
  assert.equal(THRESHOLD, 0.7);
  assert.equal(alike('What is 3 plus 4?', 'What is 8 plus 9?'), 1, 'numbers are not words: the same kind is fully alike');
  assert.equal(alike('a b c d', 'a b c e'), 3 / 5);
  assert.equal(alike('a b c d e f g h i j', 'a b c d e f g h i k'), 9 / 11);
  assert.equal(alike('Apple, PIE!', 'apple pie'), 1, 'capitals and marks do not count');
  assert.equal(alike('', ''), 0); assert.equal(alike('a', ''), 0); assert.equal(alike(null, undefined), 0);
  assert.equal(alike('x y', 'y x'), 1);
});

test('recall: only truly alike questions are shown, most alike first, and nothing when none is', () => {
  const m = (q, call) => ({ q, call });
  const seven = 'a b c d e f g', mem = [
    m('a b c d e f g h i j', 'TOOL: one(1)'),           // 7/10 with "a b c d e f g": exactly the mark
    m('a b c d e f g h i j k', 'TOOL: two(2)'),         // 7/11: under it
    m('a b c d e f g', 'TOOL: three(3)'),               // the same question: never shown
    m('a b c d e f g x', 'TOOL: four(4)'),              // 7/8
    m('a b c d e f g y', 'TOOL: five(5)'),              // 7/8, written later than four
  ];
  assert.deepEqual(recall(mem, seven, 4).map((x) => x.call), ['TOOL: four(4)', 'TOOL: five(5)', 'TOOL: one(1)'], 'most alike first; a tie keeps the order written; the mark itself is enough; the same question is never shown');
  assert.deepEqual(recall(mem, seven, 2).map((x) => x.call), ['TOOL: four(4)', 'TOOL: five(5)'], 'at most k');
  assert.deepEqual(recall(mem, 'q r s t', 4), [], 'nothing alike: nothing shown');
  assert.deepEqual(recall(mem, seven, 0), []); assert.deepEqual(recall(mem, seven, -1), []); assert.deepEqual(recall(mem, seven, 1.5), []);
  for (const x of [null, undefined, 7, 'x', {}, [null], [{ q: 1, call: 'x' }], [{ q: 'a', call: 2 }]]) assert.deepEqual(recall(x, seven, 4), []);
  // the case round 1 lost on: a letter question after a memory of other kinds
  const old = [m('How many days are there between 2021-01-01 and 2021-03-01? Give the number only.', 'TOOL: days_between(2021-01-01, 2021-03-01)'),
    m('What is the sum of the digits of 4567? Give the number only.', 'TOOL: digit_sum(4567)')];
  const q = 'How many times does the letter s appear in the word moss? Give the number only.';
  assert.equal(recall1(old, q, 4).length, 2, 'round 1 showed both, by shared words'); assert.deepEqual(recall(old, q, 4), [], 'round 2 shows neither');
  assert.deepEqual(Object.keys(R).sort(), ['THRESHOLD', 'alike', 'recall']);
});

test('on the question maker\'s own questions, the mark keeps every same-kind pair and lets no other kind through', async () => {
  const { tonight } = await import('../proof/vendor/reach/tasks.mjs');
  const qs = tonight(424242, 600).filter((t) => t.tool !== 'sha256_8');
  let same = 0, sameKept = 0, other = 0, otherLet = 0;
  for (let i = 0; i < qs.length; i += 5) for (let j = i + 1; j < qs.length; j += 11) {
    const a = alike(qs[i].q, qs[j].q);
    if (qs[i].tool === qs[j].tool) { same++; if (a >= THRESHOLD) sameKept++; } else { other++; if (a >= THRESHOLD) otherLet++; }
  }
  assert.ok(same > 150 && other > 1500, `${same} same-kind pairs, ${other} other`);
  assert.equal(sameKept, same); assert.equal(otherLet, 0);
});

test('round 2\'s rules are round 1\'s but for the one change', () => {
  const a = text('proof2/trial.mjs').split('\n').filter((l) => !l.startsWith('//')), b = text('proof/trial.mjs').split('\n').filter((l) => !l.startsWith('//'));
  const norm = (l) => l.replace('../proof/vendor', './vendor');
  const differ = a.map(norm).filter((l) => !b.includes(l));
  assert.deepEqual(differ, ["import { sameCall, remember } from './vendor/reach/chambers.mjs';", "import { recall } from './recall.mjs';     // ROUND 2: the one change",
    "  return { v: 'kar-climb-rsi-trial/2', seed: p.seed, old: p.old, fresh: p.fresh, sizes: SIZES, bodies: { small, big },"]);
  for (const s of [1, 1001, 63065582]) assert.deepEqual(T2.plan(s), T1.plan(s), 'the same questions');
  assert.equal(T2.RAW_SYSTEM, T1.RAW_SYSTEM);
  const mem = [{ q: 'What is 3 plus 4? Give the number only.', call: 'TOOL: add(3, 4)' }, { q: 'Is 7 a prime number? Answer yes or no.', call: 'TOOL: is_prime(7)' }];
  assert.equal(T2.system(mem, 'What is 8 plus 9? Give the number only.'), T1.system([mem[0]], 'What is 8 plus 9? Give the number only.'), 'the same prompt when only the alike call is kept');
  assert.equal(T2.system(mem, 'How many times does the letter s appear in the word moss? Give the number only.'), T1.system([], 'x'), 'nothing alike: the bare tool menu');
});

// measured runs made by hand, as in round 1's tests: K11 compares phase-2 agreed-right counts on the new kinds
const bits = (n, r) => Array.from({ length: n }, (_, i) => i < r);
const M = (seed, head, none) => ({ seed, small: ['s0', 's1'], big: 'big', questions: { phase1: 8, phase2: 12, exam: 20 },
  exams: { A: { s0: bits(20, 10), s1: bits(20, 0) }, B: { s0: [...bits(10, 1), ...bits(10, 3)], s1: bits(20, 0) }, C: { s0: bits(20, 4), s1: bits(20, 0) }, D: { s0: bits(20, 8), s1: bits(20, 0) } },
  raw: bits(20, 2), examFresh: bits(20, 10), phase2Fresh: bits(12, 6),
  phase1: { right: 8, wrong: 0, bigFirst: 5, bigSecond: 4 },
  phase2: { A: [...bits(6, head), ...bits(6, 3)], D: [...bits(6, none), ...bits(6, 3)], E: [...bits(6, 1), ...bits(6, 3)], wrongA: 0, wrongD: 0, wrongE: 0 },
  lines: { A: 100, B: 8, D: 100 }, wrongLines: { A: 2, D: 2 }, mismatches: 0 });
const k11 = (runs) => rule(runs).find((v) => v.id === 'K11');

test('K11: at least as many, over the three runs; and nothing is ruled on when round 1\'s rule does not rule', () => {
  assert.deepEqual(CLAIMS.map((c) => c.id), [...J1.CLAIMS.map((c) => c.id), 'K11']);
  assert.equal(k11([M(1, 3, 3), M(2, 3, 3), M(3, 3, 3)]).pass, true, 'a tie is not hurt');
  assert.equal(k11([M(1, 4, 3), M(2, 3, 3), M(3, 3, 3)]).pass, true);
  assert.equal(k11([M(1, 2, 3), M(2, 3, 3), M(3, 3, 3)]).pass, false, 'one fewer is hurt');
  assert.equal(k11([M(1, 5, 3), M(2, 1, 3), M(3, 3, 3)]).pass, true, 'it is the three runs together: 9 against 9');
  assert.equal(k11([M(1, 6, 3), M(2, 3, 3), M(3, 3, 3)]).result, 'new kinds in phase 2, agreed and right: with the estate\'s earlier memory 12 of 18, starting from nothing 9');
  const ten = rule([M(1, 3, 3), M(2, 3, 3), M(3, 3, 3)]).slice(0, 10), one = J1.rule([M(1, 3, 3), M(2, 3, 3), M(3, 3, 3)]);
  assert.deepEqual(ten, one, 'the ten are round 1\'s verdicts, unchanged');
  for (const runs of [[], [M(1, 3, 3)], null, [M(1, 3, 3), M(1, 3, 3), M(2, 3, 3)]]) { const v = rule(runs); assert.equal(v.length, 11); assert.ok(v.every((x) => x.pass === null)); assert.equal(v[10].result, v[0].result); }
  assert.ok(K11.bar.includes('at least as often') && K11.bar.includes('counted over the three runs'));
});

test('verdicts that count, and practice: round 1\'s rules for which runs count, then K11', async () => {
  const H = '000003e8000003e9000003ea' + '0'.repeat(40), RND = 'e19eeeccf28becefbe14266e7e42ae4e7687b0389eca1c1d7ebfa7607a9ab881';
  const recs = []; for (const s of J2.seeds(H, RND)) recs.push(await T2.run(estate(s), s, BODIES));
  const v = verdicts(recs, { sha256: H, random: RND, bodies: BODIES });
  assert.equal(v.length, 11); assert.deepEqual(v, practice(recs));
  assert.ok(v.slice(0, 10).every((x, i) => x.id === J1.CLAIMS[i].id));
  assert.ok(verdicts(recs, null).every((x) => x.pass === null && x.result === 'the trial is not sealed'));
  assert.ok(verdicts([recs[0]], { sha256: H, random: RND, bodies: BODIES }).every((x) => x.pass === null && x.result === '1 of 3 runs are on file'));
  // the made-up estate's head start came only from showing phase-1 lines; round 2 shows them only when alike
  const flat = []; for (const s of J2.seeds(H, RND)) flat.push(await T2.run(estate(s, { skill: FLAT }), s, BODIES));
  assert.equal(practice(flat)[10].pass, true, 'an estate that gains nothing is at least not hurt');
});

test('round 2\'s papers: the claims as written are the claims judged, and the seal covers what can change a result', () => {
  const md = text('proof2/CLAIMS.md');
  for (const c of CLAIMS) assert.ok(md.includes(`| ${c.id} | ${c.name} | ${c.bar} |`), c.id);
  assert.ok(md.includes('The 70% was set from the question maker alone') && md.includes('This round does not replace it'));
  for (const f of ['proof2/CLAIMS.md', 'proof2/recall.mjs', 'proof2/trial.mjs', 'proof2/judge.mjs', 'proof2/run.mjs', 'proof2/seal-rules.mjs', 'proof/judge.mjs', 'proof/ask.mjs', 'proof/bodies.json', 'proof/vendor/reach/chambers.mjs']) assert.ok(SEALED.includes(f), f);
  assert.ok(!SEALED.some((f) => /SEAL\.json|BEACON\.json|runs\//.test(f)));
});

// format.test.mjs — the reader's check on the form of a reply (format.mjs): what counts as a bare call, that marking
// stays the judge's for every reply the judge marks right, and both rounds' numbers, tied to the judge's own marks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import F, { bare, forgiving, reread, form } from './format.mjs';
import { read } from '../proof/judge.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..');
const records = (dir) => readdirSync(join(ROOT, dir)).filter((f) => /^\d+\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(join(ROOT, dir, f), 'utf8')));
const R1 = records('proof/runs'), R2 = records('proof2/runs');

test('a bare call is a real tool\'s call on a line of its own, with no TOOL:, CALL: or ANSWER:', () => {
  assert.equal(bare('larger(8.34, 7.18)'), 'TOOL: larger(8.34, 7.18)');
  assert.equal(bare('  add(2, 3)  '), 'TOOL: add(2, 3)');
  assert.equal(bare('I would use\nmultiply(6, 7)'), 'TOOL: multiply(6, 7)', 'on a later line');
  assert.equal(bare('LARGER(1, 2)'), 'TOOL: LARGER(1, 2)', 'the tool name in capitals');
  for (const x of ['TOOL: add(2, 3)', 'CALL: add(2, 3)', 'tool = add(2, 3)', 'ANSWER: 5', 'nonsense(1, 2)', 'the larger(1, 2) one', '5', '', null, undefined, 42])
    assert.equal(bare(x), null, JSON.stringify(x));
  assert.equal(bare('TOOL: nosuch(1)\nlarger(1, 2)'), 'TOOL: larger(1, 2)', 'a TOOL: line to no real tool is no call, so a bare call after it counts');
  assert.equal(F.bare, bare); assert.equal(F.forgiving, forgiving); assert.equal(F.reread, reread); assert.equal(F.form, form);
});

test('forgiving marks a bare call as if TOOL: came first, and changes nothing else', () => {
  assert.equal(forgiving('TOOL: add(2, 3)', '5'), true, 'right stays right');
  assert.equal(forgiving('add(2, 3)', '5'), true, 'the form forgiven');
  assert.equal(forgiving('add(2, 3)', '6'), false, 'a wrong call stays wrong');
  assert.equal(forgiving('TOOL: add(2, 2)', '5'), false);
  assert.equal(forgiving('5', '5'), false, 'an answer worked out without a tool is still wrong');
  assert.equal(forgiving('ANSWER: 5', '5'), false);
  assert.equal(forgiving(null, '5'), false); assert.equal(forgiving(undefined, undefined), false);
});

test('strictly, it counts what the judge counts; with the form forgiven, both rounds as they are on file', () => {
  for (const [recs, want] of [[R1, { strict: { A: 243, B: 225, C: 86, D: 231 }, forgiven: { A: 244, B: 244, C: 189, D: 240 }, bare: { A: 12, B: 30, C: 151, D: 27 } }],
    [R2, { strict: { A: 270, B: 260, C: 89, D: 220 }, forgiven: { A: 271, B: 266, C: 182, D: 229 }, bare: { A: 12, B: 19, C: 142, D: 23 } }]]) {
    const ms = recs.map(read), f = form(recs, ms), s0 = ms[0].small[0];
    for (const arm of ['A', 'B', 'C', 'D']) assert.equal(f.strict[arm], ms.reduce((t, m) => t + m.exams[arm][s0].filter(Boolean).length, 0), `strict ${arm} is the judge's own count`);
    assert.deepEqual({ strict: f.strict, forgiven: f.forgiven, bare: f.bare }, want);
  }
  const t1 = form(R1, R1.map(read)).tests, t2 = form(R2, R2.map(read)).tests, pick = (v) => [v.a, v.b, v.wins, v.losses, v.pass];
  assert.deepEqual(pick(t1.K1), [189, 240, 74, 23, true]); assert.deepEqual(pick(t1.K4), [94, 94, 5, 5, false]);
  assert.deepEqual(pick(t1.K5), [189, 244, 76, 21, true]); assert.deepEqual(pick(t1.K8), [150, 244, 116, 22, true]);
  assert.deepEqual(pick(t2.K1), [182, 229, 92, 45, true]); assert.deepEqual(pick(t2.K4), [116, 121, 10, 5, false]);
  assert.deepEqual(pick(t2.K5), [182, 271, 101, 12, true]); assert.deepEqual(pick(t2.K8), [156, 271, 128, 13, true]);
  assert.deepEqual(Object.keys(t2), ['K1', 'K4', 'K5', 'K8']);
});

test('reread changes only the exams, for every small model', () => {
  const m = read(R2[0]), again = reread(R2[0], m), s1 = m.small[1];
  assert.deepEqual(Object.keys(again).sort(), Object.keys(m).sort());
  assert.deepEqual(again.phase2, m.phase2); assert.deepEqual(again.raw, m.raw); assert.equal(again.seed, m.seed);
  assert.equal(again.exams.C[s1].length, m.exams.C[s1].length);
  assert.ok(again.exams.C[m.small[0]].filter(Boolean).length > m.exams.C[m.small[0]].filter(Boolean).length, 'with no memory, forgiving the form gains');
  for (const arm of ['A', 'B', 'C', 'D']) for (const b of m.small) m.exams[arm][b].forEach((x, i) => { if (x) assert.equal(again.exams[arm][b][i], true, 'nothing the judge marks right is lost'); });
});

test('garbage gives nothing, and never throws', () => {
  const m = read(R2[0]), short = JSON.parse(JSON.stringify(R2[0]));
  short.exams.C[m.small[0]].pop();
  assert.equal(reread(short, m), null, 'an exam with a reply missing');
  assert.equal(reread({ seed: 'x' }, m), null); assert.equal(reread(R2[0], null), null); assert.equal(reread(null, null), null);
  for (const [a, b] of [[null, null], [[], []], [[R2[0]], []], [[R2[0]], [null]], ['x', 'y'], [[R2[0], R2[1]], [m]], [[R2[0]], [m, m]]]) assert.equal(form(a, b), null, JSON.stringify([a, b]).slice(0, 40));
  assert.equal(form([short], [m]), null);
});

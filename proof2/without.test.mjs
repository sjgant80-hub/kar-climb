// without.test.mjs — the reader's check (without.mjs): with nothing taken out it says what the judge says, claim by
// claim; with one run taken out it says exactly what falls; its bars are the judge's; and garbage gives nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import W, { SIGNED, tally, leans } from './without.mjs';
import { read, rule } from './judge.mjs';
import { BARS } from '../proof/judge.mjs';
import { ALPHA } from '../proof/vendor/climb/keep.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SEEDS = [66567800, 59911538, 84350309];
const real = SEEDS.map((s) => read(JSON.parse(readFileSync(join(HERE, 'runs', `${s}.json`), 'utf8'))));

// a made-up read() result: n exam questions and m phase-2 questions, each side right on the first so many
const row = (n, right) => Array.from({ length: n }, (_, i) => i < right);
function fake(seed, { C = 0, D = 0, A = 0, B = 0, raw = 0, E = 0, pD = 0, pA = 0, n = 100, m = 60 } = {}) {
  return { seed, small: ['s0', 's1'], big: 'b', exams: { A: { s0: row(n, A) }, B: { s0: row(n, B) }, C: { s0: row(n, C) }, D: { s0: row(n, D) } },
    raw: row(n, raw), examFresh: row(n, n), phase2Fresh: row(m, m), phase2: { A: row(m, pA), D: row(m, pD), E: row(m, E) } };
}

test('its bars and its claims are the judge\'s', () => {
  assert.equal(ALPHA, BARS.alpha, 'the sign test\'s own bar is the judge\'s bar');
  assert.deepEqual(SIGNED, ['K1', 'K2', 'K3', 'K4', 'K5', 'K8']);
  assert.equal(W.tally, tally); assert.equal(W.leans, leans); assert.deepEqual(W.SIGNED, SIGNED);
});

test('with nothing taken out, its counts are the judge\'s, claim by claim, on round 2\'s three runs', () => {
  const v = Object.fromEntries(rule(real).map((x) => [x.id, x])), t = tally(real);
  assert.equal(t.runs, 3);
  for (const k of SIGNED) {
    const m = v[k].result.match(/right on (\d+) of (\d+), .* on (\d+); it won (\d+) and lost (\d+) of/);
    assert.ok(m, `${k}: ${v[k].result}`);
    const [b, n, a, wins, losses] = m.slice(1).map(Number);
    assert.deepEqual({ a: t[k].a, b: t[k].b, n: t[k].n, wins: t[k].wins, losses: t[k].losses, pass: t[k].pass }, { a, b, n, wins, losses, pass: v[k].pass }, k);
  }
  const w = v.K9.result.match(/K1 pointed the right way in (\d+), K2 in (\d+), K3 in (\d+) and K4 in (\d+)/).slice(1).map(Number);
  assert.deepEqual(t.K9, { ways: { K1: w[0], K2: w[1], K3: w[2], K4: w[3] }, pass: v.K9.pass });
  assert.deepEqual(tally(real, []), t); assert.deepEqual(tally(real, undefined), t);
  assert.deepEqual(tally([null, ...real]), t, 'a missing record is passed over, not counted');
});

test('round 2, one run taken out at a time: exactly what falls', () => {
  assert.deepEqual(leans(real, SEEDS), { 66567800: ['K3', 'K9'], 59911538: ['K3', 'K4', 'K9'], 84350309: ['K4', 'K9'] });
  const t = tally(real, [84350309]);
  assert.equal(t.runs, 2);
  assert.deepEqual(t.K3, { a: 38, b: 48, n: 60, wins: 10, losses: 0, p: 0.0009765625, pass: true });
  assert.deepEqual(t.K4, { a: 75, b: 80, n: 100, wins: 10, losses: 5, p: 0.15087890625, pass: false });
  assert.deepEqual(t.K9, { ways: { K1: 2, K2: 2, K3: 2, K4: 1 }, pass: false });
  assert.deepEqual(tally(real, [66567800]).K3, { a: 50, b: 54, n: 60, wins: 10, losses: 6, p: 0.2272491455078125, pass: false });
  assert.deepEqual(leans(real, [999]), { 999: [] }, 'taking out a run that is not there takes nothing out');
  assert.deepEqual(leans(real, []), {});
});

test('the gap bar: K1 and K5 must win by ten in a hundred as well as by the sign test; the others need only the sign test', () => {
  const nine = tally([fake(1, { C: 5, D: 14, A: 14 })]), ten = tally([fake(1, { C: 5, D: 15, A: 15 })]);
  assert.deepEqual([nine.K1.wins, nine.K1.losses, nine.K1.pass, nine.K5.pass], [9, 0, false, false], 'nine more: the sign test passes, the gap does not');
  assert.deepEqual([ten.K1.pass, ten.K5.pass], [true, true], 'ten more in a hundred is enough');
  const k2 = tally([fake(1, { E: 0, pD: 5 })]).K2;
  assert.deepEqual([k2.wins, k2.losses, k2.p, k2.pass], [5, 0, 1 / 32, true], 'K2: 5 to 0 meets 1 in 32 exactly, and K2 has no gap bar');
  assert.equal(tally([fake(1, { E: 0, pD: 4 })]).K2.pass, false, '4 to 0 does not');
});

test('K9 with fewer runs: every run left must point the right way', () => {
  const right = fake(1, { C: 0, D: 20, E: 0, pD: 20, pA: 30, B: 10, A: 30 }), wrong = fake(2, { C: 20, D: 0, E: 20, pD: 0, pA: 0, B: 30, A: 10 });
  assert.deepEqual(tally([right]).K9, { ways: { K1: 1, K2: 1, K3: 1, K4: 1 }, pass: true }, 'one run left, and it points the right way');
  assert.deepEqual(tally([right, wrong]).K9, { ways: { K1: 1, K2: 1, K3: 1, K4: 1 }, pass: false });
  const tie = fake(3, { pD: 10, pA: 10 });
  assert.equal(tally([tie]).K9.ways.K3, 0, 'a tie does not point the right way');
});

test('garbage gives nothing, and never throws', () => {
  for (const g of [undefined, null, [], [5], [{ seed: 1, small: 'x' }], [{}], 'runs', [[]]]) assert.equal(tally(g), null, JSON.stringify(g));
  assert.equal(tally(real, SEEDS), null, 'every run taken out: nothing to count');
  assert.deepEqual(leans(null, SEEDS), {}); assert.deepEqual(leans([5], [5]), {});
  assert.deepEqual(leans([real[0]], [real[0].seed]), { [real[0].seed]: [] }, 'with the only run taken out there is nothing left to fall');
});

// judge.mjs — rules on the RSI trial from its records and nothing else. Pure, and it never throws on garbage.
//
// A record (trial.mjs run()) holds every reply a model gave and no answer. The judge makes the answer key again
// from the record's seed, runs every reply through the tools and the gate again, and counts. So the verdicts can be
// worked out by anyone, on any machine, with no model: in CI, and in the browser on the page.
//
//   read(record)            → what one run measured, or null when the record is not a whole run of that seed
//   rule(measured)          → the verdicts on what the runs measured (each one a read() result)
//   practice(records)       → rule() on any records: for practice runs, which are never counted
//   verdicts(records, seal) → the verdicts that count: only the runs the seal named, made by the sealed models
//   seeds(sealHash, random) → the seeds of the runs that count: from the seal's own hash and a public random number
//                             that did not exist when the seal was made, so nobody could pick them
//   BARS, NEED              the pass marks, fixed before the sealed runs
import { createHash } from 'node:crypto';
import { resolve, mark } from './vendor/reach/kernel.mjs';
import { remember } from './vendor/reach/chambers.mjs';
import { plan, gate } from './trial.mjs';
import { verdict } from './vendor/climb/keep.mjs';

export const BARS = {
  alpha: 1 / 32,        // every "better than" is an exact one-sided sign test on the questions where the two differ
  gap: 10,              // K1, K5: right on at least this many more in a hundred exam questions
  wrongLines: 2,        // K6: at most this many wrong lines in a hundred lines of memory
  sameWay: 2,           // K9: the same direction in at least this many of the runs
};
export const NEED = { runs: 3 };       // fewer whole runs than this and nothing is ruled on

const get = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };
const list = (x) => (Array.isArray(x) ? x : []);
const str = (x) => (typeof x === 'string' ? x : '');
const count = (xs) => xs.filter((x) => x === true).length;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// one reply on the exam: right only when the tool really ran and landed on the key's answer
const examRight = (reply, answer) => { const r = resolve(reply); return r.via === 'tool' && r.ok === true && mark(r, answer).right; };
// A model answering from its own weights is marked GENEROUSLY, so that it is never called wrong for how it put it:
// it is right when the key's answer is anywhere in what it said, as a whole word or number. Capital letters, commas
// inside a number and marks of emphasis do not count against it, and 3.50 is 3.5.
const tokens = (s) => String(s).toLowerCase().replace(/(\d),(?=\d{3}(?!\d))/g, '$1').match(/-?\d+(?:\.\d+)?|[a-z]+/g) || [];
const val = (t) => (/^-?\d+(?:\.\d+)?$/.test(t) ? Number(t) : t);
const rawRight = (reply, answer) => { const want = tokens(answer).map(val), said = tokens(reply).map(val); return said.some((_, i) => want.every((w, j) => said[i + j] === w)); };

// one phase, put through the gate again: per question, was a call agreed, was it right, how many big shots;
// the lines it would have written; and whether the record says what the gate says
function replay(rows, tasks, big, memoryIn) {
  const out = { agreed: [], right: [], big: [], lines: memoryIn.slice(), wrongLines: 0, mismatches: 0, whole: true };
  const rs = list(rows);
  if (rs.length !== tasks.length) { out.whole = false; return out; }
  for (const [i, t] of tasks.entries()) {
    const row = rs[i], fired = list(get(row, 'fired'));
    if (get(row, 'id') !== t.id || fired.length === 0 || fired.some((f) => str(get(f, 'chamber')) === '' || typeof get(f, 'reply') !== 'string')) { out.whole = false; return out; }
    const g = gate(fired), line = g ? remember(t.q, g.res) : null, ok = g !== null && mark(g.res, t.answer).right;
    if (!same([g ? g.by : null, g ? g.with : null, line ? line.call : null], [get(row, 'by'), get(row, 'with'), get(row, 'call')])) out.mismatches++;
    out.agreed.push(g !== null); out.right.push(ok);
    out.big.push(fired.filter((f) => f.chamber === big).length);
    if (line) { out.lines.push(line); if (!ok) out.wrongLines++; }
  }
  return out;
}

export function read(record) {
  const seed = get(record, 'seed'), small = list(get(get(record, 'bodies'), 'small')), big = str(get(get(record, 'bodies'), 'big'));
  if (small.length !== 2 || small.some((s) => str(s) === '') || small[0] === small[1] || big === '' || small.includes(big)) return null;
  const key = plan(seed);          // a seed that is not a whole number, 1 or more, is nobody's seed: the plan's own seed will not be it
  if (key.seed !== seed || !same(get(record, 'old'), key.old) || !same(get(record, 'fresh'), key.fresh)) return null;
  const one = replay(get(record, 'phase1'), key.phase1, big, []);
  if (!one.whole) return null;
  const twoA = replay(get(record, 'phase2A'), key.phase2, big, one.lines), twoD = replay(get(record, 'phase2D'), key.phase2, big, []), twoE = replay(get(record, 'phase2E'), key.phase2, big, []);
  if (!twoA.whole || !twoD.whole || !twoE.whole) return null;
  const memories = { A: twoA.lines, B: one.lines, C: [], D: twoD.lines };
  // the record must say what the gate says: phase by phase, and the four memories line for line
  const mismatches = one.mismatches + twoA.mismatches + twoD.mismatches + twoE.mismatches + ['A', 'B', 'C', 'D'].filter((arm) => !same(get(get(record, 'memories'), arm), memories[arm])).length;
  // the exams: each memory, each small model alone; and the big model from its own weights
  const sat = (rows, how) => { const rs = list(rows); return rs.length === key.exam.length && rs.every((r, i) => get(r, 'id') === key.exam[i].id && typeof get(r, 'reply') === 'string') ? rs.map((r, i) => how(r.reply, key.exam[i].answer)) : null; };
  const exams = {};
  for (const arm of ['A', 'B', 'C', 'D']) { exams[arm] = {}; for (const body of small) { const marks = sat(get(get(get(record, 'exams'), arm), body), examRight); if (marks === null) return null; exams[arm][body] = marks; } }
  const rawMarks = sat(get(get(record, 'raw'), big), rawRight);
  if (rawMarks === null) return null;
  const isFresh = (t) => key.fresh.includes(t.tool), half = Math.floor(key.phase1.length / 2);
  return { seed, small, big, questions: { phase1: key.phase1.length, phase2: key.phase2.length, exam: key.exam.length },
    exams, raw: rawMarks, examFresh: key.exam.map(isFresh), phase2Fresh: key.phase2.map(isFresh),
    phase1: { right: count(one.right), wrong: count(one.agreed) - count(one.right), bigFirst: sum(one.big.slice(0, half)), bigSecond: sum(one.big.slice(half)) },
    phase2: { A: twoA.right, D: twoD.right, E: twoE.right, wrongA: count(twoA.agreed) - count(twoA.right), wrongD: count(twoD.agreed) - count(twoD.right), wrongE: count(twoE.agreed) - count(twoE.right) },
    lines: { A: memories.A.length, B: memories.B.length, D: memories.D.length }, wrongLines: { A: one.wrongLines + twoA.wrongLines, D: twoD.wrongLines },
    mismatches };
}

// "b is better than a" on the same questions: the exact sign test, and the two counts
const versus = (a, b) => { const v = verdict(a, b, BARS.alpha); return { better: v.keep, wins: v.wins, losses: v.losses, a: v.championRight, b: v.challengerRight, n: a.length }; };
const pick = (marks, mask) => marks.filter((_, i) => mask[i]);
const say = (v, what, a, b) => `${what}: ${b} right on ${v.b} of ${v.n}, ${a} on ${v.a}; it won ${v.wins} and lost ${v.losses} of the questions where they differed`;

export const CLAIMS = [
  { id: 'K1', name: 'It teaches itself from nothing', bar: 'on the exam, the smallest model with the memory two small models wrote alone is right on at least 10 more in a hundred than with no memory, and luck would do that at most 1 time in 32' },
  { id: 'K2', name: 'Its own notes help it write more', bar: 'two small models alone, writing down what they agree on as they go, agree on a right call more often than the same two on the same questions writing nothing, and luck would do that at most 1 time in 32' },
  { id: 'K3', name: 'A head start helps it learn new things', bar: 'on the new kinds, the two small models with the estate\'s earlier memory agree on a right call more often than the same two starting from nothing, and luck would do that at most 1 time in 32' },
  { id: 'K4', name: 'It keeps improving after the big model leaves', bar: 'on exam questions of the new kinds, the estate\'s memory beats its frozen twin, which stopped learning when the big model left, and luck would do that at most 1 time in 32' },
  { id: 'K5', name: 'What it writes down makes it better at the job', bar: 'on the exam, the smallest model with the estate\'s own memory is right on at least 10 more in a hundred than with no memory, and luck would do that at most 1 time in 32' },
  { id: 'K6', name: 'It never saw the answers, and stayed clean', bar: 'at most 2 wrong lines in a hundred lines of memory, in the estate\'s memory and in the lone pair\'s' },
  { id: 'K7', name: 'It needs the big model less as it goes', bar: 'in phase 1 the big model fires fewer shots in the second half than in the first' },
  { id: 'K8', name: 'Small with the estate beats big without', bar: 'on the exam, the smallest model with the estate\'s memory beats the big model answering from its own weights, and luck would do that at most 1 time in 32' },
  { id: 'K9', name: 'It happens again', bar: 'K1, K2, K3 and K4 each point the same way in at least 2 of the 3 runs' },
  { id: 'K10', name: 'Anyone can check it', bar: 'every reply on record, put through the tools and the gate again by code, gives the same record: no mismatch' },
];

const wait = (result) => CLAIMS.map((c) => ({ ...c, pass: null, result }));

const isHash = (x) => /^[0-9a-f]{64}$/.test(str(x));

/** seeds(sealHash, random) → the seeds of the runs that count. They are read, eight letters at a time, off one hash
 *  made from two things: the seal's own hash, and a public random number that did not exist when the seal was made
 *  (the seal names which one). So nobody could pick the questions, not even by making the seal again and again.
 *  Either part missing or not a 64-letter hash → no seeds. */
export function seeds(sealHash, random) {
  const mixed = isHash(sealHash) && isHash(random) ? createHash('sha256').update(`${sealHash}:${random}`).digest('hex') : '';
  return [...new Set((mixed.match(/[0-9a-f]{8}/g) || []).map((c) => (parseInt(c, 16) % 99999999) + 1))].slice(0, NEED.runs);
}

/** verdicts(records, seal) → the verdicts that count. seal: { sha256, random, bodies: { small, big } }. A run of a
 *  seed the seal did not name, or made by other models than the sealed ones, and nothing is ruled on. */
export function verdicts(records, seal) {
  const wanted = seeds(get(seal, 'sha256'), get(seal, 'random')), bodies = [get(get(seal, 'bodies'), 'small'), get(get(seal, 'bodies'), 'big')];
  if (!isHash(get(seal, 'sha256'))) return wait('the trial is not sealed');
  if (wanted.length < NEED.runs) return wait('the public random number that sets the questions is not out yet');
  const runs = list(records).map(read), whole = runs.filter((r) => r !== null);
  if (whole.some((r) => !wanted.includes(r.seed))) return wait('a run on file is not one the seal named');
  if (whole.some((r) => !same([r.small, r.big], bodies))) return wait('a run on file was not made by the sealed models');
  return rule(runs);
}

/** practice(records) → what the judge makes of any records. For practice runs: never counted. */
export function practice(records) { return rule(list(records).map(read)); }

/** rule(measured) → the verdicts on what the runs measured (each one a read() result). Something in the list that
 *  is not what read() gives is "not a whole run", and nothing is ruled on. */
export function rule(measured) {
  try { return ruled(measured); } catch { return wait('a record on file is not a whole run'); }
}

function ruled(measured) {
  const runs = list(measured), whole = runs.filter((r) => r !== null && typeof r === 'object');
  const seen = new Set(whole.map((r) => r.seed));
  if (runs.length === 0) return wait('the runs have not been made');
  if (whole.length !== runs.length) return wait('a record on file is not a whole run');
  if (seen.size !== whole.length) return wait('the same run is on file twice');
  if (whole.length < NEED.runs) return wait(`${whole.length} of ${NEED.runs} runs are on file`);
  const bodies = (r) => JSON.stringify([r.small, r.big]);
  if (whole.some((r) => bodies(r) !== bodies(whole[0]))) return wait('the runs were not made by the same models');
  const s0 = whole[0].small[0], big = whole[0].big, cat = (f) => whole.flatMap(f), tot = (f) => sum(whole.map(f));
  // each claim's two sides, run by run, on the same questions
  const sides = {
    K1: (r) => [r.exams.C[s0], r.exams.D[s0]],
    K2: (r) => [r.phase2.E, r.phase2.D],
    K3: (r) => [pick(r.phase2.D, r.phase2Fresh), pick(r.phase2.A, r.phase2Fresh)],
    K4: (r) => [pick(r.exams.B[s0], r.examFresh), pick(r.exams.A[s0], r.examFresh)],
    K5: (r) => [r.exams.C[s0], r.exams.A[s0]],
    K8: (r) => [r.raw, r.exams.A[s0]],
  };
  const pooled = (k) => versus(cat((r) => sides[k](r)[0]), cat((r) => sides[k](r)[1]));
  const way = (k) => whole.filter((r) => { const v = versus(...sides[k](r)); return v.wins > v.losses; }).length;
  const k1 = pooled('K1'), k2 = pooled('K2'), k3 = pooled('K3'), k4 = pooled('K4'), k5 = pooled('K5'), k8 = pooled('K8');
  const gap = (v) => (v.b - v.a) * 100 >= BARS.gap * v.n;
  const linesA = tot((r) => r.lines.A), linesD = tot((r) => r.lines.D), wrongA = tot((r) => r.wrongLines.A), wrongD = tot((r) => r.wrongLines.D);
  const clean = (wrong, lines) => wrong * 100 <= BARS.wrongLines * lines;
  const first = tot((r) => r.phase1.bigFirst), second = tot((r) => r.phase1.bigSecond);
  const ways = ['K1', 'K2', 'K3', 'K4'].map(way), mismatches = tot((r) => r.mismatches);
  const out = {
    K1: { pass: k1.better && gap(k1), result: say(k1, `the exam, ${s0} alone`, 'no memory', 'the lone pair\'s memory') },
    K2: { pass: k2.better, result: say(k2, 'phase 2, the two small models alone, agreeing on a right call', 'writing nothing', 'writing as they go') },
    K3: { pass: k3.better, result: say(k3, 'new kinds in phase 2, the two small models, agreeing on a right call', 'starting from nothing', 'with the estate\'s earlier memory') },
    K4: { pass: k4.better, result: say(k4, `exam questions of the new kinds, ${s0} alone`, 'the frozen twin', 'the estate\'s memory') },
    K5: { pass: k5.better && gap(k5), result: say(k5, `the exam, ${s0} alone`, 'no memory', 'the estate\'s memory') },
    K6: { pass: clean(wrongA, linesA) && clean(wrongD, linesD), result: `the estate's memory holds ${linesA} lines, ${wrongA} of them wrong; the lone pair's holds ${linesD}, ${wrongD} of them wrong` },
    K7: { pass: second < first, result: `in phase 1 the big model fired ${first} shots in the first half and ${second} in the second` },
    K8: { pass: k8.better, result: say(k8, 'the exam', `${big} from its own weights`, `${s0} with the estate's memory`) },
    K9: { pass: ways.every((w) => w >= BARS.sameWay), result: `of ${whole.length} runs, K1 pointed the right way in ${ways[0]}, K2 in ${ways[1]}, K3 in ${ways[2]} and K4 in ${ways[3]}` },
    K10: { pass: mismatches === 0, result: `${whole.length} runs put through the tools and the gate again by code: ${mismatches} mismatches` },
  };
  return CLAIMS.map((c) => ({ ...c, pass: out[c.id].pass, result: out[c.id].result }));
}

export default { BARS, NEED, CLAIMS, read, rule, practice, verdicts, seeds };

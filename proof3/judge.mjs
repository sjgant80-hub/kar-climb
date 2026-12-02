// judge.mjs — ROUND 3's judge: rules on the round-3 records and nothing else. Pure, and it never throws on garbage.
//
//   read(record)            → what one run measured, or null when the record is not a whole run of that seed
//   rule(measured)          → the verdicts on R1 to R5 (each measured run a read() result)
//   practice(records)       → rule() on any records: for practice runs, which are never counted
//   verdicts(records, seal) → the verdicts that count: only the runs the seal named, made by the sealed models
//   seeds, BARS, NEED       round 1's: the seeds of the runs that count, the pass marks, and three runs
//
// The judge makes the answer key again from the seed, puts every reply through the tools, the gate and the anchor
// again, rebuilds each memory line by line, and marks every exam reply: right only when a tool call written after
// "TOOL:" ran and landed on the key's answer (round 1's marking, unchanged).
import { resolve, mark } from '../proof/vendor/reach/kernel.mjs';
import { remember } from '../proof/vendor/reach/chambers.mjs';
import { verdict } from '../proof/vendor/climb/keep.mjs';
import { seeds, BARS, NEED } from '../proof/judge.mjs';
import { plan, gate, anchored, pairs, ARMS, EXAMS } from './trial.mjs';

export { seeds, BARS, NEED };

export const CLAIMS = [
  { id: 'R1', name: 'Copies write wrong lines', bar: 'the clone pair\'s memory (K) holds more than 2 wrong lines in every 100 lines, counted over the three runs' },
  { id: 'R2', name: 'Different makers beat copies', bar: 'on the exam, the smallest model with the diverse pair\'s memory (D) beats it with the clone pair\'s memory (K), and luck would do that at most 1 time in 32' },
  { id: 'R3', name: 'A thin anchor rescues the copies', bar: 'on the exam, the smallest model with the anchored clone pair\'s memory (KA) beats it with the clone pair\'s memory (K), and luck would do that at most 1 time in 32' },
  { id: 'R4', name: 'The anchor sits idle where the makers differ', bar: 'in every run, the anchored diverse pair\'s memory (DA) is the diverse pair\'s (D), line for line' },
  { id: 'R5', name: 'Anyone can check it', bar: 'every reply on record, put through the tools, the gate and the anchor again by code, gives the same record: no mismatch' },
];

const get = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };
const list = (x) => (Array.isArray(x) ? x : []);
const str = (x) => (typeof x === 'string' ? x : '');
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const examRight = (reply, answer) => { const r = resolve(reply); return r.via === 'tool' && r.ok === true && mark(r, answer).right; };

// one arm of phase 2, put through the gate and the anchor again: the lines it writes, how many are wrong, how many
// the anchor stopped, and whether the record says what the gate says. Each reply must come from the arm's own chambers,
// in their order.
function replay(rows, tasks, chambers, anchor, key) {
  const out = { lines: [], wrong: 0, vetoes: 0, mismatches: 0, whole: true }, rs = list(rows);
  if (rs.length !== tasks.length) { out.whole = false; return out; }
  for (const [i, t] of tasks.entries()) {
    const row = rs[i], fired = list(get(row, 'fired'));
    if (get(row, 'id') !== t.id || fired.length === 0 || fired.length > chambers.length || fired.some((f, j) => get(f, 'chamber') !== chambers[j] || typeof get(f, 'reply') !== 'string')) { out.whole = false; return out; }
    const g = gate(fired), vetoed = g !== null && anchor.has(t.id) && !mark(g.res, key.get(t.id)).right, line = g && !vetoed ? remember(t.q, g.res) : null;
    if (!same([g ? g.by : null, g ? g.with : null, line ? line.call : null, vetoed], [get(row, 'by'), get(row, 'with'), get(row, 'call'), get(row, 'vetoed')])) out.mismatches++;
    if (vetoed) out.vetoes++;
    if (line) { out.lines.push(line); if (!mark(g.res, t.answer).right) out.wrong++; }
  }
  return out;
}

/** read(record) → what one round-3 run measured, or null when it is not a whole run of its seed. */
export function read(record) {
  try {
    const seed = get(record, 'seed'), small = list(get(get(record, 'bodies'), 'small')), big = str(get(get(record, 'bodies'), 'big'));
    if (small.length !== 2 || small.some((s) => str(s) === '') || small[0] === small[1] || big === '' || small.includes(big)) return null;
    const key = plan(seed);
    if (key.seed !== seed || !same(get(record, 'old'), key.old) || !same(get(record, 'fresh'), key.fresh)) return null;
    const ids = anchored(seed), anchor = new Set(ids), answers = new Map(key.phase2.map((t) => [t.id, t.answer])), ch = pairs(small);
    let mismatches = same(get(record, 'anchor'), ids) ? 0 : 1;
    const arms = {};
    for (const arm of ARMS) {
      const r = replay(get(get(record, 'phase2'), arm), key.phase2, ch[arm], arm.endsWith('A') ? anchor : new Set(), answers);
      if (!r.whole) return null;
      mismatches += r.mismatches + (same(get(get(record, 'memories'), arm), r.lines) ? 0 : 1);
      arms[arm] = r;
    }
    if (!same(get(get(record, 'memories'), 'C'), [])) mismatches++;
    const exams = {};
    for (const arm of EXAMS) {
      const rows = list(get(get(record, 'exams'), arm));
      if (rows.length !== key.exam.length || rows.some((r, i) => get(r, 'id') !== key.exam[i].id || typeof get(r, 'reply') !== 'string')) return null;
      exams[arm] = rows.map((r, i) => examRight(r.reply, key.exam[i].answer));
    }
    const pick = (f) => Object.fromEntries(ARMS.map((a) => [a, f(arms[a])]));
    return { seed, small, big, questions: { phase2: key.phase2.length, exam: key.exam.length, anchored: ids.length }, exams,
      lines: pick((r) => r.lines.length), wrong: pick((r) => r.wrong), vetoes: pick((r) => r.vetoes),
      sameDA: same(arms.DA.lines, arms.D.lines), mismatches };
  } catch { return null; }
}

const say = (v, what, a, b) => `${what}: ${b} right on ${v.challengerRight} of ${v.n}, ${a} on ${v.championRight}; it won ${v.wins} and lost ${v.losses} of the questions where they differed`;
const versus = (a, b) => ({ ...verdict(a, b, BARS.alpha), n: a.length });
const wait = (result) => CLAIMS.map((c) => ({ ...c, pass: null, result }));
// a read() result: every exam a list of marks, and whole-number counts of lines, wrong lines and stops for every arm
const isRun = (r) => EXAMS.every((a) => Array.isArray(get(get(r, 'exams'), a))) && ['lines', 'wrong', 'vetoes'].every((k) => ARMS.every((a) => Number.isInteger(get(get(r, k), a))));

/** rule(measured) → the verdicts on R1 to R5. Anything that is not a read() result is "not a whole run". */
export function rule(measured) {
  try { return ruled(measured); } catch { return wait('a record on file cannot be read'); }
}

function ruled(measured) {
  const runs = list(measured), whole = runs.filter(isRun);
  if (runs.length === 0) return wait('the runs have not been made');
  if (whole.length !== runs.length) return wait('a record on file is not a whole run');
  if (new Set(whole.map((r) => r.seed)).size !== whole.length) return wait('the same run is on file twice');
  if (whole.length < NEED.runs) return wait(`${whole.length} of ${NEED.runs} runs are on file`);
  if (whole.some((r) => !same([r.small, r.big], [whole[0].small, whole[0].big]))) return wait('the runs were not made by the same models');
  const s0 = whole[0].small[0], cat = (arm) => whole.flatMap((r) => r.exams[arm]), tot = (f) => sum(whole.map(f));
  const r2 = versus(cat('K'), cat('D')), r3 = versus(cat('K'), cat('KA'));
  const linesK = tot((r) => r.lines.K), wrongK = tot((r) => r.wrong.K), linesD = tot((r) => r.lines.D), wrongD = tot((r) => r.wrong.D);
  const idle = whole.filter((r) => r.sameDA).length, stopped = (arm) => tot((r) => r.vetoes[arm]), mismatches = tot((r) => r.mismatches);
  const out = {
    R1: { pass: wrongK * 100 > BARS.wrongLines * linesK, result: `the clone pair's memory holds ${linesK} lines, ${wrongK} of them wrong; the diverse pair's holds ${linesD}, ${wrongD} of them wrong` },
    R2: { pass: r2.keep, result: say(r2, `the exam, ${s0} alone`, 'the clone pair\'s memory', 'the diverse pair\'s memory') },
    R3: { pass: r3.keep, result: `${say(r3, `the exam, ${s0} alone`, 'the clone pair\'s memory', 'the anchored clone pair\'s memory')}; the anchor stopped ${stopped('KA')} of the clone pair's lines` },
    R4: { pass: idle === whole.length, result: `in ${idle} of ${whole.length} runs the anchored diverse pair's memory was the diverse pair's, line for line; the anchor stopped ${stopped('DA')} of the diverse pair's lines` },
    R5: { pass: mismatches === 0, result: `${whole.length} runs put through the tools, the gate and the anchor again by code: ${mismatches} mismatches` },
  };
  return CLAIMS.map((c) => ({ ...c, pass: out[c.id].pass, result: out[c.id].result }));
}

const isHash = (x) => /^[0-9a-f]{64}$/.test(str(x));
/** verdicts(records, seal) → the verdicts that count. seal: { sha256, random, bodies: { small, big } }. */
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

export default { CLAIMS, BARS, NEED, read, rule, practice, verdicts, seeds };

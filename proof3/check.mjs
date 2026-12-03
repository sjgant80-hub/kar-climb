// check.mjs — ROUND 3's checker: rules on what is on file under proof3/, with no model. Anyone can run it; CI runs it.
//
//   node proof3/check.mjs          prints the verdicts. Exit 1 only when something is WRONG with the evidence: the seal
//                                 does not hold, a record does not read, or a record does not say what the tools, the
//                                 gate and the anchor say. A claim that fails is a result, not a fault: it says FAIL.
//   node proof3/check.mjs --json   the same, as JSON (this is what the page is built from)
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { read, verdicts, practice, seeds, CLAIMS, BARS, NEED } from './judge.mjs';
import { ARMS, EXAMS, ANCHOR, SIZES } from './trial.mjs';
import { check, random } from './seal-rules.mjs';
import { plan } from './trial.mjs';
import { forgiving } from '../proof2/format.mjs';
import { verdict } from '../proof/vendor/climb/keep.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const records = (root, dir) => (existsSync(join(root, dir)) ? readdirSync(join(root, dir)).filter((f) => /^\d+\.json$/.test(f)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10)).map((f) => json(join(root, dir, f))) : []);

/** summary(record) → one run's counts for the page and the README, or null when it does not read. */
export function summary(record) {
  const m = read(record);
  if (!m) return null;
  const n = (xs) => xs.filter(Boolean).length;
  return { seed: m.seed, smallest: m.small[0], questions: m.questions, lines: m.lines, wrong: m.wrong, vetoes: m.vetoes, sameDA: m.sameDA,
    exam: Object.fromEntries(EXAMS.map((a) => [a, n(m.exams[a])])), mismatches: m.mismatches,
    meta: record.meta ? { mode: record.meta.mode, made: record.meta.made, replies: record.meta.replies, modelSeconds: record.meta.modelSeconds } : null };
}

/** form3(records) → a reader's check, never a verdict: the exam marked again with the form of a reply forgiven
 *  (proof2/format.mjs's forgiving: a bare call read as if "TOOL: " came first), and R2 and R3 counted again on those
 *  marks with the judge's sign test. null unless there are three whole runs. */
export function form3(records) {
  try {
    const recs = (Array.isArray(records) ? records : []).filter((r) => read(r) !== null);
    if (recs.length !== NEED.runs) return null;
    const marks = (arm) => recs.flatMap((r) => { const key = plan(r.seed).exam; return r.exams[arm].map((x, i) => forgiving(x.reply, key[i].answer)); });
    const sides = (a, b) => { const v = verdict(marks(a), marks(b), BARS.alpha); return { wins: v.wins, losses: v.losses, pass: v.keep }; };
    return { forgiven: Object.fromEntries(EXAMS.map((a) => [a, marks(a).filter(Boolean).length])), R2: sides('K', 'D'), R3: sides('K', 'KA') };
  } catch { return null; }
}

/** state(root) → everything the page says of round 3, worked out from what is on file under root/proof3. */
export function state(root = join(HERE, '..')) {
  const P = join(root, 'proof3'), sealFile = join(P, 'SEAL.json'), seal = existsSync(sealFile) ? json(sealFile) : null;
  const sealWrong = seal ? check(root) : [], rnd = seal ? random(root) : null, runs = records(P, 'runs'), prac = records(P, 'practice');
  const bodies = json(join(root, 'proof', 'bodies.json'));
  const pushed = seal && existsSync(join(P, 'seal-pushed.json')) ? json(join(P, 'seal-pushed.json')) : null;
  const noted = existsSync(join(P, 'run-notes.json')) ? json(join(P, 'run-notes.json')) : {};
  const notes = Object.fromEntries(runs.filter((r) => noted[r.seed] && typeof noted[r.seed].said === 'string').map((r) => [r.seed, noted[r.seed].said]));
  return { v: 'kar-climb-rsi-state/round3', round: 3, bars: BARS, need: NEED, claims: CLAIMS, arms: ARMS, exams: EXAMS, anchor: ANCHOR, sizes: SIZES,
    bodies: { small: bodies.small, big: bodies.big, digests: bodies.digests },
    seal: seal ? { sha256: seal.sha256, sealed: seal.sealed, beacon: seal.beacon, random: rnd, seeds: seeds(seal.sha256, rnd), bodies: seal.bodies, holds: sealWrong.length === 0, wrong: sealWrong,
      pushed: pushed ? { commit: pushed.commit, created: pushed.created, url: pushed.url } : null } : null,
    verdicts: verdicts(runs, seal ? { sha256: seal.sha256, random: rnd, bodies: seal.bodies } : null), runs: runs.map(summary), unread: runs.filter((r) => read(r) === null).length,
    notes, form: form3(runs), practice: { runs: prac.map(summary), verdicts: practice(prac) } };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const s = state();
  if (process.argv.includes('--json')) console.log(JSON.stringify(s));
  else {
    console.log(s.seal ? `seal ${s.seal.sha256.slice(0, 12)} · ${s.seal.holds ? 'holds' : 'DOES NOT HOLD: ' + s.seal.wrong.join('; ')} · ${s.seal.random ? 'the runs that count: seeds ' + s.seal.seeds.join(', ') : 'its random number (round ' + (s.seal.beacon || {}).round + ') is not on file yet'}` : 'not sealed yet');
    for (const r of [...s.runs, ...s.practice.runs].filter(Boolean)) console.log(`${s.runs.includes(r) ? 'run' : 'practice'} ${r.seed}: lines (wrong) D ${r.lines.D} (${r.wrong.D}) · K ${r.lines.K} (${r.wrong.K}) · KA ${r.lines.KA} (${r.wrong.KA}, ${r.vetoes.KA} stopped) · DA ${r.lines.DA} (${r.wrong.DA}, ${r.vetoes.DA} stopped) · exam C ${r.exam.C} D ${r.exam.D} K ${r.exam.K} KA ${r.exam.KA} DA ${r.exam.DA} · mismatches ${r.mismatches}`);
    for (const v of s.verdicts) console.log(`${v.id.padEnd(3)} ${v.pass === null ? 'not ruled on' : v.pass ? 'PASS' : 'FAIL'}  ${v.name} — ${v.result}`);
    if (s.practice.runs.length) for (const v of s.practice.verdicts) console.log(`  practice ${v.id} ${v.pass === null ? '-' : v.pass ? 'pass' : 'fail'}: ${v.result}`);
  }
  const faults = [];
  if (s.seal && !s.seal.holds) faults.push('the seal does not hold');
  if (s.unread) faults.push(`${s.unread} record(s) in proof3/runs do not read as whole runs`);
  if (s.runs.some((r) => r && r.mismatches)) faults.push('a record does not say what the tools, the gate and the anchor say');
  if (s.practice.runs.some((r) => r === null)) faults.push('a practice record does not read as a whole run');
  for (const f of faults) console.error('FAULT: ' + f);
  if (faults.length) process.exit(1);
}

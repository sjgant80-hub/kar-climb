// check.mjs — rule on the RSI trial from what is on file, with no model. Anyone can run it; CI runs it on every push.
//
//   node proof/check.mjs          prints the verdicts. Exit 1 only when something is WRONG with the evidence: the seal
//                                 does not hold, a record does not read, or a record does not say what the tools and
//                                 the gate say. A claim that fails is a result, not a fault: it exits 0 and says FAIL.
//   node proof/check.mjs --json   the same, as JSON (this is what the page is built from)
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { read, verdicts, practice, seeds, CLAIMS, BARS, NEED } from './judge.mjs';
import { summary, trace, sameReplies } from './tell.mjs';
import { SIZES, kinds } from './trial.mjs';
import { check, random } from './seal-rules.mjs';
// a reader's check, never a verdict (round 2's folder holds it; it reads both rounds): how much is the form of a reply
import { form } from '../proof2/format.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ruledNow = (runs, seal, rnd) => verdicts(runs, seal ? { sha256: seal.sha256, random: rnd, bodies: seal.bodies } : null);
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const records = (root, dir) => (existsSync(join(root, dir)) ? readdirSync(join(root, dir)).filter((f) => /^\d+\.json$/.test(f)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10)).map((f) => json(join(root, dir, f))) : []);

/** state(root) → everything the page and the README say, worked out from what is on file under root/proof. */
export function state(root = join(HERE, '..')) {
  const P = join(root, 'proof'), sealFile = join(P, 'SEAL.json'), seal = existsSync(sealFile) ? json(sealFile) : null;
  const sealWrong = seal ? check(root) : [], rnd = seal ? random(root) : null, runs = records(P, 'runs'), prac = records(P, 'practice'), again = records(P, 'again');
  const earlier = existsSync(join(P, 'earlier-seals.json')) ? json(join(P, 'earlier-seals.json')) : [];
  const bodies = json(join(P, 'bodies.json'));
  // GitHub's own record of when the seal's commit reached it (the gate run it started), when that is on file
  const pushed = seal && existsSync(join(P, 'seal-pushed.json')) ? json(join(P, 'seal-pushed.json')) : null;
  const traced = runs.map(trace).find((t) => t !== null);
  // what happened on the laptop while a run was being made, when something did (written by hand, with its evidence)
  const noted = existsSync(join(P, 'run-notes.json')) ? json(join(P, 'run-notes.json')) : {};
  const notes = Object.fromEntries(runs.filter((r) => noted[r.seed] && typeof noted[r.seed].said === 'string').map((r) => [r.seed, noted[r.seed].said]));
  return { v: 'kar-climb-rsi-state/1', bars: BARS, need: NEED, claims: CLAIMS, sizes: SIZES, kinds: kinds(),
    bodies: { small: bodies.small, big: bodies.big, digests: bodies.digests },
    seal: seal ? { sha256: seal.sha256, sealed: seal.sealed, beacon: seal.beacon, random: rnd, seeds: seeds(seal.sha256, rnd), bodies: seal.bodies, holds: sealWrong.length === 0, wrong: sealWrong,
      pushed: pushed ? { commit: pushed.commit, created: pushed.created, url: pushed.url } : null } : null,
    earlierSeals: earlier.map((s) => ({ sha256: s.sha256, sealed: s.sealed, replaced: s.replaced, why: s.why })),
    verdicts: ruledNow(runs, seal, rnd), runs: runs.map(summary), unread: runs.filter((r) => read(r) === null).length, trace: traced === undefined ? null : traced,
    notes,
    // once every run is ruled on: the exam marked again with the form of a reply forgiven (format.mjs)
    form: ruledNow(runs, seal, rnd).every((v) => v.pass !== null) ? form(runs, runs.map(read)) : null,
    practice: { runs: prac.map(summary), verdicts: practice(prac) },
    again: again.map((a) => ({ seed: a.seed, summary: summary(a), sameReplies: runs.some((r) => r.seed === a.seed) ? sameReplies(runs.find((r) => r.seed === a.seed), a) : null })) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const s = state();
  if (process.argv.includes('--json')) console.log(JSON.stringify(s));
  else {
    console.log(s.seal ? `seal ${s.seal.sha256.slice(0, 12)} · ${s.seal.holds ? 'holds' : 'DOES NOT HOLD: ' + s.seal.wrong.join('; ')} · ${s.seal.random ? 'the runs that count: seeds ' + s.seal.seeds.join(', ') : 'its random number (round ' + (s.seal.beacon || {}).round + ') is not on file yet'}` : 'not sealed yet');
    for (const r of s.runs.filter(Boolean)) console.log(`run ${r.seed}: exam (${r.smallest} alone, of ${r.questions.exam}) estate ${r.exam.estate.all} · frozen twin ${r.exam.frozenTwin.all} · no memory ${r.exam.noMemory.all} · lone pair ${r.exam.lonePair.all} · ${r.big} raw ${r.exam.bigRaw.all} · mismatches ${r.mismatches}`);
    for (const v of s.verdicts) console.log(`${v.id.padEnd(3)} ${v.pass === null ? 'not ruled on' : v.pass ? 'PASS' : 'FAIL'}  ${v.name} — ${v.result}`);
    if (s.practice.runs.length) console.log(`practice runs on file (never counted): ${s.practice.runs.filter(Boolean).map((r) => r.seed).join(', ')}`);
  }
  const faults = [];
  if (s.seal && !s.seal.holds) faults.push('the seal does not hold');
  if (s.unread) faults.push(`${s.unread} record(s) in proof/runs do not read as whole runs`);
  if (s.runs.some((r) => r && r.mismatches)) faults.push('a record does not say what the tools and the gate say');
  if (s.practice.runs.some((r) => r === null)) faults.push('a practice record does not read as a whole run');
  for (const f of faults) console.error('FAULT: ' + f);
  if (faults.length) process.exit(1);
}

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
import { check } from './seal.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const records = (dir) => (existsSync(join(HERE, dir)) ? readdirSync(join(HERE, dir)).filter((f) => /^\d+\.json$/.test(f)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10)).map((f) => JSON.parse(readFileSync(join(HERE, dir, f), 'utf8'))) : []);
const count = (xs) => xs.filter(Boolean).length;

/** summary(record) → the counts of one run a reader wants to see, or null. */
export function summary(record) {
  const m = read(record); if (!m) return null;
  const s0 = m.small[0], pick = (marks, mask, want) => marks.filter((_, i) => mask[i] === want);
  const exam = (arm) => ({ all: count(m.exams[arm][s0]), fresh: count(pick(m.exams[arm][s0], m.examFresh, true)), old: count(pick(m.exams[arm][s0], m.examFresh, false)) });
  const two = (marks) => ({ all: count(marks), fresh: count(pick(marks, m.phase2Fresh, true)), old: count(pick(marks, m.phase2Fresh, false)) });
  return { seed: m.seed, old: record.old, fresh: record.fresh, questions: m.questions, smallest: s0, other: m.small[1], big: m.big,
    exam: { estate: exam('A'), frozenTwin: exam('B'), noMemory: exam('C'), lonePair: exam('D'), bigRaw: count(m.raw) },
    examOther: { estate: count(m.exams.A[m.small[1]]), frozenTwin: count(m.exams.B[m.small[1]]), noMemory: count(m.exams.C[m.small[1]]), lonePair: count(m.exams.D[m.small[1]]) },
    phase1: m.phase1, phase2: { headStart: two(m.phase2.A), fromNothing: two(m.phase2.D), writingNothing: two(m.phase2.E), wrong: { headStart: m.phase2.wrongA, fromNothing: m.phase2.wrongD, writingNothing: m.phase2.wrongE } },
    lines: m.lines, wrongLines: m.wrongLines, mismatches: m.mismatches, meta: record.meta || null };
}

/** state() → everything the page and the README say, worked out from what is on file. */
export function state() {
  const sealFile = join(HERE, 'SEAL.json'), seal = existsSync(sealFile) ? JSON.parse(readFileSync(sealFile, 'utf8')) : null;
  const sealWrong = seal ? check() : [], runs = records('runs'), prac = records('practice'), again = records('again');
  const earlier = existsSync(join(HERE, 'earlier-seals.json')) ? JSON.parse(readFileSync(join(HERE, 'earlier-seals.json'), 'utf8')) : [];
  return { v: 'kar-climb-rsi-state/1', bars: BARS, need: NEED, claims: CLAIMS,
    seal: seal ? { sha256: seal.sha256, sealed: seal.sealed, seeds: seeds(seal.sha256), bodies: seal.bodies, holds: sealWrong.length === 0, wrong: sealWrong } : null,
    earlierSeals: earlier.map((s) => ({ sha256: s.sha256, sealed: s.sealed, replaced: s.replaced, why: s.why })),
    verdicts: verdicts(runs, seal), runs: runs.map(summary), unread: runs.filter((r) => read(r) === null).length,
    practice: { runs: prac.map(summary), verdicts: practice(prac) },
    again: again.map((a) => { const first = runs.find((r) => r.seed === a.seed), sum = summary(a); return { seed: a.seed, summary: sum, sameReplies: first ? sameReplies(first, a) : null }; }) };
}

// how many of a run's replies came back word for word the second time
function sameReplies(a, b) {
  const flat = (r) => [...['phase1', 'phase2A', 'phase2D', 'phase2E'].flatMap((p) => (r[p] || []).flatMap((row) => row.fired.map((f) => `${p}|${row.id}|${f.chamber}|${f.reply}`))),
    ...Object.entries(r.exams || {}).flatMap(([arm, by]) => Object.entries(by).flatMap(([body, rows]) => rows.map((x) => `exam|${arm}|${body}|${x.id}|${x.reply}`))),
    ...Object.entries(r.raw || {}).flatMap(([body, rows]) => rows.map((x) => `raw|${body}|${x.id}|${x.reply}`))];
  const A = flat(a), B = new Set(flat(b));
  return { same: A.filter((x) => B.has(x)).length, of: A.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const s = state();
  if (process.argv.includes('--json')) console.log(JSON.stringify(s));
  else {
    console.log(s.seal ? `seal ${s.seal.sha256.slice(0, 12)} · ${s.seal.holds ? 'holds' : 'DOES NOT HOLD: ' + s.seal.wrong.join('; ')} · the runs that count: seeds ${s.seal.seeds.join(', ')}` : 'not sealed yet');
    for (const r of s.runs.filter(Boolean)) console.log(`run ${r.seed}: exam (${r.smallest} alone, of ${r.questions.exam}) estate ${r.exam.estate.all} · frozen twin ${r.exam.frozenTwin.all} · no memory ${r.exam.noMemory.all} · lone pair ${r.exam.lonePair.all} · ${r.big} raw ${r.exam.bigRaw} · mismatches ${r.mismatches}`);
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

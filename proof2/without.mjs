// without.mjs — a READER'S CHECK on round 2, never a verdict. Pure, and it never throws on garbage.
//
// Only the judge (judge.mjs) rules, on the three sealed runs together. This file answers another question a reader
// may fairly ask of a pass: does it lean on one run? It counts each sign-test claim (K1, K2, K3, K4, K5, K8) over the
// runs that are left when some are taken out, with the judge's own sides, its own sign test (keep.mjs verdict) and
// its bars (keep.mjs's own bar is the judge's 1 in 32: a test holds that); and K9 by how many of the runs left point the right way on K1 to K4 (all of them must, when fewer than
// three are left, since K9 asks for at least 2 of 3). With nothing taken out its counts are the judge's: a test
// holds that, claim by claim, against the judge's own words.
//
//   tally(measured, out)     → { runs, K1..K5, K8: { a, b, n, wins, losses, p, pass }, K9: { ways, pass } }
//                              measured: read() results; out: the seeds to take out
//   leans(measured, seeds)   → for each seed: the claims that pass with every run but not with that run taken out
import { verdict } from '../proof/vendor/climb/keep.mjs';
import { BARS } from '../proof/judge.mjs';

const list = (x) => (Array.isArray(x) ? x : []);
const pick = (marks, mask) => marks.filter((_, i) => mask[i]);
// each claim's two sides, run by run, on the same questions: [the side it must beat, the side that must win]
// (copied from the judge's rule(); the test below holds them to the judge's own results)
const SIDES = {
  K1: (r, s0) => [r.exams.C[s0], r.exams.D[s0]],
  K2: (r) => [r.phase2.E, r.phase2.D],
  K3: (r) => [pick(r.phase2.D, r.phase2Fresh), pick(r.phase2.A, r.phase2Fresh)],
  K4: (r, s0) => [pick(r.exams.B[s0], r.examFresh), pick(r.exams.A[s0], r.examFresh)],
  K5: (r, s0) => [r.exams.C[s0], r.exams.A[s0]],
  K8: (r, s0) => [r.raw, r.exams.A[s0]],
};
export const SIGNED = Object.keys(SIDES);
const GAPPED = ['K1', 'K5'];

/** tally(measured, out) → the claims counted over the runs left once the seeds in out are taken out; null when no
 *  whole run is left or a run is not a read() result. */
export function tally(measured, out) {
  try {
    const gone = new Set(list(out)), runs = list(measured).filter((r) => r && !gone.has(r.seed));
    if (!runs.length) return null;          // a run that is not a read() result throws below, and is null
    const s0 = runs[0].small[0], res = { runs: runs.length };
    for (const k of SIGNED) {
      const a = runs.flatMap((r) => SIDES[k](r, s0)[0]), b = runs.flatMap((r) => SIDES[k](r, s0)[1]), v = verdict(a, b);
      const gap = !GAPPED.includes(k) || (v.challengerRight - v.championRight) * 100 >= BARS.gap * a.length;
      res[k] = { a: v.championRight, b: v.challengerRight, n: a.length, wins: v.wins, losses: v.losses, p: v.p, pass: v.keep && gap };
    }
    const ways = Object.fromEntries(['K1', 'K2', 'K3', 'K4'].map((k) => [k, runs.filter((r) => { const v = verdict(...SIDES[k](r, s0)); return v.wins > v.losses; }).length]));
    res.K9 = { ways, pass: Object.values(ways).every((w) => w >= Math.min(BARS.sameWay, runs.length)) };
    return res;
  } catch { return null; }
}

/** leans(measured, seeds) → { [seed]: ids } — the claims that pass with every run on file but would not meet the
 *  same bar with that one run taken out. Empty lists when nothing leans; {} when the runs cannot be counted. */
export function leans(measured, seeds) {
  const all = tally(measured);
  if (!all) return {};
  const ids = [...SIGNED, 'K9'].filter((k) => all[k].pass);
  return Object.fromEntries(list(seeds).map((s) => { const t = tally(measured, [s]); return [s, t ? ids.filter((k) => !t[k].pass) : []]; }));
}

export default { SIGNED, tally, leans };

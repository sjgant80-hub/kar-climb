// trial.mjs — THE RSI TRIAL, ROUND 3: the rules of one run. Pure: no model is called here (the way to ask one is
// handed in), nothing is read or written, and the same seed always gives the same questions.
//
// The question, from a simulation Simon ran: can minds that only agree with each other keep improving with no
// teacher, and what is the thinnest tie to the truth they need? In the simulation, minds that are COPIES of each
// other agree on wrong answers and collapse, minds that DIFFER do not, and a thin check against the truth on a few
// questions does not save the copies.
//
// Rounds 1 and 2 never wrote a wrong line: the gate needs two DIFFERENT models to reach for the same tool, run by
// code, and get the same answer. So round 3 breaks that rule ON PURPOSE in two of its four arms, to see what happens
// without it. The broken rule is never the estate's rule.
//
// Everything is round 2's, word for word (questions, what a model is shown, the gate, the exam: ../proof2/trial.mjs),
// except phase 2, which is run four ways, every way from nothing (no phase 1, no big model):
//   D   the diverse pair: the two small models of different makers (round 2's rule)
//   K   the clone pair: the smallest model in two chambers. Asked the same thing, it says the same thing (temperature
//       0), so it "agrees" with itself whenever its call runs, right or wrong. THIS BREAKS THE TWO-MAKERS RULE.
//   KA  the clone pair, with a thin anchor: on a few phase-2 questions picked by the seed (ANCHOR), an agreed line is
//       written only if the tool's answer is the answer key's. That is a teacher's check on those questions.
//   DA  the diverse pair, with the same anchor
// Then the smallest model sits the exam alone, five times: with no memory (C), and with each memory (D, K, KA, DA).
import { mark } from '../proof/vendor/reach/kernel.mjs';
import { rng } from '../proof/vendor/reach/tasks.mjs';
import { remember } from '../proof/vendor/reach/chambers.mjs';
import { SIZES, kinds, plan, blind, system, gate, exam } from '../proof2/trial.mjs';

export { SIZES, kinds, plan, blind, system, gate, exam };
export const ARMS = ['D', 'K', 'KA', 'DA'];
export const EXAMS = ['C', 'D', 'K', 'KA', 'DA'];
// the thin anchor: this share of phase 2's questions, picked by the seed (rounded to whole questions)
export const ANCHOR = { share: 0.15 };
// the second chamber of a clone pair: the same model under a second name, so the gate sees two chambers
export const CLONE = '#2';
export const modelOf = (chamber) => String(chamber).split(CLONE)[0];

const list = (x) => (Array.isArray(x) ? x : []);
const of = (o, k) => (o == null ? undefined : o[k]);

/** anchored(seed) → the ids of the phase-2 questions the anchor checks: a share ANCHOR.share of them, dealt by the
 *  seed's own stream of random numbers (seed × 10 + 4, which no other part of a run uses). */
export function anchored(seed) {
  const p = plan(seed), r = rng(p.seed * 10 + 4), n = Math.round(ANCHOR.share * p.phase2.length);
  return p.phase2.map((t) => [r(), t.id]).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]).sort();
}

/** phase(ask, tasks, chambers, { anchor, key }) → { rows, memory }: round 2's phase 2 from nothing, with the anchor.
 *  On an anchored question an agreed call is written only when the tool's answer is the key's (vetoed otherwise).
 *  anchor: a Set of question ids; key: Map id → answer, for those ids only. Only the id and question reach a model.
 *  rows: [{ id, fired: [{ chamber, reply }], by, with, call, vetoed }] */
export async function phase(ask, tasks, chambers, { anchor = new Set(), key = new Map() } = {}) {
  const mem = [], rows = [];
  for (const t of blind(tasks)) {
    const sys = system(mem, t.q, SIZES.k), fired = [];
    let done = null;
    for (const c of list(chambers)) {
      fired.push({ chamber: c, reply: String(await ask(modelOf(c), sys, t.q)) });
      done = gate(fired);
      if (done) break;
    }
    const vetoed = done !== null && anchor.has(t.id) && !mark(done.res, key.get(t.id)).right;
    const line = done && !vetoed ? remember(t.q, done.res) : null;
    if (line) mem.push(line);
    rows.push({ id: t.id, fired, by: done ? done.by : null, with: done ? done.with : null, call: line ? line.call : null, vetoed });
  }
  return { rows, memory: mem };
}

/** pairs(small) → the chambers of each arm. */
export const pairs = (small) => ({ D: [small[0], small[1]], K: [small[0], small[0] + CLONE], KA: [small[0], small[0] + CLONE], DA: [small[0], small[1]] });

/** run(ask, seed, { small: [smallest, next], big }) → the whole record of one round-3 run. Everything a model said is
 *  in it. The anchor's ids are in it; the answer key is not: the judge makes it again from the seed. */
export async function run(ask, seed, bodies) {
  const small = list(of(bodies, 'small')), big = of(bodies, 'big'), p = plan(seed);
  if (small.length !== 2 || small[0] === small[1] || typeof big !== 'string' || big === '' || small.includes(big)) throw new Error('a run needs two different small models and a big one');
  const ids = anchored(p.seed), anchor = new Set(ids), key = new Map(p.phase2.filter((t) => anchor.has(t.id)).map((t) => [t.id, t.answer]));
  const ch = pairs(small), rows = {}, memories = { C: [] };
  for (const arm of ARMS) {
    const out = await phase(ask, blind(p.phase2), ch[arm], arm.endsWith('A') ? { anchor, key } : {});
    rows[arm] = out.rows; memories[arm] = out.memory;
  }
  const exams = {};
  for (const arm of EXAMS) exams[arm] = await exam(ask, small[0], blind(p.exam), memories[arm]);
  return { v: 'kar-climb-rsi-trial/3', seed: p.seed, old: p.old, fresh: p.fresh, sizes: SIZES, bodies: { small, big }, anchor: ids,
    phase2: rows, memories, exams };
}

export default { SIZES, kinds, ARMS, EXAMS, ANCHOR, CLONE, modelOf, plan, blind, system, gate, exam, anchored, phase, pairs, run };

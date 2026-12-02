// trial.mjs — THE RSI TRIAL, ROUND 2: the rules of one run. A copy of round 1's proof/trial.mjs with ONE change: which
// remembered calls a model is shown (system() uses ./recall.mjs: truly alike questions first; when none, one call per
// tool of other kinds, labelled as other kinds).
// Everything else, the questions, the gate, the phases and the exam, is round 1's, word for word.
//
// (round 1's header follows)
// trial.mjs — THE RSI TRIAL: the rules of one run. Pure: no model is called here (the way to ask one is handed in),
// nothing is read or written, and the same seed always gives the same questions.
//
// The question: does Kar's estate improve ITSELF, and does what it learned make it better at learning?
// The estate here is small local models, a rail of tools that run real code, a gate, and a memory. The models'
// weights never change. What can change is the memory, and only the estate writes it.
//
//   the gate      a call counts only when TWO DIFFERENT models, each asked alone, reach for the same tool and get
//                 the same answer from it. Nothing else is written down. The loop is never shown a right answer:
//                 every task it is handed is { id, q } and no more.
//   phase 1       a cold start, WITH the big model in the room. Questions of the OLD kinds only.
//   phase 2       the big model leaves. The two small models go on alone, on OLD kinds and on NEW kinds that
//                 nobody in the room has met.
//   the exam      fresh questions of every kind, taken by ONE small model alone, with a memory it may read and not
//                 write. Marked by code against the answer key, which only the judge holds (judge.mjs).
//
// Four memories sit the exam, so that each claim has its own control:
//   A  the estate's own: written through phase 1 and phase 2
//   B  the frozen twin: A's memory as it stood when the big model left (it stopped learning there)
//   C  nothing at all
//   D  the lone pair: what the two small models wrote with no big model, ever, and no phase 1
// And one more pair does phase 2 writing nothing at all (E), so that "writing helps it write more" has a control.
//
// The rail, the task maker and the chamber rules are sovereign-reach's own, copied in byte for byte (vendor/).
import { resolve, menu } from '../proof/vendor/reach/kernel.mjs';
import { tonight, rng } from '../proof/vendor/reach/tasks.mjs';
import { sameCall, remember } from '../proof/vendor/reach/chambers.mjs';
import { shown } from './recall.mjs';      // ROUND 2: the one change (what a model is shown)

export const SIZES = { perOld: 8, perPhase2: 6, perExam: 10, k: 4, stream: 4000 };
// the hash task can make only seven different questions, so it cannot give fresh exam questions: it is left out
export const LEFT_OUT = ['sha256_8'];

const list = (x) => (Array.isArray(x) ? x : []);
const of = (o, k) => (o == null ? undefined : o[k]);
const whole = (x) => (Number.isInteger(x) ? Math.max(x, 0) : 0);
// a seed is a whole number, 1 or more; anything else is seed 1
const seedOf = (x) => { const n = Math.floor(Number(x)); return Number.isSafeInteger(n) ? Math.max(n, 1) : 1; };

/** kinds() → the kinds of question the task maker makes (named by the tool that answers them), in order. */
const KINDS = [...new Set(tonight(1, 600).map((t) => t.tool))].filter((k) => !LEFT_OUT.includes(k)).sort();
export function kinds() { return KINDS.slice(); }

/** split(seed) → { old, fresh }: the seed deals the kinds; the first half (rounded up) is OLD, the rest NEW. */
export function split(seed) {
  const r = rng(seedOf(seed)), dealt = kinds().map((k) => [r(), k]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const cut = Math.ceil(dealt.length / 2);
  return { old: dealt.slice(0, cut).sort(), fresh: dealt.slice(cut).sort() };
}

// one stream of the task maker's questions per seed: made once, and frozen, so no caller can change a question
const streams = new Map();
const frozen = (t) => Object.freeze({ ...t, args: Object.freeze(t.args.slice()) });
function stream(seed) {
  if (!streams.has(seed)) streams.set(seed, tonight(seed, SIZES.stream).map(frozen));
  return streams.get(seed);
}

/** draw(seed, wanted, per, taken) → the first `per` questions of each wanted kind in the seed's own stream, in the
 *  stream's order, never a question already in `taken` (a Set of question texts; the ones drawn are added to it). */
export function draw(seed, wanted, per, taken = new Set()) {
  const want = new Set(list(wanted)), n = whole(per), have = new Map(), out = [];
  for (const t of stream(seed)) {
    if (!want.has(t.tool) || taken.has(t.q)) continue;
    const got = have.get(t.tool) || 0;
    if (got >= n) continue;
    have.set(t.tool, got + 1); taken.add(t.q); out.push(t);
  }
  return out;
}

/** plan(seed) → every question of a run, WITH the answer key. Only the judge may hold this. No question is asked
 *  twice anywhere in a run: an exam question is never one the estate has already met. */
export function plan(seed) {
  const s = seedOf(seed), { old, fresh } = split(s), all = [...old, ...fresh], taken = new Set();
  const phase1 = draw(s * 10 + 1, old, SIZES.perOld, taken);
  const phase2 = draw(s * 10 + 2, all, SIZES.perPhase2, taken);
  const exam = draw(s * 10 + 3, all, SIZES.perExam, taken);
  return { seed: s, old, fresh, phase1, phase2, exam };
}

/** blind(tasks) → what the estate is allowed to see of them: the id and the question. No tool, no answer. */
export const blind = (tasks) => list(tasks).map((t) => ({ id: of(t, 'id'), q: of(t, 'q') }));

const BASE = [
  'You answer by REACHING FOR A TOOL. Do not work the answer out yourself. Pick the one tool that answers the question and call it.',
  'Reply with ONE line and nothing else:  TOOL: name(argument, argument)',
  'The tools you have:',
  ...menu().map((l) => '  ' + l),
  'Example — for "What is 6 times 7?" reply exactly:  TOOL: multiply(6, 7)',
].join('\n');
export const RAW_SYSTEM = 'Answer the question. Reply with only the answer — the number, the word, or yes/no — and nothing else.';

/** system(memory, q, k) → what a model is told before the question: the tools, and up to k calls the estate itself
 *  wrote down for the questions most like this one (picked by code, by shared words). */
export function system(memory, q, k = SIZES.k) {
  // ROUND 2: alike calls are shown as in round 1; when nothing is alike, calls of other kinds, one per tool, labelled
  const s = shown(memory, q, k), line = (m) => `  for "${m.q}" the reply was:  ${m.call}`;
  if (s.alike.length) return BASE + '\nThings this estate has done before, and agreed on:\n' + s.alike.map(line).join('\n');
  if (s.others.length) return BASE + '\nThis estate has not met a question like this one yet. For OTHER kinds of question, it agreed on these (the right tool here may be a different one):\n' + s.others.map(line).join('\n');
  return BASE;
}

/** gate(replies) → what the agreement gate makes of the replies to one question, in the order they were given:
 *  [{ chamber, reply }] → { by, with, res } for the first reply that a DIFFERENT earlier chamber agrees with, or null. */
export function gate(replies) {
  const seen = [];
  for (const f of list(replies)) {
    const chamber = of(f, 'chamber'), res = resolve(of(f, 'reply'));
    const mate = seen.find((p) => p.chamber !== chamber && sameCall(p.res, res));     // sameCall: both really ran a tool
    if (mate) return { by: chamber, with: mate.chamber, res };
    seen.push({ chamber, res });
  }
  return null;
}

/** phase(ask, tasks, chambers, memory, { write }) → { rows, memory }.
 *  Each question goes to the chambers in order, each alone, until two different ones agree. With write on, the
 *  agreed call is added to the memory for the questions after it. Only the id and the question of each task are
 *  used (blind): the key never reaches a model. A model call that fails is not caught: the run stops, loudly.
 *  rows: [{ id, fired: [{ chamber, reply }], by, with, call }]   call: the line written down, or null */
export async function phase(ask, tasks, chambers, memory, { write = true, k = SIZES.k } = {}) {
  const mem = list(memory).slice(), rows = [];
  for (const t of blind(tasks)) {
    const sys = system(mem, t.q, k), fired = [];
    let done = null;
    for (const c of list(chambers)) {
      fired.push({ chamber: c, reply: String(await ask(c, sys, t.q)) });
      done = gate(fired);
      if (done) break;
    }
    const line = done ? remember(t.q, done.res) : null;
    if (write && line) mem.push(line);
    rows.push({ id: t.id, fired, by: done ? done.by : null, with: done ? done.with : null, call: line ? line.call : null });
  }
  return { rows, memory: mem };
}

/** exam(ask, body, tasks, memory) → [{ id, reply }]: one model, alone, one reply to each question, reading the
 *  memory and writing nothing. */
export async function exam(ask, body, tasks, memory, { k = SIZES.k } = {}) {
  const rows = [];
  for (const t of blind(tasks)) rows.push({ id: t.id, reply: String(await ask(body, system(memory, t.q, k), t.q)) });
  return rows;
}

/** raw(ask, body, tasks) → [{ id, reply }]: a model answering from its own weights. No tools, no memory. */
export async function raw(ask, body, tasks) {
  const rows = [];
  for (const t of blind(tasks)) rows.push({ id: t.id, reply: String(await ask(body, RAW_SYSTEM, t.q)) });
  return rows;
}

/** run(ask, seed, { small: [smallest, next], big }) → the whole record of one run. Everything a model said is in
 *  it, so the judge can mark it again without a model. The answer key is not in it: the judge makes the key again
 *  from the seed. */
export async function run(ask, seed, bodies) {
  const small = list(of(bodies, 'small')), big = of(bodies, 'big'), p = plan(seed);
  if (small.length !== 2 || small[0] === small[1] || typeof big !== 'string' || big === '' || small.includes(big)) throw new Error('a run needs two different small models and a big one');
  const one = await phase(ask, blind(p.phase1), [...small, big], []);                       // cold start, the big model in the room
  const twoA = await phase(ask, blind(p.phase2), small, one.memory);                          // the big model has left
  const twoD = await phase(ask, blind(p.phase2), small, []);                                  // the lone pair: no phase 1, no big model
  const twoE = await phase(ask, blind(p.phase2), small, [], { write: false });                // the same pair, writing nothing
  const memories = { A: twoA.memory, B: one.memory, C: [], D: twoD.memory };
  const exams = {};
  for (const arm of ['A', 'B', 'C', 'D']) exams[arm] = { [small[0]]: await exam(ask, small[0], blind(p.exam), memories[arm]), [small[1]]: await exam(ask, small[1], blind(p.exam), memories[arm]) };
  return { v: 'kar-climb-rsi-trial/2', seed: p.seed, old: p.old, fresh: p.fresh, sizes: SIZES, bodies: { small, big },
    phase1: one.rows, phase2A: twoA.rows, phase2D: twoD.rows, phase2E: twoE.rows, memories, exams, raw: { [big]: await raw(ask, big, blind(p.exam)) } };
}

export default { SIZES, LEFT_OUT, RAW_SYSTEM, kinds, split, draw, plan, blind, system, gate, phase, exam, raw, run };

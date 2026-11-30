// problems.mjs — tonight's problems, made from a seed, each with its exact answer computed here.
//
// ⚑ WHY CODE AND NOT A JUDGE. The October loop was scored by qwen2.5:14b, and on 13 Oct that judge was measured
// rewarding long answers and scoring honest refusals down — it turned the sign of the result around. A loop
// scored by a judge like that can climb by getting worse. Here every answer is one whole number and the code
// knows it, so right and wrong are not anybody's opinion.
//
// Fresh every night (the seed is the night), so a protocol cannot get better by remembering last night's
// problems. Pure: no clock, no randomness except the seeded stream.

/** rng(seed) → a deterministic stream of integers in [lo, hi]. mulberry32. */
export function rng(seed) {
  let a = (Number(seed) >>> 0) || 1;
  const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
}

// each template: (r) → { text, answer }. Two or three steps each. Every answer is a whole number of 0 or more BY
// CONSTRUCTION (the ranges are chosen so it cannot be otherwise), so nothing has to be filtered out afterwards.
export const TEMPLATES = [
  (r) => { const a = r(3, 12), b = r(6, 24), c = r(2, a * b - 1); return { text: `A shop has ${a} boxes with ${b} pens in each box. It sells ${c} pens. How many pens are left?`, answer: a * b - c }; },
  (r) => { const a = r(20, 90), b = r(3, 9), c = r(2, 15); return { text: `Sam had ${a} stamps. He bought ${b} packs of ${c} stamps each, then gave away ${b + c} stamps. How many stamps does Sam have now?`, answer: a + b * c - (b + c) }; },
  (r) => { const k = r(3, 9), p = r(2, 12), n = r(2, 9); return { text: `${k * p} apples are shared equally among ${k} children. Each child then eats ${Math.min(n, p)} of their apples. How many apples does each child have left?`, answer: p - Math.min(n, p) }; },
  (r) => { const w = r(4, 30), h = r(4, 30), s = r(2, Math.min(w, h) - 1); return { text: `A rectangle is ${w} cm long and ${h} cm wide. A square with sides of ${s} cm is cut out of it. What is the area left, in square cm?`, answer: w * h - s * s }; },
  (r) => { const d = r(2, 7), m = r(30, 95), x = r(5, 25); return { text: `A train goes ${m} km every hour for ${d} hours, then ${x} km more. How many km does it go in all?`, answer: m * d + x }; },
  (r) => { const a = r(100, 999), b = r(10, 99), c = r(2, 9); return { text: `What is (${a} - ${b}) times ${c}?`, answer: (a - b) * c }; },
  (r) => { const p = r(5, 40), q = r(2, 6), need = Math.ceil((p * q) / 20), t = r(need, need + 3); return { text: `A ticket costs ${p} pounds. A family buys ${q} tickets and pays with ${t} twenty-pound notes. How much change do they get, in pounds?`, answer: t * 20 - p * q }; },
  (r) => { const n = r(12, 60), e = r(2, 5), g = r(1, 4); const per = Math.floor(n / e); return { text: `${n} sweets are put into bags of ${e}. Each full bag is sold, and ${Math.min(g, per)} of the full bags are given away instead. How many bags are sold?`, answer: per - Math.min(g, per) }; },
];

/** tonight(seed, n) → n problems { id, text, answer }, the same for the same seed on any machine. */
/** chain(r, start, steps) → { text, answer }: steps more operations on a running answer, each phrased in words.
 *  Every step keeps the answer whole and 0 or more: a subtraction never takes away more than there is. */
export function chain(r, start, steps) {
  let cur = start, words = '';
  for (let s = 0; s < steps; s++) {
    const op = cur < 1 ? r(0, 1) : r(0, 2);
    if (op === 0) { const x = r(3, 60); cur += x; words += ` Then add ${x} to that.`; }
    else if (op === 1) { const x = r(2, 9); cur *= x; words += ` Then multiply that by ${x}.`; }
    else { const x = r(1, cur); cur -= x; words += ` Then take away ${x} from that.`; }
  }
  return { text: words, answer: cur };
}

/** tonight(seed, n, level) → n problems { id, text, answer, level }, the same for the same seed and level on any
 *  machine. Level L adds L more steps to every problem, so the night can be made hard enough to leave room to improve. */
export function tonight(seed, n, level) {
  const r = rng(seed), out = [];
  const want = Math.max(0, Math.min(200, Math.floor(Number(n) || 0)));
  const L = Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(level) || 0)));
  for (let i = 1; out.length < want; i++) {
    const t = TEMPLATES[r(0, TEMPLATES.length - 1)](r);
    const c = chain(r, t.answer, L);
    out.push({ id: `${seed}-${i}`, text: (t.text + c.text + (L ? ' What is the answer now?' : '')), answer: c.answer, level: L });
  }
  return out;
}

export const MAX_LEVEL = 8;
/** nextLevel(level, right, n) → tomorrow's level: up one after a night at 90% or more, down one at 50% or less. */
export function nextLevel(level, right, n) {
  const L = Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(level) || 0)));
  if (!(Number.isInteger(right) && Number.isInteger(n)) || n < 1 || right < 0 || right > n) return L;
  if (right * 10 >= n * 9) return Math.min(MAX_LEVEL, L + 1);
  if (right * 2 <= n) return Math.max(0, L - 1);
  return L;
}

/** answerOf(reply) → the whole number a reply gives as its answer, or null. "ANSWER: n" wins; else the last number. */
export function answerOf(reply) {
  const s = String(reply == null ? '' : reply).replace(/(\d),(?=\d{3}\b)/g, '$1');
  const tagged = [...s.matchAll(/answer\s*[:=]\s*(-?\d+)/gi)];
  if (tagged.length) return Number(tagged[tagged.length - 1][1]);
  const all = [...s.matchAll(/-?\d+/g)];
  return all.length ? Number(all[all.length - 1][0]) : null;
}

/** mark(problems, replies) → [true|false per problem]: right only when the reply's answer is exactly the answer. */
export function mark(problems, replies) {
  const ps = Array.isArray(problems) ? problems : [];
  const rs = Array.isArray(replies) ? replies : [];
  return ps.map((p, i) => answerOf(rs[i]) === p.answer);
}

export default { rng, TEMPLATES, chain, tonight, MAX_LEVEL, nextLevel, answerOf, mark };

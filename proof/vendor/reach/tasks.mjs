// tasks.mjs — checkable questions, made fresh from a seed so no model has seen them before.
//
// Each task is a plain-English question, the tool that answers it, and the answer the tool gives. The question
// is what a model is asked; the tool+answer is the floor to mark against. Made from a seed (the date), so the
// set is different every run and cannot be memorised — the same trick the climb uses.
//
// Pure: a seed in, the same tasks out.
import { TOOLS } from './kernel.mjs';

// a small seeded RNG (mulberry32): deterministic, so a run replays byte for byte.
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// pick an integer in [lo, hi], both ends reachable.
export const pick = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const choice = (r, xs) => xs[Math.floor(r() * xs.length)];
const WORDS = ['strawberry', 'nevertheless', 'mississippi', 'bookkeeper', 'committee', 'possesses', 'aardvark', 'parallel'];
const pad = (n) => String(n).padStart(2, '0');
const isoAdd = (days) => { const d = new Date(Date.UTC(2026, 0, 1) + days * 86400000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };

// each maker: a plain question and the tool call that answers it. The answer is the tool's own output, so the
// floor is never hand-typed — it is whatever the real function returns.
const MAKERS = [
  (r) => { const a = pick(r, 11, 99), b = pick(r, 11, 99); return { q: `What is ${a} multiplied by ${b}? Give the number only.`, tool: 'multiply', args: [a, b] }; },
  (r) => { const a = pick(r, 100, 999), b = pick(r, 100, 999); return { q: `What is ${a} plus ${b}? Give the number only.`, tool: 'add', args: [a, b] }; },
  (r) => { const a = pick(r, 10000, 99999999), b = choice(r, [7, 11, 13, 97, 101]); return { q: `What is the remainder when ${a} is divided by ${b}? Give the number only.`, tool: 'mod', args: [a, b] }; },
  (r) => { const b = choice(r, [2, 3, 7, 8, 12, 13]), e = pick(r, 50, 3000); return { q: `What is the last digit of ${b} to the power of ${e}? Give the digit only.`, tool: 'power_last_digit', args: [b, e] }; },
  (r) => { const n = pick(r, 200, 3000); return { q: `Is ${n} a prime number? Answer yes or no.`, tool: 'is_prime', args: [n] }; },
  (r) => { const w = choice(r, WORDS), l = choice(r, [...new Set(w)]); return { q: `How many times does the letter ${l} appear in the word ${w}? Give the number only.`, tool: 'letter_count', args: [l, w] }; },
  (r) => { const t = choice(r, ['abc', 'hello', 'nexus', 'kar', 'sovereign', 'estate', 'witness']); return { q: `What are the first 8 hexadecimal characters of the SHA-256 hash of the text "${t}"? Give the 8 characters only.`, tool: 'sha256_8', args: [t] }; },
  (r) => { const a = pick(r, 0, 300), b = a + pick(r, 1, 400); return { q: `How many whole days are there from ${isoAdd(a)} to ${isoAdd(b)}, not counting the last day? Give the number only.`, tool: 'days_between', args: [isoAdd(a), isoAdd(b)] }; },
  (r) => { const d = isoAdd(pick(r, 0, 3000)); return { q: `What day of the week is ${d}? Give the day only.`, tool: 'weekday', args: [d] }; },
  (r) => { const n = pick(r, 1000, 9999999); return { q: `What is the sum of the digits of ${n}? Give the number only.`, tool: 'digit_sum', args: [n] }; },
  (r) => { const ai = pick(r, 100, 9999), delta = pick(r, 1, 400), bi = r() < 0.5 ? ai + delta : Math.max(1, ai - delta); const a = (ai / 100).toFixed(2), b = (bi / 100).toFixed(2); return { q: `Which is larger, ${a} or ${b}? Give the number only.`, tool: 'larger', args: [a, b] }; },
];

/** tonight(seed, n) → n checkable tasks, each { id, q, tool, args, answer }. answer is the tool's own output. */
export function tonight(seed, n = 30) {
  const r = rng(Number(seed) || 1);
  const out = [];
  for (let i = 0; i < n; i++) {
    const make = MAKERS[Math.floor(r() * MAKERS.length)];
    const t = make(r);
    out.push({ id: `${seed}-${i + 1}`, q: t.q, tool: t.tool, args: t.args, answer: TOOLS[t.tool].run(...t.args) });
  }
  return out;
}

export default { tonight };

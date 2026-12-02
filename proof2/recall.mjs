// recall.mjs — round 2's one change: which of the estate's remembered calls a model is shown before a question.
// Pure, and it never throws.
//
// Round 1 showed the k remembered calls whose questions shared the MOST words with the new one. Every question
// shares words like "what", "is", "the", "give", "only", so a question of a kind the memory had never met still
// pulled up calls of other kinds, often four of the same wrong tool, and the smallest model copied them (11 of the
// 14 questions K3 lost).
//
// Round 2:
//   1. ALIKE FIRST. A remembered call whose question is truly alike (the two questions' word sets overlap by at
//      least THRESHOLD, Jaccard) is shown as before, most alike first.
//   2. WHEN NOTHING IS ALIKE, the model is shown calls of OTHER kinds of question, labelled as such, and AT MOST ONE
//      PER TOOL, closest first by shared words (round 1's measure). The first practice run of round 2 (seed 202,
//      written in proof2/CLAIMS.md) showed nothing at all in that case, and the small models lost round 1's main
//      gain: those calls are also how the smallest model learns to write a tool call at all. One per tool, labelled,
//      keeps that lesson without four copies of one wrong tool.
//
// THRESHOLD was set from the question maker alone, before any round-2 run: on 17,252 pairs of its questions (seed
// 424242, used by no run), questions of the same kind overlap by 0.75 or more, and questions of different kinds by
// at most 0.667. 0.7 sits between the two.
export const THRESHOLD = 0.7;

const wordsOf = (s) => new Set(String(s).toLowerCase().match(/[a-z]+/g));
const toolOf = (call) => (String(call).match(/TOOL:\s*([a-z_0-9]+)/i) || [, ''])[1].toLowerCase();

/** alike(a, b) → the Jaccard overlap of two questions' word sets, 0 to 1. */
export function alike(a, b) {
  const A = wordsOf(a), B = wordsOf(b);
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  const all = A.size + B.size - shared;
  return all === 0 ? 0 : shared / all;
}

const clean = (memory) => (Array.isArray(memory) ? memory.filter((m) => m && typeof m.q === 'string' && typeof m.call === 'string') : []);
const howMany = (k) => (Number.isInteger(k) ? Math.max(k, 0) : 0);

/** recall(memory, q, k) → at most k remembered calls whose questions are alike to q (overlap >= THRESHOLD), most
 *  alike first, ties in the order they were written. Never the same question. Anything in the memory that is not a
 *  remembered call is skipped. */
export function recall(memory, q, k) {
  return clean(memory)
    .filter((m) => m.q !== q)
    .map((m, i) => ({ m, i, score: alike(m.q, q) }))
    .filter((x) => x.score >= THRESHOLD)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, howMany(k))
    .map((x) => x.m);
}

/** others(memory, q, k) → for when nothing is alike: at most k remembered calls of other kinds, at most one per
 *  tool, closest first by the number of words shared with q (ties in the order written). Never the same question. */
export function others(memory, q, k) {
  const w = wordsOf(q), seen = new Set(), out = [];
  const ranked = clean(memory)
    .filter((m) => m.q !== q)
    .map((m, i) => ({ m, i, score: [...wordsOf(m.q)].filter((x) => w.has(x)).length }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  for (const x of ranked) {
    const tool = toolOf(x.m.call);
    if (out.length === howMany(k)) break;
    if (seen.has(tool)) continue;
    seen.add(tool);
    out.push(x.m);
  }
  return out;
}

/** shown(memory, q, k) → what a model is shown: { alike: [...] } when anything is alike, else { others: [...] }. */
export function shown(memory, q, k) {
  const a = recall(memory, q, k);
  return a.length ? { alike: a, others: [] } : { alike: [], others: others(memory, q, k) };
}

export default { THRESHOLD, alike, recall, others, shown };

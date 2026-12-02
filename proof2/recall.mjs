// recall.mjs — round 2's one change: which of the estate's remembered calls a model is shown before a question.
// Pure, and it never throws.
//
// Round 1 showed the k remembered calls whose questions shared the MOST words with the new one. Every question
// shares words like "what", "is", "the", "give", "only", so a question of a kind the memory had never met still
// pulled up calls of other kinds, and the smallest model copied their wrong tools (11 of the 14 questions K3 lost).
//
// Round 2 shows a remembered call only if its question is truly alike: the two questions' sets of words overlap by
// at least THRESHOLD (Jaccard: shared words over all words of both). If no remembered question is that alike, the
// model is shown nothing. "No example" beats a wrong one.
//
// THRESHOLD was set from the question maker alone, before any round-2 run: on 17,252 pairs of its questions (seed
// 424242, used by no run), questions of the same kind overlap by 0.75 or more, and questions of different kinds by
// at most 0.667. 0.7 sits between the two.
export const THRESHOLD = 0.7;

const wordsOf = (s) => new Set(String(s).toLowerCase().match(/[a-z]+/g));

/** alike(a, b) → the Jaccard overlap of two questions' word sets, 0 to 1. */
export function alike(a, b) {
  const A = wordsOf(a), B = wordsOf(b);
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  const all = A.size + B.size - shared;
  return all === 0 ? 0 : shared / all;
}

/** recall(memory, q, k) → at most k remembered calls whose questions are alike to q (overlap >= THRESHOLD), most
 *  alike first, ties in the order they were written. Never the same question. Anything in the memory that is not a
 *  remembered call is skipped. */
export function recall(memory, q, k) {
  const list = Array.isArray(memory) ? memory.filter((m) => m && typeof m.q === 'string' && typeof m.call === 'string') : [];
  const n = Number.isInteger(k) ? Math.max(k, 0) : 0;
  return list
    .filter((m) => m.q !== q)
    .map((m, i) => ({ m, i, score: alike(m.q, q) }))
    .filter((x) => x.score >= THRESHOLD)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, n)
    .map((x) => x.m);
}

export default { THRESHOLD, alike, recall };

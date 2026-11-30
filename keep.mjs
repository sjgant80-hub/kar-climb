// keep.mjs — the rule that decides whether tonight's challenger replaces the champion.
//
// Both protocols answer the SAME problems. Only the pairs where they differ say anything: a "win" is a problem
// the challenger got right and the champion got wrong, a "loss" the other way round. The challenger is kept
// only if it wins more than it loses AND the split is unlikely to be luck: an exact one-sided sign test on the
// differing pairs, p at most ALPHA (1 in 32). Anything less is dropped, and the night says why. Nothing is kept on a hunch.
//
// Pure: arrays in, a verdict out.

// 1 in 32: exactly the chance of five straight wins by luck, so the bar itself can be hit and tested.
export const ALPHA = 1 / 32;

/** choose(n, k) as an exact float for the small n a night has. */
function choose(n, k) { let c = 1; for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i; return c; }

/** signP(wins, losses) → P(at least `wins` of the differing pairs go the challenger's way, if each were a coin flip). */
export function signP(wins, losses) {
  const n = wins + losses;
  if (!Number.isInteger(wins) || !Number.isInteger(losses) || wins < 1 || losses < 0) return 1;   // no wins: certain
  let p = 0;
  for (let k = wins; k <= n; k++) p += choose(n, k);
  return Math.min(1, p / 2 ** n);
}

/** verdict(champion, challenger) — two arrays of true/false, one per problem, same order.
 *  → { keep, wins, losses, ties, championRight, challengerRight, p, why } */
export function verdict(champion, challenger, alpha = ALPHA) {
  const a = Array.isArray(champion) ? champion : [], b = Array.isArray(challenger) ? challenger : [];
  if (a.length === 0 || a.length !== b.length) return { keep: false, wins: 0, losses: 0, ties: 0, championRight: 0, challengerRight: 0, p: 1, why: 'the two did not answer the same problems, so they cannot be compared' };
  let wins = 0, losses = 0;
  a.forEach((x, i) => { if (b[i] === true && x !== true) wins++; if (x === true && b[i] !== true) losses++; });
  const championRight = a.filter((x) => x === true).length, challengerRight = b.filter((x) => x === true).length;
  const ties = a.length - wins - losses, p = signP(wins, losses);
  const base = { wins, losses, ties, championRight, challengerRight, p };
  if (wins <= losses) return { keep: false, ...base, why: `the challenger won ${wins} and lost ${losses} of the problems where they differed: not better` };
  if (p > alpha) return { keep: false, ...base, why: `the challenger won ${wins} to ${losses}, but a split like that happens by luck ${(p * 100).toFixed(1)}% of the time, above the 1-in-${Math.round(1 / alpha)} bar: not proven` };
  return { keep: true, ...base, why: `the challenger won ${wins} to ${losses}; luck does that only ${(p * 100).toFixed(1)}% of the time: kept` };
}

/** best(champion, challengers) — several challengers on one night. Each faces the bar split between them
 *  (ALPHA / how many), so trying more ideas does not make a lucky keep more likely. Of those that clear it,
 *  the one with the smallest p is kept (on a tie, the first). → { pick: index or -1, alpha, verdicts } */
export function best(champion, challengers) {
  const list = Array.isArray(challengers) ? challengers : [];
  if (list.length === 0) return { pick: -1, alpha: ALPHA, verdicts: [] };
  const alpha = ALPHA / list.length;
  const verdicts = list.map((c) => verdict(champion, c, alpha));
  let pick = -1;
  verdicts.forEach((v, i) => { if (v.keep && (pick < 0 || v.p < verdicts[pick].p)) pick = i; });
  return { pick, alpha, verdicts };
}

export default { ALPHA, signP, verdict, best };

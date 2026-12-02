// judge.mjs — ROUND 2's judge: round 1's judge (proof/judge.mjs), unchanged, for the ten claims, plus one claim
// written for round 2 (K11). Pure, and it never throws. The records are read exactly as round 1's are: round 2
// changes only what a model is SHOWN, not the questions, the gate, the memory or the marking, so read() is round 1's.
import J, { read, seeds, BARS, NEED } from '../proof/judge.mjs';

export { read, seeds, BARS, NEED };

export const K11 = { id: 'K11', name: 'The head start no longer hurts', bar: 'on the new kinds in phase 2, the two small models with the estate\'s earlier memory agree on a right call at least as often as the same two starting from nothing, counted over the three runs' };
export const CLAIMS = [...J.CLAIMS, K11];

const list = (x) => (Array.isArray(x) ? x : []);
const count = (xs) => xs.filter((x) => x === true).length;

/** rule(measured) → round 1's ten verdicts, then K11. Not ruled on (pass null) whenever round 1's rule does not rule. */
export function rule(measured) {
  const ten = J.rule(measured);
  if (ten.some((v) => v.pass === null)) return [...ten, { ...K11, pass: null, result: ten[0].result }];
  try {
    const runs = list(measured);
    const pick = (marks, mask) => marks.filter((_, i) => mask[i]);
    const head = runs.reduce((t, r) => t + count(pick(r.phase2.A, r.phase2Fresh)), 0);
    const none = runs.reduce((t, r) => t + count(pick(r.phase2.D, r.phase2Fresh)), 0);
    const n = runs.reduce((t, r) => t + count(r.phase2Fresh), 0);
    return [...ten, { ...K11, pass: head >= none, result: `new kinds in phase 2, agreed and right: with the estate's earlier memory ${head} of ${n}, starting from nothing ${none}` }];
  } catch {
    return J.rule(null).concat([{ ...K11, pass: null, result: 'a record on file is not a whole run' }]).slice(0, 11);
  }
}

/** verdicts(records, seal) → the verdicts that count, by round 1's rules for which runs count, plus K11. */
export function verdicts(records, seal) {
  const ten = J.verdicts(records, seal);
  if (ten.some((v) => v.pass === null)) return [...ten, { ...K11, pass: null, result: ten[0].result }];
  return rule(list(records).map(read));
}

/** practice(records) → rule() on any records: for practice runs, which are never counted. */
export const practice = (records) => rule(list(records).map(read));

export default { CLAIMS, K11, BARS, NEED, read, seeds, rule, verdicts, practice };

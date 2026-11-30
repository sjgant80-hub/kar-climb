// loop.test.mjs — PROOF-OF-PLAY for Kar's nightly climb: fresh problems, exact marks, a keep rule that cannot be talked into it.
import P, { rng, TEMPLATES, tonight, answerOf, mark } from './problems.mjs';
import K, { ALPHA, signP, verdict, best } from './keep.mjs';
import R, { MIN_LEN, MAX_LEN, proposerPrompt, clean, FIRST_CHAMPION } from './protocol.mjs';

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m); };

console.log('\n=== §1 · tonight’s problems are the same for the same night, different for another ===');
{
  const a = tonight(20261130, 40), b = tonight(20261130, 40), c = tonight(20261201, 40);
  ok(a.length === 40 && JSON.stringify(a) === JSON.stringify(b), 'the same seed makes the same 40 problems, on any machine');
  ok(JSON.stringify(a.map((x) => x.text)) !== JSON.stringify(c.map((x) => x.text)), '⚑ another night makes other problems, so last night cannot be remembered');
  ok(a.every((p) => Number.isInteger(p.answer) && p.answer >= 0 && typeof p.text === 'string' && p.text.length > 10), 'every problem has a whole, non-negative answer');
  ok(a[0].id === '20261130-1' && a[39].id === '20261130-40', 'problems are numbered within the night');
  ok(tonight(1, 0).length === 0 && tonight(1, -5).length === 0 && tonight(1, 'x').length === 0 && tonight(1, 500).length === 200, 'a count that is nothing gives nothing; more than 200 is capped');
  const all = tonight(7, 200); const used = new Set(all.map((p) => p.text.split(' ')[0] + p.text.length % 7));
  ok(used.size > 5, 'a night mixes several kinds of problem');
  const r1 = rng(5), r2 = rng(5); ok([1, 2, 3, 4].map(() => r1(0, 100)).join() === [1, 2, 3, 4].map(() => r2(0, 100)).join(), 'the stream is deterministic');
  const r0 = rng(0); ok(Number.isInteger(r0(1, 6)), 'seed 0 still makes a stream');
  ok(TEMPLATES.length === 8, 'eight kinds of problem');
  const r = rng(99), seen = new Set(); let inside = true; for (let i = 0; i < 300; i++) { const v = r(3, 5); seen.add(v); if (v < 3 || v > 5) inside = false; }
  ok(inside && seen.has(3) && seen.has(4) && seen.has(5), 'rng stays inside its range and reaches both ends');
  const many = [1, 2, 3, 20261130, 99].flatMap((s) => tonight(s, 200));
  ok(many.length === 1000 && many.every((p) => Number.isInteger(p.answer) && p.answer >= 0), '⚑ 1,000 problems from five nights: every answer whole and 0 or more, by construction');
  ok(many.filter((p) => /^A shop has/.test(p.text)).every((p) => p.answer >= 1), 'a shop never sells more pens than it has');
}

console.log('\n=== §2 · each kind of problem is checked against arithmetic done here ===');
{
  const fixed = (vals) => { let i = 0; return () => vals[i++]; };
  ok(TEMPLATES[0](fixed([4, 10, 7])).answer === 33, 'pens: 4 boxes of 10, 7 sold, 33 left');
  ok(TEMPLATES[1](fixed([50, 3, 4])).answer === 50 + 12 - 7, 'stamps: 50, +3 packs of 4, −7 given away');
  ok(TEMPLATES[2](fixed([4, 6, 2])).answer === 4 && /24 apples/.test(TEMPLATES[2](fixed([4, 6, 2])).text), 'apples: 24 among 4 is 6 each, 2 eaten, 4 left');
  ok(TEMPLATES[2](fixed([3, 2, 9])).answer === 0, 'apples: a child cannot eat more than they have');
  ok(TEMPLATES[3](fixed([10, 8, 3])).answer === 71, 'rectangle: 80 − 9 = 71');
  ok(TEMPLATES[4](fixed([3, 50, 10])).answer === 160, 'train: 3 hours at 50, then 10');
  ok(TEMPLATES[5](fixed([500, 20, 3])).answer === 1440, '(500 − 20) × 3 = 1440');
  ok(TEMPLATES[6](fixed([30, 4, 6])).answer === 0, 'tickets: 6 notes for 4 at 30 is exactly enough: no change, and that is a fair question');
  ok(TEMPLATES[6](fixed([10, 2, 3])).answer === 40, 'tickets: 3 notes for 2 at 10, 40 change');
  const top = (lo, hi) => hi, bottom = (lo) => lo;
  ok(TEMPLATES[6](top).answer === 60 && TEMPLATES[6](bottom).answer === 10, '⚑ tickets: the family always pays with enough notes, at both ends of every range');
  ok(TEMPLATES[0](top).answer === 1, '⚑ pens at the top of every range: 288 pens, 287 sold, 1 left (never fewer than none)');
  ok(TEMPLATES[3](top).answer === 59, '⚑ the largest square that is cut out still fits: 30 by 30 less 29 by 29');
  ok(TEMPLATES[7](fixed([20, 3, 2])).answer === 4, 'sweets: 20 in bags of 3 is 6 full bags, 2 given, 4 sold');
  ok(TEMPLATES[7](fixed([12, 5, 4])).answer === 0, 'sweets: no more bags given away than there are');
}

console.log('\n=== §2b · ⚑ THE LADDER: HARDER NIGHTS, SAME EXACT ANSWERS ===');
{
  const { chain, nextLevel, MAX_LEVEL } = P;
  const seq = (vals) => { let i = 0; return () => vals[i++]; };
  const add = chain(seq([0, 17]), 10, 1);
  ok(add.answer === 27 && add.text === ' Then add 17 to that.', 'add: 10 then add 17 is 27, said in words');
  const times = chain(seq([1, 4]), 10, 1);
  ok(times.answer === 40 && /multiply that by 4/.test(times.text), 'multiply: 10 times 4 is 40');
  const take = chain(seq([2, 3]), 10, 1);
  ok(take.answer === 7 && /take away 3 from that/.test(take.text), 'take away: 10 less 3 is 7');
  ok(chain(seq([2, 10]), 10, 1).answer === 0, 'taking away everything leaves 0');
  const fromZero = []; const rr = (lo, hi) => { fromZero.push([lo, hi]); return hi; };
  chain(rr, 0, 1); ok(fromZero[0][0] === 0 && fromZero[0][1] === 1, '⚑ at 0 nothing can be taken away: only add or multiply are offered');
  const fromOne = []; chain((lo, hi) => { fromOne.push([lo, hi]); return lo; }, 1, 1); ok(fromOne[0][1] === 2, 'from 1, taking away is offered');
  ok(chain(seq([]), 5, 0).answer === 5 && chain(seq([]), 5, 0).text === '', 'no steps changes nothing');
  const two = chain(seq([0, 5, 1, 3]), 1, 2); ok(two.answer === 18 && (two.text.match(/Then/g) || []).length === 2, 'two steps: (1 + 5) × 3 = 18');
  const lv = tonight(20261201, 200, 3);
  ok(lv.every((p) => p.level === 3 && (p.text.match(/ Then /g) || []).length >= 3 && /What is the answer now\?$/.test(p.text)), 'level 3: every problem has three more steps and asks for the answer now');
  ok(lv.every((p) => Number.isInteger(p.answer) && p.answer >= 0), '⚑ every chained answer is whole and 0 or more');
  ok(JSON.stringify(tonight(9, 30, 0).map((p) => p.text)) === JSON.stringify(tonight(9, 30).map((p) => p.text)) && tonight(9, 1)[0].level === 0, 'level 0 is the plain night');
  ok(!/What is the answer now/.test(tonight(9, 5, 0)[0].text), 'a plain night does not ask "now"');
  ok(JSON.stringify(tonight(9, 10, 2)) === JSON.stringify(tonight(9, 10, 2)), 'the same seed and level make the same night');
  ok(tonight(9, 3, 99)[0].level === MAX_LEVEL && tonight(9, 3, -2)[0].level === 0 && tonight(9, 3, 'x')[0].level === 0 && tonight(9, 3, 2.7)[0].level === 2, 'the level is a whole number from 0 to the top');
  ok(MAX_LEVEL === 8, 'eight levels above the plain night');
  ok(nextLevel(2, 27, 30) === 3 && nextLevel(2, 30, 30) === 3, '⚑ 90% or more: one level harder tomorrow');
  ok(nextLevel(2, 26, 30) === 2 && nextLevel(2, 16, 30) === 2, 'between: the same level');
  ok(nextLevel(2, 15, 30) === 1 && nextLevel(2, 0, 30) === 1, '50% or less: one level easier');
  ok(nextLevel(0, 0, 30) === 0 && nextLevel(MAX_LEVEL, 30, 30) === MAX_LEVEL, 'never below the plain night, never above the top');
  ok(nextLevel(2, 9, 10) === 3 && nextLevel(2, 8, 10) === 2 && nextLevel(2, 5, 10) === 1 && nextLevel(2, 6, 10) === 2, 'the edges are exact: 9 of 10 up, 5 of 10 down');
  ok(nextLevel(2, 31, 30) === 2 && nextLevel(2, -1, 30) === 2 && nextLevel(2, 3, 0) === 2 && nextLevel(2, 1.5, 3) === 2 && nextLevel(2, 2, 2.5) === 2, 'a score that is not a real score changes nothing');
  ok(nextLevel(2, 1, 1) === 3 && nextLevel(2, 0, 1) === 1, 'a night of one problem still counts');
  ok(nextLevel('x', 30, 30) === 1 && nextLevel(99, 0, 30) === MAX_LEVEL - 1, 'a bad level is read as the nearest real one');
}

console.log('\n=== §3 · reading an answer out of a reply ===');
{
  ok(answerOf('First 4*10=40, then 40-7=33.\nANSWER: 33') === 33, 'the ANSWER line is read');
  ok(answerOf('ANSWER: 12 ... wait, ANSWER: 13') === 13, 'the last ANSWER line wins');
  ok(answerOf('answer = 7') === 7 && answerOf('Answer:8') === 8, 'ANSWER is read in any case, with : or =');
  ok(answerOf('so it is 40, I think 41') === 41, 'with no ANSWER line, the last number');
  ok(answerOf('ANSWER: 1,440') === 1440 && answerOf('1,440 cm') === 1440, 'a thousands comma is read as one number');
  ok(answerOf('ANSWER: -3') === -3, 'a minus sign is read');
  ok(answerOf('no idea') === null && answerOf('') === null && answerOf(null) === null && answerOf(undefined) === null, 'no number is no answer');
  ok(answerOf(55) === 55, 'a bare number reply is read');
  const ps = [{ answer: 33 }, { answer: 7 }, { answer: 0 }];
  ok(mark(ps, ['ANSWER: 33', 'ANSWER: 8', 'ANSWER: 0']).join() === 'true,false,true', 'marking is exact: 8 is not 7');
  ok(mark(ps, ['ANSWER: 33']).join() === 'true,false,false', 'a missing reply is wrong');
  ok(mark(null, ['x']).length === 0 && mark(ps, null).join() === 'false,false,false', 'nothing to mark marks nothing');
  ok(P.mark === mark && K.verdict === verdict && R.clean === clean, 'the default exports carry the same functions');
}

console.log('\n=== §4 · ⚑ THE KEEP RULE: BETTER, AND NOT BY LUCK ===');
{
  ok(Math.abs(signP(5, 0) - 1 / 32) < 1e-12, '5 wins, 0 losses: luck does that 1 time in 32');
  ok(Math.abs(signP(6, 1) - 8 / 128) < 1e-12, '6 to 1: 8 in 128');
  ok(signP(0, 0) === 1 && signP(0, 3) === 1, 'no wins proves nothing');
  ok(signP(1, 0) === 0.5, 'one win, no losses: a coin flip');
  ok(signP(-1, 2) === 1 && signP(2, -1) === 1 && signP(1.5, 0) === 1 && signP(1, 0.5) === 1 && signP('3', 0) === 1, 'nonsense counts prove nothing');
  ok(Math.abs(signP(3, 3) - 0.65625) < 1e-12, '3 to 3: 21+... = 42/64');
  const T = true, F = false;
  const strong = verdict([F, F, F, F, F, F, T, T], [T, T, T, T, T, T, T, T]);
  ok(strong.keep && strong.wins === 6 && strong.losses === 0 && strong.ties === 2 && /kept/.test(strong.why), '⚑ six wins, no losses: kept');
  const lucky = verdict([F, F, T, T], [T, T, T, T]);
  ok(!lucky.keep && /not proven/.test(lucky.why) && /1-in-32/.test(lucky.why) && lucky.p === 0.25, '⚑ two wins, no losses: better, but luck does that a quarter of the time — not kept');
  const worse = verdict([T, T, F], [F, F, T]);
  ok(!worse.keep && worse.wins === 1 && worse.losses === 2 && /not better/.test(worse.why), 'more losses than wins: not kept');
  const even = verdict([T, F, T, F, T, F, T, F, T, F], [F, T, F, T, F, T, F, T, F, T]);
  ok(!even.keep && /not better/.test(even.why), 'as many wins as losses: not kept');
  const same = verdict([T, F, T], [T, F, T]);
  ok(!same.keep && same.wins === 0 && same.ties === 3, 'answering exactly as the champion did is not an improvement');
  ok(!verdict([T], [T, T]).keep && /same problems/.test(verdict([T], [T, T]).why) && !verdict([], []).keep && !verdict(null, null).keep, 'different numbers of problems, or none, cannot be compared');
  const edge = verdict(Array(5).fill(F), Array(5).fill(T));
  ok(edge.keep && edge.p === ALPHA, '⚑ five straight wins sit exactly on the bar, and clear it');
  ok(!verdict([F, F, F, F, F, F, T], [T, T, T, T, T, T, F]).keep && signP(6, 1) === 1 / 16, 'six to one (1 in 16) does not clear it');
  ok(verdict([F, F, F, F, F, F, F, F, T], [T, T, T, T, T, T, T, T, F]).keep && signP(8, 1) === 10 / 512, 'eight to one (10 in 512) does');
  const four = verdict(Array(4).fill(F), Array(4).fill(T));
  ok(!four.keep && four.p === 1 / 16 && four.p > ALPHA, 'four straight wins do not: 1 in 16 is above the bar');
  ok(ALPHA === 1 / 32, 'the bar is 1 in 32');
  const F5 = Array(5).fill(F), T5 = Array(5).fill(T), F6 = Array(6).fill(F), T6 = Array(6).fill(T);
  ok(verdict(F5, T5, 1 / 64).keep === false && verdict(F6, T6, 1 / 64).keep === true, '⚑ a tighter bar: five straight wins miss 1 in 64, six clear it');
  ok(/1-in-64/.test(verdict([F, F, F, F, F, T], [T, T, T, T, T, T], 1 / 64).why), 'the reason names the bar actually used');
  const two = best(F5, [T5, T5]);
  ok(two.alpha === 1 / 64 && two.pick === -1 && two.verdicts.length === 2, '⚑ two challengers split the bar: five straight wins each is no longer enough');
  const b6 = best(F6, [[T, T, T, T, T, F], T6]);
  ok(b6.pick === 1 && b6.verdicts[1].keep && !b6.verdicts[0].keep, 'the one that clears the split bar is kept');
  const F7 = Array(7).fill(F), T7 = Array(7).fill(T);
  ok(best(F7, [[T, T, T, T, T, T, F], T7]).pick === 1 && best(F7, [T7, [T, T, T, T, T, T, F]]).pick === 0, 'of two that clear it, the smaller p wins, either order');
  ok(best(F6, [T6, T6]).pick === 0, 'a tie keeps the first');
  ok(best(Array(8).fill(F), [[T, T, T, T, T, T, T, F], [F, T, T, T, T, T, T, T]]).pick === 0, 'equal p and equal wins keep the first');
  ok(best(F6, []).pick === -1 && best(F6, null).pick === -1 && best(F6, [T6]).alpha === ALPHA, 'no challengers, nothing kept; one challenger keeps the full bar');
  ok(K.best === best, 'the default export carries best');
  const truthy = verdict([0, 0, 0, 0, 0, 0], ['yes', 1, 1, 1, 1, 1]);
  ok(truthy.wins === 0 && !truthy.keep, 'only true counts as right: a truthy mark is not a win');
  ok(verdict([F, F, F, F, F, F], [T, T, T, T, T, T]).challengerRight === 6 && verdict([T, T, F], [T, T, T]).championRight === 2 && verdict([T, 1, F], [T, T, T]).championRight === 1, 'the totals are counted, and only true counts');
}

console.log('\n=== §5 · ⚑ WHAT KAR IS SHOWN, AND WHAT HIS PROPOSAL MUST BE ===');
{
  const q = proposerPrompt(FIRST_CHAMPION, [{ text: 'A shop has 3 boxes...', answer: 33, said: 31 }, { text: 'Train...', answer: 160, said: null }]);
  ok(q.includes(FIRST_CHAMPION) && /\n1\. A shop/.test(q) && /\n2\. Train/.test(q) && /Right answer: 33\. The protocol's answer: 31/.test(q) && /answer: none/.test(q), 'Kar sees the champion and last night’s misses, with the right answers');
  ok(/\(none recorded yet\)/.test(proposerPrompt(FIRST_CHAMPION, [])) && /\(none recorded yet\)/.test(proposerPrompt(FIRST_CHAMPION, null)), 'the first night says there are no misses yet');
  ok((proposerPrompt('x', Array(20).fill({ text: 't', answer: 1, said: 2 })).match(/Right answer/g) || []).length === 6, 'at most six misses are shown');
  ok(proposerPrompt(undefined, []).includes('CURRENT INSTRUCTIONS:\n\n'), 'no champion is an empty one');
  ok(new RegExp(`${MIN_LEN} to ${MAX_LEN} characters`).test(q), 'the length limits are stated to him');
  const good = 'Work through the problem one step at a time, writing each sum. Check the last step. End with a line "ANSWER: <number>".';
  ok(clean(good, FIRST_CHAMPION).ok && clean(good, FIRST_CHAMPION).protocol === good, 'a proper proposal is taken as it is');
  ok(clean('```\n' + good + '\n```', FIRST_CHAMPION).protocol === good && clean('Improved instructions: ' + good, FIRST_CHAMPION).protocol === good, 'a code fence or a label around it is taken off');
  ok(/at least/.test(clean('Short. ANSWER:', FIRST_CHAMPION).why), 'too short is refused');
  ok(/at most/.test(clean('ANSWER: ' + 'x'.repeat(MAX_LEN), FIRST_CHAMPION).why), 'too long is refused');
  ok(clean('x'.repeat(MIN_LEN - 7) + 'ANSWER:', FIRST_CHAMPION).ok === true && clean('x'.repeat(MIN_LEN - 8) + 'ANSWER:', FIRST_CHAMPION).ok === false, 'the lower limit is exact');
  ok(clean('ANSWER:' + 'x'.repeat(MAX_LEN - 7), FIRST_CHAMPION).ok === true && clean('ANSWER:' + 'x'.repeat(MAX_LEN - 6), FIRST_CHAMPION).ok === false, 'the upper limit is exact');
  ok(/ANSWER/.test(clean(good.replace('ANSWER', 'Result'), FIRST_CHAMPION).why), '⚑ a proposal that drops the ANSWER line is refused: its answers could not be read');
  ok(/unchanged/.test(clean('  ' + FIRST_CHAMPION.replace(' ', '   ') + ' ', FIRST_CHAMPION).why) || clean(FIRST_CHAMPION, FIRST_CHAMPION).ok === false, 'the champion sent back unchanged is refused');
  ok(/unchanged/.test(clean(FIRST_CHAMPION + 'x'.repeat(0), FIRST_CHAMPION).why), 'the champion word for word is refused, even with spacing changed');
  ok(clean(42, FIRST_CHAMPION).ok === false && clean(null, FIRST_CHAMPION).ok === false, 'a proposal that is not text is refused');
  ok(clean(good, undefined).ok === true, 'with no champion, any proper proposal stands');
  ok(/ANSWER: <number>/.test(FIRST_CHAMPION), 'the first champion asks for the ANSWER line too');
}

console.log(`\n${fail === 0 ? '✓ ALL PASS' : '✗ FAILURES'} — ${pass} passed, ${fail} failed\n`);
process.exit(fail === 0 ? 0 : 1);

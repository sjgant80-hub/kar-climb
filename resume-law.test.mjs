// resume-law.test.mjs — the climb's deadline, resume and honest ending, against their own examples.
import test from 'node:test';
import assert from 'node:assert/strict';
import R, { shouldAsk, resumeFrom, statusOf, MIN_TO_JUDGE } from './resume-law.mjs';

const MIN = 60000;
test('shouldAsk: no deadline always goes; garbage never throws', () => {
  assert.deepEqual(shouldAsk({ nowMs: 1, deadlineMs: Infinity, askMs: [] }), { go: true, why: 'no deadline' });
  assert.equal(shouldAsk({ nowMs: 1, deadlineMs: undefined }).go, true);
  assert.equal(shouldAsk({ nowMs: 1, deadlineMs: undefined }).why, 'no deadline');
  for (const bad of [undefined, null, 7, 'x', [], {}]) assert.doesNotThrow(() => shouldAsk(bad));
  assert.equal(shouldAsk({ nowMs: 'x', deadlineMs: 5 }).go, false);
  assert.equal(shouldAsk({ nowMs: 'x', deadlineMs: 5 }).why, 'no clock');
});
test('shouldAsk: one more problem must fit 1.5 × the slowest so far plus the reserve', () => {
  const base = { askMs: [2 * MIN, 4 * MIN, 3 * MIN], reserveMs: 8 * MIN, deadlineMs: 100 * MIN };
  // needs 1.5×4 + 8 = 14 minutes
  assert.equal(shouldAsk({ ...base, nowMs: 86 * MIN }).go, true, 'exactly 14 minutes left still goes');
  assert.equal(shouldAsk({ ...base, nowMs: 86 * MIN + 1 }).go, false, 'a millisecond short does not');
  const no = shouldAsk({ ...base, nowMs: 90 * MIN });
  assert.equal(no.go, false);
  assert.match(no.why, /10 minute\(s\) left; one more problem needs about 14/);
});
test('shouldAsk: with no problem timed yet it assumes four minutes; the reserve defaults to eight', () => {
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 14 * MIN, askMs: [] }).go, true);      // 1.5×4 + 8 = 14
  assert.equal(shouldAsk({ nowMs: 1, deadlineMs: 14 * MIN, askMs: [] }).go, false);
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 14 * MIN }).go, true);
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 14 * MIN, askMs: [NaN, -5, 'x'] }).go, true, 'junk timings are ignored');
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 14 * MIN, askMs: [], reserveMs: -1 }).go, true, 'a negative reserve is the default, not a gift');
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 4 * MIN, askMs: [], reserveMs: 0 }).go, false);
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 6 * MIN, askMs: [], reserveMs: 0 }).go, true);
});
test('shouldAsk: firstMs replaces the four-minute assumption until a problem has been timed', () => {
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 2 * MIN, askMs: [], reserveMs: 0, firstMs: 60000 }).go, true);   // 1.5 × 1 min = 1.5 ≤ 2
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 1.4 * MIN, askMs: [], reserveMs: 0, firstMs: 60000 }).go, false);
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 2 * MIN, askMs: [4 * MIN], reserveMs: 0, firstMs: 60000 }).go, false, 'a timed problem beats the assumption');
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 5 * MIN, askMs: [], reserveMs: 0, firstMs: -1 }).go, false, 'a negative firstMs is ignored: the 4-minute default needs 6');
});
test('resumeFrom: only the same night, level and champion, with proposals and answers', () => {
  const cp = { night: '20261216', level: 7, champion: 'P', proposals: [{}], problems: [{}, {}, {}] };
  const want = { night: '20261216', level: 7, champion: 'P' };
  assert.deepEqual(resumeFrom(cp, want), { ok: true, done: 3 });
  assert.deepEqual(resumeFrom({ ...cp, problems: [] }, want), { ok: true, done: 0 });
  assert.equal(resumeFrom({ ...cp, night: '20261215' }, want).ok, false);
  assert.equal(resumeFrom({ ...cp, level: 8 }, want).ok, false);
  assert.equal(resumeFrom({ ...cp, champion: 'Q' }, want).ok, false);
  assert.equal(resumeFrom({ ...cp, proposals: null }, want).ok, false);
  assert.equal(resumeFrom({ ...cp, problems: 'x' }, want).ok, false);
  assert.match(resumeFrom(null, want).why, /no checkpoint/);
  assert.match(resumeFrom({ ...cp, night: 'x' }, want).why, /another night/);
  assert.match(resumeFrom({ ...cp, level: 1 }, want).why, /level/);
  assert.match(resumeFrom({ ...cp, champion: 'z' }, want).why, /champion/);
  for (const bad of [undefined, 3, 'x', []]) assert.equal(resumeFrom(bad, bad).ok, false);
});
test('statusOf: says how the night ended, and what it could not judge', () => {
  assert.deepEqual(statusOf({ done: 30, n: 30 }), { partial: false, say: 'all 30 problems answered' });
  const b = statusOf({ done: 27, n: 30, stoppedBy: 'budget' });
  assert.equal(b.partial, true);
  assert.equal(b.say, 'PARTIAL: 27 of 30 problems answered (the time before the morning brief ran out)');
  assert.match(statusOf({ done: 12, n: 30, stoppedBy: 'ollama' }).say, /Ollama stopped answering/);
  assert.match(statusOf({ done: 12, n: 30, stoppedBy: 'killed' }).say, /killed or restarted/);
  assert.match(statusOf({ done: 12, n: 30, stoppedBy: 'zzz' }).say, /it stopped early/);
  assert.match(statusOf({ done: 12, n: 30 }).say, /PARTIAL: 12 of 30 problems answered \(it stopped early\)/);
  assert.match(statusOf({ done: MIN_TO_JUDGE - 1, n: 30, stoppedBy: 'budget' }).say, /under 10, so recorded and not judged/);
  assert.doesNotMatch(statusOf({ done: MIN_TO_JUDGE, n: 30, stoppedBy: 'budget' }).say, /not judged/);
  assert.equal(statusOf({ done: 0, n: 0 }).partial, true, 'nothing asked and nothing answered is not a complete night');
  for (const bad of [undefined, null, 5, 'x']) assert.doesNotThrow(() => statusOf(bad));
});
test('the default export carries the same four things', () => {
  assert.deepEqual(Object.keys(R).sort(), ['MIN_TO_JUDGE', 'resumeFrom', 'shouldAsk', 'statusOf']);
  assert.equal(MIN_TO_JUDGE, 10);
});
test('fuzz: nothing here throws on garbage, and shouldAsk always answers { go: boolean, why: string }', () => {
  const junk = [undefined, null, NaN, Infinity, -Infinity, 0, -1, 1e308, '', 'x', [], [1], {}, { nowMs: NaN }, { deadlineMs: NaN }, { nowMs: 1, deadlineMs: 2, askMs: 'x' }, () => 1, Symbol.iterator.toString()];
  for (const a of junk) for (const b of junk) {
    const g = shouldAsk({ nowMs: a, deadlineMs: b, askMs: [a, b], reserveMs: b });
    assert.equal(typeof g.go, 'boolean'); assert.equal(typeof g.why, 'string');
    assert.doesNotThrow(() => resumeFrom(a, b)); assert.doesNotThrow(() => statusOf({ done: a, n: b, stoppedBy: a }));
  }
});
test('shouldAsk: a problem that took no time at all still counts as timed; a number that is not a number never does', () => {
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 1 * MIN, askMs: [0], reserveMs: 0 }).go, true, 'a timed zero needs nothing, not the four-minute guess');
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 0, askMs: [], reserveMs: 0, firstMs: 0 }).go, true, 'firstMs of zero is honoured');
  assert.equal(shouldAsk({ nowMs: NaN, deadlineMs: 5 }).why, 'no clock', 'NaN is not a clock');
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: NaN }).why, 'no deadline', 'NaN is not a deadline');
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 6 * MIN, askMs: [0], reserveMs: '0' }).go, false, 'a reserve that is text is the default eight minutes');
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 14 * MIN, askMs: ['999999999'], reserveMs: 8 * MIN }).go, true, 'a timing that is text is ignored');
  assert.equal(shouldAsk({ nowMs: 0, deadlineMs: 14 * MIN, askMs: [], reserveMs: 8 * MIN, firstMs: '0' }).go, true, 'firstMs that is text is the four-minute default (14 minutes fits exactly)');
  assert.equal(shouldAsk({ nowMs: 1, deadlineMs: 14 * MIN, askMs: [], reserveMs: 8 * MIN, firstMs: '0' }).go, false);
});

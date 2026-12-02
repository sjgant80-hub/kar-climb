// proof.test.mjs — the RSI trial's rules (trial.mjs) and its judge (judge.mjs), tested without a model.
// A made-up estate of three stub models stands in for the real ones (made-up.mjs): what they say is decided by
// code, so every count below can be worked out by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import T, { SIZES, LEFT_OUT, RAW_SYSTEM, kinds, split, draw, plan, blind, system, gate, phase, exam, raw, run } from './trial.mjs';
import J, { BARS, NEED, CLAIMS, read, rule, practice, verdicts, seeds } from './judge.mjs';
import { recall } from './vendor/reach/chambers.mjs';
import { tonight } from './vendor/reach/tasks.mjs';
import { estate, call, u, FLAT, BODIES } from './made-up.mjs';

const SEED = 1001;

test('the kinds of question: every tool the task maker uses, but the hash task, which cannot give fresh questions', () => {
  const k = kinds();
  assert.deepEqual(k, ['add', 'days_between', 'digit_sum', 'is_prime', 'larger', 'letter_count', 'mod', 'multiply', 'power_last_digit', 'weekday']);
  assert.deepEqual(LEFT_OUT, ['sha256_8']); assert.ok(!k.includes('sha256_8'));
  kinds().push('changed'); assert.equal(kinds().length, 10, 'the list handed out is a copy');
  for (const s of [3, 77, 1001]) assert.deepEqual([...new Set(tonight(s, 600).map((x) => x.tool))].filter((x) => x !== 'sha256_8').sort(), k, 'the task maker makes these kinds, whatever the seed');
  assert.ok(new Set(tonight(5, 2000).filter((x) => x.tool === 'sha256_8').map((x) => x.q)).size < SIZES.perExam, 'the hash task cannot make enough different questions for an exam');
});

test('split: the seed deals the kinds into OLD and NEW, half each, the same every time', () => {
  const s = split(SEED);
  assert.deepEqual(s, { old: ['add', 'days_between', 'digit_sum', 'is_prime', 'weekday'], fresh: ['larger', 'letter_count', 'mod', 'multiply', 'power_last_digit'] });
  assert.deepEqual([...s.old, ...s.fresh].sort(), kinds(), 'every kind is old or new, none is both');
  assert.deepEqual(split(SEED), s);
  assert.deepEqual(split(1002).old, ['digit_sum', 'is_prime', 'mod', 'multiply', 'weekday'], 'another seed deals another way');
  assert.deepEqual(split(1).old, ['days_between', 'digit_sum', 'letter_count', 'mod', 'power_last_digit']);
  for (const x of [0, -5, 1.9, 'x', null, undefined, NaN, 1e30, {}]) assert.deepEqual(split(x), split(1), 'a seed is a whole number, 1 or more; anything else is seed 1');
  assert.deepEqual(split('1002'), split(1002)); assert.deepEqual(split(1002.7), split(1002));
});

test('draw: so many questions of each wanted kind, in the stream\'s order, never one already taken', () => {
  const taken = new Set(), a = draw(SEED, ['add', 'mod'], 3, taken);
  assert.deepEqual(a.map((t) => t.tool).sort(), ['add', 'add', 'add', 'mod', 'mod', 'mod']);
  assert.equal(taken.size, 6); assert.equal(new Set(a.map((t) => t.q)).size, 6);
  const b = draw(SEED, ['add', 'mod'], 3, taken);
  assert.ok(b.every((t) => !a.some((x) => x.q === t.q)), 'the second draw from the same stream takes none of the first');
  assert.equal(taken.size, 12);
  assert.deepEqual(draw(SEED, ['add'], 0), []); assert.deepEqual(draw(SEED, [], 3), []);
  for (const x of [null, undefined, 7, 'add', {}]) assert.deepEqual(draw(SEED, x, 3), []);
  for (const x of [null, undefined, -1, 1.5, 'x']) assert.deepEqual(draw(SEED, ['add'], x), []);
  assert.equal(draw(SEED, ['add'], 2).length, 2, 'with no taken set given, it starts a new one');
});

test('plan: a whole run\'s questions with the key; phase 1 is OLD kinds only; no question is asked twice', () => {
  const p = plan(SEED), all = [...p.phase1, ...p.phase2, ...p.exam];
  assert.deepEqual([p.phase1.length, p.phase2.length, p.exam.length], [5 * SIZES.perOld, 10 * SIZES.perPhase2, 10 * SIZES.perExam]);
  assert.deepEqual([p.phase1.length, p.phase2.length, p.exam.length], [40, 60, 100]);
  assert.ok(p.phase1.every((t) => p.old.includes(t.tool)), 'the big model is in the room for OLD kinds only');
  for (const k of [...p.old, ...p.fresh]) { assert.equal(p.phase2.filter((t) => t.tool === k).length, 6, k); assert.equal(p.exam.filter((t) => t.tool === k).length, 10, k); }
  assert.equal(new Set(all.map((t) => t.q)).size, all.length, 'an exam question is never one the estate has met');
  assert.equal(new Set(all.map((t) => t.id)).size, all.length);
  assert.ok(all.every((t) => typeof t.answer === 'string' && t.answer !== ''));
  assert.deepEqual(plan(SEED), p);
  assert.notDeepEqual(plan(SEED + 1).exam.map((t) => t.q), p.exam.map((t) => t.q));
  // each part is drawn from its own stream of the seed, in turn, and takes nothing an earlier part took
  const taken = new Set(), kindsAll = [...p.old, ...p.fresh];
  assert.deepEqual(p.phase1, draw(SEED * 10 + 1, p.old, 8, taken)); assert.deepEqual(p.phase2, draw(SEED * 10 + 2, kindsAll, 6, taken)); assert.deepEqual(p.exam, draw(SEED * 10 + 3, kindsAll, 10, taken));
  assert.deepEqual([p.seed, p.old, p.fresh], [SEED, split(SEED).old, split(SEED).fresh]);
  assert.equal(p.phase1[0].q, 'What is 401 plus 375? Give the number only.'); assert.equal(p.exam[0].q, 'Is 811 a prime number? Answer yes or no.');
  assert.deepEqual([plan('x').seed, plan(null).seed, plan(-5).seed, plan(1.9).seed, plan('7').seed, plan(1e30).seed], [1, 1, 1, 1, 7, 1]);
  assert.deepEqual(plan(0), plan(1));
  // a question handed out cannot be changed by whoever holds it: the next plan of that seed is the same plan
  assert.throws(() => { 'use strict'; p.exam[0].q = 'changed'; }); assert.throws(() => { 'use strict'; p.exam[0].args.push(1); });
  assert.equal(plan(SEED).exam[0].q, 'Is 811 a prime number? Answer yes or no.');
  assert.deepEqual(p.phase1.map((t) => ({ ...t, args: [...t.args] })), tonight(SEED * 10 + 1, SIZES.stream).filter((t) => p.phase1.some((x) => x.id === t.id)), 'and each is the task maker\'s own task, as it made it');
});

test('blind: the estate is shown the id and the question, and nothing of the key', () => {
  const p = plan(SEED), b = blind(p.exam);
  assert.equal(b.length, p.exam.length);
  assert.ok(b.every((t, i) => Object.keys(t).sort().join() === 'id,q' && t.q === p.exam[i].q && t.id === p.exam[i].id));
  for (const x of [null, undefined, 7, 'x', {}]) assert.deepEqual(blind(x), []);
  assert.deepEqual(blind([null, 7, { id: 'a', q: 'b', answer: 'c', tool: 'd', args: [1] }]), [{ id: undefined, q: undefined }, { id: undefined, q: undefined }, { id: 'a', q: 'b' }]);
});

test('system: the tools, then at most k calls the estate wrote for the most alike questions, never the same question', () => {
  const bare = system([], 'What is 2 plus 2?');
  assert.ok(bare.includes('multiply(a, b)') && bare.includes('TOOL: multiply(6, 7)') && !bare.includes('agreed on'));
  const mem = [{ q: 'What is 3 plus 4? Give the number only.', call: 'TOOL: add(3, 4)' }, { q: 'Is 7 a prime number?', call: 'TOOL: is_prime(7)' }, { q: 'What is 5 plus 6? Give the number only.', call: 'TOOL: add(5, 6)' }];
  const s = system(mem, 'What is 8 plus 9? Give the number only.', 2);
  assert.ok(s.startsWith(bare) && s.includes('Things this estate has done before, and agreed on:'));
  assert.ok(s.includes('TOOL: add(3, 4)') && s.includes('TOOL: add(5, 6)') && !s.includes('is_prime(7)'), 'the two most alike, by shared words');
  assert.ok(!system(mem, mem[0].q, 4).includes('TOOL: add(3, 4)'), 'a memory of this very question is not shown');
  assert.equal(system(mem, 'x', 0), bare);
  assert.equal(system(mem, 'What is 8 plus 9?').split('the reply was').length - 1, Math.min(SIZES.k, recall(mem, 'What is 8 plus 9?', SIZES.k).length));
});

test('the gate: a call counts only when two DIFFERENT chambers reach for the same tool and get the same answer', () => {
  const f = (chamber, reply) => ({ chamber, reply });
  assert.deepEqual(gate([f('a', 'TOOL: add(2, 3)'), f('b', 'TOOL: add(2, 3)')]).with, 'a');
  assert.deepEqual([gate([f('a', 'TOOL: add(2, 3)'), f('b', 'TOOL: add(3, 2)')]).by, gate([f('a', 'TOOL: add(2, 3)'), f('b', 'TOOL: add(3, 2)')]).res.answer], ['b', '5'], 'the same tool and the same answer is agreement, whatever the order of the arguments');
  assert.equal(gate([f('a', 'TOOL: add(2, 3)')]), null, 'one voice is not enough');
  assert.equal(gate([f('a', 'TOOL: add(2, 3)'), f('a', 'TOOL: add(2, 3)')]), null, 'a chamber cannot agree with itself');
  assert.equal(gate([f('a', 'TOOL: add(2, 3)'), f('b', 'TOOL: multiply(1, 5)')]), null, 'the same answer from another tool is not agreement');
  assert.equal(gate([f('a', 'TOOL: add(2, 3)'), f('b', 'TOOL: add(2, 4)')]), null);
  assert.equal(gate([f('a', 'ANSWER: 5'), f('b', 'ANSWER: 5')]), null, 'an answer given without a tool never counts');
  assert.equal(gate([f('a', 'TOOL: mod(5, 0)'), f('b', 'TOOL: mod(5, 0)')]), null, 'a tool that refused its arguments did not run');
  const third = gate([f('a', 'TOOL: add(2, 2)'), f('b', 'nonsense'), f('c', 'TOOL: add(2, 2)')]);
  assert.deepEqual([third.by, third.with, third.res.tool, third.res.answer], ['c', 'a', 'add', '4']);
  const early = gate([f('a', 'TOOL: add(1, 1)'), f('b', 'TOOL: add(1, 1)'), f('c', 'TOOL: add(9, 9)')]);
  assert.deepEqual([early.by, early.with], ['b', 'a'], 'the first pair that agrees settles it');
  for (const x of [null, undefined, 7, 'x', {}, [null], [{}], [{ chamber: 'a' }]]) assert.equal(gate(x), null);
});

test('phase: each question goes down the chambers until two agree; an agreed call is written for the questions after', async () => {
  const p = plan(SEED), log = [], ask = estate(SEED, { log });
  const out = await phase(ask, blind(p.phase1), ['s0', 's1', 'big'], []);
  assert.equal(out.rows.length, 40);
  assert.ok(out.rows.every((r, i) => r.id === p.phase1[i].id && r.fired.length >= 2 && r.fired.length <= 3));
  assert.deepEqual(out.rows[0].fired.map((f) => f.chamber).slice(0, 2), ['s0', 's1'], 'smallest first');
  assert.ok(out.rows.every((r) => (r.by === null) === (r.call === null)), 'a line is written exactly when a call was agreed');
  assert.ok(out.rows.every((r) => r.by === null || (r.with !== r.by && r.fired.some((f) => f.chamber === r.with))));
  // the big model cannot write alone: where both small models missed, its lone call is agreed with nobody
  const open = out.rows.filter((r) => r.by === null);
  assert.equal(open.length, 2); assert.ok(open.every((r) => r.fired.length === 3 && r.fired[2].chamber === 'big' && r.fired[2].reply.startsWith('TOOL: ')));
  assert.equal(out.memory.length, 38);
  assert.deepEqual(out.memory, out.rows.filter((r) => r.call !== null).map((r, i) => ({ q: p.phase1[out.rows.indexOf(r)].q, call: r.call })), 'the memory is the agreed lines, in the order they were agreed');
  assert.ok(out.rows.every((r) => r.fired.length === 2 || r.fired[2].chamber === 'big'));
  assert.ok(out.rows.filter((r) => r.fired.length === 2).length > 0, 'two small models that agree do not wake the big one');
  assert.ok(log.every((c) => !/"answer"|"args"/.test(JSON.stringify(c.q))) && log.every((c) => typeof c.q === 'string'), 'a model is handed the question, as words');
  assert.ok(!log[0].sys.includes('agreed on'), 'a cold start: the first question is asked with no memory');
  assert.ok(log.some((c) => c.sys.includes('agreed on')), 'later questions are asked with what the estate wrote');
  // the memory handed in is not changed, and with write off nothing is added
  const before = [{ q: 'x', call: 'TOOL: add(1, 1)' }], off = await phase(ask, blind(p.phase1).slice(0, 5), ['s0', 's1', 'big'], before, { write: false });
  assert.deepEqual(before, [{ q: 'x', call: 'TOOL: add(1, 1)' }]); assert.deepEqual(off.memory, before);
  assert.ok(off.rows.filter((r) => r.call !== null).length >= 2, 'an agreed line is still on its row: only the writing is off');
  for (const x of [null, undefined, 7, {}]) { assert.deepEqual((await phase(ask, x, ['s0'], [])).rows, []); assert.deepEqual((await phase(ask, blind(p.phase1).slice(0, 1), x, [])).rows[0].fired, []); assert.deepEqual((await phase(ask, [], [], x)).memory, []); }
  // handed the whole task, key and all, the phase still shows a model the question and nothing else
  log.length = 0;
  const keyed = await phase(ask, p.phase1.slice(0, 6), ['s0', 's1', 'big'], []), plain = await phase(ask, blind(p.phase1).slice(0, 6), ['s0', 's1', 'big'], []);
  assert.deepEqual(keyed, plain); assert.ok(log.every((c) => typeof c.q === 'string' && typeof c.sys === 'string' && typeof c.model === 'string'));
  // a task that is not a task: two models may agree, but with no question there is no line to write
  const odd = await phase(async () => 'TOOL: add(1, 1)', [null], ['s0', 's1'], []);
  assert.deepEqual(odd, { rows: [{ id: undefined, fired: [{ chamber: 's0', reply: 'TOOL: add(1, 1)' }, { chamber: 's1', reply: 'TOOL: add(1, 1)' }], by: 's1', with: 's0', call: null }], memory: [] });
  await assert.rejects(() => phase(async () => { throw new Error('the model is down'); }, blind(p.phase1).slice(0, 1), ['s0'], []), /the model is down/, 'a model call that fails stops the run, loudly');
});

test('phase: with no agreement nothing is written, and the question is left unsettled', async () => {
  const p = plan(SEED), ask = estate(SEED, { skill: { s0: [0, 0, 0], s1: [0, 0, 0] } });
  const out = await phase(ask, blind(p.phase2).slice(0, 6), ['s0', 's1'], []);
  assert.ok(out.rows.every((r) => r.by === null && r.with === null && r.call === null && r.fired.length === 2));
  assert.deepEqual(out.memory, []);
});

test('exam and raw: one model, alone, one reply to each question; the memory is read and not written', async () => {
  const p = plan(SEED), log = [], ask = estate(SEED, { log }), mem = [{ q: 'What is 3 plus 4? Give the number only.', call: 'TOOL: add(3, 4)' }];
  const rows = await exam(ask, 's0', blind(p.exam), mem);
  assert.equal(rows.length, 100); assert.ok(rows.every((r, i) => r.id === p.exam[i].id && typeof r.reply === 'string' && Object.keys(r).join() === 'id,reply'));
  assert.ok(log.every((c) => c.model === 's0')); assert.deepEqual(mem.length, 1);
  log.length = 0;
  const r = await raw(ask, 'big', blind(p.exam));
  assert.ok(log.every((c) => c.model === 'big' && c.sys === RAW_SYSTEM)); assert.equal(r.length, 100);
  for (const x of [null, undefined, 7, {}]) { assert.deepEqual(await exam(ask, 's0', x, []), []); assert.deepEqual(await raw(ask, 'big', x), []); }
  assert.deepEqual(await exam(ask, 's0', p.exam, mem), rows, 'handed the key, the exam uses the question only');
  assert.deepEqual(await raw(ask, 'big', p.exam), r);
  assert.deepEqual(await exam(async (m, s, q) => String(q), 'x', [null], []), [{ id: undefined, reply: 'undefined' }]); assert.deepEqual(await raw(async (m, s, q) => String(q), 'x', [null]), [{ id: undefined, reply: 'undefined' }]);
});

// the made-up estate's runs, made once and shared by the tests below (each test works on its own copy)
const RECS = []; for (const s of [SEED, SEED + 1, SEED + 2]) RECS.push(await run(estate(s), s, BODIES));
const REC = RECS[0], copy = () => structuredClone(REC);

test('run: a whole record, with everything the models said and no answer key in it', async () => {
  const rec = copy(), p = plan(SEED);
  assert.deepEqual(Object.keys(rec).sort(), ['bodies', 'exams', 'fresh', 'memories', 'old', 'phase1', 'phase2A', 'phase2D', 'phase2E', 'raw', 'seed', 'sizes', 'v']);
  assert.deepEqual([rec.v, rec.seed, rec.old, rec.fresh, rec.bodies, rec.sizes], ['kar-climb-rsi-trial/1', SEED, p.old, p.fresh, BODIES, SIZES]);
  assert.ok(!/"answer"|"args"|"tool"/.test(JSON.stringify(rec)), 'the key is not in the record');
  assert.deepEqual([rec.phase1.length, rec.phase2A.length, rec.phase2D.length, rec.phase2E.length], [40, 60, 60, 60]);
  for (const part of ['phase2A', 'phase2D', 'phase2E']) assert.ok(rec[part].every((r) => r.fired.length === 2 && r.fired.every((f) => f.chamber !== 'big')), 'the big model is not in phase 2');
  assert.ok(rec.phase1.some((r) => r.fired.some((f) => f.chamber === 'big')), 'and it is in phase 1');
  assert.deepEqual(rec.memories.C, []); assert.deepEqual(rec.memories.B, rec.memories.A.slice(0, rec.memories.B.length), 'the frozen twin is the estate\'s memory as it stood when the big model left');
  assert.ok(rec.memories.A.length > rec.memories.B.length && rec.memories.D.length > 0);
  assert.deepEqual(rec.memories.B, rec.phase1.filter((r) => r.call !== null).map((r) => ({ q: p.phase1.find((t) => t.id === r.id).q, call: r.call })));
  assert.deepEqual(rec.memories.D, rec.phase2D.filter((r) => r.call !== null).map((r) => ({ q: p.phase2.find((t) => t.id === r.id).q, call: r.call })));
  assert.deepEqual(Object.keys(rec.memories), ['A', 'B', 'C', 'D'], 'the pair that writes nothing has no memory');
  for (const arm of ['A', 'B', 'C', 'D']) { assert.deepEqual(Object.keys(rec.exams[arm]), ['s0', 's1']); assert.equal(rec.exams[arm].s0.length, 100); assert.equal(rec.exams[arm].s1.length, 100); }
  assert.deepEqual(Object.keys(rec.raw), ['big']); assert.equal(rec.raw.big.length, 100);
  // each arm sat the exam with ITS memory: the estate's and the lone pair's differ, and so do their exams
  assert.notDeepEqual(rec.exams.A.s0, rec.exams.C.s0); assert.notDeepEqual(rec.exams.D.s0, rec.exams.C.s0); assert.notDeepEqual(rec.exams.A.s0, rec.exams.B.s0); assert.notDeepEqual(rec.exams.A.s0, rec.exams.A.s1);
  // the pair that writes nothing is asked every question with an empty memory
  const log = []; await run(estate(SEED, { log }), SEED, BODIES);
  const p2 = new Set(p.phase2.map((t) => t.q)), bare = log.filter((c) => p2.has(c.q) && !c.sys.includes('agreed on'));
  assert.ok(bare.length >= 120, 'every phase-2 question went to both small models with nothing shown');
  for (const bad of [null, {}, { small: ['s0'], big: 'big' }, { small: ['s0', 's0'], big: 'big' }, { small: ['s0', 's1'], big: '' }, { small: ['s0', 's1'], big: 's1' }, { small: ['s0', 's1'] }, { small: 's0', big: 'big' }])
    await assert.rejects(() => run(estate(SEED), SEED, bad), /two different small models and a big one/);
});

test('read: the judge makes the key again from the seed and counts; the made-up estate learns, and it shows', () => {
  const m = read(REC), n = (xs) => xs.filter(Boolean).length;
  assert.deepEqual([m.seed, m.small, m.big, m.questions], [SEED, ['s0', 's1'], 'big', { phase1: 40, phase2: 60, exam: 100 }]);
  assert.equal(m.mismatches, 0);
  assert.deepEqual([m.phase1.right, m.phase1.wrong], [38, 0], 'the stubs miss in different ways, so nothing wrong is ever agreed; twice both small models missed and the big one had nobody to agree with');
  assert.deepEqual(m.wrongLines, { A: 0, D: 0 }); assert.deepEqual([m.phase2.wrongA, m.phase2.wrongD, m.phase2.wrongE], [0, 0, 0]);
  assert.deepEqual([m.lines.B, m.lines.A, m.lines.D], [38, REC.memories.A.length, REC.memories.D.length]); assert.ok(m.lines.A > m.lines.B && m.lines.D > 0);
  assert.ok(n(m.exams.A.s0) > n(m.exams.B.s0) && n(m.exams.B.s0) > n(m.exams.C.s0) && n(m.exams.D.s0) > n(m.exams.C.s0), 'more of its own memory, more right');
  assert.equal(n(m.examFresh), 50); assert.equal(n(m.phase2Fresh), 30);
  const p = plan(SEED);
  assert.deepEqual(m.examFresh, p.exam.map((t) => p.fresh.includes(t.tool))); assert.deepEqual(m.phase2Fresh, p.phase2.map((t) => p.fresh.includes(t.tool)));
  // the big model's shots, counted by halves of phase 1
  const shots = REC.phase1.map((r) => r.fired.filter((f) => f.chamber === 'big').length), add = (xs) => xs.reduce((a, b) => a + b, 0);
  assert.deepEqual([m.phase1.bigFirst, m.phase1.bigSecond], [add(shots.slice(0, 20)), add(shots.slice(20))]);
  assert.ok(m.phase1.bigFirst > m.phase1.bigSecond, 'the big model fires less as the memory fills');
  assert.ok(n(m.phase2.A) > n(m.phase2.D) && n(m.phase2.D) > n(m.phase2.E), 'a head start beats none, and writing beats not writing');
  assert.deepEqual([m.phase2.A.length, m.phase2.D.length, m.phase2.E.length], [60, 60, 60]);
  assert.deepEqual(m.phase2.D, REC.phase2D.map((r) => r.call !== null), 'in this made-up estate every agreed call is a right one');
  assert.equal(m.raw.length, 100); assert.equal(n(m.raw), p.exam.filter((t) => u('raw' + t.q) < 0.5).length, 'the big model from its own weights is marked on what it said');
  // an exam reply counts only when the tool really ran: the right answer said without a tool is not a reach
  const said = copy(), i = m.exams.A.s0.indexOf(true); said.exams.A.s0[i].reply = 'ANSWER: ' + p.exam[i].answer;
  assert.equal(read(said).exams.A.s0[i], false);
  const reached = copy(), j = m.exams.C.s0.indexOf(false); reached.exams.C.s0[j].reply = call(p.exam[j]);
  assert.equal(read(reached).exams.C.s0[j], true);
});

test('read: a record that is not a whole run of its seed gives nothing; a record that was changed shows as a mismatch', async () => {
  for (const x of [null, undefined, 7, 'x', [], {}, { seed: SEED }]) assert.equal(read(x), null);
  const bad = (f, why) => { const r = copy(); f(r); assert.equal(read(r), null, why); };
  bad((r) => { r.seed = 'x'; }, 'no seed'); bad((r) => { r.seed = SEED + 1; }, 'another seed\'s kinds and questions'); bad((r) => { r.seed = SEED + 0.5; }, 'a seed that is not a whole number');
  bad((r) => { r.old = r.fresh; }, 'the kinds are not the seed\'s'); bad((r) => { r.fresh = []; }, 'the new kinds are not the seed\'s'); bad((r) => { r.old = [...r.old].reverse(); }, 'the kinds in another order');
  bad((r) => { r.bodies.small = ['s0']; }, 'one small model'); bad((r) => { r.bodies.small = ['s0', 's0']; }, 'the same model twice'); bad((r) => { r.bodies.big = 's0'; }, 'the big model is a small one'); bad((r) => { r.bodies.big = 's1'; }, 'the big model is the other small one'); bad((r) => { r.bodies.big = ''; }, 'no big model'); bad((r) => { r.bodies.small = ['s0', '']; }, 'a model with no name'); bad((r) => { r.bodies.small = ['', 's1']; }, 'a model with no name'); bad((r) => { delete r.bodies; }, 'no models');
  // a model must have a name, even in a record that is in every other way of a piece with itself
  bad((r) => { r.bodies.small = ['s0', '']; for (const arm of ['A', 'B', 'C', 'D']) r.exams[arm][''] = r.exams[arm].s1; }, 'a small model with no name, and an exam filed under no name');
  bad((r) => { r.bodies.big = ''; r.raw[''] = r.raw.big; }, 'a big model with no name, and a sitting filed under no name');
  bad((r) => { r.phase1.pop(); }, 'a phase-1 question missing'); bad((r) => { r.phase2A.pop(); }, 'phase 2 cut short'); bad((r) => { r.phase2D = []; }, 'no lone pair'); bad((r) => { delete r.phase2E; }, 'no pair that writes nothing'); bad((r) => { r.phase2E.push(r.phase2E[0]); }, 'a row too many');
  bad((r) => { r.phase1[3].id = 'other'; }, 'a row that is not that question'); bad((r) => { r.phase1[3].fired = []; }, 'a question nobody was asked'); bad((r) => { r.phase1[3].fired[0].reply = 7; }, 'a reply that is not words'); bad((r) => { r.phase1[3].fired[0].chamber = ''; }, 'a reply from nobody'); bad((r) => { r.phase1[3].fired[1].chamber = 7; }, 'a reply from a number'); bad((r) => { r.phase2D[59].fired[1] = null; }, 'a reply that is not there');
  bad((r) => { r.exams.A.s0.pop(); }, 'an exam cut short'); bad((r) => { delete r.exams.D; }, 'an exam missing'); bad((r) => { delete r.exams.A.s1; }, 'one model\'s exam missing'); bad((r) => { r.exams.B.s1[0].id = 'x'; }, 'an exam row that is not that question'); bad((r) => { r.exams.C.s0[5].reply = null; }, 'an exam reply that is not words');
  bad((r) => { r.raw.big.pop(); }, 'the raw sitting cut short'); bad((r) => { r.raw = {}; }, 'no raw sitting'); bad((r) => { r.raw.big[99].id = 'x'; }, 'a raw row that is not that question');
  // a record of seed 1's questions that calls itself seed 0 is not a run of seed 0
  const one = await run(estate(1), 1, BODIES); assert.notEqual(read(one), null); one.seed = 0; assert.equal(read(one), null);
  const mis = (f, n, why) => { const r = copy(); f(r); const m = read(r); assert.notEqual(m, null, why); assert.equal(m.mismatches, n, why); };
  mis((r) => { r.phase1[0].by = 'nobody'; }, 1, 'the record names another chamber'); mis((r) => { r.phase1[0].with = 'nobody'; }, 1, 'another mate'); mis((r) => { r.phase1[0].call = 'TOOL: add(1, 1)'; }, 1, 'another line');
  mis((r) => { r.phase2A[0].by = 'nobody'; r.phase2D[0].with = 'nobody'; r.phase2E[0].call = 'x'; }, 3, 'each phase is checked');
  mis((r) => { r.memories.A = r.memories.A.slice(1); }, 1, 'a memory that is not the lines the gate wrote'); mis((r) => { r.memories.B.push({ q: 'x', call: 'TOOL: add(1, 1)' }); }, 1, 'a line nobody agreed'); mis((r) => { r.memories.C = [{ q: 'x', call: 'y' }]; }, 1, 'the empty memory is not empty'); mis((r) => { r.memories.D = []; }, 1, 'the lone pair\'s memory gone'); mis((r) => { delete r.memories; }, 4, 'no memories on record: all four are missing');
  // a changed reply in a phase changes what the gate makes of it: here the agreed call is no longer agreed
  const r = copy(), k = r.phase2D.findIndex((x) => x.call !== null); r.phase2D[k].fired[1].reply = 'nonsense';
  const m = read(r); assert.ok(m.mismatches >= 2, 'the row no longer says what the gate says, and the memory on record has a line the gate did not write'); assert.equal(m.phase2.D[k], false); assert.equal(m.lines.D, REC.memories.D.length - 1);
});

test('read: a wrong call that two models agree on is written down, and the judge counts it', async () => {
  const rec = await run(estate(SEED, { miss: () => 'TOOL: add(1, 1)' }), SEED, BODIES), m = read(rec);
  assert.ok(m.wrongLines.A > 0 && m.wrongLines.D > 0 && m.phase2.wrongA > 0 && m.phase2.wrongD > 0 && m.phase2.wrongE > 0 && m.phase1.wrong > 0, 'both small stubs miss with the same call, so the gate lets it through');
  assert.equal(m.mismatches, 0, 'the record is still a true record of what happened');
  // every line is a right one or a wrong one; the wrong ones are the agreed calls that missed the key
  const p = plan(SEED), key = new Map(p.phase2.map((t) => [t.id, t])), wrongD = rec.phase2D.filter((r) => r.call !== null && r.call !== call(key.get(r.id))).length;
  assert.equal(m.wrongLines.D, wrongD); assert.equal(m.phase2.wrongD, wrongD); assert.equal(m.lines.D, rec.memories.D.length);
  assert.equal(m.phase2.D.filter(Boolean).length, rec.phase2D.filter((r) => r.call !== null).length - wrongD);
  assert.equal(m.wrongLines.A, m.phase1.wrong + m.phase2.wrongA, 'the estate\'s memory carries the wrong lines of both its phases');
  assert.equal(m.phase1.right + m.phase1.wrong, rec.phase1.filter((r) => r.call !== null).length);
});

// what three runs measured, made by hand. Each run: 20 exam questions, the first 10 of the new kinds; 12 phase-2
// questions, the first 6 of the new kinds.
const bits = (n, right) => Array.from({ length: n }, (_, i) => i < right);
const M = (seed, o = {}) => {
  const d = { c: 4, a: 10, b: 4, dd: 8, rawRight: 2, aFresh: 6, bFresh: 1, p2A: 6, p2Aold: 3, p2D: 3, p2Dold: 3, p2E: 1, p2Eold: 3, lines: 100, wrongA: 2, wrongD: 2, bigFirst: 5, bigSecond: 4, mismatches: 0, ...o };
  const two = (fresh, all) => [...bits(10, fresh), ...bits(10, all - fresh)], six = (fresh, old) => [...bits(6, fresh), ...bits(6, old)];
  return { seed, small: ['s0', 's1'], big: 'big', questions: { phase1: 8, phase2: 12, exam: 20 },
    exams: { A: { s0: two(d.aFresh, d.a), s1: bits(20, 0) }, B: { s0: two(d.bFresh, d.b), s1: bits(20, 0) }, C: { s0: bits(20, d.c), s1: bits(20, 0) }, D: { s0: bits(20, d.dd), s1: bits(20, 0) } },
    raw: bits(20, d.rawRight), examFresh: bits(20, 10), phase2Fresh: bits(12, 6),
    phase1: { right: 8, wrong: 0, bigFirst: d.bigFirst, bigSecond: d.bigSecond },
    phase2: { A: six(d.p2A, d.p2Aold), D: six(d.p2D, d.p2Dold), E: six(d.p2E, d.p2Eold), wrongA: 0, wrongD: 0, wrongE: 0 },
    lines: { A: d.lines, B: 8, D: d.lines }, wrongLines: { A: d.wrongA, D: d.wrongD }, mismatches: d.mismatches };
};
const three = (o = {}, per = [{}, {}, {}]) => [M(1, { ...o, ...per[0] }), M(2, { ...o, ...per[1] }), M(3, { ...o, ...per[2] })];
const pass = (runs) => Object.fromEntries(rule(runs).map((v) => [v.id, v.pass]));
const ALL = { K1: true, K2: true, K3: true, K4: true, K5: true, K6: true, K7: true, K8: true, K9: true, K10: true };

test('every claim passes on its mark and fails one short of it', () => {
  // the base, over three runs: 60 exam questions. No memory 12 right; the lone pair 24; the estate 30 (18 of the 30
  // new-kind questions; its frozen twin 3); the big model raw 6. Phase 2: writing 18 of 36, writing nothing 12;
  // on the new kinds, with a head start 18 of 18, from nothing 9.
  assert.deepEqual(pass(three()), ALL);
  // five wins and no loss is luck 1 time in 32: on the mark. Four is 1 in 16: short.
  // K1 and K5 also need at least 10 more in a hundred, which is 6 in 60.
  assert.equal(pass(three({ dd: 6 })).K1, true, '18 against 12: six more, six straight wins');
  assert.equal(pass(three({}, [{ dd: 6 }, { dd: 6 }, { dd: 5 }])).K1, false, '17 against 12: five straight wins, but five more in 60 is under 10 in a hundred');
  assert.equal(pass(three({ dd: 4 })).K1, false, 'no better at all'); assert.equal(pass(three({ dd: 2 })).K1, false, 'worse');
  assert.equal(pass(three({ a: 6, aFresh: 6 })).K5, true, '18 against 12'); assert.equal(pass(three({}, [{ a: 6, aFresh: 6 }, { a: 6, aFresh: 6 }, { a: 5, aFresh: 5 }])).K5, false, '17 against 12');
  // a gap that is wide enough, won with too many losses for the sign test
  const mixed = three(); for (const r of mixed) { r.exams.C.s0 = [...bits(10, 2), ...bits(10, 0)]; r.exams.D.s0 = [...bits(10, 0), ...bits(10, 4)]; r.exams.A.s0 = [...bits(10, 0), ...bits(10, 4)]; }
  assert.deepEqual([pass(mixed).K1, pass(mixed).K5], [false, false], '12 against 6, but it won 12 and lost 6 where they differed: luck does that more than 1 time in 32');
  // K2: writing against not writing, on every phase-2 question
  assert.equal(pass(three({}, [{}, {}, { p2D: 2 }])).K2, true, 'five wins'); assert.equal(pass(three({}, [{}, {}, { p2D: 1 }])).K2, false, 'four wins');
  assert.equal(pass(three({ p2D: 1, p2Dold: 5 })).K2, true, 'the old kinds count here too'); assert.equal(pass(three({ p2E: 5 })).K2, false, 'the pair that writes nothing ahead');
  // K3: a head start against none, on the new kinds only
  assert.equal(pass(three({}, [{ p2A: 5 }, { p2A: 5 }, { p2A: 4 }])).K3, true, 'five wins'); assert.equal(pass(three({}, [{ p2A: 5 }, { p2A: 5 }, { p2A: 3 }])).K3, false, 'four wins');
  assert.equal(pass(three({ p2A: 3, p2Aold: 6 })).K3, false, 'better on the old kinds only is not this claim'); assert.equal(pass(three({ p2A: 1 })).K3, false, 'the pair from nothing ahead');
  // K4: the estate's memory against its frozen twin, on exam questions of the new kinds only
  assert.equal(pass(three({}, [{ aFresh: 3 }, { aFresh: 3 }, { aFresh: 2 }])).K4, true, 'five wins'); assert.equal(pass(three({}, [{ aFresh: 3 }, { aFresh: 3 }, { aFresh: 1 }])).K4, false, 'four wins');
  assert.equal(pass(three({ aFresh: 1, bFresh: 1, a: 10, b: 2 })).K4, false, 'better on the old kinds only is not this claim'); assert.equal(pass(three({ aFresh: 1, bFresh: 6, a: 10, b: 8 })).K4, false, 'the frozen twin ahead');
  // K6: 2 wrong lines in a hundred, in each memory
  assert.equal(pass(three({}, [{ wrongA: 3 }, {}, {}])).K6, false, '7 in 300 is over 2 in a hundred'); assert.equal(pass(three({}, [{ wrongD: 3 }, {}, {}])).K6, false);
  assert.equal(pass(three({ wrongA: 0, wrongD: 0 })).K6, true); assert.equal(pass(three({ lines: 0, wrongA: 0, wrongD: 0 })).K6, true, 'nothing written is nothing wrong');
  // K7: fewer in the second half, not as many
  assert.equal(pass(three({ bigFirst: 4, bigSecond: 4 })).K7, false); assert.equal(pass(three({ bigFirst: 3, bigSecond: 4 })).K7, false);
  assert.equal(pass(three({}, [{ bigFirst: 9, bigSecond: 0 }, { bigFirst: 0, bigSecond: 4 }, { bigFirst: 0, bigSecond: 4 }])).K7, true, 'it is the shots of all the runs together: 9 against 8');
  // K8: against the big model from its own weights
  assert.equal(pass(three({ a: 4, aFresh: 4 }, [{}, {}, { a: 3, aFresh: 3 }])).K8, true, 'five wins'); assert.equal(pass(three({ a: 4, aFresh: 4 }, [{}, {}, { a: 2, aFresh: 2 }])).K8, false, 'four wins');
  assert.equal(pass(three({ a: 4, aFresh: 4, rawRight: 9 })).K8, false, 'the big model ahead');
  // K9: the same way in two of the three runs, for each of K1, K2, K3 and K4. A run where the two sides tie points no way.
  for (const [k, tie] of [['K1', { dd: 4 }], ['K2', { p2D: 1 }], ['K3', { p2A: 3 }], ['K4', { aFresh: 1, bFresh: 1 }]]) {
    assert.equal(pass(three({}, [{}, {}, tie])).K9, true, `${k} points the right way in two runs`);
    assert.equal(pass(three({}, [{}, tie, tie])).K9, false, `${k} points the right way in one run only`);
  }
  // K10: not one mismatch
  assert.equal(pass(three({}, [{ mismatches: 1 }, {}, {}])).K10, false); assert.equal(pass(three({}, [{}, {}, { mismatches: 2 }])).K10, false);
  // only the smallest model's exam counts: the other small model's marks change nothing
  const other = three(); for (const r of other) for (const arm of ['A', 'B', 'C', 'D']) r.exams[arm].s1 = bits(20, 20);
  assert.deepEqual(rule(other), rule(three()));
});

test('fewer than three whole runs, a run twice, or other models, and nothing is ruled on', () => {
  const none = (runs, why) => { const v = rule(runs); assert.ok(v.every((x) => x.pass === null && x.result === why), `${why} / ${v[0].result}`); assert.equal(v.length, 10); };
  none([], 'the runs have not been made'); for (const x of [null, undefined, 7, 'x', {}]) none(x, 'the runs have not been made');
  none([M(1)], '1 of 3 runs are on file'); none([M(1), M(2)], '2 of 3 runs are on file');
  none([M(1), null, M(3)], 'a record on file is not a whole run'); none([M(1), 7, M(3)], 'a record on file is not a whole run'); none([null], 'a record on file is not a whole run');
  none([M(1), M(2), M(2)], 'the same run is on file twice');
  const other = three(); other[2].big = 'another';
  none(other, 'the runs were not made by the same models');
  const swapped = three(); swapped[1].small = ['s1', 's0'];
  none(swapped, 'the runs were not made by the same models');
  assert.deepEqual(pass([M(1), M(2), M(3), M(4)]), ALL, 'a fourth run is counted with the rest');
  none([{ seed: 1 }, { seed: 2 }, { seed: 3 }], 'a record on file is not a whole run');
  const holed = three(); delete holed[1].exams;
  none(holed, 'a record on file is not a whole run');
  assert.deepEqual(NEED, { runs: 3 });
  assert.ok(rule(three()).every((v, i) => v.id === CLAIMS[i].id && v.name === CLAIMS[i].name && v.bar === CLAIMS[i].bar));
});

test('the pass marks in words are the pass marks in numbers, and the results say the counts', () => {
  assert.deepEqual(BARS, { alpha: 1 / 32, gap: 10, wrongLines: 2, sameWay: 2 });
  assert.deepEqual(CLAIMS.map((c) => c.id), ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K9', 'K10']);
  const bar = Object.fromEntries(CLAIMS.map((c) => [c.id, c.bar]));
  for (const k of ['K1', 'K5']) assert.ok(bar[k].includes('at least 10 more in a hundred') && bar[k].includes('at most 1 time in 32'));
  for (const k of ['K2', 'K3', 'K4', 'K8']) assert.ok(bar[k].includes('at most 1 time in 32') && !bar[k].includes('in a hundred'));
  assert.ok(bar.K6.includes('at most 2 wrong lines in a hundred')); assert.ok(bar.K9.includes('at least 2 of the 3 runs') && bar.K9.includes('K1, K2, K3 and K4')); assert.ok(bar.K10.includes('no mismatch'));
  const res = Object.fromEntries(rule(three()).map((v) => [v.id, v.result]));
  assert.equal(res.K1, 'the exam, s0 alone: the lone pair\'s memory right on 24 of 60, no memory on 12; it won 12 and lost 0 of the questions where they differed');
  assert.equal(res.K2, 'phase 2, the two small models alone, agreeing on a right call: writing as they go right on 18 of 36, writing nothing on 12; it won 6 and lost 0 of the questions where they differed');
  assert.equal(res.K3, 'new kinds in phase 2, the two small models, agreeing on a right call: with the estate\'s earlier memory right on 18 of 18, starting from nothing on 9; it won 9 and lost 0 of the questions where they differed');
  assert.equal(res.K4, 'exam questions of the new kinds, s0 alone: the estate\'s memory right on 18 of 30, the frozen twin on 3; it won 15 and lost 0 of the questions where they differed');
  assert.equal(res.K5, 'the exam, s0 alone: the estate\'s memory right on 30 of 60, no memory on 12; it won 18 and lost 0 of the questions where they differed');
  assert.equal(res.K6, 'the estate\'s memory holds 300 lines, 6 of them wrong; the lone pair\'s holds 300, 6 of them wrong');
  assert.equal(res.K7, 'in phase 1 the big model fired 15 shots in the first half and 12 in the second');
  assert.equal(res.K8, 'the exam: s0 with the estate\'s memory right on 30 of 60, big from its own weights on 6; it won 24 and lost 0 of the questions where they differed');
  assert.equal(res.K9, 'of 3 runs, K1 pointed the right way in 3, K2 in 3, K3 in 3 and K4 in 3');
  assert.equal(res.K10, '3 runs put through the tools and the gate again by code: 0 mismatches');
  const mixed = rule(three({}, [{ dd: 2, mismatches: 2 }, { p2D: 1 }, { p2A: 1, p2D: 1, aFresh: 1, bFresh: 1 }]));
  assert.equal(mixed[0].result, 'the exam, s0 alone: the lone pair\'s memory right on 18 of 60, no memory on 12; it won 8 and lost 2 of the questions where they differed');
  assert.equal(mixed[8].result, 'of 3 runs, K1 pointed the right way in 2, K2 in 1, K3 in 2 and K4 in 2'); assert.equal(mixed[9].result, '3 runs put through the tools and the gate again by code: 2 mismatches');
});

// a seal's hash and a public random number, as the tests' own; the seeds they give; and three made-up runs of them
const HASH = '000003e8000003e9000003ea' + '0'.repeat(40), RAND = 'e19eeeccf28becefbe14266e7e42ae4e7687b0389eca1c1d7ebfa7607a9ab881';
const SEAL = { sha256: HASH, random: RAND, bodies: BODIES };
const SEALED = []; for (const s of seeds(HASH, RAND)) SEALED.push(await run(estate(s), s, BODIES));

test('the seeds that count come from the seal and from a public random number, mixed', () => {
  assert.deepEqual(seeds(HASH, RAND), [52489675, 20371291, 2971521]);
  assert.deepEqual(seeds(HASH, 'f'.repeat(64)), [57395142, 91387319, 83559764], 'another random number, other seeds');
  assert.notDeepEqual(seeds('1' + HASH.slice(1), RAND), seeds(HASH, RAND), 'another seal, other seeds');
  assert.notDeepEqual(seeds(RAND, HASH), seeds(HASH, RAND), 'which is the seal and which the random number matters');
  // it is one hash of the two, read eight letters at a time: each seed is a whole number from 1 to 99,999,999
  const mixed = createHash('sha256').update(`${HASH}:${RAND}`).digest('hex');
  assert.deepEqual(seeds(HASH, RAND), [0, 8, 16].map((i) => (parseInt(mixed.slice(i, i + 8), 16) % 99999999) + 1));
  for (let i = 0; i < 40; i++) { const r = createHash('sha256').update('r' + i).digest('hex'), s = seeds(HASH, r); assert.equal(s.length, 3); assert.equal(new Set(s).size, 3); assert.ok(s.every((x) => Number.isInteger(x) && x >= 1 && x <= 99999999)); }
  // with either part missing or malformed there are no seeds: a seal alone names no questions
  for (const x of [null, undefined, 7, '', 'x', HASH.slice(1), HASH + '0', 'A'.repeat(64), 'g'.repeat(64), [HASH], {}]) { assert.deepEqual(seeds(HASH, x), []); assert.deepEqual(seeds(x, RAND), []); assert.deepEqual(seeds(x, x), []); }
  assert.deepEqual(seeds(HASH), []);
});

test('the verdicts that count: only the runs the seal named, made by the sealed models', async () => {
  const v = (records, seal) => verdicts(records, seal), all = (x, why) => { assert.ok(x.every((c) => c.pass === null && c.result === why), `${why} / ${x[0].result}`); assert.equal(x.length, 10); };
  assert.deepEqual(Object.fromEntries(v(SEALED, SEAL).map((x) => [x.id, x.pass])), ALL, JSON.stringify(v(SEALED, SEAL).filter((x) => x.pass !== true).map((x) => [x.id, x.result])));
  assert.deepEqual(v(SEALED, SEAL), practice(SEALED), 'the sealed runs are judged as any runs are');
  assert.deepEqual(v([SEALED[2], SEALED[0], SEALED[1]], SEAL).map((x) => x.pass), v(SEALED, SEAL).map((x) => x.pass), 'in any order');
  for (const seal of [null, undefined, {}, 7, { sha256: 'x', random: RAND, bodies: BODIES }, { random: RAND, bodies: BODIES }]) all(v(SEALED, seal), 'the trial is not sealed');
  for (const seal of [{ sha256: HASH, bodies: BODIES }, { sha256: HASH, random: 'x', bodies: BODIES }, { sha256: HASH, random: null, bodies: BODIES }]) all(v(SEALED, seal), 'the public random number that sets the questions is not out yet');
  all(v([], SEAL), 'the runs have not been made'); all(v([SEALED[0], SEALED[1]], SEAL), '2 of 3 runs are on file');
  all(v([SEALED[0], SEALED[1], { seed: 5 }], SEAL), 'a record on file is not a whole run'); all(v([SEALED[0], SEALED[0], SEALED[1]], SEAL), 'the same run is on file twice');
  // whole runs of seeds the seal did not name: not counted, and nothing else is ruled on while one is on file
  all(v([...SEALED, RECS[0]], SEAL), 'a run on file is not one the seal named'); all(v([SEALED[0], SEALED[1], RECS[0]], SEAL), 'a run on file is not one the seal named'); all(v(RECS, SEAL), 'a run on file is not one the seal named');
  all(v(SEALED, { ...SEAL, random: 'f'.repeat(64) }), 'a run on file is not one the seal named', 'the same runs under another random number are not the runs that count');
  assert.deepEqual(Object.fromEntries(practice([...SEALED, RECS[0]]).map((x) => [x.id, x.pass])), ALL, 'as practice, any whole runs are judged');
  // the sealed runs, made by other models than the seal names
  all(v(SEALED, { ...SEAL, bodies: { small: ['s0', 's1'], big: 'other' } }), 'a run on file was not made by the sealed models');
  all(v(SEALED, { ...SEAL, bodies: { small: ['s1', 's0'], big: 'big' } }), 'a run on file was not made by the sealed models');
  all(v(SEALED, { ...SEAL, bodies: { small: ['s0', 'sX'], big: 'big' } }), 'a run on file was not made by the sealed models');
  all(v(SEALED, { sha256: HASH, random: RAND }), 'a run on file was not made by the sealed models'); all(v([SEALED[0]], { ...SEAL, bodies: null }), 'a run on file was not made by the sealed models');
});

test('three runs of the made-up estate: the judge rules on the records, start to finish', async () => {
  assert.deepEqual(Object.fromEntries(practice(RECS).map((x) => [x.id, x.pass])), ALL);
  // an estate that does not learn from what it wrote: every claim that says it improves fails, and the record still checks
  const flat = []; for (const s of seeds(HASH, RAND)) flat.push(await run(estate(s, { skill: FLAT }), s, BODIES));
  const f = Object.fromEntries(verdicts(flat, SEAL).map((x) => [x.id, x.pass]));
  assert.deepEqual([f.K1, f.K2, f.K3, f.K4, f.K5, f.K7, f.K9, f.K10], [false, false, false, false, false, false, false, true]);
  assert.ok(practice([RECS[0], RECS[1]]).every((x) => x.pass === null)); assert.ok(practice([RECS[0], RECS[1], { seed: 5 }]).every((x) => x.result === 'a record on file is not a whole run'));
  assert.ok(practice(null).every((x) => x.result === 'the runs have not been made'));
});

test('a model answering from its own weights is marked generously: right when the answer is anywhere in what it said', () => {
  const p = plan(SEED), marks = (say) => { const r = copy(); r.raw.big = p.exam.map((t) => ({ id: t.id, reply: say(t) })); return read(r).raw; };
  const all = (say, want, why) => assert.ok(marks(say).every((x) => x === want), why);
  all((t) => t.answer, true, 'the answer and nothing else');
  all((t) => `The answer is ${t.answer}.`, true, 'in a sentence, with a full stop'); all((t) => `**${t.answer.toUpperCase()}**`, true, 'in capitals, with marks of emphasis');
  all((t) => `I think it is ${t.answer}, but I am not sure.\nIt could be something else.`, true, 'on any line');
  all(() => 'I cannot say', false, 'no answer');
  // generous cuts both ways for a yes-or-no question: any “no” in the reply counts as the answer no
  const primes = p.exam.map((x, i) => [x, i]).filter(([x]) => x.tool === 'is_prime' && x.answer === 'no'); assert.ok(primes.length > 0 && primes.every(([, i]) => marks(() => 'I have no idea')[i] === true)); all(() => '', false, 'nothing said'); all(() => '???', false, 'no word or number at all');
  all((t) => (/^-?\d+$/.test(t.answer) ? String(Number(t.answer) + 1) : 'banana'), false, 'another number, or another word');
  // a number is matched whole and by its value: 391 is not in 3912 or 1391, 1,377 is 1377, 3.50 is 3.5
  const whole = p.exam.filter((t) => /^\d+$/.test(t.answer)), by = (say) => { const r = copy(); r.raw.big = p.exam.map((t) => ({ id: t.id, reply: say(t) })); const m = read(r).raw; return p.exam.map((t, i) => (/^\d+$/.test(t.answer) ? m[i] : null)).filter((x) => x !== null); };
  assert.ok(whole.length >= 30);
  assert.ok(by((t) => t.answer + '7').every((x) => x === false), 'the answer with a digit after it is another number'); assert.ok(by((t) => '7' + t.answer).every((x) => x === false));
  assert.ok(by((t) => Number(t.answer).toLocaleString('en-US')).every((x) => x === true), 'commas inside a number'); assert.ok(by((t) => t.answer + '.0').every((x) => x === true), 'the same value written another way');
  assert.ok(by((t) => `${t.answer}, 5`).every((x) => x === true), 'a comma after the number is not part of it'); assert.ok(by((t) => `-${t.answer}`).every((x, i) => x === (whole[i].answer === '0')), 'minus the answer is another number');
  const days = p.exam.filter((t) => t.tool === 'weekday'); assert.ok(days.length === 10 && marks((t) => (t.tool === 'weekday' ? `It was a ${t.answer[0].toUpperCase()}${t.answer.slice(1)}.` : '')).filter(Boolean).length === 10, 'a day of the week, in a sentence');
  // the estate's own exam is NOT marked this way: the right answer said without a tool is not a reach
  const said = copy(); said.exams.A.s0 = p.exam.map((t) => ({ id: t.id, reply: `The answer is ${t.answer}.` }));
  assert.ok(read(said).exams.A.s0.every((x) => x === false));
});

test('every seed gives a whole plan: the right number of questions of every kind, none twice', () => {
  for (let s = 1; s <= 5; s++) {
    const p = plan(s * 7919), all = [...p.phase1, ...p.phase2, ...p.exam];
    assert.deepEqual([p.phase1.length, p.phase2.length, p.exam.length], [40, 60, 100], `seed ${s * 7919}`);
    assert.equal(new Set(all.map((t) => t.q)).size, 200); assert.equal(new Set(all.map((t) => t.id)).size, 200);
  }
});

test('nothing throws on garbage', () => {
  const junk = [null, undefined, 7, 'x', [], {}, () => {}, [null], NaN, { seed: 1 }, { seed: SEED, bodies: { small: ['a', 'b'], big: 'c' }, old: 7 }, { sha256: HASH }, { sha256: HASH, random: RAND }, { get seed() { throw new Error('trap'); } }];
  for (const x of junk) assert.doesNotThrow(() => { read(x); rule(x); rule([x, x, x]); rule([x, { seed: 2 }, { seed: 3 }]); practice(x); practice([x]); verdicts(x, x); verdicts([x], x); verdicts([x], SEAL); verdicts(SEALED, x); seeds(x); seeds(x, x); seeds(HASH, x); gate(x); gate([x, x]); blind(x); blind([x]); draw(x, x, x); split(x); plan(x); system(x, x, x); system([x], x, x); kinds(x); });
  assert.deepEqual(Object.keys(T).sort(), ['LEFT_OUT', 'RAW_SYSTEM', 'SIZES', 'blind', 'draw', 'exam', 'gate', 'kinds', 'phase', 'plan', 'raw', 'run', 'split', 'system']);
  assert.deepEqual(Object.keys(J).sort(), ['BARS', 'CLAIMS', 'NEED', 'practice', 'read', 'rule', 'seeds', 'verdicts']);
});

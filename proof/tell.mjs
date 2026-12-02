// tell.mjs — what to tell a reader from a record: the counts of one run, one question followed from start to end,
// and how many replies came back the same a second time. Pure, and it never throws on garbage. The page runs this
// same code, so what the page says is what the records say.
import { read } from './judge.mjs';
import { plan, SIZES } from './trial.mjs';
import { resolve } from './vendor/reach/kernel.mjs';
import { recall } from './vendor/reach/chambers.mjs';

const count = (xs) => xs.filter((x) => x === true).length;
const where = (marks, mask, want) => marks.filter((_, i) => mask[i] === want);
const three = (marks, mask) => ({ all: count(marks), fresh: count(where(marks, mask, true)), old: count(where(marks, mask, false)) });

/** summary(record) → the counts of one run by the names the page uses, or null when it is not a whole run. */
export function summary(record) {
  const m = read(record);
  if (m === null) return null;
  const [s0, s1] = m.small, exam = (arm, body) => three(m.exams[arm][body], m.examFresh);
  return { seed: m.seed, old: record.old, fresh: record.fresh, questions: m.questions, smallest: s0, other: s1, big: m.big,
    exam: { estate: exam('A', s0), frozenTwin: exam('B', s0), noMemory: exam('C', s0), lonePair: exam('D', s0), bigRaw: three(m.raw, m.examFresh) },
    examOther: { estate: exam('A', s1), frozenTwin: exam('B', s1), noMemory: exam('C', s1), lonePair: exam('D', s1) },
    phase1: m.phase1,
    phase2: { headStart: three(m.phase2.A, m.phase2Fresh), fromNothing: three(m.phase2.D, m.phase2Fresh), writingNothing: three(m.phase2.E, m.phase2Fresh), wrong: { headStart: m.phase2.wrongA, fromNothing: m.phase2.wrongD, writingNothing: m.phase2.wrongE } },
    lines: m.lines, wrongLines: m.wrongLines, mismatches: m.mismatches, meta: record.meta === undefined ? null : record.meta };
}

/** trace(record) → one question followed through a real run, or null when the run has no such question:
 *  a NEW kind in phase 2 that the two small models agreed on alone, the line that agreement wrote, and then an exam
 *  question of the same kind that the smallest model got right with the estate's memory and wrong with none. */
export function trace(record) {
  const m = read(record);
  if (m === null) return null;
  const key = plan(m.seed), s0 = m.small[0];
  for (const [i, t] of key.phase2.entries()) {
    const row = record.phase2A[i];
    if (!m.phase2Fresh[i] || !m.phase2.A[i]) continue;
    const j = key.exam.findIndex((x, n) => x.tool === t.tool && m.exams.A[s0][n] && !m.exams.C[s0][n]);
    if (j === -1) continue;
    const e = key.exam[j], shown = recall(record.memories.A, e.q, SIZES.k);
    return { seed: m.seed, kind: t.tool, learnt: { q: t.q, fired: row.fired.map((f) => ({ chamber: f.chamber, reply: f.reply })), line: row.call, toolSaid: String(resolve(row.call).answer) },
      exam: { q: e.q, body: s0, shown: shown.map((x) => ({ q: x.q, call: x.call })), withMemory: record.exams.A[s0][j].reply, toolSaid: String(resolve(record.exams.A[s0][j].reply).answer), noMemory: record.exams.C[s0][j].reply } };
  }
  return null;
}

const flat = (r) => [
  ...['phase1', 'phase2A', 'phase2D', 'phase2E'].flatMap((p) => r[p].flatMap((row) => row.fired.map((f) => `${p}|${row.id}|${f.chamber}|${f.reply}`))),
  ...['A', 'B', 'C', 'D'].flatMap((arm) => Object.entries(r.exams[arm]).flatMap(([body, rows]) => rows.map((x) => `exam|${arm}|${body}|${x.id}|${x.reply}`))),
  ...Object.entries(r.raw).flatMap(([body, rows]) => rows.map((x) => `raw|${body}|${x.id}|${x.reply}`)),
];

/** sameReplies(first, again) → { same, of }: of the replies in the first record, how many are in the second word
 *  for word, from the same model to the same question in the same part. null unless both are whole runs of one seed. */
export function sameReplies(first, again) {
  const a = read(first), b = read(again);
  if (a === null || b === null || a.seed !== b.seed) return null;
  const A = flat(first), B = new Set(flat(again));
  return { same: A.filter((x) => B.has(x)).length, of: A.length };
}

export default { summary, trace, sameReplies };

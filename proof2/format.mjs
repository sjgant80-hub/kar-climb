// format.mjs — a READER'S CHECK, never a verdict, for both rounds. Pure, and it never throws on garbage.
//
// Every model is told to reply with one line, "TOOL: name(argument, argument)", and the judge marks a reply right only
// when a tool call follows "TOOL:" (or "CALL:") and lands on the answer. The smallest model, with no memory, often
// writes the call bare: larger(8.34, 7.18). That is marked wrong. So part of what its memory gives it is the FORM of
// the reply. This file asks how much: it marks each exam reply again with that one thing forgiven (a bare call to a
// real tool, on a line of its own, read as if "TOOL: " came before it) and nothing else, and counts the exam tests
// again, by the judge's own sides, sign test and bars (without.mjs's tally).
//
//   forgiving(reply, answer)     → right with the form forgiven (anything the judge marks right stays right)
//   reread(record, measured)     → measured (a read() result of that record) with its exams marked forgivingly
//   form(records, measured)      → { strict: {A,B,C,D}, forgiven: {A,B,C,D}, bare: {A,B,C,D}, tests: {K1,K4,K5,K8} }
//                                  for the smallest model, added over the runs; null when they cannot be read
import { read as readCall, resolve, mark, TOOLS } from '../proof/vendor/reach/kernel.mjs';
import { plan } from '../proof/trial.mjs';
import { tally } from './without.mjs';

const list = (x) => (Array.isArray(x) ? x : []);
const right = (reply, answer) => { const r = resolve(reply); return r.via === 'tool' && r.ok === true && mark(r, answer).right; };
// a bare call: a real tool's name and its arguments in brackets, at the start of a line, with no "TOOL:" or "CALL:"
const BARE = /(?:^|\n)\s*([a-z_0-9]+)\s*\(([^)]*)\)/i;
export function bare(reply) {
  const text = String(reply ?? ''), m = BARE.exec(text);
  if (readCall(text).kind !== 'none' || !m || !(m[1].toLowerCase() in TOOLS)) return null;
  return `TOOL: ${m[1]}(${m[2]})`;
}
export const forgiving = (reply, answer) => right(reply, answer) || (bare(reply) !== null && right(bare(reply), answer));

const ARMS = ['A', 'B', 'C', 'D'];
/** reread(record, measured) → measured with every small model's exam marked forgivingly; null when it cannot be. */
export function reread(record, measured) {
  try {
    const key = plan(record.seed).exam, exams = {};
    for (const arm of ARMS) {
      exams[arm] = {};
      for (const body of measured.small) {
        const rows = list(record.exams[arm][body]);
        if (rows.length !== key.length) return null;
        exams[arm][body] = rows.map((r, i) => forgiving(r.reply, key[i].answer));
      }
    }
    return { ...measured, exams };
  } catch { return null; }
}

/** form(records, measured) → the smallest model's exam, strictly and forgivingly, and the exam tests counted again. */
export function form(records, measured) {
  try {
    const recs = list(records), ms = list(measured);
    if (recs.length !== ms.length) return null;      // (no runs at all fails below, and is null)
    const again = recs.map((r, i) => reread(r, ms[i]));
    if (again.some((m) => m === null)) return null;
    const s0 = ms[0].small[0], add = (runs, arm) => runs.reduce((t, m) => t + m.exams[arm][s0].filter(Boolean).length, 0);
    const strict = {}, forgiven = {}, bareN = {};
    for (const arm of ARMS) {
      strict[arm] = add(ms, arm); forgiven[arm] = add(again, arm);
      bareN[arm] = recs.reduce((t, r) => t + list(r.exams[arm][s0]).filter((x) => bare(x.reply) !== null).length, 0);
    }
    const t = tally(again);
    return { strict, forgiven, bare: bareN, tests: { K1: t.K1, K4: t.K4, K5: t.K5, K8: t.K8 } };
  } catch { return null; }
}

export default { bare, forgiving, reread, form };

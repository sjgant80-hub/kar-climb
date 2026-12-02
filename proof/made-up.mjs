// made-up.mjs — a MADE-UP estate for the tests: three stub "models" whose replies are decided by code, so every
// count in a test can be worked out by hand. Nothing here is evidence of anything, and no number from it is ever
// shown as a result.
//
// The big model always reaches right. A small model reaches right when its number for the question is under its
// skill, and its skill has three levels: nothing useful shown; a line the estate wrote in phase 1 shown (in this
// made-up world what was learned with the big model carries over a little); a call to the right tool shown. When
// a small model misses, the two miss in different ways, so a miss is never agreed.
import { plan, RAW_SYSTEM } from './trial.mjs';

export const call = (t) => `TOOL: ${t.tool}(${t.args.join(', ')})`;
export const u = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
export const LEARNS = { s0: [0.2, 0.5, 0.85], s1: [0.45, 0.7, 0.95] }, FLAT = { s0: [0.2, 0.2, 0.2], s1: [0.45, 0.45, 0.45] };
export const BODIES = { small: ['s0', 's1'], big: 'big' };

export const estate = (seed, { skill = LEARNS, miss = (m) => (m === 's0' ? 'TOOL: add(1000001, 1)' : 'TOOL: add(1000002, 2)'), log = null } = {}) => {
  const p = plan(seed), key = new Map([...p.phase1, ...p.phase2, ...p.exam].map((t) => [t.q, t]));
  return async (model, sys, q) => {
    if (log) log.push({ model, sys, q });
    const t = key.get(q);
    if (sys === RAW_SYSTEM) return u('raw' + q) < 0.5 ? t.answer : 'cannot say';
    if (model === 'big') return call(t);
    const shown = sys.includes('agreed on:') ? sys.slice(sys.indexOf('agreed on:')) : '';
    const level = shown.includes('TOOL: ' + t.tool + '(') ? 2 : p.phase1.some((x) => shown.includes('"' + x.q + '"')) ? 1 : 0;
    return u(model + '|' + q) < skill[model][level] ? call(t) : miss(model);
  };
};

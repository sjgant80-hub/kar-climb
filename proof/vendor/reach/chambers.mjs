// chambers.mjs — the revolver's pure rules: which chambers are loaded, and in what order they fire.
export const SEAT_MIN = 4;

// a chamber stays loaded until it has fired SEAT_MIN shots; after that, more than half misfires unloads it.
export function loaded(rec) {
  if (!rec || !(rec.shots >= SEAT_MIN)) return true;
  return rec.misfires * 2 <= rec.shots;
}

// the order chambers are tried for task i: rotation from chamber i mod C, skipping unloaded ones when seats are on.
export function order(i, chambers, records, seats) {
  const list = Array.isArray(chambers) ? chambers : [];
  const recs = records && typeof records === 'object' ? records : {};
  const n = list.length;
  const start = Number.isInteger(i) && n ? ((i % n) + n) % n : 0;   // any whole number wraps onto a chamber; anything else starts at the first
  const out = [];
  for (let j = 0; j < list.length; j++) {
    const c = list[(start + j) % n];
    if (!seats || loaded(recs[c])) out.push(c);
  }
  return out;
}

// the ladder: chambers fire smallest-first on every task (cheap shots by default), skipping unloaded ones with seats on.
export function ladder(chambers, records, seats) {
  return order(0, chambers, records, seats);
}

// two shots AGREE when both really ran a tool and landed on the same tool and the same answer.
export function sameCall(a, b) {
  if (!a || !b || a.ok !== true || b.ok !== true) return false;
  if (a.via !== 'tool' || b.via !== 'tool') return false;
  return a.tool === b.tool && String(a.answer) === String(b.answer);
}

// the memory line a passed shot leaves behind for the next chamber to inherit.
export function remember(q, res) {
  if (typeof q !== 'string' || !q || !res || res.ok !== true || res.via !== 'tool' || !Array.isArray(res.args)) return null;
  return { q, call: `TOOL: ${res.tool}(${res.args.join(', ')})` };
}

// the memory look-up: the k remembered calls whose questions share the most words with q. Code picks them, not a
// model. A memory of the very same question is never used. Ties keep the order the memory was written in (the sort
// is stable). Anything in the memory that is not a remembered call is skipped, and nothing here throws.
const wordsOf = (s) => new Set(String(s).toLowerCase().match(/[a-z]+/g));
export function recall(memory, q, k) {
  const list = Array.isArray(memory) ? memory.filter((m) => m && typeof m.q === 'string') : [];
  const w = wordsOf(q);
  return list
    .filter((m) => m.q !== q)
    .map((m) => ({ m, score: [...wordsOf(m.q)].filter((x) => w.has(x)).length }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k).map((x) => x.m);
}

// sovereign-reach — the small model reaches for a tool instead of guessing.
//
// The whole estate already says the model is not the mind: witness trusts the gate, the sitting trusts a code
// check, the climb lets code mark every answer. This is that idea turned into one organ. A small local model
// does NOT answer a checkable question from its weights. It REACHES for a tool. The tool runs — real code, a
// pure function anyone can re-run — and the TOOL'S answer is the one kept. The model's job is only to pick the
// right tool and fill its arguments. A 0.5B that reaches for a hash beats a 70B that recalls one, because the
// recall can be confidently wrong (the sitting: kar-7b made up a SHA that looked right) and the tool cannot.
//
// This file is pure and has no model in it: it is the rail (the tools), the reader (model text → a call or a
// direct answer), the runner (a call → a checked result), and the mark (right or not). A model is called only
// by the measure script, which pits a small model WITH this rail against a bigger model WITHOUT it.
//
// Design credit: Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC —
// "NEXUS — Distributed Synthetic Intelligence: Architecture, Ethics, and the GEP-Native Mind," 2026
// (§4: the model is a tool invoked by the system, not the system; its output returns to be scored). Ours is a
// small version: the model reaches for one checkable tool and the tool's answer is the floor.
import { createHash } from 'node:crypto';

const norm = (x) => String(x == null ? '' : x).trim().toLowerCase();

// ── THE RAIL — each tool is a pure function: the same arguments always give the same answer, and anyone can
// re-run it. A tool names the arguments it needs and returns a string answer, or throws on an argument it
// cannot take (the runner turns a throw into a plain refusal; a tool never crashes the organ). ──
export const TOOLS = {
  multiply: { args: ['a', 'b'], help: 'a × b', run: (a, b) => String(num(a) * num(b)) },
  add: { args: ['a', 'b'], help: 'a + b', run: (a, b) => String(num(a) + num(b)) },
  mod: { args: ['a', 'b'], help: 'remainder of a ÷ b', run: (a, b) => { const d = int(b); if (d === 0) throw new Error('no remainder by zero'); return String(((int(a) % d) + d) % d); } },
  power_last_digit: { args: ['base', 'exp'], help: 'the last digit of base^exp', run: (b, e) => String(bigpow(BigInt(int(b)), BigInt(int(e))) % 10n) },
  is_prime: { args: ['n'], help: 'yes or no: is n prime', run: (n) => (isPrime(int(n)) ? 'yes' : 'no') },
  letter_count: { args: ['letter', 'word'], help: 'how many times letter appears in word', run: (l, w) => String([...norm(w)].filter((c) => c === norm(l)).length) },
  sha256_8: { args: ['text'], help: 'the first 8 hex characters of the SHA-256 of text', run: (t) => createHash('sha256').update(String(t)).digest('hex').slice(0, 8) },
  days_between: { args: ['from', 'to'], help: 'whole days from one ISO date to another, not counting the last', help2: 'YYYY-MM-DD', run: (a, b) => String(daysBetween(a, b)) },
  weekday: { args: ['date'], help: 'the day of the week of an ISO date', run: (d) => weekdayOf(d) },
  digit_sum: { args: ['n'], help: 'the sum of the digits of n', run: (n) => String([...String(Math.abs(int(n)))].reduce((s, c) => s + Number(c), 0)) },
  larger: { args: ['a', 'b'], help: 'the larger of two numbers', run: (a, b) => { const x = num(a), y = num(b); return String(x === y ? x : Math.max(x, y)); } },
  compare: { args: ['a', 'b'], help: 'is a less than, equal to, or greater than b', run: (a, b) => { const x = num(a), y = num(b); return x < y ? 'less' : x > y ? 'greater' : 'equal'; } },
};

function num(x) { const n = Number(x); if (!Number.isFinite(n)) throw new Error(`not a number: ${x}`); return n; }
function int(x) { const n = Number(x); if (!Number.isInteger(n)) throw new Error(`not a whole number: ${x}`); return n; }
function bigpow(b, e) { if (e < 0n) throw new Error('no negative exponent'); let r = 1n; for (let i = 0n; i < e; i++) r = (r * b) % 10n; return r; }
function isPrime(n) { if (!Number.isInteger(n) || n < 2) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; }
function isoParts(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s).trim()); if (!m) throw new Error(`not a date (YYYY-MM-DD): ${s}`); const [y, mo, d] = [+m[1], +m[2], +m[3]]; const t = Date.UTC(y, mo - 1, d); const dt = new Date(t); if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) throw new Error(`not a real date: ${s}`); return t; }
function daysBetween(a, b) { return Math.round((isoParts(b) - isoParts(a)) / 86400000); }
function weekdayOf(s) { return ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date(isoParts(s)).getUTCDay()]; }

/**
 * read(reply) — what the model said, as one of:
 *   { kind: 'call', tool, args }   it reached for a tool (TOOL: name(arg, arg) or name: a=.. b=..)
 *   { kind: 'answer', answer }      it answered directly (ANSWER: ...), used only when no tool fits
 *   { kind: 'none' }                neither could be read
 * The model is told to prefer a tool. Reading is forgiving of spacing and quotes, strict about the tool name.
 */
export function read(reply) {
  const text = String(reply == null ? '' : reply);
  const call = /(?:^|\n)\s*(?:TOOL|CALL)\s*[:=]\s*([a-z_0-9]+)\s*\(([^)]*)\)/i.exec(text) || /(?:^|\n)\s*(?:TOOL|CALL)\s*[:=]\s*([a-z_0-9]+)\s+(.+?)\s*$/im.exec(text);
  if (call) {
    const tool = call[1].toLowerCase();
    const spec = TOOLS[tool];
    if (!spec) return { kind: 'none', why: `no tool named ${tool}` };
    const args = splitArgs(call[2], spec.args);
    return { kind: 'call', tool, args };
  }
  const ans = /(?:^|\n)\s*ANSWER\s*[:=]\s*(.+?)\s*$/im.exec(text);
  if (ans) return { kind: 'answer', answer: ans[1].trim() };
  return { kind: 'none', why: 'no TOOL: or ANSWER: line' };
}

// arguments as positional (comma-separated) or named (k=v); named wins when present. Quotes are stripped.
function splitArgs(raw, names) {
  const s = String(raw).trim();
  const named = {};
  let any = false;
  for (const m of s.matchAll(/([a-z_0-9]+)\s*=\s*("[^"]*"|'[^']*'|[^,]+)/gi)) { named[m[1].toLowerCase()] = unquote(m[2]); any = true; }
  if (any && names.some((n) => n in named)) return names.map((n) => (n in named ? named[n] : ''));
  const parts = splitTop(s).map(unquote);
  return names.map((_, i) => (i < parts.length ? parts[i] : ''));
}
// split on top-level commas, keeping commas inside quotes together. Missing positions are padded by splitArgs,
// so an empty piece is left as-is here (no special-casing) — the caller maps exactly `names.length` arguments out.
function splitTop(s) { const out = []; let cur = '', q = ''; for (const c of s) { if (q) { if (c === q) q = ''; else cur += c; } else if (c === '"' || c === "'") q = c; else if (c === ',') { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map((x) => x.trim()); }
function unquote(x) { const s = String(x).trim(); return (s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")) ? s.slice(1, -1) : s; }

/**
 * resolve(reply, { allowDirect }) — turn what the model said into a settled answer, and say how it got there.
 *   → { ok, answer, via: 'tool'|'direct', tool?, args?, raw? }   or   { ok: false, via, why }
 * A tool call runs the tool (a throw becomes a clean refusal). A direct answer is allowed only when the caller
 * permits it — on a checkable task the measure forbids it, so a model that will not reach simply scores wrong.
 */
export function resolve(reply, { allowDirect = false } = {}) {
  const r = read(reply);
  if (r.kind === 'call') {
    const spec = TOOLS[r.tool];
    try { return { ok: true, answer: spec.run(...r.args), via: 'tool', tool: r.tool, args: r.args }; }
    catch (e) { return { ok: false, via: 'tool', tool: r.tool, args: r.args, why: e.message }; }
  }
  if (r.kind === 'answer') {
    if (!allowDirect) return { ok: false, via: 'direct', why: 'this task is checkable: the model had to reach for a tool, not answer from itself' };
    return { ok: true, answer: r.answer, via: 'direct', raw: r.answer };
  }
  return { ok: false, via: 'none', why: r.why };
}

/** mark(resolved, expected) — did it land on the checked answer? Compared the way the estate compares drafts. */
export function mark(resolved, expected) {
  return { right: !!(resolved && resolved.ok && norm(resolved.answer) === norm(expected)), got: resolved && resolved.ok ? resolved.answer : null, expected: String(expected) };
}

/** menu() — the tool list for a model's system prompt: one line each, name, arguments and what it gives. */
export function menu() {
  return Object.entries(TOOLS).map(([name, t]) => `${name}(${t.args.join(', ')}) — ${t.help}`);
}

export default { TOOLS, read, resolve, mark, menu };

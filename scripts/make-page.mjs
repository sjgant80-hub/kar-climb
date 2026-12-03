// make-page.mjs — build index.html in two steps.
//   1 build()   page/template.html with every kernel inlined byte for byte in its own scope (its import lines rewritten
//               to read the scopes before it, its "export " keywords and default-export line dropped), then the page script
//   2 bake()    run that same page script here, over a stand-in for the page, and write what it renders (every number,
//               receipt and row from the records) into the HTML. So the page reads the same with scripts off,
//               and nothing ships as a bare placeholder: a value no run has measured says so.
// Before either, it writes data/state.json and data/state2.json: what proof/check.mjs (round 1) and proof2/check.mjs
// (round 2) work out from the records on file, with no model.
// In the browser the script renders again from the same data. test/page.test.mjs checks index.html is this build exactly.
//   node scripts/make-page.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { state } from '../proof/check.mjs';
import { state as state2 } from '../proof2/check.mjs';
import { state as state3 } from '../proof3/check.mjs';

// [namespace, file] in dependency order; each module may import only from the ones above it
export const KERNELS = [
  // the house kit (the crystal and the motion), as vendored
  ['CRYSTAL', 'vendor/house/crystal.js'], ['HOUSE', 'vendor/house/house.js'],
  // SHA-256 for the browser, then the tool rail, the task maker and the chamber rules, as copied in
  ['SHA', 'page/sha256.mjs'], ['KERNEL', 'proof/vendor/reach/kernel.mjs'], ['TASKS', 'proof/vendor/reach/tasks.mjs'], ['CHAMBERS', 'proof/vendor/reach/chambers.mjs'], ['KEEP', 'proof/vendor/climb/keep.mjs'],
  // the trial's own rules, its judge, and what it tells a reader
  ['TRIAL', 'proof/trial.mjs'], ['JUDGE', 'proof/judge.mjs'], ['TELL', 'proof/tell.mjs'],
  // round 2's judge: round 1's ten claims, and K11
  ['JUDGE2', 'proof2/judge.mjs'],
];
// in the browser there is no node:crypto: the tool rail's one import of it reads the SHA scope instead
const ALIAS = { 'node:crypto': 'SHA' };
// what bake() writes into the page: these ids, and every data-bind
export const BAKED = ['facet', 'receipts', 'claimStack', 'bars', 'subLine', 'provedLine', 'provedLine2', 'readLine', 'readMore', 'sealLine', 'sealLink', 'runStack', 'trace', 'practiceLine', 'againLine', 'forWhom', 'runAgain',
  'r3Line', 'r3Read', 'r3Lean', 'r3Runs', 'r3Form', 'r3Bars', 'r2Line', 'r2Read', 'r2Bars', 'r2Narrow', 'r2Form', 'r2Leans', 'r2FormMore', 'againLine2', 'formLine', 'formMore', 'halvesLine', 'claimStack2', 'runStack2', 'sealLine2', 'sealLink2', 'practiceLine2'];
const LF = (s) => s.split('\r\n').join('\n');
// nsOf(spec, from) → the scope an import reads: the kernel at that exact path, else the one file of that name
const nsOf = (spec, from) => {
  if (ALIAS[spec]) return ALIAS[spec];
  const path = posix.normalize(posix.join(posix.dirname(from), spec)), name = spec.split('/').pop();
  const hit = KERNELS.find(([, f]) => f === path) || KERNELS.find(([, f]) => f.split('/').pop() === name);
  if (!hit) throw new Error(`${from}: cannot inline the import of ${spec}`);
  return hit[0];
};
// rewrite(line, from) → the import line as a read of an earlier scope, or null when the line is not an import
export function rewrite(line, from) {
  let m = line.match(/^import\s+\{([^}]*)\}\s+from\s+'([^']+)';\s*$/);
  if (m) return `const { ${m[1].split(',').map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/^(\w+)\s+as\s+(\w+)$/, '$1: $2')).join(', ')} } = ${nsOf(m[2], from)};`;
  m = line.match(/^import\s+(\w+)\s+from\s+'([^']+)';\s*$/);
  // a kernel imported under its own scope name needs no line: the scope above is already in reach under that name
  if (m) return m[1] === nsOf(m[2], from) ? `// ${m[1]}: the scope above, under the same name` : `const ${m[1]} = ${nsOf(m[2], from)};`;
  // a default and named imports on one line: both read the same scope
  m = line.match(/^import\s+(\w+)\s*,\s*\{([^}]*)\}\s+from\s+'([^']+)';\s*$/);
  if (m) return `const ${m[1]} = ${nsOf(m[3], from)}; ${rewrite(`import {${m[2]}} from '${m[3]}';`, from)}`;
  return null;
}
// body(src, file) → the module as page code, and the names it exports. A line that only passes on another module's
// names (export { a, b };) is dropped: those names are read from that module's own scope.
export function body(src, file) {
  const names = [...LF(src).matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)].map((m) => m[1]);
  const code = LF(src).split('\n').filter((l) => !l.startsWith('export default ') && !/^export\s*\{[^}]*\}\s*;?\s*$/.test(l)).map((l) => rewrite(l, file) ?? l).join('\n').replace(/^export /gm, '').trim();
  return { code, names };
}
export function build(root = '.') {
  const read = (p) => LF(readFileSync(`${root}/${p}`, 'utf8'));
  const kernels = KERNELS.map(([ns, file]) => {
    const { code, names } = body(read(file), file);
    return `// ${file}, inlined byte for byte (imports read the scopes above; export removed)\nconst ${ns} = (() => {\n${code}\nreturn { ${names.join(', ')} };\n})();`;
  }).join('\n\n');
  return read('page/template.html').replace('/*HOUSE_CSS*/', () => read('vendor/house/house.css').trim()).replace('/*KERNELS*/', () => kernels).replace('/*APP*/', () => read('page/app.js').trim());
}

const escText = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
let runs = 0;
// bake(html, root) → the html with what the page script renders written into it
export async function bake(html, root = '.') {
  const made = new Map(), binds = new Map();
  const initial = {};
  for (const m of html.matchAll(/<input[^>]*\sid="([^"]+)"[^>]*>/g)) initial[m[1]] = (m[0].match(/\svalue="([^"]*)"/) || [, ''])[1];
  for (const m of html.matchAll(/<select[^>]*\sid="([^"]+)"[^>]*>\s*<option value="([^"]*)"/g)) initial[m[1]] = m[2];
  for (const m of html.matchAll(/<textarea[^>]*\sid="([^"]+)"[^>]*>([^<]*)<\/textarea>/g)) initial[m[1]] = m[2];
  const stub = (key, into) => {
    if (into.has(key)) return into.get(key);
    const e = { id: key, _html: null, value: initial[key] ?? '', style: {}, dataset: {}, disabled: false, addEventListener() {}, click() {}, querySelector() { return stub(`${key}/child`, new Map()); } };
    Object.defineProperty(e, 'innerHTML', { get() { return e._html ?? ''; }, set(v) { e._html = String(v); } });
    Object.defineProperty(e, 'textContent', { get() { return e._html ?? ''; }, set(v) { e._html = escText(v); } });
    into.set(key, e);
    return e;
  };
  const doc = {
    documentElement: { dataset: {} }, getElementById: (id) => stub(id, made), addEventListener() {}, createElement: () => stub('created', new Map()),
    querySelectorAll: (sel) => { const m = sel.match(/^\[data-bind="([^"]+)"\]$/); return m ? [stub(m[1], binds)] : []; },
  };
  const g = globalThis, keep = { document: g.document, window: g.window, fetch: g.fetch, ls: Object.getOwnPropertyDescriptor(g, 'localStorage') };
  const local = { getItem: () => null, setItem() {}, removeItem() {} };
  g.document = doc; g.window = g; g.__baking = true;      // the page script reads nothing live while it is being baked
  try { Object.defineProperty(g, 'localStorage', { value: local, configurable: true, writable: true }); } catch { /* the script guards every use */ }
  g.fetch = async (p) => { try { const text = readFileSync(`${root}/${p}`, 'utf8'); return { ok: true, json: async () => JSON.parse(text), text: async () => text }; } catch { return { ok: false, json: async () => null, text: async () => '' }; } };
  try {
    const code = html.slice(html.indexOf('<script type="module">') + 22, html.lastIndexOf('</script>'));
    await import('data:text/javascript;base64,' + Buffer.from(`${code}\n// bake ${++runs}`).toString('base64'));
    await g.__build.ready;
  } finally {
    g.document = keep.document; g.window = keep.window; g.fetch = keep.fetch;
    delete g.__baking;
    try { if (keep.ls) Object.defineProperty(g, 'localStorage', keep.ls); else delete g.localStorage; } catch { /* leave it */ }
  }
  let out = html;
  const put = (attr, key, value) => {
    const re = new RegExp(`(<([a-z0-9]+)\\b[^>]*\\s${attr}="${key.replace(/[.$]/g, '\\$&')}"[^>]*>)[^<]*(</\\2>)`, 'g');
    let n = 0;
    out = out.replace(re, (m, open, tag, close) => { n++; return open + value + close; });
    if (n === 0) throw new Error(`bake: no plain-text element on the page for ${attr}="${key}"`);
  };
  for (const id of BAKED) { const e = made.get(id); if (!e || e._html === null) throw new Error(`bake: the script rendered nothing into #${id}`); put('id', id, e._html); }
  for (const [key, e] of binds) if (e._html !== null) put('data-bind', key, e._html);
  return out;
}
/** stateNow(root) → data/state.json as it should read now. stateNow2(root) → data/state2.json, round 2's. */
export const stateNow = (root = '.') => JSON.stringify(state(root), null, 1) + '\n';
export const stateNow2 = (root = '.') => JSON.stringify(state2(root), null, 1) + '\n';
export const stateNow3 = (root = '.') => JSON.stringify(state3(root), null, 1) + '\n';
export async function page(root = '.') { return bake(build(root), root); }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync('data', { recursive: true });
  writeFileSync('data/state.json', stateNow());
  writeFileSync('data/state2.json', stateNow2());
  writeFileSync('data/state3.json', stateNow3());
  writeFileSync('index.html', await page());
  console.log('data/state.json, state2.json and state3.json written · index.html built and baked');
}

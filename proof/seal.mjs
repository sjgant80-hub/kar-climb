// seal.mjs — the seal on the RSI trial: the rules, the judge, the models and the claims, fixed before any run that
// counts. Not pure (it reads files); the two sums are.
//
//   node proof/seal.mjs --write            make the seal (once: it refuses when one is on file)
//   node proof/seal.mjs --check            exit 1 when a sealed file has changed, or the seal does not say what the files say
//   node proof/seal.mjs --reseal "why"     only with a written reason: the earlier seal is kept in earlier-seals.json
//
// The seeds of the runs that count are read off the seal's own hash (judge.mjs seeds()), so they cannot be chosen,
// and they do not exist until the seal does.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seeds } from './judge.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SEALED = [
  'proof/CLAIMS.md', 'proof/bodies.json', 'proof/trial.mjs', 'proof/judge.mjs', 'proof/ask.mjs', 'proof/run.mjs', 'proof/seal.mjs',
  'proof/vendor/reach/kernel.mjs', 'proof/vendor/reach/tasks.mjs', 'proof/vendor/reach/chambers.mjs', 'proof/vendor/climb/keep.mjs',
];
const sha = (s) => createHash('sha256').update(s).digest('hex');
/** fileHash(text) → the file's hash with line ends made the same on every machine. */
export const fileHash = (text) => sha(String(text).replace(/\r\n/g, '\n'));
/** sealHash(files) → one hash over { path: hash }, in the order of the paths. */
export const sealHash = (files) => sha(Object.keys(files).sort().map((k) => `${k} ${files[k]}`).join('\n'));

/** now(root) → what a seal made this minute would say (all but the time). */
export function now(root = ROOT) {
  const files = Object.fromEntries(SEALED.map((f) => [f, fileHash(readFileSync(join(root, f), 'utf8'))]));
  const sha256 = sealHash(files), b = JSON.parse(readFileSync(join(root, 'proof/bodies.json'), 'utf8'));
  return { v: 'kar-climb-rsi-seal/1', sha256, seeds: seeds(sha256), bodies: { small: b.small, big: b.big }, files };
}

/** check(root) → [] when the seal on file says what the files say, else what is wrong, in words. */
export function check(root = ROOT) {
  const file = join(root, 'proof/SEAL.json');
  if (!existsSync(file)) return ['there is no seal on file'];
  let seal; try { seal = JSON.parse(readFileSync(file, 'utf8')); } catch { return ['the seal on file cannot be read']; }
  let is; try { is = now(root); } catch { return ['a sealed file is missing or cannot be read']; }
  const wrong = [];
  for (const f of SEALED) if ((seal.files || {})[f] !== is.files[f]) wrong.push(`${f} has changed since the seal`);
  if (Object.keys(seal.files || {}).sort().join() !== [...SEALED].sort().join()) wrong.push('the seal does not cover the files it should');
  if (seal.sha256 !== is.sha256) wrong.push('the seal\'s hash is not the hash of its files');
  if (JSON.stringify(seal.seeds) !== JSON.stringify(is.seeds) || is.seeds.length !== 3) wrong.push('the seeds on the seal are not the seeds its hash gives');
  if (JSON.stringify(seal.bodies) !== JSON.stringify(is.bodies)) wrong.push('the models on the seal are not the models in bodies.json');
  return wrong;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = join(ROOT, 'proof/SEAL.json'), arg = process.argv[2], why = process.argv[3] || '';
  if (arg === '--check') { const wrong = check(); for (const w of wrong) console.error('SEAL: ' + w); if (wrong.length) process.exit(1); console.log('seal holds: ' + JSON.parse(readFileSync(file, 'utf8')).sha256.slice(0, 12)); }
  else if (arg === '--write' || arg === '--reseal') {
    if (existsSync(file) && arg === '--write') { console.error('a seal is on file. A seal is made once.'); process.exit(1); }
    if (arg === '--reseal') {
      if (why.trim().length < 20) { console.error('a new seal needs the reason in words (20 letters or more)'); process.exit(1); }
      const kept = join(ROOT, 'proof/earlier-seals.json'), list = existsSync(kept) ? JSON.parse(readFileSync(kept, 'utf8')) : [];
      if (existsSync(file)) list.push({ ...JSON.parse(readFileSync(file, 'utf8')), replaced: new Date().toISOString(), why: why.trim() });
      writeFileSync(kept, JSON.stringify(list, null, 1) + '\n');
    }
    const seal = now();
    if (seal.seeds.length !== 3) { console.error('this hash does not give three different seeds; change nothing, and say so'); process.exit(1); }
    writeFileSync(file, JSON.stringify({ v: seal.v, sealed: new Date().toISOString(), sha256: seal.sha256, seeds: seal.seeds, bodies: seal.bodies, files: seal.files }, null, 1) + '\n');
    console.log('sealed ' + seal.sha256.slice(0, 12) + ' · the runs that count: seeds ' + seal.seeds.join(', '));
  } else { console.error('use --write, --check, or --reseal "why"'); process.exit(1); }
}

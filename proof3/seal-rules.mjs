// seal-rules.mjs — ROUND 3's seal: round 1's rules, with round 3's own list of sealed files and its own seal file.
// seal-rules.mjs — the seal on the RSI trial: the rules, the judge, the models and the claims, fixed before any run
// that counts. This file is the seal's own rules (it reads files; it never touches the network). The commands that
// make a seal and fetch its random number are in seal.mjs.
//
// WHO PICKS THE QUESTIONS? Nobody. The seeds of the runs that count are read off one hash of two things (judge.mjs
// seeds()): the seal's own hash, and a public random number that does not exist yet when the seal is made. The seal
// names WHICH number: a round of the drand beacon about half an hour ahead. drand is a public randomness service run
// by a group of independent organisations (the League of Entropy); every round's number is published for anyone to
// read, and it is the same for everyone. So even the builder, making the seal again and again, could not steer the
// questions: the number that sets them is not known until after the seal is on GitHub.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SEALED = [
  'proof3/CLAIMS.md', 'proof3/trial.mjs', 'proof3/judge.mjs', 'proof3/run.mjs', 'proof3/seal.mjs', 'proof3/seal-rules.mjs',
  // round 3 asks and shows exactly as round 2 does
  'proof2/trial.mjs', 'proof2/recall.mjs',
  'proof/bodies.json', 'proof/judge.mjs', 'proof/ask.mjs',
  'proof/vendor/reach/kernel.mjs', 'proof/vendor/reach/tasks.mjs', 'proof/vendor/reach/chambers.mjs', 'proof/vendor/climb/keep.mjs',
];
// the beacon: drand's default chain. One round every 30 seconds since its first, and each round's number is public.
export const BEACON = { name: 'drand, default chain (the League of Entropy)', chain: '8990e7a9aaed2ffed73dbd7092123d6f289930540d7651336225dc172e51b2ce', genesis: 1595431050, period: 30, api: 'https://api.drand.sh' };
export const AHEAD = 60;      // the seal names the round this many rounds after the one current when it is made: half an hour
/** roundAt(ms) → the round that is current at that time. roundDue(round) → when that round comes out. */
export const roundAt = (ms) => Math.floor((ms / 1000 - BEACON.genesis) / BEACON.period) + 1;
export const roundDue = (round) => new Date((BEACON.genesis + (round - 1) * BEACON.period) * 1000).toISOString();

const sha = (s) => createHash('sha256').update(s).digest('hex');
/** fileHash(text) → the file's hash with line ends made the same on every machine. */
export const fileHash = (text) => sha(String(text).replace(/\r\n/g, '\n'));
/** sealHash(files) → one hash over { path: hash }, in the order of the paths. */
export const sealHash = (files) => sha(Object.keys(files).sort().map((k) => `${k} ${files[k]}`).join('\n'));

/** now(root) → what a seal made this minute would say of the files (all but the time and the round). */
export function now(root = ROOT) {
  const files = Object.fromEntries(SEALED.map((f) => [f, fileHash(readFileSync(join(root, f), 'utf8'))]));
  const b = JSON.parse(readFileSync(join(root, 'proof/bodies.json'), 'utf8'));
  return { v: 'kar-climb-rsi-seal/round3', sha256: sealHash(files), bodies: { small: b.small, big: b.big }, files };
}

/** random(root) → the public random number the seal named, as kept on file, or null when it is not there yet. */
export function random(root = ROOT) {
  try { const r = JSON.parse(readFileSync(join(root, 'proof3/BEACON.json'), 'utf8')).randomness; return /^[0-9a-f]{64}$/.test(r) ? r : null; } catch { return null; }
}

/** check(root) → [] when the seal on file says what the files say, else what is wrong, in words. */
export function check(root = ROOT) {
  const file = join(root, 'proof3/SEAL.json');
  if (!existsSync(file)) return ['there is no seal on file'];
  let seal; try { seal = JSON.parse(readFileSync(file, 'utf8')); } catch { return ['the seal on file cannot be read']; }
  let is; try { is = now(root); } catch { return ['a sealed file is missing or cannot be read']; }
  const wrong = [], named = seal.beacon || {};
  for (const f of SEALED) if ((seal.files || {})[f] !== is.files[f]) wrong.push(`${f} has changed since the seal`);
  if (Object.keys(seal.files || {}).sort().join() !== [...SEALED].sort().join()) wrong.push('the seal does not cover the files it should');
  if (seal.sha256 !== is.sha256) wrong.push('the seal\'s hash is not the hash of its files');
  if (JSON.stringify(seal.bodies) !== JSON.stringify(is.bodies)) wrong.push('the models on the seal are not the models in bodies.json');
  // the round the seal names must be one that was still to come when the seal was made
  if (named.chain !== BEACON.chain || !Number.isInteger(named.round)) wrong.push('the seal does not name a round of the beacon');
  else if (!(Date.parse(roundDue(named.round)) > Date.parse(seal.sealed))) wrong.push('the random number the seal names was already out when the seal was made');
  // and a number on file must be that round's
  const kept = join(root, 'proof3/BEACON.json');
  if (existsSync(kept)) {
    let b = {}; try { b = JSON.parse(readFileSync(kept, 'utf8')); } catch { b = {}; }
    if (b.round !== named.round || random(root) === null) wrong.push('the random number on file is not the one the seal named');
  }
  return wrong;
}

/** nameRound(latestRound, nowMs) → the round a seal made now names: AHEAD rounds after the later of the beacon's own
 *  latest round and the round this machine's clock says is current. */
export const nameRound = (latestRound, nowMs) => Math.max(latestRound, roundAt(nowMs)) + AHEAD;

/** beaconFault(seal, got, nowMs) → why what the beacon gave cannot be kept as the seal's random number, or '' when it can. */
export function beaconFault(seal, got, nowMs) {
  const named = (seal && seal.beacon) || {};
  if (nowMs < Date.parse(named.due)) return `round ${named.round} is not out until ${named.due}`;
  if (!got || got.round !== named.round || !/^[0-9a-f]{64}$/.test(String(got.randomness))) return 'the beacon did not give that round\'s number';
  return '';
}

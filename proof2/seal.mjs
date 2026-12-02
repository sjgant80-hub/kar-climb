// seal.mjs — ROUND 2's seal commands: round 1's, writing round 2's own seal (proof2/SEAL.json, proof2/BEACON.json).
// seal.mjs — the commands of the seal. Thin: every rule it follows is in seal-rules.mjs, which is tested and
// mutation-gated. This file reads and writes the seal's files, and two of its commands read one public web address.
//
//   node proof/seal.mjs --write            make the seal (once: it refuses when one is on file)
//   node proof/seal.mjs --beacon           once the round the seal named is out: fetch its random number and keep it
//   node proof/seal.mjs --check            exit 1 when a sealed file has changed, or the seal does not say what the files say
//   node proof/seal.mjs --reseal "why"     only with a written reason: the earlier seal is kept in earlier-seals.json
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seeds } from './judge.mjs';
import { BEACON, roundDue, now, random, check, nameRound, beaconFault } from './seal-rules.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const fetchJSON = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url} answered ${r.status}`); return r.json(); };

{
  const file = join(ROOT, 'proof2/SEAL.json'), keptFile = join(ROOT, 'proof2/BEACON.json'), arg = process.argv[2], why = process.argv[3] || '';
  const fail = (m) => { console.error(m); process.exit(1); };
  if (arg === '--check') {
    const wrong = check(); for (const w of wrong) console.error('SEAL: ' + w); if (wrong.length) process.exit(1);
    const seal = JSON.parse(readFileSync(file, 'utf8')), r = random();
    console.log(`seal holds: ${seal.sha256.slice(0, 12)} · round ${seal.beacon.round}, due ${seal.beacon.due} · ${r ? 'the runs that count: seeds ' + seeds(seal.sha256, r).join(', ') : 'its random number is not on file yet'}`);
  } else if (arg === '--write' || arg === '--reseal') {
    if (existsSync(file) && arg === '--write') fail('a seal is on file. A seal is made once.');
    if (arg === '--reseal') {
      if (why.trim().length < 20) fail('a new seal needs the reason in words (20 letters or more)');
      const earlier = join(ROOT, 'proof2/earlier-seals.json'), list = existsSync(earlier) ? JSON.parse(readFileSync(earlier, 'utf8')) : [];
      if (existsSync(file)) list.push({ ...JSON.parse(readFileSync(file, 'utf8')), random: random(), replaced: new Date().toISOString(), why: why.trim() });
      writeFileSync(earlier, JSON.stringify(list, null, 1) + '\n');
      if (existsSync(keptFile)) rmSync(keptFile);
    }
    // the round current now, by the beacon's own word and by this machine's clock: the later of the two, and then AHEAD more
    const latest = await fetchJSON(`${BEACON.api}/${BEACON.chain}/public/latest`).catch((e) => fail(`the beacon could not be read, so no seal is made: ${e.message}`));
    const round = nameRound(latest.round, Date.now()), seal = now();
    writeFileSync(file, JSON.stringify({ v: seal.v, sealed: new Date().toISOString(), sha256: seal.sha256, bodies: seal.bodies,
      beacon: { name: BEACON.name, chain: BEACON.chain, round, due: roundDue(round), url: `${BEACON.api}/${BEACON.chain}/public/${round}` }, files: seal.files }, null, 1) + '\n');
    console.log(`sealed ${seal.sha256.slice(0, 12)} · the questions will be set by round ${round} of the beacon, due ${roundDue(round)}. Push the seal before then.`);
  } else if (arg === '--beacon') {
    const wrong = check(); if (wrong.length) fail('the seal does not hold:\n  ' + wrong.join('\n  '));
    const seal = JSON.parse(readFileSync(file, 'utf8'));
    if (random() !== null) { console.log(`already on file: round ${seal.beacon.round} · the runs that count: seeds ${seeds(seal.sha256, random()).join(', ')}`); process.exit(0); }
    if (beaconFault(seal, null, Date.now()).includes('not out until')) fail(beaconFault(seal, null, Date.now()));
    const b = await fetchJSON(seal.beacon.url).catch((e) => fail(`the beacon could not be read: ${e.message}`));
    if (beaconFault(seal, b, Date.now())) fail(beaconFault(seal, b, Date.now()));
    writeFileSync(keptFile, JSON.stringify({ round: b.round, randomness: b.randomness, signature: b.signature, previous_signature: b.previous_signature, url: seal.beacon.url, fetched: new Date().toISOString() }, null, 1) + '\n');
    const s = seeds(seal.sha256, b.randomness);
    if (s.length !== 3) fail('this number does not give three different seeds. Change nothing, and say so.');
    console.log(`round ${b.round}: ${b.randomness.slice(0, 12)}… · the runs that count: seeds ${s.join(', ')}`);
  } else fail('use --write, --beacon, --check, or --reseal "why"');
}

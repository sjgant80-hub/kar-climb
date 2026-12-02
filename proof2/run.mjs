// run.mjs — ROUND 2's runner: round 1's proof/run.mjs with its paths pointed at round 2 (proof2/), nothing else.
// run.mjs — makes the records of the RSI trial with the real models on this machine. Not pure.
//
//   node proof2/run.mjs --practice 101            a practice run: written to proof2/practice/, never counted
//   node proof2/run.mjs --sealed                  the three runs the seal names: written to proof2/runs/, once each
//   node proof2/run.mjs --again <seed>            a sealed seed once more with nothing kept from before, written to
//                                                proof2/again/: does the same run come out the same twice?
//   options:  --until 2026-12-02T22:40:00Z       stop cleanly before this time (run again to go on from there)
//             --any-files                        go on though a model file here is not the sealed one (it is noted)
//
// Anyone with Ollama and the three models can run this. The rules are trial.mjs; this file only carries questions
// to the models and writes down what they said. It shows a model the question and the estate's own memory,
// nothing else. The judge (judge.mjs) reads the record afterwards, with no model.
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run, plan, SIZES, kinds } from './trial.mjs';
import { read, seeds } from './judge.mjs';
import { asker, onMachine } from '../proof/ask.mjs';
import { check, random } from './seal-rules.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const has = (k) => process.argv.includes(k), val = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const say = (m) => console.log(m), stop = (m) => { console.error(m); process.exit(1); };
const bodiesFile = JSON.parse(readFileSync(join(HERE, '..', 'proof', 'bodies.json'), 'utf8')), bodies = { small: bodiesFile.small, big: bodiesFile.big };
const until = val('--until') ? Date.parse(val('--until')) : Infinity;
if (Number.isNaN(until)) stop('--until is not a time');

let todo, dir, mode;
// the seeds of the runs that count: from the seal, and the public random number the seal named
const sealedSeeds = () => {
  const wrong = check(); if (wrong.length) stop('the seal does not hold:\n  ' + wrong.join('\n  '));
  const r = random(); if (r === null) stop('the public random number the seal names is not on file yet. When its round is out:  node proof2/seal.mjs --beacon');
  return seeds(JSON.parse(readFileSync(join(HERE, 'SEAL.json'), 'utf8')).sha256, r);
};
if (has('--sealed')) { todo = sealedSeeds(); dir = 'runs'; mode = 'sealed'; }
else if (val('--again')) {
  const s = Number(val('--again')); if (!sealedSeeds().includes(s)) stop('--again takes one of the sealed seeds');
  todo = [s]; dir = 'again'; mode = 'again';
} else if (val('--practice')) {
  todo = val('--practice').split(',').map(Number); dir = 'practice'; mode = 'practice';
  if (todo.some((s) => !Number.isInteger(s) || s < 1)) stop('--practice takes whole numbers, 1 or more');
} else stop('use --practice <seed>, --sealed, or --again <seed>');

const machine = await onMachine(bodies).catch((e) => stop(String(e.message || e)));
const sameFiles = [...bodies.small, bodies.big].every((m) => machine.digests[m] === bodiesFile.digests[m]);
if (!sameFiles && !has('--any-files')) stop('a model file on this machine is not the one named in bodies.json:\n  here   ' + JSON.stringify(machine.digests) + '\n  named  ' + JSON.stringify(bodiesFile.digests) + '\n(--any-files goes on anyway, and the record says so)');

for (const seed of todo) {
  const out = join(HERE, dir, seed + '.json'), keptFile = join(HERE, '.kept', seed + (mode === 'again' ? '.again' : '') + '.jsonl');
  if (existsSync(out)) { say(`seed ${seed}: already on file (${dir}/${seed}.json). A run is made once.`); continue; }
  const p = plan(seed);
  if (p.phase1.length !== p.old.length * SIZES.perOld || p.phase2.length !== kinds().length * SIZES.perPhase2 || p.exam.length !== kinds().length * SIZES.perExam) stop(`seed ${seed} does not give a whole set of questions`);
  if (mode === 'again' && existsSync(keptFile) && has('--from-nothing')) rmSync(keptFile);
  const a = asker({ bodies, options: bodiesFile.options, file: keptFile }), started = Date.now();
  let told = 0;
  const ask = async (model, system, prompt) => {
    if (Date.now() > until) throw new Error('OUT OF TIME');
    const reply = await a.ask(model, system, prompt), all = a.stats.asked + a.stats.kept;
    if (all - told >= 200) { told = all; say('   ' + new Date().toISOString().slice(11, 19) + ' · ' + all + ' replies so far (' + a.stats.asked + ' asked now)'); }
    return reply;
  };
  say(`== seed ${seed} (${mode}) · old kinds: ${p.old.join(', ')} · new kinds: ${p.fresh.join(', ')}`);
  let record;
  try { record = await run(ask, seed, bodies); }
  catch (e) {
    await a.unload();
    if (String(e && e.message) === 'OUT OF TIME') { say(`seed ${seed}: stopped for the clock after ${a.stats.asked} new replies; every reply so far is kept. Run the same line again to go on.`); process.exit(3); }
    throw e;
  }
  await a.unload();
  record.meta = { mode, made: new Date().toISOString(), ollama: machine.version, digests: machine.digests, sameFiles, options: bodiesFile.options,
    replies: a.stats.asked + a.stats.kept, askedThisSitting: a.stats.asked, modelSeconds: Math.round(a.stats.seconds), wallSeconds: Math.round((Date.now() - started) / 1000),
    // model by model, the replies asked for in the sitting that finished the run, and the time they took (waiting for a model to load is in it)
    byModel: Object.fromEntries(Object.entries(a.stats.byModel).map(([m, x]) => [m, { asked: x.asked, seconds: Math.round(x.seconds) }])) };
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(record) + '\n');
  const m = read(record), n = (xs) => xs.filter(Boolean).length, s0 = bodies.small[0];
  if (!m) stop(`seed ${seed}: the record written does not read as a whole run. This is a fault in the runner.`);
  say(`   written ${dir}/${seed}.json · ${record.meta.replies} replies (${a.stats.asked} asked now, ${record.meta.modelSeconds}s of model time) · mismatches ${m.mismatches}`);
  say(`   phase 1: ${m.phase1.right} agreed right, ${m.phase1.wrong} agreed wrong, big shots ${m.phase1.bigFirst} then ${m.phase1.bigSecond}`);
  say(`   phase 2 agreed right: head start ${n(m.phase2.A)} · from nothing ${n(m.phase2.D)} · writing nothing ${n(m.phase2.E)}   (of ${m.questions.phase2})`);
  say(`   memory lines: estate ${m.lines.A} (${m.wrongLines.A} wrong) · frozen twin ${m.lines.B} · lone pair ${m.lines.D} (${m.wrongLines.D} wrong)`);
  say(`   exam, ${s0} alone: estate ${n(m.exams.A[s0])} · frozen twin ${n(m.exams.B[s0])} · no memory ${n(m.exams.C[s0])} · lone pair ${n(m.exams.D[s0])} · ${bodies.big} raw ${n(m.raw)}   (of ${m.questions.exam})`);
}

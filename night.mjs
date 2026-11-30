// night.mjs — Kar's nightly climb. One night, one proposal, one fair test, one decision.
//
//   1. Kar (qwen2.5:7b) reads his champion protocol and the problems it got wrong last night, and proposes one change.
//   2. Tonight's problems are made from tonight's seed, AFTER the proposal is fixed.
//   3. Champion and challenger answer the same problems; code marks every answer exactly.
//   4. keep.mjs decides. A challenger that is not clearly better is dropped, and the night says why.
// Every night writes its whole record (nights/<night>.json) and one ledger line, kept or not.
//
//   node loop/night.mjs [--n 30] [--night YYYYMMDD] [--dry]     --dry: 3 problems, writes to nights/dry-*
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tonight, mark, answerOf, nextLevel } from './problems.mjs';
import { verdict, ALPHA } from './keep.mjs';
import { proposerPrompt, clean, FIRST_CHAMPION } from './protocol.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const NIGHTS = join(HERE, 'nights'), CHAMP = join(HERE, 'champion.json'), LEDGER = join(HERE, 'ledger.jsonl');
const MODEL = 'qwen2.5:7b', OLLAMA = 'http://localhost:11434';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const DRY = process.argv.includes('--dry');
const localNight = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
const night = arg('--night', localNight()), N = DRY ? 3 : Number(arg('--n', 30));
const say = (m) => console.log(m);

async function ask(system, prompt, max) {
  const r = await fetch(OLLAMA + '/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, system, prompt, stream: false, keep_alive: '10m', options: { temperature: 0, seed: 7, num_predict: max } }) });
  if (!r.ok) throw new Error(`Ollama ${r.status}`);
  return String((await r.json()).response || '');
}

mkdirSync(NIGHTS, { recursive: true });
const out = join(NIGHTS, `${DRY ? 'dry-' : ''}${night}.json`);
if (existsSync(out) && !DRY) { say(`night ${night}: already climbed — one proposal a night`); process.exit(0); }
try { await fetch(OLLAMA + '/api/tags'); } catch { appendFileSync(LEDGER, JSON.stringify({ night, status: 'skipped', why: 'Ollama did not answer' }) + '\n'); say('Ollama down — honest skip'); process.exit(0); }

const champ = existsSync(CHAMP) ? JSON.parse(readFileSync(CHAMP, 'utf8')) : { protocol: FIRST_CHAMPION, since: night, by: 'first champion', history: [] };
// last night's misses: the champion's wrong answers in the most recent real night on record
const past = readdirSync(NIGHTS).filter((f) => /^\d{8}\.json$/.test(f) && f < `${night}.json`).sort();
const last = past.length ? JSON.parse(readFileSync(join(NIGHTS, past[past.length - 1]), 'utf8')) : null;
// ⚑ the first champion got 29 of 30 at the plain level (measured 30 Nov), which leaves no room to show an improvement;
// the first real night starts at level 2, and every night after sets its own level from the night before.
const FIRST_LEVEL = 2;
const level = last ? nextLevel(last.level, last.championRight, last.n) : FIRST_LEVEL;
const misses = last ? last.problems.filter((p) => !p.champion.right).map((p) => ({ text: p.text, answer: p.answer, said: p.champion.said })) : [];

const started = new Date().toISOString();
say(`== Kar's climb · night ${night} · ${MODEL} · level ${level} · champion since ${champ.since} · ${misses.length} misses from last night`);
const raw = await ask('', proposerPrompt(champ.protocol, misses), 400);
const prop = clean(raw, champ.protocol);
say(prop.ok ? `proposal: ${prop.protocol.slice(0, 160)}${prop.protocol.length > 160 ? '…' : ''}` : `proposal refused: ${prop.why}`);

const problems = tonight(Number(night), N, level);           // made only now, after the proposal is fixed
const rec = { night, model: MODEL, started, n: N, level, champion: champ.protocol, championSince: champ.since,
  missesShown: misses.length, proposalRaw: raw, proposal: prop.ok ? prop.protocol : null, proposalRefused: prop.ok ? null : prop.why, problems: [] };
for (const p of problems) {
  const c = await ask(champ.protocol, p.text, 300);
  const row = { id: p.id, text: p.text, answer: p.answer, champion: { reply: c, said: answerOf(c), right: mark([p], [c])[0] } };
  if (prop.ok) { const x = await ask(prop.protocol, p.text, 300); row.challenger = { reply: x, said: answerOf(x), right: mark([p], [x])[0] }; }
  rec.problems.push(row);
  say(`${p.id}: answer ${p.answer} · champion ${row.champion.said}${row.champion.right ? ' ✓' : ' ✗'}${row.challenger ? ` · challenger ${row.challenger.said}${row.challenger.right ? ' ✓' : ' ✗'}` : ''}`);
}
const champRight = rec.problems.filter((p) => p.champion.right).length;
rec.championRight = champRight;
if (prop.ok) {
  const v = verdict(rec.problems.map((p) => p.champion.right), rec.problems.map((p) => p.challenger.right));
  rec.verdict = v;
  if (v.keep && !DRY) {
    const next = { protocol: prop.protocol, since: night, by: 'kept by keep.mjs', history: [...(champ.history || []), { protocol: champ.protocol, since: champ.since, until: night }] };
    writeFileSync(CHAMP, JSON.stringify(next, null, 1) + '\n');
  }
}
rec.finished = new Date().toISOString();
writeFileSync(out, JSON.stringify(rec, null, 1) + '\n');
const line = { night, status: DRY ? 'dry' : 'climbed', n: N, level, championRight: champRight,
  proposal: prop.ok ? 'tried' : 'refused: ' + prop.why,
  ...(rec.verdict ? { challengerRight: rec.verdict.challengerRight, wins: rec.verdict.wins, losses: rec.verdict.losses, p: rec.verdict.p, kept: rec.verdict.keep && !DRY, why: rec.verdict.why } : {}) };
if (!DRY) appendFileSync(LEDGER, JSON.stringify(line) + '\n');
say(`night ${night} · level ${level}: champion ${champRight}/${N}` + (rec.verdict ? ` · challenger ${rec.verdict.challengerRight}/${N} · ${rec.verdict.why} (bar: p ≤ ${ALPHA})` : ''));

// publish the night: this night's record, the ledger and the champion, nothing else, as the noreply identity
if (!DRY) {
  const { execFileSync } = await import('node:child_process');
  const git = (...a) => execFileSync('git', ['-C', HERE, '-c', 'user.name=Simon Gant', '-c', 'user.email=sjgant80-hub@users.noreply.github.com', ...a], { stdio: 'pipe' }).toString();
  try {
    const files = [`nights/${night}.json`, 'ledger.jsonl', ...(existsSync(CHAMP) ? ['champion.json'] : [])];
    git('add', '--', ...files);
    git('commit', '-m', `night ${night} · level ${level}: champion ${champRight}/${N}` + (rec.verdict ? ` · challenger ${rec.verdict.challengerRight}/${N} · ${rec.verdict.keep ? 'KEPT' : 'dropped'}` : ' · no challenger'));
    git('push', '-q');
    say('published: ' + git('log', '--format=%h', '-1').trim());
  } catch (e) { say('not published (the night is still recorded here): ' + String(e.stderr || e.message).split('\n')[0]); }
}

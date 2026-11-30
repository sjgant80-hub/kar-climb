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
import { best } from './keep.mjs';
import { proposerPrompt, clean, FIRST_CHAMPION } from './protocol.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const NIGHTS = join(HERE, 'nights'), CHAMP = join(HERE, 'champion.json'), LEDGER = join(HERE, 'ledger.jsonl');
const MODEL = 'qwen2.5:7b', OLLAMA = 'http://localhost:11434';
// two minds propose; Kar (MODEL) always does the answering, so every score is Kar's. A proposer that is not installed sits out.
const PROPOSERS = [{ who: 'kar-7b', model: MODEL }, { who: 'abliterated-27b', model: 'huihui_ai/Qwen3.8-abliterated:latest' }];
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const DRY = process.argv.includes('--dry');
const localNight = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
const night = arg('--night', localNight()), N = DRY ? 3 : Number(arg('--n', 30));
const say = (m) => console.log(m);

async function ask(system, prompt, max, model = MODEL, ms = 0) {
  const r = await fetch(OLLAMA + '/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, ...(ms ? { signal: AbortSignal.timeout(ms) } : {}),
    body: JSON.stringify({ model, system, prompt, stream: false, think: false, keep_alive: '10m', options: { temperature: 0, seed: 7, num_predict: max } }) });
  if (!r.ok) throw new Error(`Ollama ${r.status}`);
  return String((await r.json()).response || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

mkdirSync(NIGHTS, { recursive: true });
const out = join(NIGHTS, `${DRY ? 'dry-' : ''}${night}.json`);
if (existsSync(out) && !DRY) { say(`night ${night}: already climbed — one proposal a night`); process.exit(0); }
let installed = [];
try { installed = ((await (await fetch(OLLAMA + '/api/tags')).json()).models || []).map((m) => m.name); } catch { appendFileSync(LEDGER, JSON.stringify({ night, status: 'skipped', why: 'Ollama did not answer' }) + '\n'); say('Ollama down — honest skip'); process.exit(0); }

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
const proposals = [];
for (const P of PROPOSERS) {
  if (!installed.includes(P.model)) { proposals.push({ who: P.who, model: P.model, raw: null, ok: false, why: 'not installed' }); say(`${P.who}: not installed, sits out`); continue; }
  // the 27B swaps on this laptop (17 GB model, 15.7 GB memory): it never starts at or after 07:00 local, and gets 10 minutes at most
  const big = P.model !== MODEL;
  if (big && new Date().getHours() >= 7 && !DRY) { proposals.push({ who: P.who, model: P.model, raw: null, ok: false, why: 'too late: no big-model start after 07:00' }); say(`${P.who}: after 07:00, sits out`); continue; }
  let raw, failed = null;
  // a proposer that cannot load (out of memory, measured 30 Nov) or runs past its cap sits out; the night goes on with the others
  try { raw = await ask('', proposerPrompt(champ.protocol, misses), 400, P.model, big ? 10 * 60 * 1000 : 0); }
  catch (e) { failed = String(e.message).slice(0, 120); }
  // free the memory whether it answered or not: Kar and the 27B do not fit loaded together (the 14B failed to load beside the 27B, 30 Nov)
  await fetch(OLLAMA + '/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: P.model, keep_alive: 0 }) }).catch(() => {});
  if (failed !== null) { proposals.push({ who: P.who, model: P.model, raw: null, ok: false, why: 'could not answer: ' + failed }); say(`${P.who}: could not answer, sits out`); continue; }
  const c = clean(raw, champ.protocol);
  // two proposers writing the same text are one challenger, not two
  const dup = c.ok && proposals.some((q) => q.ok && q.protocol === c.protocol);
  proposals.push({ who: P.who, model: P.model, raw, ok: c.ok && !dup, protocol: c.ok ? c.protocol : null, why: dup ? 'the same as an earlier proposal' : c.ok ? null : c.why });
  say(c.ok && !dup ? `${P.who} proposes: ${c.protocol.slice(0, 140)}${c.protocol.length > 140 ? '…' : ''}` : `${P.who}: refused (${dup ? 'duplicate' : c.why})`);
}
const live = proposals.filter((q) => q.ok);

const problems = tonight(Number(night), N, level);           // made only now, after the proposal is fixed
const rec = { night, model: MODEL, started, n: N, level, champion: champ.protocol, championSince: champ.since,
  missesShown: misses.length, proposals, problems: [] };
for (const p of problems) {
  const c = await ask(champ.protocol, p.text, 300);
  const row = { id: p.id, text: p.text, answer: p.answer, champion: { reply: c, said: answerOf(c), right: mark([p], [c])[0] } };
  row.challengers = [];
  for (const q of live) { const x = await ask(q.protocol, p.text, 300); row.challengers.push({ who: q.who, reply: x, said: answerOf(x), right: mark([p], [x])[0] }); }
  rec.problems.push(row);
  say(`${p.id}: answer ${p.answer} · champion ${row.champion.said}${row.champion.right ? ' ✓' : ' ✗'}${row.challengers.map((x) => ` · ${x.who} ${x.said}${x.right ? ' ✓' : ' ✗'}`).join('')}`);
}
const champRight = rec.problems.filter((p) => p.champion.right).length;
rec.championRight = champRight;
if (live.length) {
  const b = best(rec.problems.map((p) => p.champion.right), live.map((_, i) => rec.problems.map((p) => p.challengers[i].right)));
  rec.alpha = b.alpha;
  rec.verdicts = b.verdicts.map((v, i) => ({ who: live[i].who, ...v }));
  rec.verdict = b.pick >= 0 ? rec.verdicts[b.pick] : { keep: false, why: rec.verdicts.map((v) => `${v.who}: ${v.why}`).join('; ') };
  if (b.pick >= 0 && !DRY) {
    const next = { protocol: live[b.pick].protocol, since: night, by: `proposed by ${live[b.pick].who}, kept by keep.mjs`, history: [...(champ.history || []), { protocol: champ.protocol, since: champ.since, by: champ.by, until: night }] };
    writeFileSync(CHAMP, JSON.stringify(next, null, 1) + '\n');
  }
}
rec.finished = new Date().toISOString();
writeFileSync(out, JSON.stringify(rec, null, 1) + '\n');
const line = { night, status: DRY ? 'dry' : 'climbed', n: N, level, championRight: champRight,
  proposals: proposals.map((q) => ({ who: q.who, tried: q.ok, ...(q.ok ? {} : { why: q.why }) })),
  ...(rec.verdicts ? { alpha: rec.alpha, challengers: rec.verdicts.map((v) => ({ who: v.who, right: v.challengerRight, wins: v.wins, losses: v.losses, p: v.p })), kept: rec.verdict.keep && !DRY ? rec.verdict.who : null, why: rec.verdict.why } : {}) };
if (!DRY) appendFileSync(LEDGER, JSON.stringify(line) + '\n');
say(`night ${night} · level ${level}: champion ${champRight}/${N}` + (rec.verdicts ? rec.verdicts.map((v) => ` · ${v.who} ${v.challengerRight}/${N}`).join('') + ` · ${rec.verdict.why} (bar per challenger: p ≤ 1/${Math.round(1 / rec.alpha)})` : ' · no challenger'));

// publish the night: this night's record, the ledger and the champion, nothing else, as the noreply identity
if (!DRY) {
  const { execFileSync } = await import('node:child_process');
  const git = (...a) => execFileSync('git', ['-C', HERE, '-c', 'user.name=Simon Gant', '-c', 'user.email=sjgant80-hub@users.noreply.github.com', ...a], { stdio: 'pipe' }).toString();
  try {
    const files = [`nights/${night}.json`, 'ledger.jsonl', ...(existsSync(CHAMP) ? ['champion.json'] : [])];
    git('add', '--', ...files);
    git('commit', '-m', `night ${night} · level ${level}: champion ${champRight}/${N}` + (rec.verdicts ? ` · ${rec.verdict.keep && !DRY ? 'KEPT ' + rec.verdict.who : 'none kept'}` : ' · no challenger'));
    git('push', '-q');
    say('published: ' + git('log', '--format=%h', '-1').trim());
  } catch (e) { say('not published (the night is still recorded here): ' + String(e.stderr || e.message).split('\n')[0]); }
}

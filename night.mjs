// night.mjs — Kar's nightly climb. One night, one proposal, one fair test, one decision.
//
//   1. Kar (qwen2.5:7b) reads his champion protocol and the problems it got wrong last night, and proposes one change.
//   2. Tonight's problems are made from tonight's seed, AFTER the proposal is fixed.
//   3. Champion and challenger answer the same problems; code marks every answer exactly.
//   4. keep.mjs decides. A challenger that is not clearly better is dropped, and the night says why.
// Every night writes its whole record (nights/<night>.json) and one ledger line, kept or not.
//
// 2026-12-16: it no longer loses a night. Every answered problem is checkpointed (nights/<night>.partial.json); it takes its own
// deadline (NIGHT_BUDGET_MIN, set by night-turn: the time before the 06:45 brief, never past the cap) and stops asking when the next
// problem would not fit, judging the problems it has (resume-law.mjs, gated); a night that was killed or restarted is finished from
// its checkpoint by the next run; a call to Ollama is retried before it is given up; and it says what it made in NIGHT_RESULT_FILE.
//
//   node loop/night.mjs [--n 30] [--night YYYYMMDD] [--dry]     --dry: 3 problems, writes to nights/dry-*
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tonight, mark, answerOf, nextLevel } from './problems.mjs';
import { best } from './keep.mjs';
import { proposerPrompt, clean, FIRST_CHAMPION } from './protocol.mjs';
import { shouldAsk, resumeFrom, statusOf, MIN_TO_JUDGE } from './resume-law.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
// NIGHT_LOOP_DIR (a test's private folder) moves the records off the real ones and turns publishing off; NIGHT_OLLAMA points at a stand-in
const BASE = process.env.NIGHT_LOOP_DIR || HERE;
const NIGHTS = join(BASE, 'nights'), CHAMP = join(BASE, 'champion.json'), LEDGER = join(BASE, 'ledger.jsonl');
const MODEL = 'qwen2.5:7b', OLLAMA = process.env.NIGHT_OLLAMA || 'http://localhost:11434';
// two minds propose; Kar (MODEL) always does the answering, so every score is Kar's. A proposer that is not installed sits out.
const PROPOSERS = [{ who: 'kar-7b', model: MODEL }, { who: 'abliterated-27b', model: 'huihui_ai/Qwen3.8-abliterated:latest' }];
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const DRY = process.argv.includes('--dry');
const localNight = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
const night = arg('--night', localNight()), N = DRY ? 3 : Number(arg('--n', 30));
const say = (m) => console.log(m);
const START = Date.now();
const BUDGET_MIN = Number(process.env.NIGHT_BUDGET_MIN) > 0 ? Number(process.env.NIGHT_BUDGET_MIN) : 0;   // 0: a hand run, no deadline
const DEADLINE = BUDGET_MIN ? START + BUDGET_MIN * 60000 : Infinity;
const RESULT_FILE = process.env.NIGHT_RESULT_FILE || '';
let RESULT = null;
const setResult = (r) => { RESULT = { unit: 'problem', ...r }; };
process.on('exit', (code) => {
  if (!RESULT_FILE || DRY) return;
  try { writeFileSync(RESULT_FILE, JSON.stringify(RESULT || { unit: 'problem', produced: 0, why: 'the climb ended (exit ' + code + ') without saying what it made' })); } catch { /* the row will say it has no result */ }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// a call to Ollama is tried three times (20 s, then 60 s apart) before it is given up, and no call waits more than `ms` (6 minutes
// for Kar's own 7B): 12-13 and 12-14 ended "fetch failed" on the first problem when Ollama was restarting, and a hung call held the turn
async function ask(system, prompt, max, model = MODEL, ms = 6 * 60 * 1000) {
  let err;
  for (let t = 0; t < 3; t++) {
    try {
      const r = await fetch(OLLAMA + '/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(ms),
        body: JSON.stringify({ model, system, prompt, stream: false, think: false, keep_alive: '10m', options: { temperature: 0, seed: 7, num_predict: max } }) });
      if (!r.ok) throw new Error(`Ollama ${r.status}`);
      return String((await r.json()).response || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    } catch (e) { err = e; if (t < 2) await sleep((Number(process.env.NIGHT_RETRY_MS) > 0 ? Number(process.env.NIGHT_RETRY_MS) : 20000) * (t === 0 ? 1 : 3)); }
  }
  throw err;
}

mkdirSync(NIGHTS, { recursive: true });
const PART = (n) => join(NIGHTS, `${n}.partial.json`);
const out = join(NIGHTS, `${DRY ? 'dry-' : ''}${night}.json`);

// THE NIGHT'S END: judge the problems answered, write the record and the ledger line, publish. Used for a night that finished, one
// that stopped at its deadline, and an orphan (a night cut off by a kill or a restart, finished from its checkpoint by the next run).
async function conclude(rec, live, champ, stoppedBy, nAsked) {
  const done = rec.problems.length;
  const st = statusOf({ done, n: nAsked, stoppedBy });
  rec.nAsked = nAsked; rec.n = done; rec.partial = st.partial; rec.stoppedBy = stoppedBy; rec.status = st.say;
  const champRight = rec.problems.filter((p) => p.champion.right).length;
  rec.championRight = champRight;
  if (live.length && done >= MIN_TO_JUDGE) {
    const b = best(rec.problems.map((p) => p.champion.right), live.map((_, i) => rec.problems.map((p) => p.challengers[i].right)));
    rec.alpha = b.alpha;
    rec.verdicts = b.verdicts.map((v, i) => ({ who: live[i].who, ...v }));
    rec.verdict = b.pick >= 0 ? rec.verdicts[b.pick] : { keep: false, why: rec.verdicts.map((v) => `${v.who}: ${v.why}`).join('; ') };
    if (b.pick >= 0 && !DRY) {
      const next = { protocol: live[b.pick].protocol, since: rec.night, by: `proposed by ${live[b.pick].who}, kept by keep.mjs`, history: [...(champ.history || []), { protocol: champ.protocol, since: champ.since, by: champ.by, until: rec.night }] };
      writeFileSync(CHAMP, JSON.stringify(next, null, 1) + '\n');
    }
  } else if (live.length) rec.verdict = { keep: false, why: st.say };
  rec.finished = new Date().toISOString();
  writeFileSync(join(NIGHTS, `${DRY ? 'dry-' : ''}${rec.night}.json`), JSON.stringify(rec, null, 1) + '\n');
  if (!DRY) { try { unlinkSync(PART(rec.night)); } catch { /* no checkpoint */ } }
  const line = { night: rec.night, status: DRY ? 'dry' : st.partial ? 'climbed-partial' : 'climbed', n: done, nAsked, level: rec.level, championRight: champRight,
    ...(st.partial ? { stoppedBy } : {}),
    proposals: rec.proposals.map((q) => ({ who: q.who, tried: q.ok, ...(q.ok ? {} : { why: q.why }) })),
    ...(rec.verdicts ? { alpha: rec.alpha, challengers: rec.verdicts.map((v) => ({ who: v.who, right: v.challengerRight, wins: v.wins, losses: v.losses, p: v.p })), kept: rec.verdict.keep && !DRY ? rec.verdict.who : null, why: rec.verdict.why } : {}) };
  if (!DRY) appendFileSync(LEDGER, JSON.stringify(line) + '\n');
  say(`night ${rec.night} · level ${rec.level}: champion ${champRight}/${done}` + (rec.verdicts ? rec.verdicts.map((v) => ` · ${v.who} ${v.challengerRight}/${done}`).join('') + ` · ${rec.verdict.why} (bar per challenger: p ≤ 1/${Math.round(1 / rec.alpha)})` : ' · no challenger') + (st.partial ? ` · ${st.say}` : ''));
  // publish the night: this night's record, the ledger and the champion, nothing else, as the noreply identity
  if (!DRY && !process.env.NIGHT_LOOP_DIR) {
    const { execFileSync } = await import('node:child_process');
    const git = (...a) => execFileSync('git', ['-C', HERE, '-c', 'user.name=Simon Gant', '-c', 'user.email=sjgant80-hub@users.noreply.github.com', ...a], { stdio: 'pipe' }).toString();
    try {
      const files = [`nights/${rec.night}.json`, 'ledger.jsonl', ...(existsSync(CHAMP) ? ['champion.json'] : [])];
      git('add', '--', ...files);
      git('commit', '-m', `night ${rec.night} · level ${rec.level}: champion ${champRight}/${done}` + (st.partial ? ` (partial of ${nAsked})` : '') + (rec.verdicts ? ` · ${rec.verdict.keep && !DRY ? 'KEPT ' + rec.verdict.who : 'none kept'}` : ' · no challenger'));
      // the remote moves (another session committed LIGHT files here on 12-09 and 12-10): a plain push was rejected as non-fast-forward every
      // night after, and "not published" was the only trace. Rebase our night records on top of it, then push.
      try { git('push', '-q'); } catch { git('pull', '--rebase', '-q'); git('push', '-q'); }
      say('published: ' + git('log', '--format=%h', '-1').trim());
    } catch (e) { say('not published (the night is still recorded here): ' + String(e.stderr || e.message).split('\n')[0]); }
  }
  setResult({ produced: done, why: st.say + (rec.verdict ? ` · ${rec.verdict.keep ? 'KEPT ' + rec.verdict.who : 'none kept'}` : '') });
  return st;
}

// a night that was cut off (killed at the cap, or the machine restarted) is finished from its checkpoint, whatever night it was
if (!DRY) {
  for (const f of readdirSync(NIGHTS).filter((f) => /^\d{8}\.partial\.json$/.test(f)).sort()) {
    const n = f.slice(0, 8);
    if (n >= night || existsSync(join(NIGHTS, `${n}.json`))) continue;
    try {
      const cp = JSON.parse(readFileSync(join(NIGHTS, f), 'utf8'));
      const rec = { ...cp.head, problems: cp.problems, proposals: cp.proposals };
      say(`night ${n}: found cut off with ${cp.problems.length} problem(s) answered — finishing it from its checkpoint`);
      await conclude(rec, cp.proposals.filter((q) => q.ok), cp.champ, 'killed', cp.head.nAsked || cp.head.n || N);
    } catch (e) { say(`night ${n}: its checkpoint could not be finished (${String(e && e.message || e).slice(0, 100)})`); }
  }
}
if (existsSync(out) && !DRY) {
  let prior = 0; try { prior = JSON.parse(readFileSync(out, 'utf8')).n || 0; } catch { prior = 0; }
  say(`night ${night}: already climbed — one proposal a night`);
  setResult({ produced: prior, why: 'already climbed tonight (' + prior + ' problems on record)' });
  process.exit(0);
}
let installed = [];
try { installed = ((await (await fetch(OLLAMA + '/api/tags')).json()).models || []).map((m) => m.name); }
catch { appendFileSync(LEDGER, JSON.stringify({ night, status: 'skipped', why: 'Ollama did not answer' }) + '\n'); say('Ollama down — nothing climbed tonight'); setResult({ produced: 0, why: 'Ollama did not answer' }); process.exit(3); }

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

// a checkpoint of THIS night (a hand re-run after a kill) continues where it stopped: same proposals, same answered problems
let cp = null;
if (!DRY) { try { cp = JSON.parse(readFileSync(PART(night), 'utf8')); } catch { cp = null; } }
const resumed = cp ? resumeFrom(cp, { night, level, champion: champ.protocol }) : { ok: false };
let proposals = [];
if (resumed.ok) { proposals = cp.proposals; say(`resuming: ${resumed.done} problem(s) already answered, proposals as they were`); }
else {
  for (const P of PROPOSERS) {
    if (!installed.includes(P.model)) { proposals.push({ who: P.who, model: P.model, raw: null, ok: false, why: 'not installed' }); say(`${P.who}: not installed, sits out`); continue; }
    // the 27B swaps on this laptop (17 GB model, 15.7 GB memory): it never starts at or after 07:00 local, and gets 10 minutes at most
    const big = P.model !== MODEL;
    if (big && new Date().getHours() >= 7 && !DRY) { proposals.push({ who: P.who, model: P.model, raw: null, ok: false, why: 'too late: no big-model start after 07:00' }); say(`${P.who}: after 07:00, sits out`); continue; }
    let raw, failed = null;
    // a proposer that cannot load (out of memory, measured 30 Nov) or runs past its cap sits out; the night goes on with the others
    try { raw = await ask('', proposerPrompt(champ.protocol, misses), 400, P.model, big ? 10 * 60 * 1000 : 6 * 60 * 1000); }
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
}
const live = proposals.filter((q) => q.ok);

const problems = tonight(Number(night), N, level);           // made only now, after the proposal is fixed
const rec = { night, model: MODEL, started: resumed.ok ? cp.head.started : started, n: N, level, champion: champ.protocol, championSince: champ.since,
  missesShown: misses.length, proposals, problems: resumed.ok ? cp.problems : [] };
const head = { ...rec, problems: undefined, proposals: undefined, nAsked: N };
const checkpoint = () => { if (!DRY) { try { writeFileSync(PART(night), JSON.stringify({ night, level, champion: champ.protocol, champ, head, proposals, problems: rec.problems })); } catch { /* a checkpoint that cannot be written costs only the resume */ } } };
checkpoint();
const askMs = [];
let stoppedBy = 'done';
for (const p of problems.slice(rec.problems.length)) {
  const go = shouldAsk({ nowMs: Date.now(), deadlineMs: DEADLINE, askMs, ...(process.env.NIGHT_RESERVE_MS !== undefined ? { reserveMs: Number(process.env.NIGHT_RESERVE_MS) } : {}), ...(process.env.NIGHT_FIRST_ASK_MS !== undefined ? { firstMs: Number(process.env.NIGHT_FIRST_ASK_MS) } : {}) });
  if (!go.go) { stoppedBy = 'budget'; say(`stopping before ${p.id}: ${go.why}`); break; }
  const t0 = Date.now();
  try {
    const c = await ask(champ.protocol, p.text, 300);
    const row = { id: p.id, text: p.text, answer: p.answer, champion: { reply: c, said: answerOf(c), right: mark([p], [c])[0] } };
    row.challengers = [];
    for (const q of live) { const x = await ask(q.protocol, p.text, 300); row.challengers.push({ who: q.who, reply: x, said: answerOf(x), right: mark([p], [x])[0] }); }
    rec.problems.push(row);
    say(`${p.id}: answer ${p.answer} · champion ${row.champion.said}${row.champion.right ? ' ✓' : ' ✗'}${row.challengers.map((x) => ` · ${x.who} ${x.said}${x.right ? ' ✓' : ' ✗'}`).join('')}`);
    askMs.push(Date.now() - t0);
    checkpoint();
  } catch (e) { stoppedBy = 'ollama'; say(`${p.id}: Ollama stopped answering (${String(e && e.message || e).slice(0, 100)}) after three tries; the ${rec.problems.length} problem(s) answered are kept`); break; }
}
const st = await conclude(rec, live, champ, stoppedBy, N);
if (stoppedBy === 'ollama') process.exitCode = 1;

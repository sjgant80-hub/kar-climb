// night-resume.test.mjs — the climb end to end against a stand-in Ollama, in a private folder (NIGHT_LOOP_DIR: nothing real is
// touched and nothing is published): it finishes, it stops at its own deadline and judges what it has, it survives a dead
// Ollama with its answers kept, it finishes a night that was cut off, and it resumes without asking twice.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PROPOSAL = 'Read the problem slowly, do each step one at a time and check the sum twice. End your reply with a line "ANSWER: <number>".';

function stand({ delay = 0, dieAfter = Infinity } = {}) {
  const s = { calls: 0, answers: 0 };
  s.server = http.createServer((req, res) => {
    if (req.url.startsWith('/api/tags')) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ models: [{ name: 'qwen2.5:7b' }] })); }
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      let j = {}; try { j = JSON.parse(body); } catch { /* */ }
      if (j.keep_alive === 0) { res.setHeader('content-type', 'application/json'); return res.end('{}'); }
      s.calls++;
      const isProposal = /improving the instructions/.test(j.prompt || '');
      if (!isProposal) { s.answers++; if (s.answers > dieAfter) { res.statusCode = 500; return res.end('down'); } }
      setTimeout(() => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ response: isProposal ? PROPOSAL : 'I think so.\nANSWER: 3' })); }, delay);
    });
  });
  return new Promise((r) => s.server.listen(0, '127.0.0.1', () => { s.url = 'http://127.0.0.1:' + s.server.address().port; r(s); }));
}
function climb(env, args = []) {
  return new Promise((resolve) => {
    const dir = env.NIGHT_LOOP_DIR;
    const res = join(dir, 'result.json');
    const p = spawn(process.execPath, [join(HERE, 'night.mjs'), ...args], { env: { ...process.env, NIGHT_RESULT_FILE: res, NIGHT_RETRY_MS: '10', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (b) => { out += b; }); p.stderr.on('data', (b) => { out += b; });
    p.on('close', (code) => { let result = null; try { result = JSON.parse(readFileSync(res, 'utf8')); } catch { /* */ } resolve({ code, out, result, dir }); });
  });
}
const priv = () => mkdtempSync(join(tmpdir(), 'climb-'));
const rec = (dir, n) => JSON.parse(readFileSync(join(dir, 'nights', n + '.json'), 'utf8'));

test('a whole night: every problem answered, recorded, nothing left half-written, and the result says how many', async () => {
  const s = await stand(); const dir = priv();
  const r = await climb({ NIGHT_LOOP_DIR: dir, NIGHT_OLLAMA: s.url }, ['--night', '20270101', '--n', '6']);
  s.server.close();
  assert.equal(r.code, 0, r.out);
  const night = rec(dir, '20270101');
  assert.equal(night.problems.length, 6); assert.equal(night.partial, false); assert.equal(night.n, 6);
  assert.equal(night.status, 'all 6 problems answered');
  assert.ok(!existsSync(join(dir, 'nights', '20270101.partial.json')), 'no checkpoint is left once the night is written');
  assert.equal(r.result.produced, 6); assert.equal(r.result.unit, 'problem');
  const line = JSON.parse(readFileSync(join(dir, 'ledger.jsonl'), 'utf8').trim().split('\n').pop());
  assert.equal(line.status, 'climbed'); assert.equal(line.n, 6);
});

test('its own deadline: it stops asking when the next problem will not fit, and still records and judges what it has', async () => {
  const s = await stand({ delay: 300 }); const dir = priv();
  // 0.06 minutes = 3.6 s; no reserve; each problem is two asks of 300 ms, so about five or six problems fit, not 30
  const r = await climb({ NIGHT_LOOP_DIR: dir, NIGHT_OLLAMA: s.url, NIGHT_BUDGET_MIN: '0.06', NIGHT_RESERVE_MS: '0', NIGHT_FIRST_ASK_MS: '300' }, ['--night', '20270102', '--n', '30']);
  s.server.close();
  assert.equal(r.code, 0, r.out);
  const night = rec(dir, '20270102');
  assert.equal(night.partial, true); assert.equal(night.stoppedBy, 'budget');
  assert.ok(night.problems.length >= 1 && night.problems.length < 30, 'answered ' + night.problems.length);
  assert.equal(night.n, night.problems.length); assert.equal(night.nAsked, 30);
  assert.match(night.status, /^PARTIAL: \d+ of 30 problems answered \(the time before the morning brief ran out\)/);
  assert.equal(r.result.produced, night.problems.length);
  assert.match(r.result.why, /PARTIAL/);
  const line = JSON.parse(readFileSync(join(dir, 'ledger.jsonl'), 'utf8').trim().split('\n').pop());
  assert.equal(line.status, 'climbed-partial'); assert.equal(line.stoppedBy, 'budget');
});

test('Ollama stops answering: three tries, then the answers so far are recorded, the exit is 1, and the night says why', async () => {
  const s = await stand({ dieAfter: 4 }); const dir = priv();
  const r = await climb({ NIGHT_LOOP_DIR: dir, NIGHT_OLLAMA: s.url }, ['--night', '20270103', '--n', '10']);
  s.server.close();
  assert.equal(r.code, 1, r.out);
  const night = rec(dir, '20270103');
  assert.equal(night.stoppedBy, 'ollama'); assert.equal(night.partial, true);
  assert.ok(night.problems.length >= 2, 'the answered problems are kept: ' + night.problems.length);
  assert.match(r.out, /Ollama stopped answering/);
  assert.match(r.result.why, /Ollama stopped answering/);
});

test('a night that was cut off is finished from its checkpoint by the next run, then tonight goes on', async () => {
  const s = await stand(); const dir = priv();
  mkdirSync(join(dir, 'nights'), { recursive: true });
  // a real checkpoint: run to a stop at the budget, then keep only the partial file as if the process had been killed
  const first = await climb({ NIGHT_LOOP_DIR: dir, NIGHT_OLLAMA: s.url }, ['--night', '20270104', '--n', '4']);
  assert.equal(first.code, 0);
  const done = rec(dir, '20270104');
  const cp = { night: '20270104', level: done.level, champion: done.champion, champ: { protocol: done.champion, since: '20270104', by: 'test', history: [] },
    head: { night: '20270104', model: done.model, started: done.started, n: 30, level: done.level, champion: done.champion, championSince: done.championSince, missesShown: 0, nAsked: 30 },
    proposals: done.proposals, problems: done.problems.slice(0, 3) };
  writeFileSync(join(dir, 'nights', '20270104.partial.json'), JSON.stringify(cp));
  // remove the finished record: the night 'was cut off'
  const { unlinkSync } = await import('node:fs'); unlinkSync(join(dir, 'nights', '20270104.json'));
  const second = await climb({ NIGHT_LOOP_DIR: dir, NIGHT_OLLAMA: s.url }, ['--night', '20270105', '--n', '3']);
  s.server.close();
  assert.equal(second.code, 0, second.out);
  assert.match(second.out, /night 20270104: found cut off with 3 problem\(s\) answered/);
  const adopted = rec(dir, '20270104');
  assert.equal(adopted.stoppedBy, 'killed'); assert.equal(adopted.n, 3); assert.equal(adopted.nAsked, 30);
  assert.match(adopted.status, /the night was cut off/);
  assert.ok(!existsSync(join(dir, 'nights', '20270104.partial.json')));
  assert.equal(rec(dir, '20270105').problems.length, 3, 'and tonight still ran');
});

test('a checkpoint of the SAME night resumes: the answered problems are not asked again', async () => {
  const s0 = await stand(); const dir = priv();
  const first = await climb({ NIGHT_LOOP_DIR: dir, NIGHT_OLLAMA: s0.url }, ['--night', '20270106', '--n', '6']);
  s0.server.close();
  assert.equal(first.code, 0);
  const done = rec(dir, '20270106');
  const cp = { night: '20270106', level: done.level, champion: done.champion, champ: { protocol: done.champion, since: '20270106', by: 'test', history: [] },
    head: { night: '20270106', model: done.model, started: done.started, n: 6, level: done.level, champion: done.champion, championSince: done.championSince, missesShown: 0, nAsked: 6 },
    proposals: done.proposals, problems: done.problems.slice(0, 4) };
  const { unlinkSync } = await import('node:fs'); unlinkSync(join(dir, 'nights', '20270106.json'));
  writeFileSync(join(dir, 'nights', '20270106.partial.json'), JSON.stringify(cp));
  const s = await stand();
  const r = await climb({ NIGHT_LOOP_DIR: dir, NIGHT_OLLAMA: s.url }, ['--night', '20270106', '--n', '6']);
  s.server.close();
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /resuming: 4 problem\(s\) already answered/);
  const night = rec(dir, '20270106');
  assert.equal(night.problems.length, 6); assert.equal(night.partial, false);
  const challengers = night.proposals.filter((q) => q.ok).length;
  assert.equal(s.answers, 2 * (1 + challengers), 'only the two missing problems were asked (' + s.answers + ' asks)');
  assert.equal(s.calls, s.answers, 'and no proposer was asked again on a resume');
});

test('Ollama not answering at all: nothing climbed, exit 3 and the result says so (no silent skip)', async () => {
  const dir = priv();
  const r = await climb({ NIGHT_LOOP_DIR: dir, NIGHT_OLLAMA: 'http://127.0.0.1:9' }, ['--night', '20270107', '--n', '3']);
  assert.equal(r.code, 3);
  assert.equal(r.result.produced, 0); assert.match(r.result.why, /Ollama did not answer/);
  assert.equal(JSON.parse(readFileSync(join(dir, 'ledger.jsonl'), 'utf8').trim()).status, 'skipped');
});

test('already climbed tonight: it says so, with how many problems are on record', async () => {
  const s = await stand(); const dir = priv();
  await climb({ NIGHT_LOOP_DIR: dir, NIGHT_OLLAMA: s.url }, ['--night', '20270108', '--n', '3']);
  const again = await climb({ NIGHT_LOOP_DIR: dir, NIGHT_OLLAMA: s.url }, ['--night', '20270108', '--n', '3']);
  s.server.close();
  assert.equal(again.code, 0);
  assert.equal(again.result.produced, 3); assert.match(again.result.why, /already climbed tonight \(3 problems on record\)/);
  assert.equal(readdirSync(join(dir, 'nights')).filter((f) => f.endsWith('.json')).length, 1);
});

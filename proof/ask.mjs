// ask.mjs — the one way the trial asks a local model. Not pure: it calls Ollama on this machine.
//
// Every call is made at temperature 0 with a fixed seed, and every reply is kept on disk the moment it arrives, so
// a run that is stopped (the laptop sleeps, the night run takes the machine) picks up where it left off and never
// asks the same thing twice. The kept replies are a working file, not the record: the record is what run.mjs
// writes, and it holds every reply in full.
//
// Room: this machine has about 7 GB free for models. The big model and the small ones do not fit together, so
// before a call any of OUR models that cannot share the room with the one being called is unloaded. Models that
// are not ours are left alone.
import { readFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';

const OLLAMA = process.env.OLLAMA_HOST_URL || 'http://localhost:11434';
export const callKey = (model, system, prompt) => createHash('sha256').update(model + '\u0001' + system + '\u0001' + prompt).digest('hex').slice(0, 24);

/** asker({ bodies, options, file }) → { ask, stats, unload }. file: where replies are kept (one JSON line each).
 *  stats.byModel says, model by model, how many replies were asked for in this sitting and how long they took. */
export function asker({ bodies, options, file }) {
  const ours = [...bodies.small, bodies.big], kept = new Map(), stats = { asked: 0, kept: 0, seconds: 0, byModel: Object.fromEntries(ours.map((m) => [m, { asked: 0, seconds: 0 }])) };
  if (existsSync(file)) for (const line of readFileSync(file, 'utf8').split('\n')) { if (!line.trim()) continue; try { const j = JSON.parse(line); kept.set(j.k, j.r); } catch { /* a half-written last line */ } }
  mkdirSync(dirname(file), { recursive: true });

  async function makeRoom(model) {
    try {
      const ps = await (await fetch(OLLAMA + '/api/ps')).json();
      for (const m of ps.models || []) {
        if (m.name === model || !ours.includes(m.name)) continue;
        if (model === bodies.big || m.name === bodies.big) await fetch(OLLAMA + '/api/generate', { method: 'POST', body: JSON.stringify({ model: m.name, keep_alive: 0 }) });
      }
    } catch { /* if the room cannot be checked, just ask */ }
  }

  async function ask(model, system, prompt) {
    const k = callKey(model, system, prompt);
    if (kept.has(k)) { stats.kept++; return kept.get(k); }
    await makeRoom(model);
    const t0 = Date.now();
    let last;
    for (let t = 0; t < 3; t++) {
      try {
        // streamed, so a slow cold load of the big model cannot time the request out
        const r = await fetch(OLLAMA + '/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ model, system, prompt, stream: true, think: false, keep_alive: '30m', options }) });
        if (!r.ok) throw new Error(`${model} ${r.status}`);
        let out = '';
        for (const line of (await r.text()).split('\n')) { if (!line.trim()) continue; const j = JSON.parse(line); if (j.error) throw new Error(j.error); out += j.response || ''; }
        out = out.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
        kept.set(k, out); appendFileSync(file, JSON.stringify({ k, r: out }) + '\n');
        const took = (Date.now() - t0) / 1000;
        stats.asked++; stats.seconds += took; stats.byModel[model].asked++; stats.byModel[model].seconds += took;
        return out;
      } catch (e) { last = e; }
    }
    throw last;          // a model that will not answer stops the run: nothing is made up in its place
  }

  /** unload(): give the room back when the run is over. */
  async function unload() { for (const m of ours) { try { await fetch(OLLAMA + '/api/generate', { method: 'POST', body: JSON.stringify({ model: m, keep_alive: 0 }) }); } catch { /* nothing to give back */ } } }

  return { ask, stats, unload };
}

/** onMachine(bodies) → { version, digests } as Ollama reports them now, or throws when a model is missing. */
export async function onMachine(bodies) {
  const version = (await (await fetch(OLLAMA + '/api/version')).json()).version;
  const tags = (await (await fetch(OLLAMA + '/api/tags')).json()).models || [], digests = {};
  for (const m of [...bodies.small, bodies.big]) { const hit = tags.find((x) => x.name === m); if (!hit) throw new Error(`the model ${m} is not on this machine`); digests[m] = String(hit.digest).slice(0, 12); }
  return { version, digests };
}

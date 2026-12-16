// resume-law.mjs — how Kar's nightly climb spends its time, and how a night that was cut short is still a night on record.
//
// WHY (2026-12-16): the climb answers 30 problems, two asks each, on a CPU-only laptop: 85 to 140 minutes. It wrote its record ONLY
// after the last problem, so when the night's turn killed it at the cap (12-12, 12-13, 12-14: 28 of 30 done at 150 minutes) or a
// fetch to Ollama failed (exit 1 with "fetch failed"), the whole night — a couple of hours of answers — was lost and nothing was
// recorded. Now: every answered problem is checkpointed; the climb takes its own deadline (NIGHT_BUDGET_MIN from night-turn: the
// time until the 06:45 brief, never past the cap) and, when the next problem would not fit, stops and judges the problems it has;
// a night that was killed or crashed is finished from its checkpoint by the next run. Pure and total: nothing here reads a clock
// or a file.
//
//   shouldAsk({ nowMs, deadlineMs, askMs, reserveMs })  → { go, why }  is there room for one more problem (and the write-up)?
//   resumeFrom(cp, want)                                 → { ok, done } | { ok:false, why }  may this checkpoint continue tonight's night?
//   statusOf({ done, n, stoppedBy })                     → { partial, say }  the honest one-line account of how the night ended
//   MIN_TO_JUDGE                                         the fewest problems a partial night is judged on (below it: recorded, not judged)
export const MIN_TO_JUDGE = 10;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** shouldAsk — go on only if now + 1.5 × the slowest problem so far + the reserve for the write-up still lands before the deadline.
 *  askMs: how long each finished problem took (champion and challengers together). With none yet, 4 minutes is assumed (firstMs overrides). No
 *  deadline (a hand run) means always go. */
export function shouldAsk(q) {
  const x = isObj(q) ? q : {};
  if (!isNum(x.deadlineMs) || x.deadlineMs === Infinity) return { go: true, why: 'no deadline' };
  if (!isNum(x.nowMs)) return { go: false, why: 'no clock' };
  const reserve = isNum(x.reserveMs) && x.reserveMs >= 0 ? x.reserveMs : 8 * 60000;
  const times = (Array.isArray(x.askMs) ? x.askMs : []).filter((t) => isNum(t) && t >= 0);
  const worst = times.length ? Math.max(...times) : isNum(x.firstMs) && x.firstMs >= 0 ? x.firstMs : 4 * 60000;
  const need = 1.5 * worst + reserve;
  return x.nowMs + need <= x.deadlineMs
    ? { go: true, why: 'room' }
    : { go: false, why: `${Math.max(0, Math.round((x.deadlineMs - x.nowMs) / 60000))} minute(s) left; one more problem needs about ${Math.round(need / 60000)}` };
}

/** resumeFrom(cp, want) — a checkpoint continues a night only if it is the same night, level and champion, with its proposals and the
 *  problems it already answered. want: { night, level, champion }. */
export function resumeFrom(cp, want) {
  const c = isObj(cp) ? cp : null, w = isObj(want) ? want : {};
  if (!c) return { ok: false, why: 'no checkpoint' };
  if (c.night !== w.night) return { ok: false, why: 'a checkpoint of another night' };
  if (c.level !== w.level) return { ok: false, why: 'the level changed' };
  if (c.champion !== w.champion) return { ok: false, why: 'the champion changed' };
  if (!Array.isArray(c.proposals) || !Array.isArray(c.problems)) return { ok: false, why: 'a checkpoint without its proposals or answers' };
  return { ok: true, done: c.problems.length };
}

/** statusOf — how the night ended, in plain words. stoppedBy: 'done' | 'budget' | 'ollama' | 'killed'. */
export function statusOf(q) {
  const x = isObj(q) ? q : {};
  const done = isNum(x.done) ? x.done : 0, n = isNum(x.n) ? x.n : 0;
  const by = typeof x.stoppedBy === 'string' ? x.stoppedBy : 'done';
  if (done >= n && n > 0) return { partial: false, say: `all ${n} problems answered` };
  const why = by === 'budget' ? 'the time before the morning brief ran out' : by === 'ollama' ? 'Ollama stopped answering' : by === 'killed' ? 'the night was cut off (killed or restarted)' : 'it stopped early';
  return { partial: true, say: `PARTIAL: ${done} of ${n} problems answered (${why})${done < MIN_TO_JUDGE ? `; under ${MIN_TO_JUDGE}, so recorded and not judged` : ''}` };
}

export default { MIN_TO_JUDGE, shouldAsk, resumeFrom, statusOf };

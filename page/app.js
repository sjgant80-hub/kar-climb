// app.js — the page. The kernels above it are this build's gated code, inlined byte for byte; the house kit draws.
// Every number it writes comes from data/state.json (round 1) and data/state2.json (round 2), which proof/check.mjs
// and proof2/check.mjs work out from the records with no model. "Judge it again" does not read those files: it
// fetches the raw records and rules on them here, in the tab.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getJSON = async (p) => { try { const r = await fetch(p); return r.ok ? await r.json() : null; } catch { return null; } };
const SEALING = '<span class="tag gd">sealing now</span>', RUNNING = '<span class="tag gd">running now</span>';
const S = { state: null, state2: null, state3: null, crystal: null };
const and = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs.join(''));
const short = (s, n = 90) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };
const code = (s) => `<code>${esc(short(s))}</code>`;
const NAMES = { add: 'adding', multiply: 'multiplying', mod: 'remainders', digit_sum: 'digit sums', power_last_digit: 'the last digit of a power', is_prime: 'primes', larger: 'the larger of two numbers', letter_count: 'counting a letter', weekday: 'the day of the week', days_between: 'days between two dates' };
const kindsOf = (xs) => and((xs || []).map((k) => NAMES[k] || k));
const passed = (id) => ((S.state ? S.state.verdicts : []).find((v) => v.id === id) || {}).pass === true;

// the counts of the runs that count, added together; null until all of them are on file and ruled on
function pooled() {
  const st = S.state;
  if (!st || !st.seal || st.runs.length < st.need.runs || st.runs.some((r) => !r) || st.verdicts.every((v) => v.pass === null)) return null;
  const R = st.runs, add = (f) => R.reduce((t, r) => t + f(r), 0);
  return { runs: R.length, n: add((r) => r.questions.exam), freshN: add((r) => r.fresh.length * st.sizes.perExam), p2: add((r) => r.questions.phase2), p1: add((r) => r.questions.phase1),
    estate: add((r) => r.exam.estate.all), twin: add((r) => r.exam.frozenTwin.all), none: add((r) => r.exam.noMemory.all), pair: add((r) => r.exam.lonePair.all), big: add((r) => r.exam.bigRaw.all),
    estateFresh: add((r) => r.exam.estate.fresh), twinFresh: add((r) => r.exam.frozenTwin.fresh),
    wrote: add((r) => r.phase2.fromNothing.all), wroteNothing: add((r) => r.phase2.writingNothing.all),
    first: add((r) => r.phase1.bigFirst), second: add((r) => r.phase1.bigSecond),
    linesA: add((r) => r.lines.A), linesD: add((r) => r.lines.D), wrongA: add((r) => r.wrongLines.A), wrongD: add((r) => r.wrongLines.D),
    smallest: R[0].smallest, bigName: R[0].big };
}

// the four lines that say where the trial stands, each count read from the records by the kernels
function lines() {
  const st = S.state, m = pooled();
  if (!st || !st.seal) return ['A sealed trial that could fail. The ten tests are written down. No run that counts has been made yet.',
    'Nothing yet. The rules, the judge and the ten tests are built and tested. The runs that count have not been made. A test that fails will stay here, in red.',
    'When the sealed runs are on file, this line says what their numbers mean.', 'Until then, there is nothing to read here.'];
  if (!m) { const on = st.runs.filter(Boolean).length; return [`The trial is sealed. ${on} of its ${st.need.runs} runs ${on === 1 ? 'is' : 'are'} on file. Nothing is ruled on until all of them are.`,
    `Nothing yet. The trial is sealed and ${on} of ${st.need.runs} runs ${on === 1 ? 'is' : 'are'} on file. A test that fails will stay here, in red.`,
    'When all the sealed runs are on file, this line says what their numbers mean.', 'Until then, there is nothing to read here.']; }
  const pass = st.verdicts.filter((v) => v.pass === true).length, fail = st.verdicts.filter((v) => v.pass === false).map((v) => v.id);
  const failed = fail.length ? ` Failed, and kept here in red: ${and(fail)}.` : '';
  return [`Round 1: ${m.runs} sealed runs. Nobody picked the questions. ${pass} of the ten tests passed${fail.length ? `, and ${fail.length} failed` : ''}. Every reply is on file, so you can judge it again below.`,
    `${pass} of the ten tests passed. With no memory the smallest model was right on ${m.none} of ${m.n} exam questions. With the estate's own memory, ${m.estate}.${failed}`,
    `What the numbers mean. Two small models, left alone with no answers, wrote ${m.linesD} lines of memory. With those lines the smallest one was right on ${m.pair} of ${m.n}, against ${m.none} with none. ${passed('K1') ? 'So it taught itself from nothing.' : 'That did not pass the test.'}`,
    `After the big model left, the estate kept writing. On new kinds it was right on ${m.estateFresh} of ${m.freshN}; its frozen twin, which stopped learning then, on ${m.twinFresh}. ${passed('K4') ? (formFails(st).includes('K4') ? "By the sealed marks it kept improving alone; with the reply's form forgiven, it did not." : 'So it kept improving alone.') : 'That did not pass the test.'}`];
}

function receipts() {
  const m = pooled();
  if (!m) return [];
  return [
    { was: m.none, now: m.estate, label: `right on the exam, of ${m.n}: the smallest model with no memory, then with the estate's own memory` },
    { was: m.none, now: m.pair, label: 'the same exam: no memory, then the memory two small models wrote alone' },
    { was: m.twinFresh, now: m.estateFresh, label: `new kinds, of ${m.freshN}: the frozen twin, then the estate that kept learning` },
    { was: m.first, now: m.second, label: 'calls to the big model in phase 1: first half, then second half' },
  ];
}

const examLine = (r) => `Exam, of ${r.questions.exam}: no memory ${r.exam.noMemory.all}, lone pair ${r.exam.lonePair.all}, frozen twin ${r.exam.frozenTwin.all}, the estate ${r.exam.estate.all}, the big model from its own weights ${r.exam.bigRaw.all}.`;
function runRows(runs, dir, notes) {
  return runs.filter(Boolean).map((r, i) => `<div class="srow ${r.mismatches ? 'red' : ''}"><div class="d">${String(i + 1).padStart(2, '0')}</div><div class="nm"><b>Run ${r.seed}</b><span>Old kinds: ${esc(kindsOf(r.old))}. New kinds: ${esc(kindsOf(r.fresh))}. ${examLine(r)} Phase 2, agreed and right, of ${r.questions.phase2}: writing nothing ${r.phase2.writingNothing.all}, from nothing ${r.phase2.fromNothing.all}, with a head start ${r.phase2.headStart.all}. Memory lines: the estate ${r.lines.A} (${r.wrongLines.A} wrong), the lone pair ${r.lines.D} (${r.wrongLines.D} wrong). The big model was called ${r.phase1.bigFirst} times, then ${r.phase1.bigSecond}. Mismatches: ${r.mismatches}.${r.meta && Number.isInteger(r.meta.replies) ? ` ${r.meta.replies} replies.` : ''}${notes && notes[r.seed] ? ` <b>A note on this run.</b> ${esc(notes[r.seed])}` : ''}</span><a class="src" href="${dir}/${r.seed}.json">every reply of this run ↗</a></div></div>`).join('');
}

// the seal of a round, in words and links: st is that round's state, dir its folder (proof, or proof2)
function sealWords(st, dir) {
  const sl = st && st.seal, when = (iso) => `${String(iso).slice(0, 10)} at ${String(iso).slice(11, 16)} UTC`, broken = sl && !sl.holds ? ' THE SEAL DOES NOT HOLD: ' + sl.wrong.join('; ') + '.' : '';
  const line = !sl ? 'Not sealed yet. The questions of the runs that count do not exist until after the seal.'
    : !sl.random ? `Sealed on ${when(sl.sealed)} (seal ${sl.sha256.slice(0, 12)}). The questions are set by the seal and by a public random number that is not out yet: it is due on ${when(sl.beacon.due)}. Until then nobody knows them.${broken}`
      : `Sealed on ${when(sl.sealed)} (seal ${sl.sha256.slice(0, 12)}). The questions were set by the seal and by a public random number that came out after it, on ${when(sl.beacon.due)}. So nobody could pick them.${broken}`;
  const link = !sl ? 'The seal is not made yet.'
    : `The seal itself: <a href="${dir}/SEAL.json">every sealed file and its hash ↗</a>. The random number is drand's round ${esc(sl.beacon.round)}; drand is a public service run by a group of independent organisations. `
      + (sl.pushed ? (Date.parse(sl.pushed.created) < Date.parse(sl.beacon.due)
        ? `By GitHub's own clock the seal reached GitHub on ${esc(when(sl.pushed.created))}, ${Math.floor((Date.parse(sl.beacon.due) - Date.parse(sl.pushed.created)) / 60000)} minutes before that number ${sl.random ? 'came out' : 'is due'}: <a href="${esc(sl.pushed.url)}">the gate run GitHub started for the seal ↗</a>. `
        : `<span class="fail">By GitHub's own clock the seal did NOT reach GitHub before that number ${sl.random ? 'came out' : 'was due'}</span> (<a href="${esc(sl.pushed.url)}">the gate run ↗</a>). `) : '')
      + (sl.random ? `Our copy: <a href="${dir}/BEACON.json">the number as we read it ↗</a>. Theirs: <a href="${esc(sl.beacon.url)}">the same round, from drand ↗</a>. The runs that count are seeds ${esc(and(sl.seeds.map(String)))}.` : `It will be at <a href="${esc(sl.beacon.url)}">this address ↗</a> once it is out.`);
  return { line, link };
}
// a run asked again from nothing, never counted: how many replies came back word for word, and where it was asked
const againWords = (st) => { const ag = st ? st.again.filter((a) => a.summary && a.sameReplies) : []; return ag.length ? ag.map((a) => `Run ${a.seed} was asked again from nothing.${st.againNotes && st.againNotes[a.seed] ? ` ${st.againNotes[a.seed]}` : ''} ${a.sameReplies.same} of its ${a.sameReplies.of} replies came back word for word. The second time: ${examLine(a.summary)}`).join(' ') : 'Not done yet. When it is, this line says how many replies came back the same.'; };
const practiceWords = (st) => { const pr = st ? st.practice.runs.filter(Boolean) : []; return pr.length ? `${pr.length} practice ${pr.length === 1 ? 'run is' : 'runs are'} on file (${pr.length === 1 ? 'seed' : 'seeds'} ${and(pr.map((r) => String(r.seed)))}). ${pr.map((r) => `Run ${r.seed}. ${examLine(r)}`).join(' ')} Never counted.` : 'No practice run is on file.'; };
const claimRows = (V, pending, compact = false) => V.map((v) => `<div class="srow ${v.pass === false ? 'red' : v.pass === null ? 'gold' : ''}"><div class="d">${v.id}</div><div class="nm"><b>${esc(v.name)}</b>${compact && v.pass === true ? '' : `<span>${esc(v.result)}</span>`}${v.pass === true ? '<span class="tag cy">pass</span>' : v.pass === false ? '<span class="tag rd">fail · kept</span>' : pending}</div></div>`).join('');

// The two halves, as round 1's page of claims names them (proof/CLAIMS.md, "Which claims carry the name")
const SELF = ['K1', 'K5'], RECURSIVE = ['K2', 'K3', 'K4'];
function halves(V) {
  if (!V.length || V.some((v) => v.pass === null)) return '';
  const part = (ids, what) => { const f = V.filter((v) => ids.includes(v.id) && v.pass === false).map((v) => v.id); return f.length ? `${what} (${and(ids)}) did not: ${and(f)} failed` : `${what} (${and(ids)}) passed`; };
  return `By the page of claims' own words: ${part(SELF, 'self-improvement')}; ${part(RECURSIVE, 'the recursive part')}.`;
}
// The form of a reply (the reader's check, proof2/format.mjs): [the line shown, the detail]. Nothing when no reply
// lost its mark on form alone.
const formFails = (st) => { const f = st && st.form; return f ? Object.keys(f.tests).filter((id) => f.tests[id].pass === false && (st.verdicts.find((v) => v.id === id) || {}).pass === true) : []; };
function formWords(st) {
  const f = st && st.form;
  if (!f || !f.bare.C) return ['', ''];
  const t = f.tests, k = formFails(st), said = (id, what) => `${id} (${what}) ${t[id].b} against ${t[id].a}, ${t[id].wins} to ${t[id].losses}: ${t[id].pass ? 'it still passes' : 'it would fail'}`;
  return [`Much of the gain is the reply's form. With no memory, the smallest model often left out the “TOOL:” it was told to use (${f.bare.C} times): marked wrong. Forgive only that: ${f.forgiven.C} of ${t.K1.n}, against the estate's ${f.forgiven.A}${k.length ? `; ${and(k)} then ${k.length === 1 ? 'fails' : 'fail'}` : ''}.`,
    `A reader's check, not a verdict: every exam reply marked again with one thing forgiven, a call written without “TOOL:” in front of it (proof2/format.mjs). With the form forgiven: ${said('K1', 'the lone pair against no memory')}; ${said('K4', 'the estate against its frozen twin, on new kinds')}; ${said('K5', 'the estate against no memory')}; ${said('K8', 'the estate against the big model')}.`];
}
// round 2's minutes of model time, run by run (where each was made is in its note)
function minutes2() {
  const R = S.state2 ? S.state2.runs.filter((r) => r && r.meta && Number.isFinite(r.meta.modelSeconds)) : [];
  return R.length ? ` Round 2's runs took ${and(R.map((r) => `${Math.round(r.meta.modelSeconds / 60)} minutes (run ${r.seed})`))} of model time; each run's note says where it was made.` : '';
}
// the luck odds of a narrow pass, from the judge's own counts (without.mjs tally, in data/state2.json)
const odds = (st, ids) => ids.filter((id) => st.counts && st.counts[id] && st.counts[id].p > 0)
  .map((id) => `${id} passed at ${st.counts[id].wins} wins to ${st.counts[id].losses}, which luck gives about 1 time in ${Math.round(1 / st.counts[id].p)} (the bar is 1 in 32).`).join(' ');

// the line at the very top: the latest round, once all its runs are ruled on (round 2), else round 1's
function top2() {
  const st = S.state2;
  if (!st || !st.seal || st.verdicts.some((v) => v.pass === null)) return '';
  const pass = st.verdicts.filter((v) => v.pass === true).length, fail = st.verdicts.filter((v) => v.pass === false).map((v) => v.id);
  const was = (S.state ? S.state.verdicts : []).filter((v) => v.pass === false && st.verdicts.some((w) => w.id === v.id && w.pass === true)).map((v) => v.id);
  return `Round 2: ${st.runs.filter(Boolean).length} sealed runs. Nobody picked the questions. ${pass} of its ${st.verdicts.length} tests passed${fail.length ? `, and ${fail.length} failed` : ''}${was.length ? `, ${and(was)} among them, which failed in round 1` : ''}.`;
}

// the passes that would not meet their bar with some one run taken out (the reader's check), in the order of the tests
const leanIds = (st) => { const hit = new Set(Object.values((st && st.leans) || {}).flat()); return st ? st.verdicts.map((v) => v.id).filter((id) => hit.has(id)) : []; };

// Round 2: one change aimed at round 1's two reds (K3 and K9), the same ten tests, and K11. Read from data/state2.json.
function lines2() {
  const st = S.state2;
  if (!st) return ['Round 2 is not on file in this copy.', '', 'Round 2 is not on file in this copy.'];
  if (!st.seal) return ['Round 2 is not sealed in this copy.', '', 'Round 2 is not sealed in this copy.'];
  const V = st.verdicts, on = st.runs.filter(Boolean).length, of = (id) => V.find((v) => v.id === id) || { pass: null, result: '' };
  if (V.every((v) => v.pass === null)) {
    const now = `Round 2 is sealed and running. ${on} of its ${st.need.runs} runs ${on === 1 ? 'is' : 'are'} on file. Nothing is ruled on until all of them are.`;
    return [esc(now), 'When all three runs are on file, this line says whether the two reds turned.', `Round 2 is running: ${on} of ${st.need.runs} runs on file.`];
  }
  const pass = V.filter((v) => v.pass === true).length, fail = V.filter((v) => v.pass === false).map((v) => v.id);
  const said = (id, yes, no) => (of(id).pass === true ? yes : of(id).pass === false ? no : 'was not ruled on');
  return [`${on} sealed runs. Nobody picked the questions. ${pass} of the eleven tests passed${fail.length ? `, and ${fail.length} failed` : ''}.${fail.length ? ` <span class="fail">Failed, and kept here in red: ${esc(and(fail))}.</span>` : ''}`,
    `K3, red in round 1, ${said('K3', 'passed', 'failed again')}: ${of('K3').result}. K11, the test the change is aimed at, ${said('K11', 'passed', 'failed')}: ${of('K11').result}. K9, which needs K3, ${said('K9', 'passed', 'failed again')}.`,
    `Round 2: ${pass} of 11 passed${leanIds(st).length ? `, ${and(leanIds(st))} narrowly` : ''}${formFails(st).length ? `; with the reply's form forgiven, ${and(formFails(st))} ${formFails(st).length === 1 ? 'fails' : 'fail'}` : ''}.`];
}

// What leans on one run, from the reader's check in data/state2.json (proof2/without.mjs), never a verdict: the tests
// that pass with all three runs but would not meet their bar with one run taken out. [the line shown, the detail]
function narrow2() {
  const st = S.state2, L = (st && st.leans) || {}, seeds = st && st.seal ? st.seal.seeds.filter((s) => Array.isArray(L[s])) : [];
  if (!seeds.length) return ['', ''];
  const hit = new Set(seeds.flatMap((s) => L[s])), U = st.verdicts.map((v) => v.id).filter((id) => hit.has(id));
  const every = seeds.every((s) => L[s].length > 0), fall = (xs) => `${and(xs)} ${xs.length === 1 ? 'falls' : 'fall'}`;
  const shown = !U.length ? 'No pass leans on one run: take out any one, and every pass still meets its bar.'
    : every ? `Narrow: without any one run, ${U.length === 1 ? U[0] : `at least one of ${and(U)}`} falls below its bar.`
      : `Narrow: ${fall(U)} below ${U.length === 1 ? 'its bar' : 'their bars'} when one run is taken out.`;
  const per = seeds.map((s) => `Without run ${s}${st.notes && st.notes[s] ? ' (see its note)' : ''}: ${L[s].length ? fall(L[s]) : 'nothing falls'}.`).join(' ');
  return [shown, `A reader's check, not a verdict: only the three runs together count. Each test is counted again with one run taken out, by the judge's own rules and bars. ${per}${odds(st, U) ? ` ${odds(st, U)}` : ''}`];
}

function render2() {
  const st = S.state2, w = sealWords(st, 'proof2'), [line, read, proved] = lines2(), [narrow, leaned] = narrow2();
  $('r2Line').innerHTML = line; $('r2Read').textContent = read || 'Round 2 is not ruled on in this copy.'; $('provedLine2').textContent = proved;
  $('r2Narrow').textContent = narrow; $('r2Leans').textContent = leaned || 'When all three runs are ruled on, this line says whether any pass leans on one run.';
  $('againLine2').textContent = againWords(st);
  const [form2, form2More] = formWords(st);
  $('r2Form').textContent = form2; $('r2FormMore').textContent = form2More || 'When every run is ruled on, this line says how much of the result is the form of a reply.';
  $('claimStack2').innerHTML = st && st.seal ? claimRows(st.verdicts, RUNNING, true) : 'Round 2 is not sealed in this copy.';
  $('r2Bars').innerHTML = st && st.seal ? JUDGE2.CLAIMS.map((c) => { const v = st.verdicts.find((x) => x.id === c.id); return `<p><b>${c.id} · ${esc(c.name)}.</b> ${esc(c.bar[0].toUpperCase() + c.bar.slice(1))}.${v && v.pass !== null ? ` <i>Result:</i> ${esc(v.result)}.` : ''}</p>`; }).join('') + '<p>Written down in <a href="proof2/CLAIMS.md">round 2\'s page of claims</a> before any round-2 run.</p>' : 'Round 2 is not sealed in this copy.';
  $('runStack2').innerHTML = st && st.runs.filter(Boolean).length ? runRows(st.runs, 'proof2/runs', st.notes) : `No round-2 run that counts is on file yet.${st && st.seal ? ' ' + RUNNING : ''}`;
  $('sealLine2').textContent = st && st.seal ? `Round 2: ${w.line}` : 'Round 2 is not sealed in this copy.';
  $('sealLink2').innerHTML = w.link;
  $('practiceLine2').textContent = practiceWords(st);
}

function traceHTML() {
  const t = S.state && S.state.trace;
  if (!t) return 'When a sealed run is on file, one of its questions is followed here, reply by reply.';
  const [a, b] = t.learnt.fired, n = t.exam.shown.length;
  return `<p><b>Phase 2, the big model gone.</b> The question, of a new kind (${esc(NAMES[t.kind] || t.kind)}): “${esc(t.learnt.q)}”</p>`
    + `<p>${esc(a.chamber)} replied ${code(a.reply)}. ${esc(b.chamber)}, asked alone, replied ${code(b.reply)}. Same tool, same answer: ${esc(t.learnt.toolSaid)}. So one line was written: ${code(t.learnt.line)}</p>`
    + `<p><b>On the exam.</b> ${esc(t.exam.body)} was asked: “${esc(t.exam.q)}” With no memory it replied ${code(t.exam.noMemory)}, which is wrong.</p>`
    + `<p>Shown ${n} ${n === 1 ? 'line' : 'lines'} of the estate's own memory, it replied ${code(t.exam.withMemory)}. The tool said ${esc(t.exam.toolSaid)}, which is right. This is run ${t.seed}.</p>`;
}

// What the trial means for each person who has to decide. Every number is read from the records by the kernels.
function forWhom() {
  const m = pooled(), P = (b, t) => `<p><b>${b}</b> ${esc(t)}</p>`;
  if (!m) return [P('If it passes.', 'Small models you own can get better at a job from their own agreed work, with nobody marking it. The big model is needed less as they go.'),
    P('If it fails.', 'Nothing is built on it. The failed test stays here, in red.'),
    P('For whoever carries the risk.', 'Two models can share a mistake. The trial counts every wrong line the estate wrote down, and shows the count.'),
    P('For the technology lead.', 'Open code and three local models. Every reply is published, and your browser can rule on it again.')].join('');
  const by = {}; for (const r of S.state.runs) for (const [k, x] of Object.entries((r.meta && r.meta.byModel) || {})) { by[k] = by[k] || { asked: 0, seconds: 0 }; by[k].asked += x.asked; by[k].seconds += x.seconds; }
  const per = (k) => (by[k] && by[k].asked > 0 ? (by[k].seconds / by[k].asked).toFixed(1) : null), sa = per(m.smallest), sb = per(m.bigName);
  const disturbed = Object.keys(S.state.notes || {}).length;
  const time = sa && sb ? ` On this laptop a reply took about ${sa} seconds from the smallest model and ${sb} from the big one, loading included.${disturbed ? ` ${disturbed === 1 ? 'One run was' : disturbed + ' runs were'} disturbed while being made, so read the times as rough.` : ''}` : '';
  const improves = passed('K1') && passed('K5');
  return [
    P('For whoever runs the work.', `With no memory, the smallest model was right on ${m.none} of ${m.n} exam questions. With the memory the estate wrote itself, it was right on ${m.estate}. Nobody marked or labelled anything along the way.`),
    P('For the money person.', `There is no fee per seat: the code is MIT and the models are open. The cost is computer time, and the big model costs the most. In phase 1 it was called ${m.first} times in the first half and ${m.second} in the second. In phase 2 it was not called at all, and on the exam it answered only as the comparison.${time}${minutes2()}`),
    P('Against the big model alone.', `On the same exam the big model, answering from its own weights with no tools, was right on ${m.big} of ${m.n}. The smallest model with the estate's memory was right on ${m.estate}. ${passed('K8') ? 'So the small one with the estate did better.' : 'That did not pass the test.'}`),
    P('For the technology lead.', 'Three open models on a laptop with 16 GB of memory, or on a free cloud GPU. The rules and the judge are two short files. Every reply of every run is published, and your browser rules on each test again with the same code.'),
    P('For security and data.', 'The code sends no question and no answer anywhere: each run happens on the machine that makes it. There is no account and no tracking. Here, one counted round-2 run and one asked again were made on a free cloud GPU (Kaggle); the questions are made-up sums and dates, so nothing private was sent. Each model keeps its own licence: Apache-2.0 for the two Qwen models, and the Llama 3.2 Community License.'),
    P('For whoever carries the risk.', `The estate writes down what two models agree on, and two models can share a mistake. ${m.wrongA} of the ${m.linesA} lines in its memory were wrong. Use it where a tool or a check can catch a wrong line.`),
    P('What it costs you.', 'While it learns, each question is asked of two models, not one. After that, one small model answers alone with its notes. And it only works on jobs where code can run the answer.'),
    P('The case for the board.', improves ? 'If you have a job that code can check, small models you own can teach themselves that job from their own agreed work. No answers are needed, and the big model is needed less as they go.' : 'On this trial the tests that say it improves itself did not all pass. Do not build on the ones in red.'),
    P('How to roll it out.', 'Pick one job where code can check the result. Give two different small models the tools. Let them write down only what both agree on. Then test on fresh questions, as this page does, before you rely on it.'),
  ].join('');
}

function render() {
  const st = S.state, V = st ? st.verdicts : [];
  [$('subLine').textContent, $('provedLine').textContent, $('readLine').textContent, $('readMore').textContent] = lines();
  if (top2()) $('subLine').textContent = top2();
  const rc = receipts();
  $('receipts').innerHTML = rc.length ? rc.map((r) => `<div class="stat reveal"><div class="n"><span class="was">${esc(r.was)}</span><span class="arrow">→</span><span class="now">${esc(r.now)}</span></div><div class="lab">${esc(r.label)}</div><a class="src" href="data/state.json">receipt: the counts, worked out from the replies ↗</a></div>`).join('') : `<div class="stat reveal"><div class="n"><span class="wait">—</span></div><div class="lab">The sealed runs. No run that counts has been made yet. ${SEALING}</div></div>`;
  const w = sealWords(st, 'proof');
  $('sealLine').textContent = w.line;
  $('sealLink').innerHTML = w.link;
  $('runStack').innerHTML = st && st.runs.filter(Boolean).length ? runRows(st.runs, 'proof/runs', st.notes) : `No run that counts is on file yet. ${SEALING}`;
  $('trace').innerHTML = traceHTML();
  const [form1, form1More] = formWords(st);
  $('formLine').textContent = form1; $('formMore').textContent = form1More || 'When every run is ruled on, this line says how much of the result is the form of a reply.';
  $('halvesLine').textContent = st ? halves(V) : '';
  $('practiceLine').textContent = practiceWords(st);
  $('againLine').textContent = againWords(st);
  $('forWhom').innerHTML = forWhom();
  $('claimStack').innerHTML = claimRows(V, SEALING, true);
  $('bars').innerHTML = JUDGE.CLAIMS.map((c) => { const v = V.find((x) => x.id === c.id); return `<p><b>${c.id} · ${esc(c.name)}.</b> ${esc(c.bar[0].toUpperCase() + c.bar.slice(1))}.${v && v.pass !== null ? ` <i>Result:</i> ${esc(v.result)}.` : ''}</p>`; }).join('') + '<p>Written down in <a href="proof/CLAIMS.md">the page of claims</a> before any run that counts.</p>';
  const n = (p) => V.filter((v) => v.pass === p).length;
  const F = top2() ? S.state2.verdicts : V, fn = (p) => F.filter((v) => v.pass === p).length;
  $('facet').innerHTML = top2() ? `Round 2: ${fn(true)} tests passed · ${fn(false)} failed and kept · point at a lit face` : pooled() ? `${n(true)} tests passed · ${n(false)} failed and kept · ${n(null)} not ruled on · point at a lit face` : 'Sealing now · the gold faces are its ten tests';
  const seed = st && st.seal && st.seal.seeds.length ? st.seal.seeds[0] : '<seed>', b = st ? st.bodies : null;
  $('runAgain').textContent = ['git clone https://github.com/sjgant80-hub/kar-climb', 'cd kar-climb', 'node proof/check.mjs', 'node proof2/check.mjs', ...(b ? [...b.small, b.big].map((x) => `ollama pull ${x}`) : []), `node proof/run.mjs --again ${seed}`, ...(S.state2 && S.state2.seal && S.state2.seal.seeds.length ? [`node proof2/run.mjs --again ${S.state2.seal.seeds[0]}`] : [])].join('\n');
  if (S.crystal) S.crystal.setFaces(Array.from({ length: 32 }, (_, i) => (F[i] ? (F[i].pass === true ? 1 : F[i].pass === false ? 3 : 2) : 0)));
  render2();
  render3();
}

// Round 3: copies against different makers, and a thin anchor. Read from data/state3.json (proof3/check.mjs).
function render3() {
  const st = S.state3, V = st ? st.verdicts : [], on = st ? st.runs.filter(Boolean).length : 0, prac = st ? st.practice.runs.filter(Boolean).length : 0;
  const pass = V.filter((v) => v.pass === true).length, fail = V.filter((v) => v.pass === false).map((v) => v.id);
  $('r3Line').innerHTML = !st ? 'Round 3 is not on file in this copy.'
    : !st.seal ? esc(`Five tests, written down and pushed before any run, each with what we expect. Not sealed yet.${prac ? ` ${prac} practice ${prac === 1 ? 'run is' : 'runs are'} on file, never counted.` : ''}`)
      : V.some((v) => v.pass === null) ? esc(`Round 3 is sealed. ${on} of its ${st.need.runs} runs ${on === 1 ? 'is' : 'are'} on file. Nothing is ruled on until all of them are.`)
        : `${on} sealed runs. ${pass} of its ${V.length} tests passed${fail.length ? `, and ${fail.length} failed. <span class="fail">Failed, and kept in red: ${esc(and(fail))}.</span>` : '.'}`;
  const R = st ? st.runs.filter(Boolean) : [], done = st && st.seal && V.length && V.every((v) => v.pass !== null), sum = (f) => R.reduce((x, r) => x + f(r), 0);
  // what R1 and R2 found, in one breath: the copies' wrong lines, and what they did to the exam
  $('r3Read').textContent = done ? `Copies wrote ${sum((r) => r.wrong.K)} wrong lines in ${sum((r) => r.lines.K)} (the diverse pair ${sum((r) => r.wrong.D)} in ${sum((r) => r.lines.D)}), yet their memory scored ${sum((r) => r.exam.K)} of ${sum((r) => r.questions.exam)} on the exam, the diverse pair's ${sum((r) => r.exam.D)}${sum((r) => r.exam.K) >= sum((r) => r.exam.D) ? ': no collapse' : ''}.` : '';
  // where R3's difference comes from, run by run: the anchor's stops, and the two exams
  const moved = R.filter((r) => r.exam.KA !== r.exam.K);
  $('r3Lean').textContent = done && moved.length ? `R3's whole gain is ${moved.length === 1 ? 'one run' : `${moved.length} runs`}, ${and(moved.map((r) => `${r.seed}: the anchor stopped ${r.vetoes.KA} line${r.vetoes.KA === 1 ? '' : 's'}, the copies then wrote ${r.wrong.K - r.wrong.KA} fewer wrong, and the exam went ${r.exam.K} to ${r.exam.KA}`))}. Elsewhere it stopped ${sum((r) => (moved.includes(r) ? 0 : r.vetoes.KA))} and the exams matched.` : '';
  $('r3Runs').textContent = R.length ? R.map((r) => `Run ${r.seed}: lines (wrong) diverse ${r.lines.D} (${r.wrong.D}), copies ${r.lines.K} (${r.wrong.K}), copies with the anchor ${r.lines.KA} (${r.wrong.KA}, ${r.vetoes.KA} stopped), diverse with the anchor ${r.lines.DA} (${r.wrong.DA}, ${r.vetoes.DA} stopped). Exam of ${r.questions.exam}: no memory ${r.exam.C}, diverse ${r.exam.D}, copies ${r.exam.K}, copies with the anchor ${r.exam.KA}, diverse with the anchor ${r.exam.DA}. Mismatches: ${r.mismatches}.`).join(' ') + ' Every reply is in proof3/runs/.' : 'No round-3 run that counts is on file yet.';
  const F = st && st.form;
  $('r3Form').textContent = F ? `A reader's check, not a verdict: the exam marked again with the form of a reply forgiven (proof2/format.mjs). No memory ${F.forgiven.C}, diverse ${F.forgiven.D}, copies ${F.forgiven.K}, copies with the anchor ${F.forgiven.KA}. R2 then ${F.R2.pass ? 'passes' : 'still fails'} (${F.R2.wins} wins to ${F.R2.losses}); R3 ${F.R3.pass ? 'still passes' : 'fails'} (${F.R3.wins} to ${F.R3.losses}).` : 'When all three runs are ruled on, this line says what changes with the form of a reply forgiven.';
  $('r3Bars').innerHTML = st ? st.claims.map((c) => { const v = V.find((x) => x.id === c.id); return `<p><b>${c.id} · ${esc(c.name)}.</b> ${esc(c.bar[0].toUpperCase() + c.bar.slice(1))}.${v && v.pass !== null ? ` <i>Result:</i> ${v.pass ? 'pass' : 'FAIL'}, ${esc(v.result)}.` : ''}</p>`; }).join('') : 'Round 3 is not on file in this copy.';
}

// Judge it again: fetch a round's seal and raw records, and rule on them here with that round's judge, inlined above.
async function rejudgeIn(dir, judge, st, out) {
  const sealed = await getJSON(`${dir}/SEAL.json`);
  if (!sealed) { out.innerHTML = 'There is no seal on file yet, so there is no run to judge. Every test is still to be run.'; return; }
  out.innerHTML = 'Fetching the records…';
  const kept = await getJSON(`${dir}/BEACON.json`), seal = { sha256: sealed.sha256, random: kept ? kept.randomness : null, bodies: sealed.bodies };
  const records = (await Promise.all(JUDGE.seeds(seal.sha256, seal.random).map((s) => getJSON(`${dir}/runs/${s}.json`)))).filter(Boolean);
  const again = judge.verdicts(records, seal), replies = records.reduce((t, r) => t + ['phase1', 'phase2A', 'phase2D', 'phase2E'].reduce((k, p) => k + (r[p] || []).reduce((j, row) => j + (row.fired || []).length, 0), 0)
    + Object.values(r.exams || {}).reduce((k, by) => k + Object.values(by).reduce((j, rows) => j + rows.length, 0), 0) + Object.values(r.raw || {}).reduce((k, rows) => k + rows.length, 0), 0);
  const page = st ? st.verdicts : [], same = again.every((v, i) => page[i] && page[i].id === v.id && page[i].pass === v.pass && page[i].result === v.result);
  out.innerHTML = `<span class="pass">Judged again here.</span> ${records.length} ${records.length === 1 ? 'run' : 'runs'}, ${replies} replies put through the tools and the gate. ${again.map((v) => `${v.id} ${v.pass === true ? 'pass' : v.pass === false ? 'FAIL' : 'not ruled on'}`).join(', ')}. `
    + (same ? 'That is what this page says.' : '<span class="fail">That is NOT what this page says.</span>') + (again[0].pass === null ? ` (${esc(again[0].result)}.)` : '');
}
const rejudge = () => rejudgeIn('proof', JUDGE, S.state, $('rejudgeOut'));
const rejudge2 = () => rejudgeIn('proof2', JUDGE2, S.state2, $('rejudgeOut2'));

// The gate, tried here: the trial's own gate rules on two replies to one question.
const Q = 'What is 17 times 23? Give the number only.';
const CASES = { both: ['TOOL: multiply(17, 23)', 'TOOL: multiply(23, 17)'], said: ['391', 'TOOL: multiply(17, 23)'], tool: ['TOOL: add(17, 23)', 'TOOL: multiply(17, 23)'], wrong: ['TOOL: add(17, 23)', 'TOOL: add(17, 23)'] };
function tryGate() {
  const a = $('sayA').value, b = $('sayB').value, g = TRIAL.gate([{ chamber: 'one', reply: a }, { chamber: 'two', reply: b }]);
  const truth = KERNEL.resolve('TOOL: multiply(17, 23)').answer, ra = KERNEL.resolve(a), rb = KERNEL.resolve(b), ran = (r) => r.via === 'tool' && r.ok === true;
  if (!g) { $('gateOut').innerHTML = `<span class="fail">Not agreed.</span> Nothing is written. ${!ran(ra) || !ran(rb) ? 'A reply counts only when it is a tool call that really ran.' : ra.tool !== rb.tool ? 'They reached for different tools.' : 'They reached for the same tool and got different answers.'}`; return; }
  const line = CHAMBERS.remember(Q, g.res), right = KERNEL.mark(g.res, truth).right;
  $('gateOut').innerHTML = right ? `<span class="pass">Agreed, and written down:</span> ${code(line.call)}. Both reached for ${esc(g.res.tool)} and the tool said ${esc(g.res.answer)}.`
    : `<span class="fail">Agreed, written down, and wrong:</span> ${code(line.call)}. Both made the same mistake, so the gate let it through. The tool said ${esc(g.res.answer)}; the answer is ${esc(truth)}. The trial counts these lines: test K6.`;
}
const pick = (kind) => () => { [$('sayA').value, $('sayB').value] = CASES[kind]; tryGate(); };

// The nightly loop's ledger grows every night, so it is read here, live, and is no part of the built page.
async function nights() {
  let rows = [];
  try { const r = await fetch('ledger.jsonl'); if (r.ok) rows = (await r.text()).split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)); } catch { rows = []; }
  if (!rows.length) return;
  const kept = rows.filter((n) => n.kept).length;
  $('nightLine').innerHTML = `<a href="ledger.jsonl">Its ledger</a> has ${rows.length} ${rows.length === 1 ? 'night' : 'nights'} on file, and ${kept} ${kept === 1 ? 'change has' : 'changes have'} been kept.${rows.length < 14 ? ' That is too few nights to say anything.' : ''}`;
}
const ready = (async () => {
  [S.state, S.state2, S.state3] = await Promise.all([getJSON('data/state.json'), getJSON('data/state2.json'), getJSON('data/state3.json')]);
  render();
  if (typeof window.__baking === 'undefined') nights();
  $('rejudge').addEventListener('click', rejudge);
  $('rejudge2').addEventListener('click', rejudge2);
  $('tryGate').addEventListener('click', tryGate);
  $('gBoth').addEventListener('click', pick('both'));
  $('gSaid').addEventListener('click', pick('said'));
  $('gTool').addEventListener('click', pick('tool'));
  $('gWrong').addEventListener('click', pick('wrong'));
  S.crystal = CRYSTAL.mount($('crystal'), { energy: 0.9 });
  if (S.crystal) { render(); S.crystal.onHover((i) => { const v = (top2() ? S.state2 : S.state || {}).verdicts && (top2() ? S.state2 : S.state).verdicts[i]; if (v) $('facet').innerHTML = `<b>${v.id} ${esc(v.name)}</b> · ${v.pass === true ? 'pass' : v.pass === false ? 'FAIL, kept' : 'sealing now'} · ${esc(v.result)}`; }); HOUSE.bindScroll(S.crystal, 0.9); }
  HOUSE.reveal(document); HOUSE.light(document);
})();
window.__build = { ready, S, render, rejudge, rejudge2, tryGate, pick };

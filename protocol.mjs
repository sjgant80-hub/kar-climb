// protocol.mjs — what Kar is shown when he proposes a change to his own protocol, and what a proposal must be.
//
// Kar sees the champion protocol and the problems it got WRONG last night (with the right answers). He proposes
// one new protocol. He never sees tonight's problems: they are made after the proposal is fixed, from tonight's
// seed. So a proposal cannot carry tonight's answers, however it is worded.
//
// Pure.

export const MIN_LEN = 40, MAX_LEN = 1200;

/** proposerPrompt(champion, misses) → the text Kar is asked. misses: [{ text, answer, said }] from last night. */
export function proposerPrompt(champion, misses) {
  const ms = (Array.isArray(misses) ? misses : []).slice(0, 6);
  const shown = ms.length
    ? ms.map((m, i) => `${i + 1}. ${m.text}\n   Right answer: ${m.answer}. The protocol's answer: ${m.said == null ? 'none' : m.said}.`).join('\n')
    : '(none recorded yet)';
  return [
    'You are improving the instructions a small model follows when it solves short arithmetic word problems.',
    'Every problem has one whole-number answer, and a computer checks it exactly.',
    '', 'CURRENT INSTRUCTIONS:', String(champion || ''), '',
    'PROBLEMS THESE INSTRUCTIONS GOT WRONG LAST NIGHT:', shown, '',
    `Write ONE improved set of instructions, ${MIN_LEN} to ${MAX_LEN} characters. Keep the rule that the reply must end with a line "ANSWER: <number>".`,
    'Reply with the new instructions only, nothing before or after them.',
  ].join('\n');
}

/** clean(proposal, champion) → { ok, protocol } or { ok: false, why }. */
export function clean(proposal, champion) {
  if (typeof proposal !== 'string') return { ok: false, why: 'the proposal is not text' };
  const p = proposal.replace(/^```[a-z]*\s*|\s*```$/g, '').replace(/^\s*(new |improved )?instructions:\s*/i, '').trim();
  if (p.length < MIN_LEN) return { ok: false, why: `the proposal is ${p.length} characters; at least ${MIN_LEN}` };
  if (p.length > MAX_LEN) return { ok: false, why: `the proposal is ${p.length} characters; at most ${MAX_LEN}` };
  if (!/ANSWER:/.test(p)) return { ok: false, why: 'the proposal dropped the "ANSWER:" line, so its answers could not be read' };
  if (p.replace(/\s+/g, ' ') === String(champion || '').trim().replace(/\s+/g, ' ')) return { ok: false, why: 'the proposal is the champion unchanged' };
  return { ok: true, protocol: p };
}

export const FIRST_CHAMPION = 'Solve the problem. End your reply with a line "ANSWER: <number>".';

export default { MIN_LEN, MAX_LEN, proposerPrompt, clean, FIRST_CHAMPION };

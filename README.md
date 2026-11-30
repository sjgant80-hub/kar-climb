# Kar's climb

Kar's nightly self-improvement loop, run on the owner's laptop by the `rsi-eval` night organ (05:00).

Each night:
1. Kar (qwen2.5:7b, local) reads his current **champion** protocol and the problems it got wrong the night before, and proposes **one** change.
2. Tonight's problems are made from tonight's date, **after** the proposal is fixed, so it cannot carry their answers.
3. Champion and challenger answer the same 30 problems. Code marks every answer exactly: there is no model judge.
4. The challenger replaces the champion only if it wins more of the problems where they differ **and** a sign test says luck would do that at most 1 time in 32. Otherwise it is dropped, and the night says why.
5. A **ladder** keeps the nights hard enough to show a difference: 90% or more and the next night is one level harder; 50% or less and it is one level easier. (At the plain level the first champion got 29 of 30, which left no room.)

Every night's whole record is in `nights/`, one line per night in `ledger.jsonl`, and the champion and its history in `champion.json`.

Why it replaced the old eval: the October eval (`rsi_nightly.py`) ran once per model and then skipped every night from 14 Oct, exiting 0 while measuring nothing, and its judge (qwen2.5:14b) was measured reversing the sign of results.

`loop.test.mjs`: 97 checks. witness v0.2 on all three kernels: 56/56, nothing excused.

MIT · Simon Gant

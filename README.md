# Kar's climb

**Live: https://sjgant80-hub.github.io/kar-climb/**

Two things live here: a sealed trial of whether Kar's estate improves itself, and the nightly loop that tries to.

## 1 · The RSI Trial (`proof/`)

One question: does the estate improve itself, and does what it gained make it better at gaining more?

- Ten tests, written down first, with their pass marks: [`proof/CLAIMS.md`](proof/CLAIMS.md).
- Small local models answer questions by reaching for a tool. A call is written to the estate's memory only when two
  different models, each asked alone, reach for the same tool and get the same answer. Nobody gives it an answer.
- Three runs count. Their seeds come from the seal's own hash mixed with a public random number that is published
  after the seal is made (a named round of the drand beacon). So nobody can pick the questions, the builder included.
- Every reply a model gave is on file in `proof/runs/`. No answer is. The judge makes the answer key again from the
  seed, puts every reply through the tools and the gate again, and counts.
- The result, pass or fail, is on the live page. It is worked out from the records by code, and a failed test stays
  there in red. This file carries no numbers, so it cannot go stale.

Check it yourself, with no model:

    node proof/check.mjs

Run it again with the models (Ollama, and about 7 GB of free memory; the three models are named in
[`proof/bodies.json`](proof/bodies.json) with the hash of each model file):

    node proof/run.mjs --again <seed>

The weights of the models never change in this trial. What changes is the memory, and only the estate writes it.

### Round 2 (`proof2/`)

Round 1 stays exactly as it is. Round 2 tries its two failed tests (K3 and K9) again with one change to what a model
is shown, written down and sealed before any round-2 run: [`proof2/CLAIMS.md`](proof2/CLAIMS.md). It keeps the ten
tests and adds one, K11. The change is [`proof2/recall.mjs`](proof2/recall.mjs). Where a run was made in a way the
sealed page did not say, [`proof2/run-notes.json`](proof2/run-notes.json) says so, with its evidence. Whether a pass
leans on one run is a reader's check, never a verdict: [`proof2/without.mjs`](proof2/without.mjs) counts each test again
with one run taken out, by the judge's own rules. And [`proof2/format.mjs`](proof2/format.mjs), for both rounds, marks
every exam reply again with one thing forgiven, a tool call written without "TOOL:" in front of it, to show how much of
the gain is the form of a reply.

    node proof2/check.mjs

### Round 3 (`proof3/`)

Copies against different makers, and a thin anchor. Two of its four arms pair the smallest model with itself, which
breaks the gate's two-makers rule on purpose (it is never the estate's rule), and two add an anchor that checks 9 of
60 agreed lines against the answer key (a teacher's check on those questions). Five tests, with what we expect, are
in [`proof3/CLAIMS.md`](proof3/CLAIMS.md), committed before any round-3 run. Every round-3 run, practice included, is
made on Kaggle's free GPU.

    node proof3/check.mjs

What the trial does not show is listed in `proof/CLAIMS.md` and on the page.

`proof/proof.test.mjs`, `proof/files.test.mjs` and `test/page.test.mjs` run on every push. So does witness v0.7 on
the rules, the judge, the seal check and the file the page's numbers come from: no baseline, nothing excused.

## 2 · The nightly loop

Kar's nightly self-improvement loop, run on the owner's laptop by the `rsi-eval` night organ (05:00).

Each night:
1. Kar (qwen2.5:7b, local) reads his current **champion** protocol and the problems it got wrong the night before, and proposes **one** change.
2. Tonight's problems are made from tonight's date, **after** the proposal is fixed, so it cannot carry their answers.
3. Champion and challenger answer the same 30 problems. Code marks every answer exactly: there is no model judge.
4. The challenger replaces the champion only if it wins more of the problems where they differ **and** a sign test says luck would do that at most 1 time in 32. Otherwise it is dropped, and the night says why.
5. A **ladder** keeps the nights hard enough to show a difference: 90% or more and the next night is one level harder; 50% or less and it is one level easier. (At the plain level the first champion got 29 of 30, which left no room.)

Every night's whole record is in `nights/`, one line per night in `ledger.jsonl`, and the champion and its history in `champion.json`.

Why it replaced the old eval: the October eval (`rsi_nightly.py`) ran once per model and then skipped every night from 14 Oct, exiting 0 while measuring nothing, and its judge (qwen2.5:14b) was measured reversing the sign of results.

`loop.test.mjs` and witness v0.2 on its three kernels run on every push, nothing excused.

Built by Kar · MIT · Simon Gant · supplied by [AI Native Solutions](https://www.ai-nativesolutions.com)

Powered by the Konomi architecture, created by Thomas Frumkin.

Draws on Distributed Synthetic Intelligence (DSI): Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC — "NEXUS — Distributed Synthetic Intelligence: Architecture, Ethics, and the GEP-Native Mind," 2026. Open Defensive Prior Art (Creative Commons).

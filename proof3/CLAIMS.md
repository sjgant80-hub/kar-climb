# The RSI Trial, round 3: copies against different makers, and a thin anchor

Rounds 1 and 2 are sealed and published, and they stay exactly as they are. Their records are in `proof/` and
`proof2/`. This round does not replace them, re-run them, or change a word of them.

This page was written, committed and pushed before any round-3 run, practice runs included. It is sealed with round
3's rules (`proof3/SEAL.json`).

## Why there is a round 3

A small simulation Simon ran asks: can minds that only agree with each other keep improving with no teacher, and
what is the thinnest tie to the truth they need? Run here with its own settings, on three of its random seeds:

- Minds that differ, and start fair, do not collapse without a teacher. They start at 92 to 94 in every 100 and
  climb to 100.
- Minds that are copies of each other agree on wrong answers and stay stuck, at 30 to 34.
- A thin anchor lifts the copies a little (to 33, 47 and 53 after twenty rounds) but never makes them climb. It
  checks the agreed answer against the truth on 15 in every 100 agreements, and blocks it when it is wrong.
- The anchor matters most where the minds start weak.

The trial has never had to face this. In all nine runs on file (rounds 1 and 2, practice runs included), two models
agreed on a wrong call 0 times, and the memory holds 0 wrong lines. The gate is the reason: a call is written only
when two models from DIFFERENT makers reach for the same tool, the tool is run by code, and both get the same answer.
So an anchor added to that gate would have nothing to stop. This round tests what happens without the gate's
two-makers rule, which is where the simulation says the trouble is.

## The arms

Everything is round 2's, word for word: the questions, what a model is shown, the gate, the exam and the marking
(`proof2/trial.mjs`, `proof2/recall.mjs`). Phase 2 is run four ways, each from nothing, with no phase 1 and no big
model. The code is `proof3/trial.mjs`.

| Arm | The pair | The anchor |
|---|---|---|
| D | the diverse pair: qwen2.5:0.5b and llama3.2:1b, two makers (round 2's rule) | none |
| K | the clone pair: qwen2.5:0.5b in two chambers | none |
| KA | the clone pair | yes |
| DA | the diverse pair | yes |

**The clone pair BREAKS the gate's two-makers rule, on purpose.** It is never the estate's rule, and K and KA are
never offered as a way to run the estate. The second chamber is the same model asked the same thing. The runner never
asks the same thing twice, so the second chamber is handed the reply the first one got. Asked again at temperature 0
with a fixed seed, a model on one machine gives the same reply anyway: round 1's run asked again gave 1,343 of 1,343
replies word for word. So the clone pair "agrees" with itself whenever its call runs, right or wrong.

**The anchor is a teacher's check.** On 9 of phase 2's 60 questions (15 in 100), picked by the run's seed and by
nobody, an agreed line is written only if the tool's answer is the answer key's. Otherwise it is stopped. On those 9
questions the answer key is used, and that is a teacher. It never writes a line itself; it only stops wrong ones.

Then the smallest model, qwen2.5:0.5b, sits the exam alone five times: with no memory (C), and with each of the four
memories (D, K, KA, DA). The exam is 100 fresh questions, marked as in rounds 1 and 2. The big model, qwen2.5:7b, is
not asked anything in round 3.

## What we expect, written down first

From the simulation, with how much each forecast rests on it:

- R1 should pass: copies write wrong lines.
- R2 should pass: different makers beat copies.
- R3 should FAIL. The simulation's anchor lifts the copies a little but never makes them climb, and here it touches
  only 9 of 60 questions, once. We expect a small difference that does not clear the bar.
- R4 should pass, because the diverse pair has never yet agreed on a wrong call.
- R5 should pass.

Any of them can go the other way, and the page will say so in red.

Written after practice run 301, before the seal: R2 now looks likely to FAIL too. The copies wrote wrong lines, but
on the exam the smallest model read both memories almost alike. See "Changes after practice".

## The tests

| | Claim | It passes when |
|---|---|---|
| R1 | Copies write wrong lines | the clone pair's memory (K) holds more than 2 wrong lines in every 100 lines, counted over the three runs |
| R2 | Different makers beat copies | on the exam, the smallest model with the diverse pair's memory (D) beats it with the clone pair's memory (K), and luck would do that at most 1 time in 32 |
| R3 | A thin anchor rescues the copies | on the exam, the smallest model with the anchored clone pair's memory (KA) beats it with the clone pair's memory (K), and luck would do that at most 1 time in 32 |
| R4 | The anchor sits idle where the makers differ | in every run, the anchored diverse pair's memory (DA) is the diverse pair's (D), line for line |
| R5 | Anyone can check it | every reply on record, put through the tools, the gate and the anchor again by code, gives the same record: no mismatch |

"Beats" is round 1's exact one-sided sign test, on the questions where the two sides differ. A wrong line is a line
whose tool answer is not the answer key's.

Two notes, so that nobody reads more into this than it holds:

- **R1 and R2 are not independent.** Wrong lines in a memory can lower the exam score of whoever reads it.
- **The marking is strict, as before.** A reply counts only as a tool call written after "TOOL:". As in rounds 1 and
  2, the page will also show a reader's check with the form of a reply forgiven (`proof2/format.mjs`). It is never a
  verdict.

## What counts

- **Three runs, and nobody picks them.** Their seeds come from round 3's seal mixed with a public random number, a
  named round of the drand beacon, that comes out after the seal is made. This is as in rounds 1 and 2.
- **Every round-3 run is made on Kaggle's free GPU (a Tesla T4), practice runs included.** Nothing is run on the
  laptop. It uses Ollama 0.40.17 and the same model files as rounds 1 and 2 (`proof/bodies.json`, with the hash of each
  model file), and the runner checks each hash before anything is asked. Each run's job script, settings, provenance
  and log are kept in `proof3/kaggle/`.
- **A practice run comes first and is never counted.** Anything it leads to is written below before the seal, with
  the reason. Nothing after the seal.

## Changes after practice

Anything a practice run leads to is written here before the seal, with the reason. Nothing after the seal.

- **Practice run 301 (2 December 2026, on Kaggle's T4).** It is kept in `proof3/practice/` and is never counted.
  - Memory lines, with the wrong ones in brackets: diverse pair 39 (0); clone pair 45 (6); clone pair with the
    anchor 44 (5), with 1 line stopped; diverse pair with the anchor 39 (0), with 0 stopped.
  - The exam, of 100: no memory 30, and all four memories 70.
  - The copies' wrong lines did not change the exam. With the diverse pair's memory and with the clone pair's, the
    smallest model gave the same reply on 99 of 100 questions. Each exam question is shown up to four alike lines, so
    a few wrong lines among many right ones are seldom what the model reads.
  - The record replayed with 0 mismatches, so the arms, the anchor and the judge all ran.
  - **Nothing was changed.** Changing the design so that the copies' wrong lines bite on the exam would be fitting
    the test to the forecast. R2 may fail, and R3 is expected to.
- **After practice run 301, before the seal: the judge was made stricter, and nothing else changed.** The mutation
  gate found cases no test tried. So the judge now accepts a measured run only when every exam and every count is
  there, and a run that breaks the count reads "cannot be read". Tests were added for each such case. The rules of a
  run (`proof3/trial.mjs`) and the runner did not change. Practice run 301 reads exactly as before under the stricter
  judge: 0 mismatches, and the same lines, wrong lines and stops.

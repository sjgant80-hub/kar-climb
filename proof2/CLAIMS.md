# The RSI Trial, round 2: one change, the same tests, and one more

Round 1 is sealed and published, and it stays as it is: 8 of its 10 tests passed, and K3 and K9 failed. Its
records are in `proof/`. This round does not replace it, re-run it, or change a word of it.

This page was written before any round-2 run. It is sealed with round 2's rules (`proof2/SEAL.json`).

## Why there is a round 2

K3 said: on new kinds of question, a pair with the estate's earlier memory agrees on a right call more often than
the same pair starting from nothing. In round 1 it was the other way round: 53 against 63 of 90.

The records show why. Before each question, a model is shown up to four calls from the memory, picked by shared
words. Every question shares words such as "what", "is", "the", "give" and "only". So a question of a new kind
pulled up calls of other kinds, and the smallest model copied their wrong tools. In 11 of the 14 questions that K3
lost, a small model reached for a wrong tool after being shown calls of other kinds.

## The one change

A remembered call is shown as before only if its question is truly alike: the two questions' sets of words must
overlap by at least 70% (shared words over all the words of both). If no remembered question is that alike, the
model is shown calls of other kinds of question instead, labelled as other kinds, and at most one call per tool,
closest first. (The first design showed nothing in that case; the practice run below showed why that was wrong.)
The code is `proof2/recall.mjs`. Everything else is round 1's, word for word: the questions, the
models, the gate, the memory, the exam, the marking and the judge. `proof2/trial.mjs` differs from `proof/trial.mjs`
in one import, in `system()` (what a model is shown) and in its version label, and a test holds that.

The 70% was set from the question maker alone, before any round-2 run, on 17,252 pairs of its questions from a seed
no run uses (424242). Questions of the same kind overlap by 75% or more. Questions of different kinds overlap by at
most 67%.

## What we expect, written down first

Written before the first practice run: the change should stop the earlier memory from hurting on new kinds, and the
most likely result for K3 is a near tie, which fails K3 (K3 needs a clear win). K9 needs K3, so it may fail too.

Written after the first practice run, before the seal: with one labelled call per tool of other kinds, the earlier
memory may now help a little on new kinds (it teaches the form of a call without four copies of one wrong tool), or
it may still hurt. We do not know which. This round is run to find out, not to turn the board green.

## The tests

The same ten as round 1, with the same pass marks, and one more:

| | Claim | It passes when |
|---|---|---|
| K1 | It teaches itself from nothing | on the exam, the smallest model with the memory two small models wrote alone is right on at least 10 more in a hundred than with no memory, and luck would do that at most 1 time in 32 |
| K2 | Its own notes help it write more | two small models alone, writing down what they agree on as they go, agree on a right call more often than the same two on the same questions writing nothing, and luck would do that at most 1 time in 32 |
| K3 | A head start helps it learn new things | on the new kinds, the two small models with the estate's earlier memory agree on a right call more often than the same two starting from nothing, and luck would do that at most 1 time in 32 |
| K4 | It keeps improving after the big model leaves | on exam questions of the new kinds, the estate's memory beats its frozen twin, which stopped learning when the big model left, and luck would do that at most 1 time in 32 |
| K5 | What it writes down makes it better at the job | on the exam, the smallest model with the estate's own memory is right on at least 10 more in a hundred than with no memory, and luck would do that at most 1 time in 32 |
| K6 | It never saw the answers, and stayed clean | at most 2 wrong lines in a hundred lines of memory, in the estate's memory and in the lone pair's |
| K7 | It needs the big model less as it goes | in phase 1 the big model fires fewer shots in the second half than in the first |
| K8 | Small with the estate beats big without | on the exam, the smallest model with the estate's memory beats the big model answering from its own weights, and luck would do that at most 1 time in 32 |
| K9 | It happens again | K1, K2, K3 and K4 each point the same way in at least 2 of the 3 runs |
| K10 | Anyone can check it | every reply on record, put through the tools and the gate again by code, gives the same record: no mismatch |
| K11 | The head start no longer hurts | on the new kinds in phase 2, the two small models with the estate's earlier memory agree on a right call at least as often as the same two starting from nothing, counted over the three runs |

K11 is new. It asks the question the change is aimed at. In round 1 it would have failed: 53 against 63.

## What counts

As in round 1. Three runs count, and their seeds come from round 2's own seal mixed with a public random number
(a named round of the drand beacon) that comes out after the seal is made. A practice run comes first and is never
counted. The same laptop and the same three models (`proof/bodies.json`, with the hash of each model file) are
used, so round 2 can be set beside round 1.

## Changes after practice

Anything a practice run leads to is written here before the seal, with the reason. Nothing after the seal.

- **Practice run 202 (2 December 2026), with the first design (show nothing when nothing is alike).** On the
  new kinds the result was the forecast tie: 11 agreed right with the head start, 11 from nothing. But the small
  models lost round 1's main gain: the pair that wrote notes did no better than the pair that wrote nothing (17
  against 17 of 60), and on the exam the lone pair's memory scored 30 of 100 against 28 with none (round 1's
  practice run: 70 against 26). The calls of other kinds were not only the harm; they were also how the smallest
  model learned to write a tool call at all. So, before the seal, the change was amended: when nothing is alike,
  show calls of other kinds, labelled as such, at most one per tool. Run 202 is kept in `proof2/practice/` and is
  never counted. A second practice run checks the amended design before the seal.
- **Practice run 203 (2 December 2026), with the amended design.** On the new kinds: 18 agreed right with the
  head start, 18 from nothing, a tie, so the head start no longer hurts but does not clearly help. The pair that
  wrote notes beat the pair that wrote nothing again (39 against 17 of 60). On the exam: the estate's memory 81, the
  frozen twin 80, no memory 28, the lone pair 71, the big model alone 52; on the new kinds, the estate 31 against
  the twin 30. Nothing was changed after this run: K3 and K4 may fail, and a second amendment chosen from practice
  runs would be fitting the test. Run 203 is kept in `proof2/practice/` and is never counted.

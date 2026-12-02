# The RSI Trial: what is claimed, and what would show it false

This page was written before any run that counts. It is sealed together with the rules, the judge and the
models (`SEAL.json`). If one letter of it changes after the seal, the check fails.

## The question

Does Kar's estate improve itself? And does what it gained make it better at gaining more?

People call that recursive self-improvement, RSI for short. The words are easy to say. This trial is built so
that the answer can be "no".

## What "the estate" is here

- Two small local models, from two different makers (`qwen2.5:0.5b` and `llama3.2:1b`), and one bigger one
  (`qwen2.5:7b`). All three run on one laptop.
- A rail of tools: small pieces of code that work out an answer exactly.
- A gate: a call counts only when two different models, each asked alone, reach for the same tool and get the
  same answer from it.
- A memory: the calls that passed the gate, written down by the estate itself.

**The models' weights never change in this trial.** What changes is the memory, and only the estate writes it.

## The job

Ten kinds of question: adding, multiplying, remainders, digit sums, the last digit of a power, primes, the
larger of two numbers, counting a letter in a word, the day of the week of a date, the days between two dates.
A model must reach for the right tool with the right arguments. Code runs the tool and code marks the answer.
No model marks anything.

## What the estate is never given

The right answer. Inside the loop there is no answer key and no person. A line goes into the memory for one
reason only: two different models agreed. Whether the line is right is found out afterwards, by the judge.

## One run

1. **Phase 1, with the big model in the room.** 40 questions of five OLD kinds. Each question goes to the
   smallest model, then the next, then the big one, until two agree. The memory starts empty.
2. **Phase 2, the big model has left.** 60 questions of all ten kinds: the five old ones and five NEW ones
   nobody in the room has met. Only the two small models are asked.
3. **The exam.** 100 fresh questions, ten of each kind. One small model sits it alone. It may read a memory.
   It may not write. Code marks it against the answer key, which only the judge holds.

No question is asked twice anywhere in a run. The seed decides which kinds are old and which are new.

So that each claim has something to be compared with, the same questions are done several ways:

| Name | What it is |
|---|---|
| the estate | wrote its memory through phase 1 and phase 2 |
| the frozen twin | the estate's memory as it stood when the big model left; it learns nothing in phase 2 |
| no memory | nothing at all |
| the lone pair | the two small models from nothing: no phase 1, no big model, ever |
| the pair that writes nothing | the two small models on phase 2, from nothing, never writing a line |

The big model also sits the exam from its own weights, with no tools and no memory. It is marked generously: it
is right when the key's answer is anywhere in what it said. The estate's own exam is marked exactly: the tool must
have run and landed on the key's answer.

## The ten claims

Each one passes or fails by the rule written beside it. "Luck would do that at most 1 time in 32" is an exact
sign test: only the questions where the two sides differ are counted, and the wins must be too many for a coin
to give more often than once in 32 tries. Five wins and no loss is exactly on that mark.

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

Which claims carry the name:

- **Self-improvement** is K1 and K5: it gets better at the job from its own work, with no answers given.
- **Recursive** is K2, K3 and K4: what it wrote makes it better at writing more, and it goes on after the
  big model has gone. K1 and K2 have no big model anywhere in them.

## What counts

- **Three runs, and nobody picks them.** Their seeds are read off one hash of two things: the seal's own hash,
  and a public random number that does not exist yet when the seal is made. The seal names which number: a round
  of the drand beacon about half an hour ahead. So the questions cannot be steered, not even by making the seal
  again and again.
- **The counts of all three runs are added together** for K1 to K8. K9 then asks whether each run points the
  same way on its own.
- **A run that is not one the seal named is not counted**, and while one is on file nothing is ruled on. The
  same holds for a run made by other models than the sealed ones.
- **Practice runs** are kept in `proof/practice/`. They are never counted. The pass marks above were put in
  the repository before the first practice run, and its history shows that.

## Checking it yourself

- **Without a model.** Every reply a model gave is in the records (`proof/runs/`), and no answer is. The
  judge makes the answer key again from the seed, puts every reply through the tools and the gate again, and
  counts. That runs on every push here, and in the browser on the page. `node proof/check.mjs` does it on
  your machine.
- **With the models.** `node proof/run.mjs --again <seed>` asks everything again from nothing. The three
  models are named in `proof/bodies.json` with the hash of each model file.

## What this trial does not show

- **No model's weights change.** The improvement is in what the estate writes for itself to read.
- **It is a small ladder.** Ten kinds of question that a tool can answer exactly. Nothing here says the same
  would happen on open questions.
- **It has a ceiling.** Once the memory holds good lines for every kind, there is little left to gain. This
  is not growth without end.
- **In phase 1 the big model is part of the estate.** K3, K4, K5, K7 and K8 use a memory it helped to
  agree. K1 and K2 are the claims with no big model in them.
- **A record cannot prove that a model said what is written in it.** For that, run it again with the models.
- **One laptop.** Three runs, one machine, one version of each model.
- **The public random number is trusted.** It is read from drand and a copy is kept in `proof/BEACON.json`.
  drand's own signature is not checked here. Anyone can compare the copy with drand's.

## Changes after practice

Anything a practice run leads to is written here before the seal, with the reason. Nothing after the seal.

- One practice run was made on 2 December 2026 (seed 101), to see that the trial runs. Nothing was changed after
  it: no claim, no pass mark, no rule. The history shows the rules, the judge and the claims as they stood before
  that run: commit `b3e1fa4` on the branch `rsi-trial`.
- The practice run pointed to K3 failing. On the new kinds, the pair with a head start and the pair starting from
  nothing did the same. K3 was left as written, and so was K9, which depends on it.

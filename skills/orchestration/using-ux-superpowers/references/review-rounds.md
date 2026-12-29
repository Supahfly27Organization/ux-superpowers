# When to stop reviewing

A round is one review and the corrections that follow it. Count the rounds of each review of a feature by itself. After a `pass`
the count starts again. `blocked` and `not-verified` do not count, nor does `engineering-tests`: that is your own test run.

## What a review looks at

- **The first one looks at everything.** So does the first one after a `pass`, unless only the other review of the same step failed:
  then it is a later round.
- **In a later round, tell the reviewer that it is one,** and name the findings of the last review, also those recorded as `fixed`,
  with their IDs; what changed since; and what it did not cover. The reviewer checks all of these and what the change touches. Do
  not say what you think of them.
- After `blocked` or `not-verified`, get what was missing. The next review is a later round too.
- A `critical` or `major` problem that is seen elsewhere still counts.
- The tests of the feature run in full every time.

## What starts another round

Only a `fail`. **Without one, a `minor` finding never does.** Record it. The person sees it with the request to sign,
or before you call the feature verified. Correct it with the next change that is needed anyway.

## After the third `fail` in a row: stop

`ux evidence` says when it is the third. Correct nothing more and start no other review. Tell the person in plain words, one by one,
each finding that means `fail`: what people would notice, when it happens, and what you suggest. For each one they choose:

1. **Correct it** and review once more.
2. **Change the design or the scope,** so that the problem does not arise.
3. **Leave it as it is,** with a reason. Only a `major` one. Record it with `--status wont-fix` and `--reason`, which names the
   person. A `critical` one cannot be left: say so.

Do what they chose, then let one review confirm it. If that one fails too, ask again.

**Reaching the limit is never a pass.** Only a choice for a named finding counts, not a general wish: name the findings and ask. If
nobody is there to ask, the result stays `fail`. Say so in your report, with the open findings and the three choices.

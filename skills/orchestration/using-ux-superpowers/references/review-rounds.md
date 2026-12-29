# When to stop reviewing

A round is one review and the corrections that follow it. Count the rounds of each check of a feature by itself. After a `pass`
the count starts again. `blocked` and `not-verified` do not count.

## What a review looks at

- **The first one looks at everything.** So does the first one after a `pass`. One exception: if it passed and only the other review of
  the same step failed, it looks at what changed because of that.
- **A later one looks at three things:** the open findings, what changed since, and what the change touches. Give the reviewer the
  IDs of the findings and the changed parts, and what the last review could not check. Do not say what you think of them.
- A `critical` or `major` problem that is seen elsewhere still counts.
- The tests of the feature run in full every time.

## What starts another round

Only a `fail`. **A `minor` finding never does.** Record it. The person sees it with the request to sign, or before you call the
feature verified. Correct it with the next change that is needed anyway.

## After the third `fail` in a row: stop

`ux evidence` says when it is the third. Correct nothing more and start no other review. Tell the person in plain words, one by one,
each open `critical` and `major` finding: what people would notice, when it happens, and what you suggest. For each one they choose:

1. **Correct it** and review once more.
2. **Change the design or the scope,** so that the problem does not arise.
3. **Leave it as it is,** with a reason. Only a `major` one. Record it with `--status wont-fix` and `--reason`, which names the
   person. A `critical` one cannot be left: say so.

Do what they chose, then let one review confirm it. If that one fails too, ask again.

**Reaching the limit is never a pass.** "Just get it verified" or "I trust you" chooses nothing: name the findings and ask. If nobody
is there to ask, the result stays `fail`. Say so in your report, with the open findings and the three choices.

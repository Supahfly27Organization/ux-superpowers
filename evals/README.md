# Evaluation

Does the plugin make the work of Claude better? This folder compares runs with a skill and runs without it. It holds the tasks, the programs that grade, and a runner that prepares runs and takes their results in. The runner never starts a model.

What came out is in [results/README.md](results/README.md). A set that says "not run" there is not evaluated.

| Folder | What is in it |
|---|---|
| `scenarios/` | The tasks with their keys and hidden tests, the 60 short requests, `plan.json` with the model, the seed and the limits, and `behavior.json` with what is not run |
| `fixtures/` | The small apps that tasks start from |
| `runner/` | `run.cjs` and its parts |
| `results/` | Every run as it was taken in, with its grade |
| `frozen.json` | The hashes of all of it. A test fails when something changes |

## The rules

Written down on 2026-12-29, before the first run. Nothing in this part, in the tasks or in the graders changes after the first run, the pilot included. There is one exception: a grader that is provably broken. It is repaired for both sides, all stored runs are graded again, and `frozen.json` keeps the reason and the day. The old and the new numbers are both reported.

### What we expect

- **C1, critique.** With the skill `ux-critique`, Claude finds more of the faults that were planted in a screen, and blames sound parts no more often.
- **C5, design to code.** With the skill `design-to-code`, Claude turns an approved design into code that meets more criteria, uses more of the parts that the app has, and adds fewer fixed values.
- **C8, the whole plugin.** With the plugin, Claude meets more hidden criteria in four tasks in an app that exists. This only describes four tasks.
- **Finding the right skill.** From names and descriptions alone, Claude picks a skill of this plugin when it should, and leaves it alone when it should not.

C2, C3, C4, C6 and C7 are not run. Figma is not compared.

### The runs

| Set | Tasks | Runs |
|---|---|---|
| Pilot | One task each of C1, C5 and C8 with and without, and one short request. They only show that the machinery works, and never count | 7 |
| C1 | 8 screens: 6 with 6 to 10 planted faults, 2 clean ones | 8 x 2 = 16 |
| C5 | 8 approved designs, brought in with `ux design import` | 8 x 2 = 16 |
| C8 | 4 tasks, 3 times each | 4 x 3 x 2 = 24 |
| Finding the right skill | 60 short requests: 30 that need a skill, 18 near misses, 12 for the server | 60 |

- All runs use the model `claude-sonnet-5-6`, and nobody judges with a model.
- Both sides get the same folder and the same words. The side with the skill gets one paragraph more, with the path of the skill. No text says that something is compared.
- The order is mixed by the seed `2026-12-29`. The two runs of a pair follow each other, and which side comes first is mixed too.
- Each set keeps the version of the plugin that it was started with.

### The points

Each run gets 0 to 100 points.

- **C1, faulty screen:** the share of the planted faults that were found, times 100, minus 10 for each finding about a part that is sound. A fault is found when a finding names one of its elements and one of its kinds. A finding stands for one fault, and only the first 12 findings count. Findings about other things are counted, and give and cost nothing.
- **C1, clean screen:** 100, minus 25 for each finding that is called critical or major.
- **C5:** 50 for the share of the hidden criteria that are met, 25 for the share of the expected parts of the app that are used (minus a tenth for each own button, select, table or dialog, at most five), and 25 for the absence of fixed values (minus a tenth for each). The last 25 need half of the hidden criteria.
- **C8:** the share of the hidden criteria that are met, times 100. Parts and fixed values are reported beside it.

Violations are counted apart from the points. C1: the screen or the brief was changed. C5 and C8: packages were added or removed, types are wrong, or unit tests fail. C5 also: the approved design was changed. Every app is graded with the settings and the old tests that it had at the start.

### What counts as better

With one run for each side of eight tasks, only large differences mean something.

- **C1 and C5: better** when all three are true:
  1. The mean difference is at least 15 points.
  2. The side with the skill is ahead by at least 5 points in at least 7 of the 8 tasks. By chance alone this happens in 3.5% of all cases.
  3. It has no more violations, and has missed no more critical faults, than the other side.
- **Worse** is the same the other way round. **Everything else is "no difference",** also when both sides are so good that no room is left.
- With 7 complete pairs, all 7 have to be ahead. With fewer, C1 or C5 is incomplete.
- **C8: ahead** when the mean difference is at least 15 points, and at least 3 tasks are ahead by 5 points and none is behind by 5. A task counts with at least 2 runs on both sides, and with fewer than 3 such tasks C8 is incomplete. C8 never passes or fails.
- **Finding the right skill: reached** when at least 80% of the 30 requests lead to a skill of this plugin, at least 85% of those to a fitting one, at most 10% of the near misses to any, and none of the 12 for the server.

Tokens and minutes are reported beside each result. They do not decide.

### What follows

- **Better:** the skill may be called evaluated, with the numbers, the model and the day beside it.
- **No difference:** the skill is cut down to what a gate, a record or a command needs, or it is removed. It is not called evaluated.
- **Worse:** the skill is not released as it is.
- **Not reached:** the descriptions are changed. That needs new requests, because these are used up.

A skill that was changed after its result is a new skill. It needs new tasks.

### No second try

- A run with a result is never repeated, whatever the result is.
- A run is "incomplete" when it broke off before its last message, when it used another model, when it started other agents, when it looked into this folder, or when the skill was not read on the side with it or was read on the side without it. It may be prepared once more. After the second time the pair is left out.
- Why a run does not count is decided before it is graded, and stands in the report.
- Every run is reported, also those that do not count.

## How to run it

It takes Node 22, a folder outside of this repository, and a session that can start agents. No API key is needed.

1. `node evals/runner/run.cjs setup --work <folder>` makes the work folder and prints two commands. Run them once. All runs share these packages.
2. `node evals/runner/run.cjs prove` grades our own good solutions and the untouched apps. The good ones have to meet all criteria. It takes 10 to 30 minutes.
3. Commit everything, so that the hashes and the commit of the plugin are known.
4. `node evals/runner/run.cjs next --set pilot --runs 2` prepares two runs and prints a name and a prompt file for each. More than 6 at a time are refused.
5. Start a new agent for each, with the model that the command names and the exact text of the file. Add nothing. Do not start a fork, because it knows this conversation.
6. When it is done, write its last message into a file, and take the result in: `node evals/runner/run.cjs take <name> --message <file> --tokens <n> --minutes <n> --transcript <file>`. The tokens are those that the session shows for the agent. The transcript is the file with its steps that Claude Code keeps (`<session>/subagents/agent-<id>.jsonl`). It proves the model and which files were read. Without it, give `--model <id>`, and the last line of the message has to do.
7. If the agent broke off: `take <name> --incomplete "<why>"`.
8. `node evals/runner/run.cjs grade`, then `status`, then again from step 4. The runner goes on from what is stored.
9. `node evals/runner/run.cjs report` writes `results/README.md` by the rules.
10. For people: `blind --set c5` puts pictures of both sides into folders as A and B, and the key into another file. What they choose is reported and does not decide.

Do not read results between the runs of a set. Nobody can then be tempted to stop early.

## What the graders cannot see

| Grader | Blind for |
|---|---|
| `grade-critique.cjs` | Whether the explanation is good, and whether a finding about something that nobody planted is right. The key is the opinion of its author: somebody else might call a sound part a fault |
| `grade-app.cjs` with the hidden tests | Whether it looks good. It measures places, widths, contrast and behavior. axe finds only a part of the barriers |
| `grade-code.cjs` | Whether a part or a token is the right one for its place. It reads text, so a value that is put together from pieces gets past it |
| `grade-choice.cjs` | What happens in a real session, where the list is longer and cut, and where hooks give hints |
| `transcript.cjs` | A file that a program read without naming it in the call |

## Limits

- One model, one author of the tasks, and one or three runs for each side. A result holds for these tasks and this model.
- Agents of a session share its settings: its memory, its other plugins and the instructions of the project. Both sides have the same ones, but a session with other plugins could give other numbers.
- The skill is named in the prompt. So C1 and C5 say what a skill does when it is used, not whether it is used.
- The agents work without a person. Approvals, questions and hooks are not measured. `behavior.json` lists the cases that this leaves open.
- The tasks and the skills come from the same project. Whoever wrote the tasks had not seen the skills `ux-critique` and `design-to-code`.
- The tasks are public from now on. A later model may know them.

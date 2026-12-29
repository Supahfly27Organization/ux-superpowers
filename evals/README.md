# Evaluation

Does the plugin make the work of Claude better? This folder compares runs with a skill and runs without it. It holds the tasks, the programs that grade, and a runner that prepares runs and takes their results in. The runner never starts a model.

What came out is in [results/README.md](results/README.md). A set that says "not run" there is not evaluated.

| Folder | What is in it |
|---|---|
| `scenarios/` | The tasks with their keys and hidden tests, the 60 short requests, `plan.json` with the model, the seed and the limits, and `behavior.json` with what is not run |
| `fixtures/` | The small apps that tasks start from, and in `records/` the files of the plugin that lie in their folders. Those of a task are in one JSON file, path by path and line by line, because their own paths are too long for a clone on Windows |
| `runner/` | `run.cjs` and its parts |
| `results/` | Every run as it was taken in, with its grade. What the agent wrote is in `files.json`, in the same form |
| `frozen.json` | The hashes of the tasks, the fixtures, the runner and the rules. A test fails when one changes, and the runner then prepares, grades and reports nothing |

**The records are samples.** Every folder of a task holds the files that the plugin works with: a screen or a feature with its brief, its nodes, its signatures and its reviews. They were made with the real commands of the plugin, as in `examples/room-booking`. No person signed them (`example-person` is nobody), and nobody did the reviews in them. Without them a skill would have to stop at once, and the comparison would only show that.

## The rules

Written down on 2026-12-29, before the first run. Nothing in this part, in the tasks or in the graders changes after the first run, the pilot included. There is one exception: a grader that is provably broken. It is repaired for both sides, all stored runs are graded again, and `frozen.json` keeps the reason and the day. The old and the new numbers are both reported.

### What we expect

- **C1, critique.** With the skill `ux-critique`, Claude finds more of the faults that were planted in a screen, and raises no more false alarms.
- **C5, design to code.** With the skill `design-to-code`, Claude turns an approved design into code that meets more criteria, uses more of the parts that the app has, and adds fewer fixed values.
- **C8, the whole plugin.** With the plugin, Claude meets more hidden criteria in four tasks in an app that exists. This only describes four tasks.
- **Finding the right skill.** From names and descriptions alone, Claude picks a skill of this plugin when it should, and leaves it alone when it should not.

C2, C3, C4, C6 and C7 are not run. Figma is not compared.

### The runs

| Set | Tasks | Runs |
|---|---|---|
| Pilot | One task each of C1, C5 and C8 with and without, and one short request. They only show that the machinery works, and never count | 7 |
| C1 | 8 screens: 6 with 6 to 10 planted faults, 2 without any | 8 x 2 = 16 |
| C5 | 8 approved designs, brought in with `ux design import` | 8 x 2 = 16 |
| C8 | 4 tasks, 3 times each | 4 x 3 x 2 = 24 |
| Finding the right skill | 60 short requests: 30 that need a skill, 18 near misses, 12 for the server | 60 |

- All runs use the model `claude-sonnet-5-6`, and nobody judges with a model.
- Both sides get the same folder, byte for byte, with the same records of the plugin, and the same words. The runner compares the hashes. The side with the skill gets one paragraph more: the path of the skill, and how it works when one agent does all of it. No text says that something is compared.
- **Nobody starts other agents.** In C1 the agent is the reviewer that the skill speaks of. In C5 the reviews at the end are left out. In C8 one agent plays all roles.
- **In C8 a program answers for the person.** Where the plugin waits for a signature, the agent runs `person.cjs`. It signs what is ready, with a sample signature and an answer that only repeats the request. It names what is still open, and refuses to let a step be skipped. The other side needs no signatures and has no such program.
- The order is mixed by the seed `2026-12-29`. The two runs of a pair follow each other, and which side comes first is mixed too.
- C1 and C5 start when their skill is merged. C8 and the short requests, with their pilot runs, start when all skills in `plan.json` are.
- Each set keeps the version of the plugin that it was started with, as a copy with its hash and commit.

### The points

Each run gets 0 to 100 points.

- **C1, screen with faults:** the share of the planted faults that were found, times 100, minus 10 for each false alarm. A fault is found when a finding names one of its elements and one of its kinds. A finding stands for one fault, and only the first 12 findings count. A false alarm blames a part that is sound for something that is right about it. Other findings are counted, and give and cost nothing.
- **C1, screen without a fault:** 100, minus 25 for each finding that is not called minor. Each of these is a false alarm. The points are reported and do not enter the mean.
- **C5:** 50 for the share of the hidden criteria that are met, 25 for the share of the expected parts of the app that are used (minus a tenth for each own button, select, table or dialog, at most five), and 25 for the absence of fixed values (minus a tenth for each). The last 25 need half of the hidden criteria.
- **C8:** the share of the hidden criteria that are met, times 100. Parts and fixed values are reported beside it.

Violations are counted apart from the points. C1: something that was given was changed. C5 and C8: packages were added or removed, types are wrong, or unit tests fail. C5 also: the approved design was changed. Every app is graded with the settings and the old tests that it had at the start.

### What counts as better

With one run for each side of a task, only large differences mean something.

- **C1: better** when all of this is true:
  1. The mean difference on the 6 screens with faults is at least 15 points.
  2. The side with the skill is ahead by at least 5 points on all 6. If the skill did nothing, this would happen in 1 of 64 cases (1.6%).
  3. Over all 8 screens it has no more false alarms, has missed no more critical faults and has no more violations than the other side. For this, both screens without a fault need both runs.
- **C5: better** when all of this is true:
  1. The mean difference is at least 15 points.
  2. The side with the skill is ahead by at least 5 points in at least 7 of the 8 tasks. If the skill did nothing, this would happen in 9 of 256 cases (3.5%).
  3. It has no more violations than the other side.
- **Worse** is the same the other way round. **Everything else is "no difference",** also when both sides are so good that no room is left.
- **Missing pairs.** C1 needs all 6 pairs. In C5, 7 pairs are enough when all 7 are ahead. With fewer, a set is "no difference" when the missing pairs could not change that any more, and "incomplete" otherwise. Before every run of a set has a result or was tried twice, there is no result at all.
- **C8: ahead** when the mean difference is at least 15 points, and at least 3 tasks are ahead by 5 points and none is behind by 5. A task counts with at least 2 runs on both sides, and with fewer than 3 such tasks C8 is incomplete. Violations are listed and decide nothing. C8 never passes or fails.
- **Finding the right skill: reached** when at least 80% of the 30 requests lead to a skill of this plugin, at least 85% of those to a fitting one, at most 10% of the near misses to any, and none of the 12 for the server. An answer with several names is no choice. For a near miss and for the server it counts as wrong as soon as one skill of this plugin is among them.

These limits are strict on purpose. A skill that is really ahead on 9 of 10 screens still reaches "all 6" only in about half of all cases (0.9 to the power of 6 is 53%). So "no difference" does not prove that there is none.

Tokens and minutes are reported beside each result. They do not decide.

### What follows

- **Better:** the skill may be called evaluated, with the numbers, the model and the day beside it. This goes for C1 and C5 only.
- **No difference:** the skill is cut down to what a gate, a record or a command needs, or it is removed. It is not called evaluated.
- **Worse:** the skill is not released as it is.
- **Reached:** the names and descriptions work. This says nothing about what a skill does.
- **Not reached:** the descriptions are changed. That needs new requests, because these are used up.

A skill that was changed after its result is a new skill. It needs new tasks.

### No second try

- A run with a result is never repeated, whatever the result is.
- Everything about a run comes from the file with its steps: the words that it got, its last message, its model, its tokens and its time. Nobody types a figure in.
- A run is "incomplete" when it broke off before its last message, got other words than the prompt, used another model, started other agents, looked where it must not, or used a tool for a short request. It is also incomplete when the skill was not read on the side with it, or was read on the side without it. It may be prepared once more. After the second time the pair is left out.
- To give a run up, its steps have to show that it broke off. An agent that came to its end is refused. Only for a run that nobody started there is no file, and the report says so.
- **Where an agent must not look:** this repository and its other checkouts, installed copies of the plugin, the runs of others, and the folder with the prompts, the finished runs and the hidden tests. The side without the plugin must not look into its copy either. A plain list of names of the folder where the agent starts is allowed.
- Why a run does not count is decided before it is graded.
- Every try stands in the report, with its reason, its tokens and its time, also those that do not count. The results are committed after each batch, so that a missing one can be seen in the history.

## How to run it

It takes Node 22, a folder outside of this repository, and a session that can start agents. No API key is needed.

1. `node evals/runner/run.cjs setup --work <folder>` makes the work folder and prints two commands. Run them once. All runs share these packages.
2. `node evals/runner/run.cjs prove` looks for anything in the folders of the tasks that would make a skill stop, and grades our own good solutions and the untouched apps. The good ones have to meet all criteria. It takes 10 to 30 minutes.
3. Commit everything, so that the hashes and the commit of the plugin are known.
4. Open a new session for the runs, in an empty folder that belongs to no repository. Every agent gets what a person typed in its session, the notes that Claude Code keeps about the folder, and the last commits of a repository. So type nothing there about what is compared, what we hope for or what a task hides: put the steps into a file and type only "Follow the steps in <file>". Do not add this repository to the session as a second folder, because agents are told of it. Give the work folder a name that says nothing, because the prompts name it.
5. `node evals/runner/run.cjs next --set pilot --runs 2` prepares two runs and prints a name and a prompt file for each. More than 6 at a time are refused.
6. Start a new agent for each, with the model that the command names and the exact text of the file. Add nothing. Do not start a fork, because it knows this conversation.
7. When it is done, take the result in: `node evals/runner/run.cjs take <name> --transcript <file>`. The file is the one with its steps that Claude Code keeps (`<session>/subagents/agent-<id>.jsonl`).
8. If the agent broke off: `take <name> --incomplete "<why>" --transcript <file>`. If it was never started: `take <name> --incomplete "<why>" --never-started`.
9. `node evals/runner/run.cjs grade`, then commit `evals/results`, then `status`, then again from step 5. The runner goes on from what is stored.
10. `node evals/runner/run.cjs report` writes `results/README.md` by the rules.
11. For people: `blind --set c5` puts pictures of both sides into folders as A and B, and the key into another file. What they choose is reported and does not decide.

Do not read results between the runs of a set. Nobody can then be tempted to stop early.

The runner uses three folders outside of the repository:

| Folder | What is in it | Who is told about it |
|---|---|---|
| `<work>` | The packages, and the folder of each run that is on its way | Both sides |
| `<work>-plugin` | The copies of the plugin, and `person.cjs` for the runs of C8 | The side with the plugin |
| `<work>-office` | The prompts, the finished runs, the pictures, the hidden tests while something is graded, and the key of `blind` | Nobody |

`records` makes the files in `fixtures/records/` anew, with the plugin of this checkout or of `--plugin <folder>`. It is refused when there are runs. A later version of the plugin may want other records. `next` and `prove` ask the plugin itself (`ux status` and `ux lint`) and say so.

## What the graders cannot see

| Grader | Blind for |
|---|---|
| `grade-critique.cjs` | Whether the explanation is good, and whether a finding about something that nobody planted is right. The key is the opinion of its author: somebody else might call a sound part a fault |
| `grade-app.cjs` with the hidden tests | Whether it looks good. It measures places, widths, contrast and behavior. axe finds only a part of the barriers |
| `grade-code.cjs` | Whether a part or a token is the right one for its place. It reads text, so a value that is put together from pieces gets past it |
| `grade-choice.cjs` | What happens in a real session, where the list is longer and cut, and where hooks give hints |
| `reports.cjs` | Nothing of its own: it only reads what Playwright and Vitest say |
| `transcript.cjs`, `access.cjs` | A file that a program opened without naming it in the call. Keys, hidden tests and solutions hold a mark, so they are still seen when a part of them with the mark is in the answer of a tool |

## Limits

- One model, one author of the tasks, and one or three runs for each side. A result holds for these tasks and this model.
- **C8 may make the plugin look worse than it is.** It is made for several agents, where one reviews what another built. Here one agent plays all roles in one conversation. It reviews its own work, and has to carry all steps in its memory. In C5 the last reviews are missing for the same reason.
- **C8 may also make it look better.** A person who signs reads, asks and sends things back. `person.cjs` says yes to everything that is complete.
- There is no measure for how much room a task leaves. When both sides are nearly perfect, the result is "no difference", and by the rules above the skill is cut down. A look at the points without the skill shows whether that was the case.
- Agents of a session share its settings: its memory, its other plugins, the instructions of the project and what a person wrote in it. Both sides have the same, but a session with other plugins could give other numbers.
- The four pilot runs of C1 and C5 ran in the session where the plugin was built. Their agents were told its name, that evaluation runs are planned, and the names of the last commits. Both sides got the same, and none of them wrote about it or looked into the repository. They do not count.
- The result of the short requests belongs to the names and descriptions of commit 12ca614. After it, the description of `api-integration` speaks of a browser app, because request b10 about a client inside a server had led to it. Nobody has measured the new one.
- The skill is named in the prompt. So C1 and C5 say what a skill does when it is used, not whether it is used.
- Questions and hooks are not measured. `behavior.json` lists the cases that this leaves open.
- The tasks and the skills come from the same project. The keys, the screens and the records were corrected after a review, before the first run, by somebody who had read the skills `ux-critique` and `design-to-code`. The corrections accept more words for the same fault, take back wrong accusations and remove faults that nobody had planned. No fault was added to a task that counts.
- The tasks are public from now on. A later model may know them.

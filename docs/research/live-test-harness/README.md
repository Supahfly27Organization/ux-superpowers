# Live test harness

Runs the installed Claude Code against a scripted model on localhost. It uses a dummy key and its own configuration folder, so it
costs nothing and never uses a person's login. The cost shown in the output is a calculated figure, not a charge.
[Note 13](../13-live-hooks.md) has the results it produced. Task 9 of the milestone 1 plan can start from it.

```bash
bash run.sh "<work folder>" t1 scenarios/hello.mjs "hi" --allowedTools Bash
node show.mjs "<work folder>/out/t1.jsonl"              # what happened, step by step
node ctx.mjs "<work folder>/out/t1.req.jsonl" "PATTERN" # which text reached the model
```

Add `--plugin-dir <path>` to load a plugin. A scenario is a function that returns the model's next reply. `seq.mjs` reads the
replies from the module named in the `SEQ` environment variable, with separate lists for the main agent and a subagent.

Last checked on 2026-12-28 on Windows with `hello.mjs`. `seq.mjs` was used in the original experiments but not rerun from here.
macOS and Linux are untested.

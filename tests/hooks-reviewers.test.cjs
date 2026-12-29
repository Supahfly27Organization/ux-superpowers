'use strict';

const { describe, it, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { endsWithVerdict } = require('../scripts/hooks/subagent-stop.cjs');
const { PLUGIN, printed, runRaw, hook, setup, assertNothingAllowed } = require('./hooks-helpers.cjs');

const REVIEWERS = ['ux-reviewer', 'ux-qa', 'frontend-reviewer'];
const FINDING = '| major | SCR-pay-aaaa | pay.html: the error has no text | Add one |';

/** What Claude Code sends when a subagent ends, as seen in 2.1.358. */
const end = (project, message, more = {}) => hook(project, 'subagent-stop', {
  permission_mode: 'default', agent_id: 'agent-7', agent_type: 'ux-superpowers:ux-reviewer', stop_hook_active: false,
  last_assistant_message: message, background_tasks: [], ...more,
});

describe('the hook for reviewers', { concurrency: 8 }, () => {
  it('a missing verdict is asked for once, with the whole result, whatever comes next', async (t) => {
    const project = setup(t);
    const output = await end(project, FINDING);
    assert.deepEqual(Object.keys(output), ['decision', 'reason']);
    assert.equal(output.decision, 'block');
    // Only the last message reaches the main session, so a verdict alone would lose the findings.
    assert.match(output.reason, /complete result again/);
    assert.match(output.reason, /Verdict: <verdict>.*pass, fail, blocked or not-verified/s);
    assert.equal(await end(project, FINDING, { stop_hook_active: true }), null);
    // stop_hook_active starts again after a tool call, and an agent can be woken up again under its ID.
    assert.equal(await end(project, 'Still nothing.'), null);
  });

  it('a result that ends with a verdict passes, also in block', async (t) => {
    const projects = [setup(t), setup(t, { config: { enforcement: 'block' } })];
    for (const project of projects) {
      const outputs = await Promise.all(['pass', 'fail', 'blocked', 'not-verified'].map((verdict, i) =>
        end(project, `${FINDING}\n\nVerdict: ${verdict}`, { agent_id: `agent-${i}` })));
      assert.deepEqual(outputs, [null, null, null, null]);
      assert.equal((await end(project, FINDING)).decision, 'block');
    }
  });

  it('several reviewers at once are each asked once', async (t) => {
    const project = setup(t);
    const all = () => Promise.all(Array.from({ length: 9 }, (_, i) =>
      end(project, FINDING, { agent_id: `agent-${i}`, agent_type: `ux-superpowers:${REVIEWERS[i % 3]}` })));
    assert.deepEqual((await all()).map((output) => output?.decision), Array(9).fill('block'));
    assert.deepEqual(await all(), Array(9).fill(null));
  });

  it('it stays silent for other agents, unreadable messages, auto mode and enforcement off', async (t) => {
    const [project, off] = [setup(t), setup(t, { config: { enforcement: 'off' } })];
    const others = ['ux-reviewer', 'general-purpose', '', undefined, 'other:ux-reviewer', 'ux-superpowers:ux-reviewer-2', 'ux-superpowers:ui-designer'];
    const outputs = await Promise.all([
      ...others.map((type) => end(project, FINDING, { agent_type: type })),
      ...[undefined, null, '', ' \n', 7, [FINDING]].map((message) => end(project, message)),
      // Where the report is in auto mode is not known, so a missing verdict proves nothing.
      end(project, FINDING, { permission_mode: 'auto' }),
      // Without an ID nobody can tell whether the agent was asked before.
      end(project, FINDING, { agent_id: undefined }),
      end(project, FINDING, { agent_id: ' ' }),
      end(off, FINDING),
    ]);
    assert.deepEqual(outputs, outputs.map(() => null));
    // None of them used up the question.
    assert.equal((await end(project, FINDING)).decision, 'block');
  });

  it('when it cannot remember that it asked, it does not ask', async (t) => {
    const project = setup(t);
    project.write('.ux-superpowers', 'a file where the folder should be');
    const { stdout, stderr } = await runRaw('subagent-stop', JSON.stringify({
      session_id: 's-1', cwd: project.root, agent_id: 'agent-7', agent_type: 'ux-superpowers:ux-qa', last_assistant_message: FINDING,
    }));
    assert.equal(stdout, '');
    assert.match(stderr, /^ux-superpowers subagent-stop: [^\n]+\n$/);
  });
});

test('only a verdict on the last line counts, however it is emphasized', () => {
  for (const text of [
    'Verdict: pass', `${FINDING}\n\nVerdict: not-verified\n\n`, 'Text\r\nVerdict: fail\r\n', '**Verdict: blocked**', '**Verdict:** pass',
    '`Verdict: pass`', 'verdict: Pass.', '4. Verdict: pass', '4) **Verdict: fail**', '- Verdict: blocked', '* **Verdict**: pass',
    '## Verdict: fail', '> Verdict: pass', '> - Verdict: pass', 'Verdict : pass', '**Verdict** : pass', '"Verdict: pass"',
  ]) assert.equal(endsWithVerdict(text), true, text);
  for (const text of [
    '', FINDING, 'Verdict:', 'Verdict: passed', 'Verdict: pass or fail', 'Verdict: pass, fail, blocked or not-verified', 'Verdict: <verdict>',
    '## Verdict', '- No verdict: pass', '| Verdict: pass |', 'My verdict: pass',
    'Verdict: pass, apart from the header', 'The page says "Verdict: pass"', 'Verdict: pass\n\nTell me if you want more.', 'pass',
  ]) assert.equal(endsWithVerdict(text), false, text);
});

test('the matcher finds the reviewers of the plugin and nobody else', () => {
  const [{ matcher }, ...others] = require('../hooks/hooks.json').hooks.SubagentStop;
  assert.deepEqual(others, []);
  const matches = (type) => new RegExp(matcher).test(type);
  for (const name of REVIEWERS) {
    assert.ok(matches(`ux-superpowers:${name}`), name);
    assert.ok(fs.existsSync(path.join(PLUGIN, 'agents', `${name}.md`)), name);
  }
  for (const type of ['', 'ux-reviewer', 'ux-superpowers:', 'ux-superpowers:ux-reviewer-2', 'my-ux-superpowers:ux-qa']) assert.ok(!matches(type), type);
});

test('no answer allows a tool or changes its input', () => {
  assert.ok(printed.length);
  assertNothingAllowed(10);
});

# Rules for `ux lint`

Each `.cjs` file in `scripts/lib/lint/` is one rule and is found by itself. It exports `rule`, its name, and `check(context)`,
which returns a list of problems. It writes nothing, starts nothing and does not change the context.

## A problem

| Field | Value |
|---|---|
| `id` | The node it is about, or `null` |
| `file` | The file in which the problem is, from the project folder, or `null`. For a color in a component that is the component file, not `handoff.json` |
| `line` | Optional: a number from 1, or `null`. It needs a `file` |
| `message` | What is wrong and what to do |
| `severity` | `error` or `note`. Only errors give exit code 1 and appear in `ux request` |

Lint adds the name of the rule. A problem in another form and a rule that throws become errors of the rule.

## The context

| Field | Value |
|---|---|
| `slug` | The feature, or `project` in a run for the shared files |
| `changeType` | The type of work, see below |
| `feature` | The content of `feature.json` with `sources` and `documents`. `null` for `project`, or when it cannot be used |
| `nodes` | A Map from ID to node, with the nodes of the project too |
| `config` | The configuration with its defaults |
| `readText(path)` | The text of a project file, see below |
| `root` | The project folder. Never put it in a message |

**A node** has `id`, `kind`, `deps`, `file` (where it is defined), `scope` (`feature` or `project`) and `data`. `data` holds the
fields as written, such as `data.files` or `data.strings`. Only fields that `schemas/nodes.schema.json` names have a known form:
check any other before you use it.

A document has the kind `DOC`, its type in `data.kind`, such as `brief`, and its own path in `file`. The personality is the node
`DOC-personality-root`, if there is one.

**Report only what the run is about.** In a run for a feature, these are the nodes with the scope `feature` and the files they
list; project nodes are context. In a run for `project`, they are the project's nodes.

**`changeType`** is one of:

- `greenfield`, `feature`, `redesign`: the design is signed, so rules about it apply.
- `bugfix`, `refactor`, `emergency`, `audit`: no design is signed, so do not ask for anything that is missing.
- `unknown`: `feature.json` cannot be used. Treat it like `greenfield`.
- `project`: the shared files.

**`readText`** gives the text without a byte order mark and with LF line ends. It gives `null` for a file that does not exist, is
binary, is larger than 1,048,576 bytes or lies outside the project, also behind a link. Skip such a file.

**Already reported** under the rule `files`: an invalid configuration, unusable artifact files, IDs with two definitions, kinds in the
wrong place, and missing documents, prototype files and wireframe files. Not reported: a missing file of a `PCMP`, whose
code may not be written yet.

## Example

`scripts/lib/lint/todo.cjs`:

```js
'use strict';

/** A prototype that a person signs has no TODO left in it. */
function check({ slug, nodes, readText }) {
  const scope = slug === 'project' ? 'project' : 'feature';
  const prototypes = [...nodes.values()].filter((node) => node.scope === scope && node.kind === 'PROTO');
  return prototypes.flatMap(({ id, data }) => (data.files ?? []).flatMap((file) => {
    const lines = (readText(file) ?? '').split('\n');
    return lines.flatMap((text, i) => (/\bTODO\b/.test(text)
      ? [{ id, file, line: i + 1, message: 'has a TODO: finish it, or remove it', severity: 'error' }] : []));
  }));
}

module.exports = { rule: 'todo', check };
```

`tests/lint-todo.test.cjs`:

```js
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { lint } = require('../scripts/lib/lint.cjs');
const { makeFeature } = require('./helpers.cjs');

test('a TODO in a prototype is an error at its line', (t) => {
  const { root, write, cleanup } = makeFeature();
  t.after(cleanup);
  assert.deepEqual(lint(root, 'checkout'), []);
  write('prototype/pay.html', '<form>\n<!-- TODO: label -->\n</form>\n');
  const [{ rule, id, file, line }] = lint(root, 'checkout');
  assert.deepEqual([rule, id, file, line], ['todo', 'PROTO-pay-aaaa', 'prototype/pay.html', 2]);
});
```

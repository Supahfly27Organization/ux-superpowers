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

**A prototype that came back from outside** is a file that a `revision.json` of the feature lists, with the same hash. Nobody may change it, so
lint turns each error about it into a note and says what to do instead. A rule does nothing for this. A copy, and a file that was changed,
keep their errors.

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
fields as written, such as `data.files` or `data.strings`. Only fields in `schemas/nodes.schema.json` have a known form: check
any other before you use it. `deps` names other nodes, such as the screen of a `WIRE`: see the [table of
kinds](../skills/orchestration/using-ux-superpowers/references/file-formats.md#kinds-and-dependencies).

A document has the kind `DOC`, its type in `data.kind`, such as `brief`, and its own path in `file`. The personality is the node
`DOC-personality-root`, if there is one.

**Report only what the run is about.** For a feature, that is the nodes with the scope `feature` and the files they list; project
nodes are context. For `project`, it is the project's nodes.

**`changeType`** is one of:

- `greenfield`, `feature`, `redesign`: the design is signed, so rules about it apply.
- `bugfix`, `refactor`, `emergency`, `audit`: no design is signed, so do not ask for anything that is missing.
- `unknown`: `feature.json` cannot be used. Treat it like `greenfield`.
- `project`: the shared files.

**`readText`** gives the text without a byte order mark and with LF line ends. It gives `null` for a missing, binary or UTF-16
file, one larger than 5 MiB, and one outside the project, also behind a link.

**Already reported** under the rule `files`: an invalid configuration, unusable artifact files, IDs with two definitions, kinds in the
wrong place, missing documents, prototypes and wireframes, and listed files that are too large, in UTF-16 or behind a link out of
the project. A run for a feature also reports a broken configuration or project file.

**Not reported:** a missing file of a `PCMP`, whose code may not be written yet, and a dependency on a node that does not exist.
Leave that one to `ux status`.

## Tests

A new rule changes no result of another rule's tests, so look only at the problems of your own.
`tests/helpers.cjs` has `makeFeature`, a complete feature with `addNodes` and `editNode`, and `makeNode`. `examples/checkout` stays
without errors: if your rule finds one there, extend the example.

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
  const found = () => lint(root, 'checkout').filter(({ rule }) => rule === 'todo');
  assert.deepEqual(found(), []);
  write('prototype/pay.html', '<form>\n<!-- TODO: label -->\n</form>\n');
  const [{ id, file, line }] = found();
  assert.deepEqual([id, file, line], ['PROTO-pay-aaaa', 'prototype/pay.html', 2]);
});
```

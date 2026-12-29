# Third-party notices

## The plugin

Apart from the entry under "Adapted material", the UX Superpowers plugin contains no third-party material: no code, skills,
prompts, images or fonts of other projects, and no dependencies. It is under the [MIT license](LICENSE) of this repository.

Its skills, agents and technology profiles are our own text. We read other open-source skills for their methods, and credit
them in the [skill selection matrix](docs/skill-selection-matrix.md#7-what-was-built).

`scripts/lib/color.cjs` uses published values: the names of the CSS colors, and the numbers of the
[OKLab matrices](https://bottosson.github.io/posts/oklab/) by Björn Ottosson. The code around them is ours.

## Adapted material

### Mulberry32

A small generator of random numbers, in the example code for tests in random orders and in such a test of the example app.

| Field | Value |
|---|---|
| Repository | https://gist.github.com/tommyettinger/46a874533244883189143505d203312c by Tommy Ettinger |
| Commit | `fc93b8ad259c09a3635d80ed12a05309120795dc` |
| Original path | `mulberry32.c` |
| Our file | `skills/frontend/frontend-testing/references/random-orders.md`, `examples/room-booking/e2e/orders.spec.ts` |
| Changes | In TypeScript instead of C, in the form that is usual in JavaScript. The state belongs to a function with a seed, and the result is a number from 0 to 1 |
| License | CC0-1.0 |

```text
To the extent possible under law, the author has dedicated all copyright
and related and neighboring rights to this software to the public domain
worldwide. This software is distributed without any warranty.

See <http://creativecommons.org/publicdomain/zero/1.0/>.
```

## The research notes

The research notes in `docs/research/`, `docs/upstream-research.md` and `docs/skill-selection-matrix.md` quote short
passages from other projects and their documentation, and name the sources. The plugin does not use these passages when
it runs. The MIT license of this repository does not cover them: they stay the property of their authors.

## What is needed but not included

The plugin runs on Node.js and Claude Code, and CI workflows built from `docs/ci.md` use GitHub Actions. None of these is
included here.

The example app and the evaluation list packages such as React, Vite and Playwright in a `package.json` of their own. They are not
included either: whoever runs them installs them.

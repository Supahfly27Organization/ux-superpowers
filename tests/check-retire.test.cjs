'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, check, assertReported } = require('./check-helpers.cjs');

// ---- the hint that a repair can be retired

test('retiring a repair is offered only when something else still holds its files', (t) => {
  const own = 'lib/L.tsx';
  const second = 'src/S.tsx';
  for (const [name, sources, files, isOffered] of [
    ['only the repair', ['lib/**'], [own], false],
    ['one of two files is only the repair\'s', ['lib/**', 'src/S.tsx'], [own, second], false],
    ['checkout claims it too', ['src/S.tsx'], [second], true],
  ]) {
    const project = setup(t, {
      prepare: (p) => {
        p.addPlain('old', 'bugfix', sources);
        for (const file of [own, second]) p.write(file, 'a\n');
      },
    });
    for (const file of files) project.write(file, 'b\n');
    project.find({ severity: 'minor', nodes: [] }, 'old');
    const result = check(project);
    assertReported(result, 'errors', files.at(-1), 'The feature old is not verified');
    assert.equal(result.errors.join('\n').includes('retire'), isOffered, `${name}:\n${result.errors.join('\n')}`);
  }
});

test('two repairs that claim the same file are no reason to retire each other', (t) => {
  const file = 'lib/L.tsx';
  for (const [type, isOffered] of [['bugfix', false], ['emergency', false], ['feature', true]]) {
    const project = setup(t, {
      prepare: (p) => {
        p.addPlain('old', 'bugfix', ['lib/**']);
        p.addPlain('second', type, ['lib/**']);
        p.write(file, 'a\n');
      },
    });
    project.write(file, 'b\n');
    project.find({ severity: 'minor', nodes: [] }, 'old');
    const result = check(project);
    assertReported(result, 'errors', file, 'The feature old is not verified');
    assert.equal(result.errors.join('\n').includes('retire'), isOffered, `${type}:\n${result.errors.join('\n')}`);
  }
});

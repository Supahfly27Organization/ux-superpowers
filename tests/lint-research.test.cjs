'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lint } = require('../scripts/lib/lint.cjs');
const { makeFeature } = require('./helpers.cjs');

const REPO = path.join(__dirname, '..');
const MESSAGES = 'feedback/messages.md';
const SOURCE = `(source: ${MESSAGES}, messages 2 and 9)`;

const ofRule = (problems) => problems.filter(({ rule }) => rule === 'research');

/** A feature with a file that findings can name. `found` gives what the rule says about a text, as [severity, line, message]. */
function setup(t, options) {
  const f = makeFeature(options);
  t.after(f.cleanup);
  f.write(MESSAGES, '# Messages\n');
  const file = `${f.dir}/research.md`;
  const problems = () => ofRule(lint(f.root, f.slug));
  const list = () => f.edit('feature.json', (data) => {
    data.documents.push({ id: 'DOC-research-aaaa', kind: 'research', path: file, deps: [] });
  });
  const found = (text) => {
    f.write(file, text);
    return problems().map(({ severity, line, message }) => [severity, line, message]);
  };
  return { ...f, file, list, problems, found };
}
/** The same with the document listed in feature.json. */
function listed(t, options) {
  const f = setup(t, options);
  f.list();
  return f;
}
/** A document whose first finding is in line 5. */
const findings = (...items) => ['# Research', '', '## Findings', '', ...items, ''].join('\n');
const errorsOf = (f, item) => f.found(findings(item)).filter(([severity]) => severity === 'error');

test('a finding of each class with what it needs is fine', (t) => {
  assert.deepEqual(listed(t).found(findings(
    `- [observed] 5 of 20 messages ask when a parcel comes ${SOURCE}`,
    '- [supplied] The owner says that most members use a phone (source: https://example.com/notes)',
    '- [assumed] Members book on the way home',
    `- [simulated] The date of the firing was not found (source: ${MESSAGES}).`,
  )), []);
});

test('an item without a class is an error at its line', (t) => {
  const f = listed(t);
  f.found(findings(`- [observed] Fine ${SOURCE}`, `- Members are annoyed ${SOURCE}`));
  const [{ id, file, line, severity, message }, ...others] = f.problems();
  assert.deepEqual(others, []);
  assert.deepEqual([id, file, line, severity], ['DOC-research-aaaa', f.file, 6, 'error']);
  for (const name of ['[observed]', '[supplied]', '[assumed]', '[simulated]']) assert.ok(message.includes(name), name);
});

test('every form of list item counts, and only the exact classes do', (t) => {
  const f = listed(t);
  for (const marker of ['-', '*', '+', '1.', '2)', '  -']) {
    assert.equal(errorsOf(f, `${marker} Members are annoyed ${SOURCE}`).length, 1, marker);
    assert.equal(errorsOf(f, `${marker} [observed] Members are annoyed ${SOURCE}`).length, 0, marker);
  }
  for (const start of ['[Observed]', '**[observed]**', '[proven]', '[ ]', 'observed:']) {
    assert.equal(errorsOf(f, `- ${start} Members are annoyed ${SOURCE}`).length, 1, start);
  }
});

test('a class without a text says nothing', (t) => {
  const f = listed(t);
  for (const item of ['- [assumed]', `- [observed] ${SOURCE}`]) assert.equal(errorsOf(f, item).length, 1, item);
});

test('an observed, supplied or simulated finding without a source is an error, an assumed one is not', (t) => {
  const f = listed(t);
  for (const name of ['observed', 'supplied', 'simulated']) {
    const [[, line, message], ...others] = errorsOf(f, `- [${name}] Members are annoyed`);
    assert.deepEqual(others, []);
    assert.equal(line, 5);
    assert.match(message, /\(source: <file or link>\)/);
  }
  assert.deepEqual(errorsOf(f, '- [assumed] Members are annoyed'), []);
});

test('the source has to say something and to stand at the end', (t) => {
  const f = listed(t);
  for (const end of ['(source: )', '(source:)', '(source: ;)', `${SOURCE} and more`, `source: ${MESSAGES}`, `(source: ${MESSAGES}`]) {
    assert.equal(errorsOf(f, `- [observed] Members are annoyed ${end}`).length, 1, end);
  }
});

test('a finding can go over several lines and paragraphs', (t) => {
  const f = listed(t);
  assert.deepEqual(f.found(findings(
    '- [observed] 5 of 20 messages ask when', `  a parcel comes ${SOURCE}`,
    '- [observed] "Where is it?"', '', `  asks one member twice ${SOURCE}`, '',
    'A sentence between two findings.',
  )), []);
  // The sentence is not part of the finding, so its source does not help.
  assert.equal(errorsOf(f, `- [observed] Members are annoyed\n\nAs they say ${SOURCE}`).length, 1);
});

test('only the section "Findings" and what is below it is a list of findings', (t) => {
  const f = listed(t);
  assert.deepEqual(f.found([
    '# Research', '', '- Not a finding', '', '## Findings', '', '### Parcels', '', `- [observed] Fine ${SOURCE}`, '',
    '```md', '- Not a finding', '```', '<!--', '- Not a finding', '-->', '',
    '## Not known', '', '- How many members use a phone?', '- [Notes](https://example.com)', '',
  ].join('\n')), []);
  assert.deepEqual(errorsOf(f, '### Parcels\n\n- Members are annoyed').map(([, line]) => line), [7]);
});

test('a line or a heading of another form is read as Markdown reads it', (t) => {
  const f = listed(t);
  assert.deepEqual(f.found(`# Research\n\n## Findings ##\n\n- [assumed] Fine\n\n- - -\n* * *\n\n- [observed] Fine ${SOURCE}\n`), []);
  // Three backticks within a line are inline code, and a block ends only with a line that has nothing else.
  assert.deepEqual(errorsOf(f, '```x``` is a code\n\n- Members are annoyed').map(([, line]) => line), [7]);
  assert.deepEqual(errorsOf(f, '```md\n- Not a finding\n```x\n- Not a finding\n```\n\n- Members are annoyed').map(([, line]) => line), [11]);
});

test('a code block that is never closed is an error, because it hides what follows', (t) => {
  const [[severity, line, message], ...others] = listed(t).found(findings('- [assumed] Fine', '```md', '- Members are annoyed'));
  assert.deepEqual([severity, line, others], ['error', 6, []]);
  assert.match(message, /never closed/);
});

test('an item with a class needs its source in every section', (t) => {
  const text = `${findings('- [assumed] Fine')}\n## Summary\n\n- [observed] Members are annoyed\n`;
  assert.deepEqual(listed(t).found(text).map(([severity, line]) => [severity, line]), [['error', 9]]);
});

test('a document without the section is an error, and one without a finding gets a note', (t) => {
  const f = listed(t);
  const [[severity, , message], ...others] = f.found('# Research\n\n- Members are annoyed\n');
  assert.deepEqual([severity, others], ['error', []]);
  assert.match(message, /"## Findings"/);
  const [[second, , said], ...more] = f.found(findings('| Finding | Count |', '|---|---|', '| Annoyed | 4 |'));
  assert.deepEqual([second, more], ['note', []]);
  assert.match(said, /list item/);
});

test('a source that is neither a link nor a file of the project gets a note', (t) => {
  const f = listed(t);
  f.write('feedback/call (May).pdf', Buffer.from([0, 1, 2]));
  const notes = (source) => f.found(findings(`- [observed] Members are annoyed (source: ${source})`));
  for (const source of [MESSAGES, `\`${MESSAGES}\``, `[messages](${MESSAGES})`, `${MESSAGES}#may`, 'https://example.com/a,b',
    'feedback/call (May).pdf, page 2', `${MESSAGES}, message 1; https://example.com`]) assert.deepEqual(notes(source), [], source);
  for (const source of ['interviews with 8 members', 'feedback/none.md', '../outside.md', `${MESSAGES}; feedback/none.md`, 'x'.repeat(5000)]) {
    const [[severity, line, message], ...others] = notes(source);
    assert.deepEqual([severity, line, others], ['note', 5, []], source);
    assert.ok(!message.includes(path.basename(f.root)), message);
  }
});

test('a missing document is no problem of this rule in any type of work', (t) => {
  for (const changeType of ['greenfield', 'feature', 'redesign', 'bugfix', 'refactor', 'emergency', 'audit']) {
    const f = setup(t, { changeType });
    assert.deepEqual(f.problems(), [], changeType);
    f.list();
    assert.deepEqual(f.problems(), [], changeType);
  }
});

test('a finding without class or source is an error in every type of work, a missing heading only where a design is signed', (t) => {
  const isDesigned = { greenfield: true, feature: true, redesign: true, bugfix: false, refactor: false, emergency: false, audit: false };
  for (const [changeType, needsHeading] of Object.entries(isDesigned)) {
    const f = listed(t, { changeType });
    assert.deepEqual(errorsOf(f, '- Members are annoyed\n- [observed] They wait').map(([, line]) => line), [5, 6], changeType);
    const [[severity, , message], ...others] = f.found('# Research\n\n- Members are annoyed\n');
    assert.deepEqual([severity, others], [needsHeading ? 'error' : 'note', []], changeType);
    assert.match(message, /"## Findings"/);
    // With its class, a finding is checked wherever it stands.
    if (!needsHeading) assert.deepEqual(f.found('# Research\n\n- [assumed] Members are annoyed\n'), [], changeType);
  }
});

test('a document that is listed with another spelling of its path is listed', (t) => {
  const f = setup(t);
  f.edit('feature.json', (data) => {
    data.documents.push({ id: 'DOC-research-aaaa', kind: 'research', path: `./${f.file}`, deps: [] });
  });
  assert.deepEqual(f.found(findings('- [assumed] Fine')), []);
});

test('a document that is listed in capital letters is listed where both are the same file', (t) => {
  const f = setup(t);
  f.write(f.file, findings('- [assumed] Fine'));
  const other = f.file.replace('research.md', 'Research.md');
  if (!fs.existsSync(path.join(f.root, other))) return t.skip('Here these are two files');
  f.edit('feature.json', (data) => { data.documents.push({ id: 'DOC-research-aaaa', kind: 'research', path: other, deps: [] }); });
  assert.deepEqual(f.problems(), []);
});

test('a research.md that feature.json does not list is an error where a person signs it', (t) => {
  const [[severity, , message]] = setup(t).found(findings('- [assumed] Fine'));
  assert.equal(severity, 'error');
  assert.match(message, /feature\.json/);
  assert.deepEqual(setup(t, { changeType: 'bugfix' }).found('- Notes\n'), []);
});

test('the examples in the skill and in the guide to the formats pass', (t) => {
  const f = listed(t);
  for (const file of ['skills/ux/ux-research/references/example.md', 'skills/orchestration/using-ux-superpowers/references/file-formats.md']) {
    const blocks = [...fs.readFileSync(path.join(REPO, file), 'utf8').replaceAll('\r\n', '\n').matchAll(/^```md\n(.*?)^```$/gms)]
      .map(([, block]) => block).filter((block) => block.includes('## Findings'));
    assert.notEqual(blocks.length, 0, file);
    for (const block of blocks) assert.deepEqual(f.found(block).filter(([severity]) => severity === 'error'), [], file);
  }
});

test('a run for the shared files says nothing about a feature, and the examples have no errors', (t) => {
  const f = listed(t);
  f.write(f.file, '- Members are annoyed\n');
  assert.deepEqual(ofRule(lint(f.root, 'project')), []);
  for (const [folder, slug] of [['checkout', 'checkout'], ['room-booking', 'book-a-room']]) {
    const errors = ofRule(lint(path.join(REPO, 'examples', folder), slug)).filter(({ severity }) => severity === 'error');
    assert.deepEqual(errors, [], folder);
  }
});

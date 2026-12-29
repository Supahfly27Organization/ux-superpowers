'use strict';

// How the log of edits is kept: one file for each edited file, beside what older versions of the plugin wrote.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { hashDefinition, loadFeature } = require('../scripts/lib/artifacts.cjs');
const { appendEvent, authorship, editLog, readEvents } = require('../scripts/lib/events.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { handle } = require('../scripts/hooks/post-tool-use.cjs');
const { authorsOf, makeNode } = require('./helpers.cjs');
const { at, edit, eventsOf, hook, review, setup } = require('./hooks-helpers.cjs');

const FORM = 'src/PayForm.tsx';
const YESTERDAY = '2026-12-27T10:00:00.000Z';
const FLOW = 'FLOW-pay-aaaa';
const SCREEN = 'SCR-pay-aaaa';

const eventsDir = ({ root }) => path.join(root, '.ux-superpowers/events');
const dayOf = (time) => `events-${time.slice(0, 10).replaceAll('-', '')}.jsonl`;
const lineOf = (event) => `\n${JSON.stringify({ schema: 'ux/event@1', type: 'artifact.revised', ...event })}\n`;

/** Adds events the way older versions of the plugin wrote them: all of a day in one file, with all definitions. */
function logInOldForm(project, events) {
  fs.mkdirSync(eventsDir(project), { recursive: true });
  for (const [day, list] of Map.groupBy(events, (event) => dayOf(event.at))) {
    fs.appendFileSync(path.join(eventsDir(project), day), list.map(lineOf).join(''));
  }
}

const nodesOf = ({ root }) => loadFeature(root, 'checkout').nodes;
const ownOf = (project, id) => nodesOf(project).get(id).own;
/** What an edit of screens.json logs about the version on disk. */
function versionOf(project, changed) {
  const held = [...nodesOf(project).values()].filter(({ file }) => file === `${project.dir}/screens.json`);
  return {
    sha256: hashFile(at(project, `${project.dir}/screens.json`)),
    nodes: Object.fromEntries(changed.map((id) => [id, ownOf(project, id)])),
    definitions: Object.fromEntries(held.map(({ id, data }) => [id, hashDefinition(data)])),
  };
}
const by = (id) => ({ type: 'agent', id });

/** Runs the hook after an edit in this process. Returns the files of the log that it read. */
function readBy(t, project, rel, content) {
  const { root } = project;
  const before = project.read(rel);
  project.write(rel, content);
  const read = t.mock.method(fs, 'readFileSync');
  const file = at(project, rel);
  handle({ session_id: 's', agent_id: 'new', tool_response: { originalFile: before } }, { places: [{ root, files: [file] }] });
  const names = read.mock.calls.map(({ arguments: [name] }) => String(name)).filter((name) => name.startsWith(eventsDir(project)));
  read.mock.restore();
  return [...new Set(names)].map((name) => path.relative(eventsDir(project), name));
}

test('an edit with 50,000 old events reads only the log of its file', (t) => {
  const project = setup(t);
  const files = path.join(eventsDir(project), 'files');
  fs.mkdirSync(files, { recursive: true });
  for (let i = 0; i < 50; i += 1) {
    const subject = `src/Part${i}.tsx`;
    const line = lineOf({ id: `e-${i}`, at: YESTERDAY, subject, actor: by('old'), data: { sha256: 'x' } });
    fs.writeFileSync(editLog(project.root, subject), line.repeat(1000));
  }
  const agent = lineOf({ type: 'agent.started', at: YESTERDAY, actor: by('old'), data: {} });
  fs.writeFileSync(path.join(eventsDir(project), 'other.jsonl'), agent.repeat(1000));
  const own = path.relative(eventsDir(project), editLog(project.root, FORM));
  for (const n of [1, 2]) assert.deepEqual(readBy(t, project, FORM, `export const n = ${n};\n`), [own]);
  const screens = project.read(`${project.dir}/screens.json`);
  assert.deepEqual(readBy(t, project, `${project.dir}/screens.json`, screens.replace('"title": "SCR', '"title": "The SCR')),
    [path.relative(eventsDir(project), editLog(project.root, `${project.dir}/screens.json`))]);
  assert.equal(readEvents(project.root).length, 51_003);
});

test('events in the old form are read until the file has a log of its own, and then only newer days', (t) => {
  const project = setup(t);
  const days = ['2026-12-20', '2026-12-21', '2026-12-22'].map((day) => `${day}T10:00:00.000Z`);
  logInOldForm(project, days.map((time, i) => ({
    at: time, subject: i === 1 ? FORM : 'src/Other.tsx', actor: by('old'), data: { sha256: hashFile(at(project, FORM)) },
  })));
  const own = path.relative(eventsDir(project), editLog(project.root, FORM));
  assert.deepEqual(readBy(t, project, FORM, 'export const n = 1;\n'), [own, dayOf(days[2]), dayOf(days[1])]);
  assert.deepEqual(eventsOf(project).filter(({ subject }) => subject === FORM).map(({ actor }) => actor.id), ['old', 'new']);
  assert.deepEqual(readBy(t, project, FORM, 'export const n = 2;\n'), [own]);

  // A session from before the update goes on writing. Its last version counts, so nothing is unseen.
  project.write(FORM, 'export const n = 3;\n');
  const later = new Date(Date.now() + 60_000).toISOString();
  logInOldForm(project, [{ at: later, subject: FORM, actor: by('old'), data: { sha256: hashFile(at(project, FORM)) } }]);
  assert.deepEqual(readBy(t, project, FORM, 'export const n = 4;\n').sort(), [dayOf(later), own].sort());
  assert.ok(eventsOf(project).every(({ actor }) => actor));
});

test('a definition is stored only when it changed, and readers get all of them', async (t) => {
  const project = setup(t);
  const screens = `${project.dir}/screens.json`;
  const log = () => fs.readFileSync(editLog(project.root, screens), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).data);
  const save = async (change) => {
    const before = project.read(screens);
    change();
    await edit(project, screens, undefined, { agent_id: 'a', tool_response: { originalFile: before } });
    assert.deepEqual(eventsOf(project).at(-1).data.definitions, versionOf(project, []).definitions);
  };
  await save(() => project.editNode('screens.json', FLOW, { title: 'One' }));
  await save(() => project.editNode('screens.json', FLOW, { title: 'Two' }));
  await save(() => project.addNodes('screens.json', [makeNode('FLOW-more-aaaa')]));
  await save(() => project.removeNode('screens.json', 'FLOW-more-aaaa'));
  await save(() => project.edit('screens.json', (data) => data.nodes.reverse()));
  assert.deepEqual(log().map(({ definitions }) => definitions && Object.keys(definitions)),
    [[FLOW, SCREEN], [FLOW], ['FLOW-more-aaaa'], ['FLOW-more-aaaa'], undefined]);
});

test('two sessions that add to the same version both keep their definitions', (t) => {
  const project = setup(t);
  const log = (id, definitions) =>
    appendEvent(project.root, { type: 'artifact.revised', subject: 'a.json', actor: by(id), data: { sha256: id, definitions } });
  const file = editLog(project.root, 'a.json');
  log('first', { one: '1', two: '1' });
  const first = fs.readFileSync(file, 'utf8');
  log('left', { one: '2', two: '1' });
  const left = fs.readFileSync(file, 'utf8').slice(first.length);
  // The other session had read the log before that line was there.
  fs.writeFileSync(file, first);
  log('right', { one: '1', two: '2' });
  const right = fs.readFileSync(file, 'utf8').slice(first.length);
  fs.writeFileSync(file, first + left + right);
  assert.deepEqual(readEvents(project.root).map(({ data }) => data.definitions),
    [{ one: '1', two: '1' }, { one: '2', two: '1' }, { one: '1', two: '2' }]);

  // The next line does not depend on a line that a crash tore.
  fs.writeFileSync(file, first.slice(0, 40) + left);
  log('next', { one: '3', two: '1' });
  assert.deepEqual(readEvents(project.root).at(-1).data.definitions, { one: '3', two: '1' });
});

test('parallel edits of one file leave readable events with all definitions', async (t) => {
  const project = setup(t);
  const screens = `${project.dir}/screens.json`;
  await Promise.all(Array.from({ length: 12 }, (_, i) => edit(project, screens, undefined, { agent_id: `agent-${i}` })));
  const events = eventsOf(project);
  assert.equal(new Set(events.map(({ actor }) => actor.id)).size, 12);
  for (const { data } of events) assert.deepEqual(data.definitions, versionOf(project, []).definitions);
});

test('the authors of old work are still known after an update, in whichever order the sessions wrote', async (t) => {
  const project = setup(t);
  const screens = `${project.dir}/screens.json`;
  logInOldForm(project, [
    { at: YESTERDAY, type: 'agent.started', actor: by('reader'), data: { agentType: 'x' } },
    { at: YESTERDAY, subject: screens, actor: by('writer'), data: versionOf(project, [FLOW, SCREEN]) },
  ]);
  const covers = () => ({ [SCREEN]: ownOf(project, SCREEN) });
  assert.deepEqual(authorsOf(project.root, covers()), ['writer']);

  const saveAs = async (id, title) => {
    const before = project.read(screens);
    project.editNode('screens.json', SCREEN, { title });
    await edit(project, screens, undefined, { agent_id: id, tool_response: { originalFile: before } });
  };
  await saveAs('newer', 'New');
  assert.deepEqual(authorsOf(project.root, covers()), ['newer', 'writer']);
  // An older session does not know that edit: it calls the version unseen, and then logs its own. All authors
  // stay known, but the review is not independent for certain, because nobody can tell this from a real unseen edit.
  const seen = versionOf(project, [SCREEN]);
  project.editNode('screens.json', SCREEN, { title: 'Old session' });
  const time = new Date().toISOString();
  logInOldForm(project, [
    { at: time, subject: screens, data: seen },
    { at: time, subject: screens, actor: by('older'), data: versionOf(project, [SCREEN]) },
  ]);
  await saveAs('last', 'Last');
  assert.deepEqual(reviewed(project, SCREEN), { authors: ['last', 'newer', 'older', 'writer'], isUnknown: true });
  assert.ok(authorship(project.root, covers()).agents.has('reader'));

  // The reviewer from before the update counts too.
  assert.match((await review(project, 'writer')).stderr, /writer wrote part of what this review covers/);
  await hook(project, 'subagent-start', { agent_id: 'fresh', agent_type: 'reviewer' });
  assert.ok(authorship(project.root, {}).agents.has('fresh'));
});

test('a change through a shell is noticed against the last version of either form', async (t) => {
  const project = setup(t);
  const screens = `${project.dir}/screens.json`;
  logInOldForm(project, [{ at: YESTERDAY, subject: screens, actor: by('writer'), data: versionOf(project, [FLOW, SCREEN]) }]);
  project.editNode('screens.json', FLOW, { title: 'By a shell' });
  const before = project.read(screens);
  project.editNode('screens.json', SCREEN, { title: 'New' });
  await edit(project, screens, undefined, { agent_id: 'newer', tool_response: { originalFile: before } });
  const [, unseen, edited] = eventsOf(project);
  assert.deepEqual([unseen.actor, Object.keys(unseen.data.nodes)], [undefined, [FLOW]]);
  assert.deepEqual([edited.actor.id, Object.keys(edited.data.nodes)], ['newer', [SCREEN]]);
  assert.deepEqual(authorship(project.root, { [FLOW]: ownOf(project, FLOW) }).unknown, [FLOW]);
});

// ---- Whoever the log cannot name is never left out in silence

const reviewed = (project, id) => {
  const { authors, unknown } = authorship(project.root, { [id]: ownOf(project, id) });
  return { authors, isUnknown: unknown.length > 0 };
};
/** Saves an artifact file in this process as this agent. */
function save(project, name, id, change) {
  const rel = `${project.dir}/${name}`;
  const before = project.read(rel);
  change();
  handle({ session_id: 's', agent_id: id, tool_response: { originalFile: before } },
    { places: [{ root: project.root, files: [at(project, rel)] }] });
}
/** Changes the lines of a log, without the empty ones. */
function rewrite(file, change) {
  const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
  fs.writeFileSync(file, change(lines).map((line) => `\n${line}\n`).join(''));
}
const tear = ([first, ...others]) => [first.slice(0, 60), ...others];
const moveFlow = (project, node) => {
  save(project, 'requirements.json', 'mover', () => project.removeNode('requirements.json', node.id));
  save(project, 'design.json', 'mover', () => project.addNodes('design.json', [node]));
};

test('the writer of a node that was moved stays an author when the clock is set back', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-29T10:05:00Z') });
  const project = setup(t);
  const node = makeNode('FLOW-new-aaaa');
  save(project, 'requirements.json', 'writer', () => project.addNodes('requirements.json', [node]));
  t.mock.timers.setTime(Date.parse('2026-12-29T09:55:00Z'));
  moveFlow(project, node);
  assert.deepEqual(reviewed(project, node.id), { authors: ['mover', 'writer'], isUnknown: false });
});

test('the same holds in the old form, when the clock is set back to the day before', (t) => {
  const project = setup(t);
  const data = versionOf(project, [SCREEN]);
  logInOldForm(project, [
    { at: '2026-12-28T00:05:00.000Z', subject: `${project.dir}/design.json`, actor: by('writer'), data },
    { at: '2026-12-27T23:55:00.000Z', subject: `${project.dir}/screens.json`, actor: by('mover'), data },
  ]);
  assert.deepEqual(reviewed(project, SCREEN).authors, ['mover', 'writer']);
});

test('a line without a time, or with a wrong one, moves no other line', (t) => {
  for (const line of ['{}', '{"type":"artifact.revised","at":"soon"}', '{"type":"artifact.revised","at":"9999-99-99T00:00:00Z"}']) {
    const project = setup(t);
    const node = makeNode('FLOW-new-aaaa');
    fs.mkdirSync(path.join(eventsDir(project), 'files'), { recursive: true });
    const log = editLog(project.root, `${project.dir}/requirements.json`);
    fs.writeFileSync(log, `\n${line}\n`);
    save(project, 'requirements.json', 'writer', () => project.addNodes('requirements.json', [node]));
    moveFlow(project, node);
    assert.deepEqual(reviewed(project, node.id).authors, ['mover', 'writer']);
    const subjects = eventsOf(project).filter(({ actor }) => actor).map(({ subject }) => path.basename(subject));
    assert.deepEqual(subjects, ['requirements.json', 'requirements.json', 'design.json']);
  }
});

/** Five edits of screens.json. The second and the fourth do not touch the screen, and the third leaves a broken file. */
function editFiveTimes(project) {
  const change = (id, title) => () => project.editNode('screens.json', id, { title });
  save(project, 'screens.json', 'first', change(SCREEN, 'One'));
  save(project, 'screens.json', 'second', change(FLOW, 'Two'));
  const good = project.read(`${project.dir}/screens.json`);
  save(project, 'screens.json', 'breaker', () => project.write(`${project.dir}/screens.json`, `${good}]`));
  save(project, 'screens.json', 'fixer', () => project.write(`${project.dir}/screens.json`, good.replace('Two', 'Three')));
  save(project, 'screens.json', 'late', change(SCREEN, 'Four'));
  return editLog(project.root, `${project.dir}/screens.json`);
}

test('an edit that left a broken file counts when the line that its definitions build on is damaged', (t) => {
  const project = setup(t);
  const log = editFiveTimes(project);
  const all = reviewed(project, SCREEN);
  assert.deepEqual(all, { authors: all.authors, isUnknown: false });
  for (const name of ['first', 'breaker', 'late']) assert.ok(all.authors.includes(name), name);

  rewrite(log, tear);
  const { authors, isUnknown } = reviewed(project, SCREEN);
  assert.ok(authors.includes('breaker'));
  assert.ok(isUnknown); // Nobody can tell who wrote the line.
  // The next version is written in full, so it does not build on what is missing.
  save(project, 'screens.json', 'after', () => project.editNode('screens.json', FLOW, { title: 'Five' }));
  assert.deepEqual(eventsOf(project).at(-1).data.definitions, versionOf(project, []).definitions);
  assert.equal(eventsOf(project).at(-1).isIncomplete, undefined);
});

test('a damaged line is an edit by somebody unknown, also of a node that has left the file', (t) => {
  const project = setup(t);
  const node = makeNode('FLOW-new-aaaa');
  project.write(`${project.dir}/design.json`, { schema: 'ux/nodes@1', nodes: [] });
  const add = (title) => () => project.edit('design.json', (data) => { data.nodes = [{ ...node, title }]; });
  save(project, 'design.json', 'writer', add('One'));
  save(project, 'design.json', 'mover', () => project.edit('design.json', (data) => { data.nodes = []; }));
  save(project, 'screens.json', 'mover', () => project.addNodes('screens.json', [{ ...node, title: 'One' }]));
  assert.deepEqual(reviewed(project, node.id), { authors: ['mover', 'writer'], isUnknown: false });
  rewrite(editLog(project.root, `${project.dir}/design.json`), tear);
  assert.ok(reviewed(project, node.id).isUnknown);
});

test('a damaged line makes only what it can be about unknown', (t) => {
  const project = setup(t);
  save(project, 'screens.json', 'writer', () => project.editNode('screens.json', SCREEN, { title: 'One' }));
  save(project, 'requirements.json', 'other', () => project.editNode('requirements.json', 'REQ-pay-aaaa', { title: 'One' }));
  assert.equal(reviewed(project, 'REQ-pay-aaaa').isUnknown, false);
  // A crash tears the last line, so no other builds on it.
  fs.appendFileSync(editLog(project.root, `${project.dir}/requirements.json`), '\n{"schema":"ux/event@1","id":"0');
  assert.ok(reviewed(project, 'REQ-pay-aaaa').isUnknown);
  assert.deepEqual(reviewed(project, SCREEN), { authors: ['writer'], isUnknown: false });

  // In the old form a line can be about any file, unless it still says that it is no edit.
  const day = path.join(eventsDir(project), dayOf(YESTERDAY));
  fs.writeFileSync(day, '\n{"schema":"ux/event@1","type":"agent.started","at":"20\n');
  assert.equal(reviewed(project, SCREEN).isUnknown, false);
  for (const line of ['{"schema":"ux/event@1","type":"artifact.rev', '\0\0\0', '{}']) {
    fs.writeFileSync(day, `\n${line}\n`);
    assert.deepEqual(reviewed(project, SCREEN), { authors: ['writer'], isUnknown: true });
  }
});

test('an old line that is no JSON does not stop an edit', (t) => {
  const project = setup(t);
  fs.mkdirSync(eventsDir(project), { recursive: true });
  const day = path.join(eventsDir(project), dayOf(YESTERDAY));
  fs.writeFileSync(day, `\n{"type":"artifact.revised","at":"${YESTERDAY}","subject":"src/\0\u0001","data":{}}\n`);
  readBy(t, project, FORM, 'export const n = 1;\n');
  assert.equal(eventsOf(project).at(-1).actor.id, 'new');
});

test('a version that an old session calls unseen has an unknown author', (t) => {
  // Its content was logged, but whoever put it back was not.
  const project = setup(t);
  const screens = `${project.dir}/screens.json`;
  const versions = ['One', 'Two', 'One'].map((title) => {
    if (title) project.editNode('screens.json', SCREEN, { title });
    return versionOf(project, [SCREEN]);
  });
  const log = (id, data) => appendEvent(project.root, { type: 'artifact.revised', subject: screens, actor: by(id), data });
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-29T10:00:00Z') });
  log('writer', versions[0]);
  t.mock.timers.setTime(Date.parse('2026-12-29T10:06:00Z'));
  log('editor', versions[1]);
  // The clock was set back in between.
  logInOldForm(project, [{ at: '2026-12-29T10:03:00.000Z', subject: screens, data: versions[2] }]);
  assert.deepEqual(reviewed(project, SCREEN), { authors: ['editor', 'writer'], isUnknown: true });
});

test('a damaged line can be about any file when its log names more than one', (t) => {
  // Names that differ only in case share a log. On Linux they are two files.
  const project = setup(t);
  project.write('src/pay.tsx', 'export {};\n');
  const data = { sha256: hashFile(at(project, 'src/pay.tsx')) };
  for (const [subject, id] of [['src/Pay.tsx', 'other'], ['src/pay.tsx', 'writer'], ['src/pay.tsx', 'last']]) {
    appendEvent(project.root, { type: 'artifact.revised', subject, actor: by(id), data });
  }
  rewrite(editLog(project.root, 'src/pay.tsx'), ([first, second, third]) => [first, second.slice(0, 50), third]);
  assert.deepEqual(eventsOf(project).filter(({ type }) => type === 'lost').map(({ subject }) => subject), [undefined]);
  assert.deepEqual(authorship(project.root, {}, ['src/pay.tsx']).unknown, ['src/pay.tsx']);
});

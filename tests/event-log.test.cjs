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

  const save = async (id, title) => {
    const before = project.read(screens);
    project.editNode('screens.json', SCREEN, { title });
    await edit(project, screens, undefined, { agent_id: id, tool_response: { originalFile: before } });
  };
  await save('newer', 'New');
  // An older session does not know that edit: it calls the version unseen, and then logs its own.
  const seen = versionOf(project, [SCREEN]);
  project.editNode('screens.json', SCREEN, { title: 'Old session' });
  const time = new Date().toISOString();
  logInOldForm(project, [
    { at: time, subject: screens, data: seen },
    { at: time, subject: screens, actor: by('older'), data: versionOf(project, [SCREEN]) },
  ]);
  assert.deepEqual(authorsOf(project.root, covers()), ['newer', 'older', 'writer']);
  await save('last', 'Last');
  assert.deepEqual(authorsOf(project.root, covers()), ['last', 'newer', 'older', 'writer']);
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

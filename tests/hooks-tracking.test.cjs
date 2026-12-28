'use strict';

const { describe, it, test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { deriveFeature } = require('../scripts/lib/derive.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { placeOf } = require('../scripts/hooks/shared.cjs');
const { makeProject, makeApprovedFeature } = require('./helpers.cjs');
const {
  PLUGIN, DOCS, start, hook, at, contextOf, denialOf, beforeEdit, edit, stop, setup, setupEdited, review, patchOf,
  eventsOf, assertNothingAllowed,
} = require('./hooks-helpers.cjs');

describe('hooks', { concurrency: 8 }, () => {
  // ---- PostToolUse

  it('an edit is logged with its author, and as created or revised', async (t) => {
    const project = setup(t);
    const rel = `${project.dir}/screens.json`;
    await edit(project, rel, undefined, { tool_name: 'Write', tool_response: { type: 'create' }, agent_id: 'agent-7' });
    await edit(project, rel, undefined, { tool_response: { type: 'update' } });
    const [created, revised] = eventsOf(project);
    const { nodes } = JSON.parse(project.read(rel));
    assert.equal(created.type, 'artifact.created');
    assert.equal(created.subject, rel);
    assert.equal(created.feature, 'checkout');
    assert.deepEqual(created.actor, { type: 'agent', id: 'agent-7' });
    assert.match(created.data.sha256, /^[0-9a-f]{64}$/);
    assert.deepEqual(Object.keys(created.data.nodes), nodes.map(({ id }) => id));
    assert.equal(revised.type, 'artifact.revised');
    assert.deepEqual(revised.actor, { type: 'agent', id: 'main:s-1' });
    // A file that is gone again has no content to log.
    assert.equal(await edit(project, 'src/Gone.tsx'), null);
    assert.equal(eventsOf(project).length, 2);
  });

  it('a reviewer who edited the artifact or its prototype through the hook is refused by ux evidence', async (t) => {
    const project = setup(t);
    const { dir } = project;
    const files = [`${dir}/screens.json`, `${dir}/design.json`, 'prototype/pay.html'];
    await Promise.all(files.map((rel) => edit(project, rel, undefined, { agent_id: 'author' })));
    // These two only read. "invented" never existed.
    const started = await Promise.all(['other', 'third'].map((id) =>
      hook(project, 'subagent-start', { agent_id: id, agent_type: 'reviewer' })));
    assert.deepEqual(started, [null, null]);
    const count = eventsOf(project).length;
    assert.equal(await hook(project, 'subagent-start', { agent_type: 'reviewer' }), null);
    assert.equal(eventsOf(project).length, count);
    const [author, other, invented] = await Promise.all(['author', 'other', 'invented'].map((id) => review(project, id)));
    assert.equal(author.exit, 1);
    assert.match(author.stderr, /author wrote part of what this review covers/);
    assert.match(other.stdout, /reviewer: verified/);
    assert.match(invented.stdout, /reviewer: unverified, because the event log has no agent invented/);

    // An edit of the prototype file changes its PROTO node, so that author counts too.
    await edit(project, 'prototype/pay.html', '<form>Pay now</form>\n', { agent_id: 'other' });
    const [late, third] = await Promise.all([review(project, 'other'), review(project, 'third')]);
    assert.equal(late.exit, 1, late.stdout);
    assert.match(third.stdout, /reviewer: verified/);
  });

  it('an edit makes its author responsible for what it changed, and for nothing else', async (t) => {
    const project = setup(t);
    const { dir } = project;
    const rel = `${dir}/screens.json`;
    const change = (name, id, fields, response) => {
      const before = project.read(`${dir}/${name}`);
      project.editNode(name, id, fields);
      return response(before, project.read(`${dir}/${name}`));
    };
    // Nobody logged this file before, so who wrote the screen in it is not known.
    const flow = change('screens.json', 'FLOW-pay-aaaa', { title: 'Pay' }, (before) => ({ originalFile: before }));
    await edit(project, rel, undefined, { agent_id: 'a', tool_response: flow });
    const first = eventsOf(project).at(-1);
    assert.deepEqual(Object.keys(first.data.nodes), ['FLOW-pay-aaaa']);

    // Claude Code can leave out the content and give only the changed lines.
    const screen = change('screens.json', 'SCR-pay-aaaa', { title: 'Pay' }, (before, after) =>
      ({ originalFile: null, structuredPatch: patchOf(before, after) }));
    await edit(project, rel, undefined, { agent_id: 'b', tool_response: screen });
    assert.deepEqual(Object.keys(eventsOf(project).at(-1).data.nodes), ['SCR-pay-aaaa']);

    // The rest of the design has an author, so only the flow keeps "a" apart from the screen.
    await Promise.all([`${dir}/design.json`, 'prototype/pay.html'].map((file) => edit(project, file, undefined, { agent_id: 'b' })));
    const [writer, other] = await Promise.all([review(project, 'b'), review(project, 'a')]);
    assert.equal(writer.exit, 1);
    assert.match(other.stdout, /reviewer: verified/);

    // Notes are not part of what is reviewed.
    const notes = change('screens.json', 'FLOW-pay-aaaa', { notes: 'x' }, (before) => ({ originalFile: before }));
    await edit(project, rel, undefined, { agent_id: 'c', tool_response: notes });
    assert.equal(eventsOf(project).at(-1).data.nodes, undefined);

    // Without a change there is nothing to answer for.
    const count = eventsOf(project).length;
    await edit(project, rel, undefined, { agent_id: 'c', tool_response: { originalFile: project.read(rel) } });
    assert.equal(eventsOf(project).length, count);
  });

  it('a new file and a patch that does not fit count as wholly written by the editor', async (t) => {
    const project = setup(t);
    const rel = `${project.dir}/screens.json`;
    await edit(project, rel, undefined, { tool_response: { type: 'create', originalFile: null, structuredPatch: [] } });
    const text = project.read(rel);
    await edit(project, rel, undefined, { tool_response: { structuredPatch: patchOf(text, `${text}\nmore`) } });
    assert.equal(eventsOf(project).length, 2);
    for (const { data } of eventsOf(project)) assert.deepEqual(Object.keys(data.nodes), ['FLOW-pay-aaaa', 'SCR-pay-aaaa']);
  });

  it('a feature is named as its folder is spelled on disk', { skip: process.platform === 'linux' && 'case matters here' }, async (t) => {
    const project = setup(t);
    const rel = `${DOCS}/features/CHECKOUT`;
    assert.match(denialOf(await beforeEdit(project, `${rel}/decisions/x.json`)), /request checkout /);
    await edit(project, `${rel}/screens.json`);
    assert.equal(eventsOf(project)[0].feature, 'checkout');
    // Also without the help of the real path, which a linked docs folder outside the project does not give.
    assert.equal(placeOf(project.root, `${rel}/screens.json`).owner, 'checkout');
  });

  it('an edit of a verified UI file names the evidence that is out of date, once', async (t) => {
    const project = setup(t, { make: makeApprovedFeature });
    assert.equal(await edit(project, 'src/PayForm.tsx'), null);
    const text = contextOf(await edit(project, 'src/PayForm.tsx', 'export const PayForm = () => 2;\n'));
    assert.match(text, /"src\/PayForm\.tsx".*engineering-tests, frontend-review, ux-verification.*status checkout/s);
    assert.equal(await edit(project, 'src/PayForm.tsx', 'export const PayForm = () => 3;\n'), null);
  });

  it('for a file that no component lists, the note names the command that covers it', async (t) => {
    const project = setup(t, { make: makeApprovedFeature });
    const files = ['src/PayForm.tsx', 'src/posts.$id.tsx', 'src/b.tsx'];
    for (const file of files.slice(1)) project.write(file, 'a\n');
    const sources = Object.fromEntries(files.map((file) => [file, hashFile(at(project, file))]));
    project.prove('engineering-tests', { sources });
    const text = contextOf(await edit(project, files[1], 'b\n'));
    // Older evidence keeps the feature verified, so the status has nothing to say.
    assert.equal(deriveFeature(project.root, 'checkout').checkpoints.verified.status, 'passed');
    assert.doesNotMatch(text, /status checkout/);
    assert.match(text, /out of date: engineering-tests\..*No component lists/s);
    assert.ok(text.endsWith("evidence checkout engineering-tests --verdict <verdict> --source 'src/posts.$id.tsx' --by <role>:<agent-id>"), text);
  });

  it('evidence that failed, or was renewed since, is not called out of date', async (t) => {
    const project = setup(t, { make: makeApprovedFeature });
    project.prove('engineering-tests', { verdict: 'fail' });
    project.write('src/PayForm.tsx', 'export const PayForm = () => 2;\n');
    project.prove('frontend-review');
    const text = contextOf(await edit(project, 'src/PayForm.tsx'));
    assert.match(text, /out of date: ux-verification\./);
  });

  it('outdated evidence is named for the owner and not for a redesign that claims the file', async (t) => {
    const project = setup(t, { make: makeApprovedFeature });
    project.write(`${DOCS}/features/a-redesign/feature.json`, {
      schema: 'ux/feature@1', slug: 'a-redesign', title: 'R', changeType: 'redesign', sources: ['src/**'], documents: [],
    });
    const sources = { 'src/PayForm.tsx': hashFile(at(project, 'src/PayForm.tsx')) };
    project.prove('engineering-tests', { covers: {}, sources }, 'a-redesign');
    const text = contextOf(await edit(project, 'src/PayForm.tsx', 'export const PayForm = () => 2;\n'));
    assert.match(text, /checkout/);
    assert.doesNotMatch(text, /a-redesign/);
  });

  it('24 parallel PostToolUse calls leave 24 readable events, and the stop counter survives them', async (t) => {
    const project = await setupEdited(t, { config: { enforcement: 'block' } });
    assert.equal((await stop(project)).decision, 'block');
    await Promise.all(Array.from({ length: 24 }, (_, i) =>
      edit(project, `src/Part${i}.tsx`, `export const n = ${i};\n`, { agent_id: `agent-${i}` })));
    const parallel = eventsOf(project).filter(({ actor }) => /^agent-\d+$/.test(actor.id));
    assert.equal(new Set(parallel.map(({ subject }) => subject)).size, 24);
    assert.equal((await stop(project)).decision, 'block');
    assert.equal(await stop(project), null);
  });
});

// ---- Without a process

test('processes that take turns at the same time never take more than there are', async (t) => {
  const project = makeProject();
  t.after(project.cleanup);
  const rounds = 60;
  const at = Date.now() + 500;
  const program = `
    const { takeTurn } = require(${JSON.stringify(path.join(PLUGIN, 'scripts/lib/session.cjs'))});
    const won = [];
    for (let i = 0; i < ${rounds}; i += 1) {
      while (Date.now() < ${at} + i * 15);
      if (takeTurn(${JSON.stringify(project.root)}, 's-1', 'round ' + i, 2)) won.push(i);
    }
    console.log(JSON.stringify(won));`;
  const results = await Promise.all(Array.from({ length: 4 }, () => start(['-e', program], project.root, '')));
  const won = results.flatMap(({ stdout, stderr }) => (assert.equal(stderr, ''), JSON.parse(stdout)));
  const perRound = Array.from({ length: rounds }, (_, i) => won.filter((round) => round === i).length);
  assert.deepEqual(perRound, Array(rounds).fill(2));
});

// ---- What was printed

test('no event ever prints permissionDecision "allow" or updatedInput', () => {
  assertNothingAllowed(4);
});

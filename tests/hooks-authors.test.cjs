'use strict';

const { describe, it, test } = require('node:test');
const assert = require('node:assert/strict');
const { hashFile, hashLoosely, normalizeText, sha256 } = require('../scripts/lib/hash.cjs');
const { hashDefinition, loadFeature } = require('../scripts/lib/artifacts.cjs');
const { appendEvent } = require('../scripts/lib/events.cjs');
const { authorsOf, makeNode } = require('./helpers.cjs');
const { hook, at, edit, setup, review, eventsOf, assertNothingAllowed } = require('./hooks-helpers.cjs');

describe('hooks', { concurrency: 8 }, () => {
  it('the repair of a file that could not be used counts for all of its nodes', async (t) => {
    const project = setup(t);
    const rel = `${project.dir}/screens.json`;
    const good = project.read(rel);
    project.editNode('screens.json', 'SCR-pay-aaaa', { deps: 'none' });
    const bad = project.read(rel);
    await edit(project, rel, undefined, { agent_id: 'a', tool_response: { type: 'create', originalFile: null } });
    assert.equal(eventsOf(project)[0].data.nodes, undefined);
    await edit(project, rel, good, { agent_id: 'a', tool_response: { originalFile: bad } });
    assert.deepEqual(Object.keys(eventsOf(project)[1].data.nodes), ['FLOW-pay-aaaa', 'SCR-pay-aaaa']);
  });

  it('a change that no hook saw has no known author', async (t) => {
    const project = setup(t);
    project.passUpTo('handoff');
    const { dir } = project;
    const screens = `${dir}/screens.json`;
    const form = 'src/PayForm.tsx';
    const pay = 'prototype/pay.html';
    const asLead = (rel, before) =>
      edit(project, rel, undefined, { agent_id: 'lead', tool_response: { originalFile: before } });
    // The lead writes everything, and two others only exist.
    for (const rel of [screens, `${dir}/design.json`, `${dir}/handoff.json`, pay, form]) await edit(project, rel, undefined, { agent_id: 'lead' });
    for (const id of ['r', 'other']) await hook(project, 'subagent-start', { agent_id: id, agent_type: 'reviewer' });

    // Edits that follow each other without a gap add nothing.
    const seen = project.read(form);
    project.write(form, 'export const PayForm = () => 1;\n');
    const seenScreens = project.read(screens);
    project.editNode('screens.json', 'FLOW-pay-aaaa', { title: 'Pay' });
    await asLead(form, seen);
    await asLead(screens, seenScreens.replaceAll('\n', '\r\n'));
    assert.ok(eventsOf(project).every(({ actor }) => actor));
    for (const check of ['ux-critique', 'frontend-review']) {
      assert.match((await review(project, 'other', check)).stdout, /reviewer: verified/);
    }

    // Now "r" writes through a shell, and the lead edits a little afterwards.
    project.write(form, 'export const PayForm = () => 2;\n');
    const shellForm = project.read(form);
    project.write(form, 'export const PayForm = () => 3;\n');
    await asLead(form, shellForm);
    project.editNode('screens.json', 'SCR-pay-aaaa', { title: 'By r' });
    const shellScreens = project.read(screens);
    project.editNode('screens.json', 'SCR-pay-aaaa', { title: 'By r!' });
    await asLead(screens, shellScreens);
    const unseen = eventsOf(project).filter(({ actor }) => !actor);
    assert.deepEqual(unseen.map(({ subject }) => subject), [form, screens]);
    assert.equal(unseen[0].data.sha256, sha256(normalizeText(shellForm)));
    assert.deepEqual(Object.keys(unseen[1].data.nodes), ['SCR-pay-aaaa']);
    for (const check of ['ux-critique', 'frontend-review']) {
      assert.match((await review(project, 'r', check)).stdout, /reviewer: unverified/);
    }

    project.write(pay, '<form>r</form>\n');
    project.write(pay, '<form>lead</form>\n');
    await asLead(pay, '<form>r</form>\n');
    assert.deepEqual([eventsOf(project).at(-2).actor, eventsOf(project).at(-2).subject], [undefined, pay]);
  });

  it('a formatter is not an unknown author, and a changed word is', async (t) => {
    // What A writes, how a formatter leaves it, with other indentation only, and with another word.
    const texts = {
      'src/PayForm.tsx': (n, form) => ({
        plain: `export const PayForm = (a) => {\n  return pay(a, 'now', ${n})\n}\n`,
        formatted: `export const PayForm = a => {\n    return pay(\n        a,\n        "now",\n        ${n},\n    );\n};\n`,
        indented: `export const PayForm = (a) => {\n\treturn pay(a, 'now', ${n})\n}\n`,
        reworded: `export const PayForm = (a) => {\n  return pay(a, 'later', ${n})\n}\n`,
        pulled: `export const Other = ${n};\n`,
      })[form],
      'prototype/pay.html': (n, form) => ({
        plain: `<form class='pay'><b>Pay ${n}</b></form>\n`,
        formatted: `<form class="pay">\n  <b>Pay ${n}</b>\n</form>\n`,
        indented: `  <form class='pay'><b>Pay ${n}</b></form>\n`,
        reworded: `<form class='pay'><b>Later ${n}</b></form>\n`,
        pulled: `<main>${n}</main>\n`,
      })[form],
    };
    const again = ['A', 'A', 'A', 'A'];
    const cases = [
      [['A'], 'verified'],
      [['A', 'formatted'], 'verified'],
      [['A', 'formatted', 'A'], 'verified'],
      [['A', 'formatted', 'A', 'formatted'], 'verified'],
      [['A', 'formatted', 'A', ...again], 'verified'],
      [['A', 'indented', 'A'], 'verified'],
      [['A', 'reworded'], 'unverified'],
      [['A', 'reworded', 'A'], 'unverified'],
      [['A', 'pulled', 'A'], 'unverified'],
      [['A', 'reworded', 'formatted', 'A', 'formatted'], 'unverified'],
    ];
    const verdicts = {};
    const run = async (rel, steps) => {
      const project = setup(t);
      project.passUpTo('handoff');
      const files = ['screens.json', 'design.json', 'handoff.json'].map((name) => `${project.dir}/${name}`);
      for (const file of files) await edit(project, file, undefined, { agent_id: 'lead' });
      await hook(project, 'subagent-start', { agent_id: 'q', agent_type: 'reviewer' });
      let n = 0;
      let word = 'plain'; // What is changed by hand stays in the file.
      for (const step of steps) {
        const before = project.read(rel);
        if (step === 'A') {
          n += 1;
          // An edit changes the number and leaves the form of the file as it is.
          const content = n === 1 ? texts[rel](n, word) : before.replace(String(n - 1), String(n));
          await edit(project, rel, content, { agent_id: 'a', tool_response: { originalFile: n === 1 ? null : before } });
        } else if (step === 'formatted' && word === 'reworded') {
          project.write(rel, before.replaceAll(' ', '  '));
        } else {
          project.write(rel, texts[rel](n, step));
          if (step === 'reworded') word = step;
        }
      }
      const check = rel.endsWith('.html') ? 'ux-critique' : 'frontend-review';
      const { stdout } = await review(project, 'q', check);
      const name = `${rel}: ${steps.join(', ')}`;
      const [, verdict, reason] = /reviewer: (\w+)(.*)/.exec(stdout);
      verdicts[name] = verdict;
      if (verdict === 'unverified') reasons.push([rel, reason]);
    };
    const reasons = [];
    for (const rel of Object.keys(texts)) await Promise.all(cases.map(([steps]) => run(rel, steps)));
    const expected = Object.keys(texts).flatMap((rel) => cases.map(([steps, verdict]) => [`${rel}: ${steps.join(', ')}`, verdict]));
    assert.deepEqual(verdicts, Object.fromEntries(expected));
    for (const [rel, reason] of reasons) assert.ok(reason.includes(`without a logged author: ${rel}`), reason);
  });

  it('an event without a loose hash is treated as before', async (t) => {
    const project = setup(t);
    project.passUpTo('handoff');
    const rel = 'src/PayForm.tsx';
    await edit(project, `${project.dir}/handoff.json`, undefined, { agent_id: 'lead' });
    await hook(project, 'subagent-start', { agent_id: 'q', agent_type: 'reviewer' });
    appendEvent(project.root, {
      type: 'artifact.revised', subject: rel, actor: { type: 'agent', id: 'a' }, data: { sha256: hashFile(at(project, rel)) },
    });
    assert.match((await review(project, 'q', 'frontend-review')).stdout, /reviewer: verified/);
    const formatted = project.read(rel).replace('=> null', '=>  null');
    project.write(rel, formatted);
    assert.match((await review(project, 'q', 'frontend-review')).stdout, /reviewer: unverified/);
    await edit(project, rel, formatted.replace('null', '1'), { agent_id: 'a', tool_response: { originalFile: formatted } });
    assert.equal(eventsOf(project).filter(({ actor }) => !actor).length, 1);
  });

  it('whoever leaves an artifact file unusable is an author of its nodes', async (t) => {
    const project = setup(t);
    const rel = `${project.dir}/screens.json`;
    const others = [`${project.dir}/design.json`, 'prototype/pay.html'];
    const as = (id, content) => {
      const before = project.read(rel);
      return edit(project, rel, content, { agent_id: id, tool_response: { originalFile: before } });
    };
    const withFields = (id, fields) => {
      const data = JSON.parse(project.read(rel));
      Object.assign(data.nodes.find((node) => node.id === id), fields);
      return JSON.stringify(data);
    };
    for (const file of [rel, ...others]) await edit(project, file, undefined, { agent_id: 'writer' });
    // Neither of these is about the content of a node, through the hook or past it.
    await as('noter', withFields('SCR-pay-aaaa', { notes: 'x' }));
    await as('formatter', JSON.stringify(JSON.parse(project.read(rel)), null, 4));
    project.write(rel, withFields('FLOW-pay-aaaa', { notes: 'y' }));
    await as('writer', withFields('FLOW-pay-aaaa', { title: 'Pay' }));
    for (const id of ['noter', 'formatter']) assert.match((await review(project, id)).stdout, /reviewer: verified/, id);

    const good = withFields('SCR-pay-aaaa', { title: 'Other' });
    await as('breaker', good.replace('"nodes"', '"nodes'));
    assert.equal(eventsOf(project).at(-1).data.unreadable, true);
    await as('repairer', good);
    assert.equal(eventsOf(project).at(-1).data.unreadable, undefined);
    for (const id of ['breaker', 'repairer']) assert.match((await review(project, id)).stderr, new RegExp(`${id} wrote part`));
    assert.match((await review(project, 'noter')).stdout, /reviewer: verified/);

    // A node that came later is not theirs.
    const added = JSON.parse(project.read(rel));
    added.nodes.push(makeNode('SCR-late-aaaa', ['FLOW-pay-aaaa']));
    await as('writer', JSON.stringify(added));
    const { nodes } = loadFeature(project.root, 'checkout');
    assert.deepEqual(authorsOf(project.root, { 'SCR-late-aaaa': nodes.get('SCR-late-aaaa').own }), ['writer']);
    assert.deepEqual(authorsOf(project.root, { 'SCR-pay-aaaa': nodes.get('SCR-pay-aaaa').own }), ['breaker', 'repairer', 'writer']);
  });

  it('a change of notes past the hooks makes no node unknown', async (t) => {
    const project = setup(t);
    const rel = `${project.dir}/screens.json`;
    const change = async (id, fields) => {
      const before = project.read(rel);
      project.editNode('screens.json', id, fields);
      await edit(project, rel, undefined, { agent_id: 'a', tool_response: { originalFile: before } });
    };
    await change('FLOW-pay-aaaa', { title: 'Pay' }); // Nobody is known to have written the screen.
    project.editNode('screens.json', 'FLOW-pay-aaaa', { notes: 'x' });
    await change('SCR-pay-aaaa', { title: 'Pay' });
    const { own } = loadFeature(project.root, 'checkout').nodes.get('SCR-pay-aaaa');
    assert.deepEqual(authorsOf(project.root, { 'SCR-pay-aaaa': own }), ['a']);
    // A node that somebody adds past the hooks is unknown, though.
    project.addNodes('screens.json', [makeNode('SCR-new-aaaa', ['FLOW-pay-aaaa'])]);
    await change('SCR-new-aaaa', { title: 'New' });
    const added = loadFeature(project.root, 'checkout').nodes.get('SCR-new-aaaa');
    assert.equal(authorsOf(project.root, { 'SCR-new-aaaa': added.own }), null);
  });

  it('a change of a node past the hooks counts, also when only spaces differ or the file was unusable', async (t) => {
    const make = async () => {
      const project = setup(t);
      const rel = `${project.dir}/screens.json`;
      project.editNode('screens.json', 'SCR-pay-aaaa', { title: 'Pay later' });
      await edit(project, rel, undefined, { agent_id: 'a' });
      const authors = () => authorsOf(project.root, {
        'SCR-pay-aaaa': loadFeature(project.root, 'checkout').nodes.get('SCR-pay-aaaa').own,
      });
      const asA = (before) => edit(project, rel, undefined, { agent_id: 'a', tool_response: { originalFile: before } });
      return { project, rel, authors, asA };
    };
    const spaces = await make();
    spaces.project.editNode('screens.json', 'SCR-pay-aaaa', { title: 'Paylater' });
    const joined = spaces.project.read(spaces.rel);
    spaces.project.editNode('screens.json', 'SCR-pay-aaaa', { title: 'Pay later.' });
    await spaces.asA(joined);
    assert.equal(spaces.authors(), null);

    const broken = await make();
    assert.deepEqual(broken.authors(), ['a']);
    await broken.asA(broken.project.read(broken.rel).replace('"nodes"', '"nodes'));
    assert.equal(eventsOf(broken.project).at(-2).data.unreadable, true);
    assert.equal(broken.authors(), null);

    // Only a file that should hold nodes can be unusable in this sense.
    for (const rel of ['src/PayForm.tsx', `${broken.project.dir}/feature.json`]) {
      await edit(broken.project, rel);
      assert.equal(eventsOf(broken.project).at(-1).data.unreadable, undefined, rel);
    }
  });

  it('text that is not exactly that of the file is no proof of an unseen change', async (t) => {
    const project = setup(t);
    const [before, after] = ['\tconst a = 1;\n', '\tconst a = 2;\n'];
    await edit(project, 'src/Tabs.tsx', before);
    const structuredPatch = [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ['-  const a = 1;', '+  const a = 2;'] }];
    await edit(project, 'src/Tabs.tsx', after, { tool_response: { originalFile: null, structuredPatch } });
    // With tabs, a change of a word is found all the same.
    await edit(project, 'src/Tabs.tsx', '\tconst a = 5;\n', { tool_response: { structuredPatch: [
      { oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ['-  const a = 4;', '+  const a = 5;'] },
    ] } });
    assert.equal(eventsOf(project).filter(({ actor }) => !actor).length, 1);
    const count = eventsOf(project).length;
    // Neither is text that was decoded wrongly, because the file is not in UTF-8.
    const latin = (text) => Buffer.from(text, 'latin1');
    await edit(project, 'src/Latin.tsx', latin('// \u00e9 1'));
    await edit(project, 'src/Latin.tsx', latin('// \u00e9 2'), { tool_response: { originalFile: '// \ufffd 1' } });
    assert.equal(eventsOf(project).length, count + 2);
    assert.equal(eventsOf(project).filter(({ actor }) => !actor).length, 1);
  });
});

test('the author log: which version a loose hash, a definition and an unusable file speak for', (t) => {
  const make = () => {
    const project = setup(t);
    const { root, dir } = project;
    const log = (id, subject, data) =>
      appendEvent(root, { type: 'artifact.revised', subject, actor: { type: 'agent', id }, data: { sha256: 'x', ...data } });
    const node = (id) => loadFeature(root, 'checkout').nodes.get(id);
    return { project, log, node, screens: `${dir}/screens.json`, authors: (covers) => authorsOf(root, covers) };
  };
  const form = 'src/PayForm.tsx';
  const looseOf = (text) => hashLoosely(Buffer.from(text));

  // The loose hash counts for the content of now, and only when it is that of the last version.
  const files = make();
  const now = files.project.read(form);
  const strict = hashFile(at(files.project, form));
  files.log('a', form, { loose: looseOf(now) });
  assert.deepEqual(files.authors({ [`file:${form}`]: strict }), ['a']);
  assert.equal(files.authors({ [`file:${form}`]: 'older' }), null);
  files.log('a', form, { loose: looseOf('something else') });
  assert.equal(files.authors({ [`file:${form}`]: strict }), null);

  // So does the definition of a prototype, whose files are looked at by themselves.
  const proto = make();
  const pay = proto.node('PROTO-pay-aaaa');
  const definitions = { [pay.id]: hashDefinition(pay.data) };
  proto.log('a', `${proto.project.dir}/design.json`, { nodes: { [pay.id]: 'x' }, definitions });
  proto.log('b', 'prototype/pay.html', { loose: looseOf(proto.project.read('prototype/pay.html')) });
  assert.deepEqual(proto.authors({ [pay.id]: pay.own }), ['a', 'b']);
  assert.equal(proto.authors({ [pay.id]: 'older' }), null);
  assert.notEqual(hashDefinition({ ...pay.data, files: ['other.html'] }), definitions[pay.id]);

  // An unusable file: the version before it, the version after it, or the file of now when nobody logged the repair.
  const screen = 'SCR-pay-aaaa';
  const had = { definitions: { [screen]: 'd' } };
  const later = (own) => ({ nodes: { [screen]: own }, ...had });
  const cases = {
    before: [['a', had], ['b', { unreadable: true }], ['c', { definitions: { other: 'd' } }]],
    after: [['b', { unreadable: true }], ['b2', { unreadable: true }]],
    neither: [['b', { unreadable: true }], ['c', { definitions: { other: 'd' } }]],
  };
  const found = Object.fromEntries(Object.entries(cases).map(([name, events]) => {
    const { log, node, screens, authors } = make();
    const { own } = node(screen);
    for (const [id, data] of [...events, ['d', later(own)]]) log(id, screens, data);
    return [name, authors({ [screen]: own })];
  }));
  assert.deepEqual(found, { before: ['b', 'd'], after: ['b', 'b2', 'd'], neither: ['d'] });
  const repaired = make();
  const { own } = repaired.node(screen);
  repaired.log('a', repaired.screens, later(own));
  repaired.log('b', repaired.screens, { unreadable: true });
  assert.deepEqual(repaired.authors({ [screen]: own }), ['a', 'b']);
  const first = make();
  first.log('b', first.screens, { unreadable: true });
  first.log('a', 'moved.json', { nodes: { [screen]: own } });
  assert.deepEqual(first.authors({ [screen]: own }), ['a', 'b']);

  assert.equal(looseOf('a\0'), null);
  assert.equal(hashLoosely(Buffer.from([0xe9, 0x31])), null);
});

// ---- What was printed

test('no event ever prints permissionDecision "allow" or updatedInput', () => {
  assertNothingAllowed(0);
});

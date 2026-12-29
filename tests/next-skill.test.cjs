'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { deriveFeature } = require('../scripts/lib/derive.cjs');
const { CHECKPOINTS } = require('../scripts/lib/gates.cjs');
const { canonicalJson, sha256 } = require('../scripts/lib/hash.cjs');
const { availableSkillFor, skillFor } = require('../scripts/lib/next-skill.cjs');
const { createRequest } = require('../scripts/lib/requests.cjs');
const catalog = require('../references/skill-catalog.json');
const { NOW, exception, setup } = require('./derive-helpers.cjs');
const { makeApprovedFeature, makeNode, nodesFile } = require('./helpers.cjs');
const { start } = require('./hooks-helpers.cjs');

const REPO = path.join(__dirname, '..');
const CONFIG = 'docs/ux-superpowers/config.json';

/** The skill for each need of a checkpoint, by the start of its message. */
function skillsIn(feature, checkpoint) {
  const { changeType, checkpoints } = feature.derive();
  return checkpoints[checkpoint].needs.map((need) => [need.message, skillFor(need, { changeType })]);
}
const skillOf = (feature, checkpoint, pattern) => {
  const found = skillsIn(feature, checkpoint).filter(([message]) => pattern.test(message));
  assert.equal(found.length, 1, `${pattern} in ${JSON.stringify(skillsIn(feature, checkpoint), null, 1)}`);
  return found[0][1];
};

describe('skillFor', () => {
  it('names the skill for everything that is missing before the structure is signed', (t) => {
    const feature = setup(t);
    feature.edit('feature.json', (data) => { data.documents = []; });
    assert.equal(skillOf(feature, 'structure', /^There is no brief/), 'ux-brief');
    assert.equal(skillOf(feature, 'structure', /^There is no blueprint/), 'ux-blueprint');
    feature.addNodes('requirements.json', [makeNode('REQ-lost-aaaa')]);
    assert.equal(skillOf(feature, 'structure', /^No SCR or FLOW depends on REQ-lost-aaaa/), 'ux-blueprint');
    for (const name of ['requirements', 'screens', 'design', 'handoff']) feature.write(`${feature.dir}/${name}.json`, nodesFile());
    assert.equal(skillOf(feature, 'structure', /^There is no requirement/), 'ux-brief');
    assert.equal(skillFor({ kind: 'requirement', id: 'SCR-pay-aaaa', rule: { check: 'statesCovered' }, message: '' }, { changeType: 'feature' }),
      'interaction-design');
  });

  it('names the skill for the brief of a new product', (t) => {
    const feature = setup(t, { changeType: 'greenfield' });
    feature.edit('feature.json', (data) => { data.documents = []; });
    assert.equal(skillOf(feature, 'brief', /^There is no brief/), 'ux-brief');
  });

  it('names the skill for the prototype and the handoff', (t) => {
    const feature = setup(t);
    feature.editNode('design.json', 'PROTO-pay-aaaa', { files: [] });
    assert.equal(skillOf(feature, 'design', /lists no files/), 'prototype-design');
    feature.write(`${feature.dir}/design.json`, nodesFile());
    assert.equal(skillOf(feature, 'design', /^There is no prototype/), 'prototype-design');
    feature.write(`${feature.dir}/handoff.json`, nodesFile(makeNode('PCMP-payform-aaaa')));
    assert.equal(skillOf(feature, 'handoff', /^No AC depends on/), 'ux-handoff');
    assert.equal(skillOf(feature, 'handoff', /lists no files/), 'ux-handoff');
    feature.write(`${feature.dir}/handoff.json`, nodesFile());
    assert.equal(skillOf(feature, 'handoff', /^There is no component contract/), 'ux-handoff');
  });

  it('a screen without a component needs the design system, or the design of a feature that reuses it', (t) => {
    for (const [changeType, skill] of [['feature', 'prototype-design'], ['redesign', 'design-system'], ['greenfield', 'design-system']]) {
      const feature = setup(t, { changeType });
      feature.editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa'] });
      feature.write(`${feature.dir}/design.json`, nodesFile());
      assert.equal(skillOf(feature, 'handoff', /SCR-pay-aaaa .* has no component/), skill, changeType);
    }
  });

  it('an architecture that is missing needs a skill, one that is not approved a signature', (t) => {
    const feature = setup(t);
    assert.equal(skillOf(feature, 'handoff', /architecture.* is not approved/), null);
    fs.rmSync(path.join(feature.root, 'docs/ux-superpowers/project/frontend-architecture.md'));
    assert.equal(skillOf(feature, 'handoff', /^There is no project\/frontend-architecture/), 'frontend-architecture');
  });

  it('evidence needs the skill that produces it, and none for the review by an agent', (t) => {
    const feature = setup(t);
    assert.equal(skillOf(feature, 'design', /ux-critique/), 'ux-critique');
    assert.equal(skillOf(feature, 'design', /accessibility-design/), 'accessibility-review');
    assert.equal(skillOf(feature, 'verified', /engineering-tests/), 'frontend-testing');
    assert.equal(skillOf(feature, 'verified', /ux-verification/), 'ux-verification');
    const { changeType, checkpoints } = feature.derive();
    const skills = checkpoints.verified.needs.filter(({ rule }) => rule).map((need) => skillFor(need, { changeType, isUnbuilt: true }));
    assert.deepEqual(skills, ['design-to-code', null, 'ux-verification']);
    assert.equal(skillOf(feature, 'verified', /frontend-review/), null);
  });

  it('nothing that a skill cannot settle names one', (t) => {
    const feature = setup(t);
    feature.find();
    feature.addNodes('handoff.json', [makeNode('REQ-pay-aaaa')]);
    feature.write(`${feature.dir}/broken.json`, '{');
    const seen = new Set();
    const check = () => {
      const { changeType, checkpoints } = feature.derive();
      for (const need of Object.values(checkpoints).flatMap(({ needs }) => needs)) {
        if (need.rule && need.rule.check !== 'noCriticalFinding') continue;
        seen.add(need.kind);
        assert.equal(skillFor(need, { changeType }), null, need.message);
      }
    };
    check();
    fs.rmSync(path.join(feature.root, feature.dir, 'broken.json'));
    feature.removeNode('handoff.json', 'REQ-pay-aaaa');
    feature.decide('checkout', 'structure', { decision: 'reject', reason: 'Too long' });
    check();
    feature.passUpTo('structure');
    feature.removeNode('requirements.json', 'US-pay-aaaa');
    feature.editNode('requirements.json', 'REQ-pay-aaaa', { title: 'Pay by card' });
    check();
    for (const kind of ['invalid', 'duplicate', 'blocked', 'finding', 'signature', 'rejected', 'changed', 'removed']) {
      assert.ok(seen.has(kind), `no need of the kind ${kind} was checked`);
    }
  });

  it('the text of a message does not matter', (t) => {
    const feature = setup(t);
    feature.edit('feature.json', (data) => { data.documents = []; });
    feature.addNodes('requirements.json', [makeNode('REQ-lost-aaaa')]);
    const { changeType, checkpoints } = feature.derive();
    const needs = Object.values(checkpoints).flatMap((checkpoint) => checkpoint.needs);
    const skillsWith = (more) => needs.map((need) => skillFor({ ...need, ...more }, { changeType }));
    const skills = skillsWith({});
    for (const name of ['ux-brief', 'ux-blueprint', 'ux-handoff']) assert.ok(skills.includes(name), name);
    for (const message of ['', 'There is no blueprint', 'No AC depends on it']) assert.deepEqual(skillsWith({ message }), skills, message);
  });

  it('every need that a skill can settle names a skill of the catalog', () => {
    const names = catalog.map(({ name }) => name);
    // Who can settle a finding depends on what it is about. The frontend review is the work of an agent.
    const withoutSkill = ['noCriticalFinding', 'frontend-review'];
    for (const [checkpoint, { needs }] of Object.entries(CHECKPOINTS)) {
      for (const { check, name, kind, by } of needs) {
        const skill = skillFor({ kind: 'requirement', rule: { check, name, kind, by }, message: '' }, { changeType: 'feature' });
        if (withoutSkill.includes(name ?? check)) assert.equal(skill, null, check);
        else assert.ok(names.includes(skill), `${checkpoint}: ${name ?? check} gives ${skill}`);
      }
    }
  });
});

describe('a module that is switched off', () => {
  const TYPES = ['greenfield', 'feature', 'redesign', 'bugfix', 'refactor', 'emergency'];

  it('has no skill that is ever named, whatever is missing', () => {
    for (const modules of [['ux'], ['frontend']]) {
      const named = Object.values(CHECKPOINTS).flatMap(({ needs }) => needs).flatMap(({ gates, module, repairs, ...rule }) =>
        TYPES.flatMap((changeType) => [true, false].map((isUnbuilt) =>
          availableSkillFor({ kind: 'requirement', rule, message: '' }, { changeType, isUnbuilt, modules }))));
      const found = [...new Set(named.filter(Boolean))];
      assert.notEqual(found.length, 0);
      for (const name of found) assert.deepEqual([catalog.find((skill) => skill.name === name).module], modules, name);
    }
  });
});

describe('the rule of a need', () => {
  const withoutRule = ({ rule, ...need }) => need;

  it('is in each need that comes from the table, with the fields that tell it from others', (t) => {
    const feature = setup(t);
    feature.edit('feature.json', (data) => { data.documents = []; });
    feature.addNodes('requirements.json', [makeNode('REQ-lost-aaaa')]);
    const { checkpoints } = feature.derive();
    assert.deepEqual(checkpoints.structure.needs.flatMap(({ rule }) => rule ?? []), [
      { check: 'document', kind: 'brief' }, { check: 'document', kind: 'blueprint' },
      { check: 'requirementsReached', by: ['SCR', 'FLOW'] },
    ]);
    const [blocked, critique, accessibility, ...signatures] = checkpoints.design.needs;
    assert.deepEqual([blocked, critique, accessibility].map(({ id, rule }) => [id, rule]),
      [
        ['structure', undefined], ['ux-critique', { check: 'evidence', name: 'ux-critique' }],
        ['accessibility-design', { check: 'evidence', name: 'accessibility-design' }],
      ]);
    assert.notEqual(signatures.length, 0);
    for (const need of signatures) assert.ok(!Object.hasOwn(need, 'rule'), need.id);
  });

  it('changes neither the digest nor what an approval code is bound to', (t) => {
    const feature = setup(t);
    feature.write(`${feature.dir}/requirements.json`, nodesFile());
    const { digest, ...status } = deriveFeature(feature.root, 'checkout', { now: NOW });
    assert.ok(status.checkpoints.structure.needs.some(({ rule }) => rule?.check === 'requirement'));
    const checkpoints = Object.fromEntries(Object.entries(status.checkpoints)
      .map(([name, one]) => [name, { ...one, needs: one.needs.map(withoutRule) }]));
    assert.equal(digest, sha256(canonicalJson({ ...status, checkpoints })).slice(0, 12));

    const terms = { feature: 'checkout', checkpoint: 'structure', kind: 'waive', reason: 'Trial', until: '2027-01-31', now: NOW };
    const { code } = createRequest(feature.root, terms);
    const { shown } = JSON.parse(feature.read(`.ux-superpowers/requests/${code}.json`));
    assert.deepEqual(shown.needs, checkpoints.structure.needs);
  });
});

describe('ux status', { concurrency: 8 }, () => {
  /** A copy of the plugin in which only these skills exist, as "module/name". */
  function install({ root }, ...skills) {
    const plugin = path.join(root, 'plugin');
    for (const folder of ['scripts', 'schemas', 'references']) {
      fs.cpSync(path.join(REPO, folder), path.join(plugin, folder), { recursive: true });
    }
    for (const skill of skills) {
      fs.mkdirSync(path.join(plugin, 'skills', skill), { recursive: true });
      fs.writeFileSync(path.join(plugin, 'skills', skill, 'SKILL.md'), '');
    }
    return async (...args) => {
      const { exit, stdout, stderr } = await start([path.join(plugin, 'scripts/ux.cjs'), 'status', ...args], root, '');
      assert.equal(exit, 0, stderr);
      return stdout;
    };
  }
  const nextIn = (text) => text.split('\n').filter((line) => /^(?:Next|Skill):/.test(line));

  it('names the skill under the next step, in the overview and as JSON', async (t) => {
    const feature = setup(t);
    feature.addFeature('refunds');
    feature.passUpTo('structure');
    const status = install(feature, 'ux/ux-critique');
    const [one, all, json, allJson] = await Promise.all([
      status('checkout'), status(), status('checkout', '--json'), status('--json'),
    ]);
    const [next, skill, ...more] = nextIn(one);
    assert.match(next, /^Next: run ux-critique, /);
    assert.deepEqual([skill, more], ['Skill: ux-critique', []]);
    // The project has nothing open, and refunds only waits for a signature.
    assert.match(all, /^checkout .*\n {2}Next: run ux-critique, .*\n {2}Skill: ux-critique\nrefunds .*\n {2}Next: .*request refunds structure\n/m);
    assert.equal(all.match(/Skill:/g).length, 1);
    assert.equal(JSON.parse(json).skill, 'ux-critique');
    const { project, features } = JSON.parse(allJson);
    assert.deepEqual([project, ...features].map((item) => item.skill), [null, 'ux-critique', null]);
  });

  it('names the skill for the first of several open points', async (t) => {
    const feature = setup(t);
    feature.passUpTo('foundation');
    feature.edit('feature.json', (data) => { data.documents = []; });
    const status = install(feature, 'ux/ux-brief', 'ux/ux-blueprint');
    assert.match(await status('checkout'), /\nNext: settle the points above, .*\nSkill: ux-brief\n/);
  });

  it('names no skill that is not installed or whose module is off', async (t) => {
    const feature = setup(t);
    feature.passUpTo('structure');
    const status = install(feature, 'ux/ux-brief');
    assert.doesNotMatch(await status('checkout'), /Skill:/);
    assert.equal(JSON.parse(await status('checkout', '--json')).skill, null);

    const other = setup(t);
    other.passUpTo('structure');
    other.write(CONFIG, { schema: 'ux/config@1', modules: ['frontend'] });
    assert.doesNotMatch(await install(other, 'ux/ux-critique')('checkout'), /Skill:/);
  });

  it('names no skill while a person has to decide or a file has to be repaired', async (t) => {
    const feature = setup(t);
    feature.passUpTo('structure');
    createRequest(feature.root, { feature: 'checkout', checkpoint: 'design', kind: 'approve' });
    const status = install(feature, 'ux/ux-critique');
    const waiting = await status('checkout');
    assert.match(waiting, /Next: a person decides/);
    assert.doesNotMatch(waiting, /Skill:/);
    feature.write(CONFIG, '{');
    assert.doesNotMatch(await status('checkout'), /Skill:/);
  });

  it('names the skill for a check that is owed after an exception', async (t) => {
    const feature = setup(t, { changeType: 'emergency' });
    feature.decide('checkout', 'verified', { ...exception, expires: '2099-01-01T00:00:00Z' });
    const status = install(feature, 'frontend/frontend-testing');
    assert.match(await status('checkout'), /\nNext: run engineering-tests, .*\nSkill: frontend-testing\n/);
  });

  it('leads to the code after the handoff, as long as a file of a component does not exist', async (t) => {
    const feature = setup(t);
    feature.editNode('handoff.json', 'PCMP-payform-aaaa', { files: ['src/PayForm.tsx', 'src/PayForm.css'] });
    feature.passUpTo('handoff');
    const status = install(feature, 'frontend/design-to-code', 'ux/ux-verification');
    const [next, skill] = nextIn(await status('checkout'));
    assert.match(next, /^Next: write the code of the handoff\. src\/PayForm\.css does not exist yet\. If Superpowers is installed, follow its plan, or start one with superpowers:brainstorming\. Then .*evidence checkout engineering-tests /);
    assert.equal(skill, 'Skill: design-to-code');
    assert.equal(JSON.parse(await status('checkout', '--json')).skill, 'design-to-code');

    // Every file exists: whether what the handoff changes in them is written cannot be seen.
    feature.write('src/PayForm.css', 'a{}');
    const [unsure, ...none] = nextIn(await status('checkout'));
    assert.match(unsure, /^Next: write what the handoff changes in the code, if that is not done yet \(design-to-code; if Superpowers is installed, by its plan, which superpowers:brainstorming starts\)\. Then run engineering-tests, /);
    assert.deepEqual(none, []);
    feature.prove('engineering-tests', { verdict: 'fail' });
    assert.match(nextIn(await status('checkout'))[0], /^Next: run engineering-tests, /);
    // A fix has no handoff that somebody could plan from.
    const fix = setup(t, { changeType: 'bugfix' });
    assert.doesNotMatch(await install(fix, 'frontend/design-to-code')('checkout'), /brainstorming/);
  });

  const ALL = catalog.map(({ module, name }) => `${module}/${name}`);
  /** The part about what no checkpoint asks for, as the skills that it names. */
  const unwrittenIn = (text) => {
    const [, list] = /\nNot written yet\. [^\n]*\n((?: {2}- .*\n)+)/.exec(text) ?? [];
    return (list ?? '').split('\n').filter(Boolean).map((line) => /\(skill ([a-z-]+)\)$/.exec(line)?.[1]);
  };

  it('without the module frontend, the step after the handoff names no skill of it', async (t) => {
    const feature = setup(t);
    feature.write(CONFIG, { schema: 'ux/config@1', modules: ['ux'] });
    feature.passUpTo('handoff');
    assert.doesNotMatch(await install(feature, ...ALL)('checkout'), /design-to-code|frontend-testing/);
  });

  it('says which parts of the structure nobody has written, with their skills in the order of the work', async (t) => {
    const feature = setup(t);
    feature.write(`${feature.dir}/screens.json`, nodesFile(
      makeNode('SCR-pay-aaaa', ['US-pay-aaaa']), makeNode('SCR-done-aaaa', ['US-pay-aaaa']),
    ));
    const status = install(feature, ...ALL);
    const text = await status('checkout');
    const skills = ['information-architecture', 'user-flow-design', 'interaction-design', 'wireframe-design'];
    assert.deepEqual(unwrittenIn(text), skills);
    // It asks for nothing: the next step stays the same, and the overview does not have it.
    assert.match(text, /\nNext: .*request checkout structure/);
    assert.doesNotMatch(await status(), /Not written yet/);
    assert.deepEqual(JSON.parse(await status('checkout', '--json')).unwritten.map(({ skill }) => skill), skills);

    // One screen needs no menu, and a screen that is out of scope counts for nothing.
    feature.editNode('screens.json', 'SCR-done-aaaa', { outOfScope: true });
    assert.deepEqual(unwrittenIn(await status('checkout')), skills.slice(1));
    feature.editNode('screens.json', 'SCR-pay-aaaa', { behavior: { focus: 'It stays' } });
    feature.addNodes('screens.json', [makeNode('FLOW-pay-aaaa', ['US-pay-aaaa'])]);
    assert.deepEqual(unwrittenIn(await status('checkout')), ['wireframe-design']);
  });

  it('says so about the texts before the design is signed, and about nothing that is signed', async (t) => {
    const feature = setup(t);
    feature.passUpTo('structure');
    const status = install(feature, ...ALL);
    assert.deepEqual(unwrittenIn(await status('checkout')), ['ux-writing']);
    feature.addNodes('design.json', [makeNode('COPY-pay-aaaa', ['SCR-pay-aaaa'], { strings: { pay: { text: 'Pay' } } })]);
    assert.deepEqual(unwrittenIn(await status('checkout')), []);
  });

  it('in a new product, says so about the first texts too, which get the voice of the chosen look at once', async (t) => {
    const feature = setup(t, { changeType: 'greenfield' });
    const status = install(feature, ...ALL);
    assert.deepEqual(unwrittenIn(await status('checkout')), [], 'the brief comes first');
    feature.decide('checkout', 'brief');
    assert.deepEqual(unwrittenIn(await status('checkout')), ['interaction-design', 'wireframe-design', 'ux-writing']);
    feature.addNodes('design.json', [makeNode('COPY-pay-aaaa', ['SCR-pay-aaaa'], { strings: { pay: { text: 'Pay' } } })]);
    assert.deepEqual(unwrittenIn(await status('checkout')), ['interaction-design', 'wireframe-design']);
  });

  it('in a new product, says that the wireframes wait for the look, because its choice arranges the screens', async (t) => {
    const feature = setup(t, { changeType: 'greenfield' });
    feature.decide('checkout', 'brief');
    const project = 'docs/ux-superpowers/project';
    for (const name of ['tokens.json', 'components.json']) fs.rmSync(path.join(feature.root, project, name));
    feature.editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa'] });
    feature.editNode('design.json', 'CMP-payform-aaaa', { deps: ['SCR-pay-aaaa'] });
    const status = install(feature, ...ALL);
    const waits = /WIRE: [^\n]*Draw it after the look is chosen, in the arrangement of that choice, or at once if a brand exists \(skill wireframe-design\)/;
    const text = await status('checkout');
    assert.match(text, waits);
    assert.match(text, /\nNext: .*look.*\nSkill: visual-design/);
    assert.match(JSON.parse(await status('checkout', '--json')).unwritten.find(({ skill }) => skill === 'wireframe-design').what, /after the look is chosen/);
    // The file of the personality is written before anybody chose, so the sentence stays until the look has become tokens.
    feature.write(`${project}/personality.md`, '# Personality\n\n## Choice\n\nOpen.\n');
    assert.match(await status('checkout'), waits);
    feature.write(`${project}/tokens.json`, nodesFile(makeNode('TOK-color-aaaa')));
    const chosen = await status('checkout');
    assert.doesNotMatch(chosen, /after the look is chosen/);
    assert.ok(unwrittenIn(chosen).includes('wireframe-design'));
    // A feature inherits the look, so its wireframes wait for nothing.
    const later = setup(t);
    for (const name of ['tokens.json', 'components.json']) fs.rmSync(path.join(later.root, project, name));
    later.editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa'] });
    later.editNode('design.json', 'CMP-payform-aaaa', { deps: ['SCR-pay-aaaa'] });
    assert.doesNotMatch(await install(later, ...ALL)('checkout'), /after the look is chosen/);
  });

  it('says so only where a design is signed, there are screens and the module is on', async (t) => {
    const bugfix = setup(t, { changeType: 'bugfix' });
    assert.deepEqual(unwrittenIn(await install(bugfix, ...ALL)('checkout')), []);
    const feature = setup(t);
    const status = install(feature, ...ALL);
    assert.deepEqual(unwrittenIn(await status('checkout')), ['interaction-design', 'wireframe-design']);
    feature.write(CONFIG, { schema: 'ux/config@1', modules: ['frontend'] });
    assert.deepEqual(unwrittenIn(await status('checkout')), []);
    feature.write(CONFIG, { schema: 'ux/config@1' });
    feature.write(`${feature.dir}/screens.json`, nodesFile());
    assert.deepEqual(unwrittenIn(await status('checkout')), []);
  });

  it('in a new product, the look, the system and the architecture come before the structure is signed', async (t) => {
    const feature = setup(t, { changeType: 'greenfield' });
    feature.decide('checkout', 'brief');
    const project = 'docs/ux-superpowers/project';
    const remove = (name) => fs.rmSync(path.join(feature.root, project, name));
    for (const name of ['tokens.json', 'components.json', 'frontend-architecture.md']) remove(name);
    feature.editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa'] });
    feature.editNode('design.json', 'CMP-payform-aaaa', { deps: ['SCR-pay-aaaa'] });
    const status = install(feature, ...ALL);
    const step = async () => nextIn(await status('checkout'));

    const [look, first] = await step();
    // A brand that exists only as a document needs no choice: its tokens are written down.
    assert.match(look, /^Next: choose the look on the hardest of these screens, or with a brand that exists write down its tokens \(skill design-system\), before anybody signs the structure/);
    assert.equal(first, 'Skill: visual-design');
    feature.write(`${project}/personality.md`, '# Personality\n');
    const [system, second] = await step();
    // The file is there before somebody has chosen.
    assert.match(system, /once personality\.md names the choice of the person/);
    assert.equal(second, 'Skill: design-system');
    feature.write(`${project}/tokens.json`, nodesFile(makeNode('TOK-color-aaaa')));
    const [page, fromSystem] = await step();
    assert.match(page, /^Next: .*project\/system\.html.*before anybody signs the structure/);
    assert.equal(fromSystem, 'Skill: design-system');
    feature.write(`${project}/system.html`, '<!doctype html>\n');
    assert.equal((await step())[1], 'Skill: frontend-architecture');
    feature.write(`${project}/frontend-architecture.md`, '# Architecture\n');
    assert.match((await step())[0], /request project foundation$/);
    feature.decide('project', 'foundation');
    assert.match((await step())[0], /request checkout structure$/);
  });

  it('a new product that was signed without the page of its system is not asked for it', async (t) => {
    const feature = setup(t, { changeType: 'greenfield' });
    feature.passUpTo('brief');
    assert.match(nextIn(await install(feature, ...ALL)('checkout'))[0], /request checkout structure$/);
  });

  it('it is the same when a screen already names a shared component', async (t) => {
    const feature = setup(t, { changeType: 'greenfield' });
    feature.decide('checkout', 'brief');
    const project = 'docs/ux-superpowers/project';
    const status = install(feature, ...ALL);
    const step = async () => nextIn(await status('checkout'));
    // The screen of the test project depends on CMP-button, which nobody has signed.
    fs.rmSync(path.join(feature.root, project, 'frontend-architecture.md'));
    assert.equal((await step())[1], 'Skill: design-system');
    feature.write(`${project}/system.html`, '<!doctype html>\n');
    const [next, skill] = await step();
    assert.match(next, /^Next: write project\/frontend-architecture\.md, before anybody signs the structure/);
    assert.equal(skill, 'Skill: frontend-architecture');
    assert.match(await status(), /\n {2}Next: write project\/frontend-architecture\.md/);

    // The look is tried on the drafted screens, so what the draft lacks comes before it.
    feature.edit('feature.json', (data) => { data.documents = data.documents.filter(({ kind }) => kind !== 'blueprint'); });
    const [draft, blueprint] = await step();
    assert.match(draft, /^Next: settle the points above/);
    assert.equal(blueprint, 'Skill: ux-blueprint');
    feature.edit('feature.json', (data) => { data.documents.push({ id: 'DOC-blueprint-aaaa', kind: 'blueprint', path: `${feature.dir}/blueprint.md`, deps: [] }); });

    feature.write(`${project}/frontend-architecture.md`, '# Architecture\n');
    assert.match((await step())[0], /request project foundation$/);
    feature.decide('project', 'foundation');
    assert.match((await step())[0], /request checkout structure$/);
  });

  it('an audit tells its findings and corrects nothing', async (t) => {
    const feature = setup(t, { changeType: 'audit' });
    feature.find({ severity: 'major' });
    const status = install(feature, ...ALL);
    const [next, ...none] = nextIn(await status('checkout'));
    assert.match(next, /^Next: tell the person the open findings above, and propose the work that solves them\. An audit corrects nothing\. /);
    // Only later work solves a finding, and then somebody has to say so here.
    assert.match(next, /Once later work has solved one: .*finding checkout --id <finding-id> --status fixed$/);
    assert.deepEqual(none, []);
    feature.edit('feature.json', (data) => { data.changeType = 'bugfix'; });
    assert.doesNotMatch(await status('checkout'), /An audit corrects nothing/);
  });

  it('a feature does not wait for a look', async (t) => {
    const feature = setup(t);
    feature.editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa'] });
    assert.match(nextIn(await install(feature, ...ALL)('checkout'))[0], /request checkout structure$/);
  });

  it('names the command with the report for a feature that has criteria', async (t) => {
    const feature = setup(t);
    feature.passUpTo('handoff');
    for (const check of ['engineering-tests', 'frontend-review']) feature.prove(check);
    const [next, skill] = nextIn(await install(feature, 'ux/ux-verification')('checkout'));
    assert.match(next, /evidence checkout ux-verification --tool playwright --report <path> --verdict <verdict> --by <role>:<agent-id>$/);
    assert.equal(skill, 'Skill: ux-verification');
  });

  it('names no skill when everything has passed', async (t) => {
    const feature = makeApprovedFeature();
    t.after(feature.cleanup);
    const status = install(feature, ...catalog.map(({ module, name }) => `${module}/${name}`));
    assert.doesNotMatch(await status('checkout'), /Skill:/);
  });
});

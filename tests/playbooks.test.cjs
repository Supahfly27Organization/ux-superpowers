'use strict';

// The playbooks say which skill comes when. Their tables are read here, so that no row names a skill that does not exist,
// comes before its input, or is lost when a module is switched off.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CHECKPOINTS } = require('../scripts/lib/gates.cjs');
const { ENTRY_SKILL, countWords, linkProblems, read: readIn, readFrontmatter, titles } = require('./skill-checks.cjs');
const catalog = require('../references/skill-catalog.json');

const REPO = path.join(__dirname, '..');
const read = (file) => readIn(REPO, file);
/** The playbooks, with the type of work of each. */
const PLAYBOOKS = { greenfield: 'greenfield', 'new-feature': 'feature', redesign: 'redesign', audit: 'audit' };
const NAMES = Object.keys(PLAYBOOKS);
/** What becomes of the feature whose screens a redesign changes. */
const OLD_FEATURE = 'skills/orchestration/using-ux-superpowers/references/old-feature.md';
/** Those that end with code. */
const BUILDING = ['greenfield', 'new-feature', 'redesign'];
const HEADER = ['Step', 'Skill', 'Module', 'Who', 'What comes out', 'The person'];
const MAX_WORDS = 1000;
const MODULES = [['ux', 'frontend'], ['ux'], ['frontend']];

const fileOf = (name) => `playbooks/${name}.md`;
const skillOf = (name) => catalog.find((skill) => skill.name === name);
const agents = fs.readdirSync(path.join(REPO, 'agents')).map((file) => path.basename(file, '.md'));
const spans = (cell) => [...cell.matchAll(/`([^`]+)`/g)].map(([, span]) => span);

/** The rows of all tables of a playbook, in order. */
function rowsOf(name) {
  const cells = read(fileOf(name)).split('\n').flatMap((line) => {
    const row = /^\|(.+)\|$/.exec(line)?.[1].split('|').map((cell) => cell.trim());
    return row?.length === HEADER.length && /^\d+$/.test(row[0]) ? [row] : [];
  });
  return cells.map(([step, skill, module, who, out, person]) =>
    ({ step: Number(step), skills: spans(skill), module, who, out, person }));
}
/** A text without its line ends, so that a sentence is found wherever its lines break. */
const flat = (text) => text.replace(/\s+/g, ' ');
/** The text between two titles, as one line. */
const partOfText = (text, title) => flat(text.split(`## ${title}`)[1].split(/^## /m)[0]);
const partOf = (name, title) => partOfText(read(fileOf(name)), title);
/** The rows that are left with these modules. */
const rowsWith = (name, modules) => rowsOf(name).filter(({ module }) => module === 'all' || modules.includes(module));
const hasSkill = (skill) => ({ skills }) => skills.includes(skill);
const isReviewed = ({ who }) => spans(who).includes('frontend-reviewer');
const isSigned = (checkpoint) => ({ person }) => spans(person).includes(checkpoint);
const signaturesIn = (row) => spans(row.person).filter((span) => Object.hasOwn(CHECKPOINTS, span));
/** The places of these rows, which have to exist and to come in this order. */
function assertInOrder(rows, wanted, name) {
  const places = wanted.map((isIt) => rows.findIndex(isIt));
  assert.ok(!places.includes(-1), `${name}: ${places}`);
  assert.deepEqual(places, [...places].sort((a, b) => a - b), name);
  return places;
}

describe('the skills and agents that the playbooks lead to', () => {
  it('all 24 skills are there and can be loaded', () => {
    const missing = catalog.filter(({ name, module }) => {
      const file = `skills/${module}/${name}/SKILL.md`;
      if (!fs.existsSync(path.join(REPO, file))) return true;
      const { fields, problems } = readFrontmatter(read(file));
      return problems.length || fields.name !== name || !fields.description;
    });
    assert.equal(catalog.length, 24);
    assert.deepEqual(missing.map(({ name }) => name), []);
  });

  it('all 10 agents are there and can be loaded', () => {
    assert.equal(agents.length, 10);
    for (const name of agents) {
      const { fields, problems } = readFrontmatter(read(`agents/${name}.md`));
      assert.deepEqual([fields.name, problems], [name, []]);
    }
  });

  it('every skill is in a playbook, and every agent too', () => {
    const rows = NAMES.flatMap(rowsOf);
    for (const { name } of catalog.filter(({ module }) => module !== 'orchestration')) assert.ok(rows.some(hasSkill(name)), name);
    for (const name of agents) assert.ok(rows.some(({ who }) => spans(who).includes(name)), name);
  });

  // Claude Code can cut the list of skills when many plugins are installed. Then only names are left.
  it('the entry skill alone leads to every playbook, skill and agent', () => {
    const text = read(ENTRY_SKILL);
    const named = new Set(spans(text));
    for (const { name } of catalog.filter(({ module }) => module !== 'orchestration')) assert.ok(named.has(name), name);
    for (const name of agents) assert.ok(named.has(name), name);
    for (const name of NAMES) assert.ok(text.includes(`](../../../${fileOf(name)})`), name);
  });
});

describe('beside Superpowers and Product Superpowers', () => {
  const ORDER = 'skills/orchestration/using-ux-superpowers/references/other-frameworks.md';

  it('the entry skill and each playbook that builds lead to the order', () => {
    assert.match(partOfText(read(ENTRY_SKILL), '6. Other frameworks'), /Approved stories .* come first, if there are any, .* up to `handoff`, then superpowers:brainstorming .*\]\(references\/other-frameworks\.md\)/);
    for (const name of BUILDING) assert.match(partOf(name, 'From the texts to the running app'), /superpowers:brainstorming.*\/other-frameworks\.md\)/, name);
    assert.deepEqual(linkProblems(REPO, ORDER), []);
  });

  it('the order asks for nothing twice, and contradicts no playbook', () => {
    const text = flat(read(ORDER));
    assert.match(text, /Stories or a PRD are approved:\*\* ask for none of it again/);
    assert.match(text, /it is a feature:\*\* start with `ux-brief`, without a discovery, unless the person asks for one/);
    assert.match(text, /The person says yes once, to that/);
    // A plan of Superpowers works in a copy of what is committed, and ends with an offer to merge.
    assert.match(text, /Commit `docs\/ux-superpowers\/` before the plan starts/);
    assert.match(text, /to `ux-verification`, and before `superpowers:finishing-a-development-branch`/);
    // In a small feature the tests are part of the code.
    assert.match(text, /in a small feature from the review of the code/);
    assert.match(partOf('new-feature', 'A small feature'), /With Superpowers installed, its plan writes the code instead, as one task, and row 19 is settled too/);
    // The playbook of a new product says that the empty app starts with the code.
    assert.match(text, /The empty app of a new product is the first task of the plan/);
    // Every name that is not of another framework is one of ours.
    const others = ['product-discovery', 'writing-prd', 'user-story-writing'];
    const names = spans(text).filter((span) => /^(?:ux-superpowers:)?[a-z]+(?:-[a-z]+)+$/.test(span)).map((span) => span.replace('ux-superpowers:', ''));
    assert.deepEqual(names.filter((name) => !skillOf(name) && !agents.includes(name) && !others.includes(name)), []);
  });
});

describe('each playbook', () => {
  it('is there, and nothing else is in the folder', () => {
    assert.deepEqual(fs.readdirSync(path.join(REPO, 'playbooks')).sort(), NAMES.map((name) => `${name}.md`).sort());
  });

  it('says when it applies, with the type of work, is short and has links that work', () => {
    for (const [name, type] of Object.entries(PLAYBOOKS)) {
      const text = read(fileOf(name));
      assert.equal(titles(text, '##')[0], 'When', name);
      assert.ok(text.includes(`--type ${type}`), name);
      // The lines of a table are no words.
      const words = countWords(text.replace(/[|–]|-{3,}/g, ' '));
      assert.ok(words <= MAX_WORDS, `${name} has ${words} words`);
      assert.deepEqual(linkProblems(REPO, fileOf(name)), []);
    }
  });

  it('has one form of table, with steps numbered from 1', () => {
    for (const name of NAMES) {
      const rows = rowsOf(name);
      assert.notEqual(rows.length, 0, name);
      assert.deepEqual(rows.map(({ step }) => step), rows.map((row, i) => i + 1), name);
      const lines = read(fileOf(name)).split('\n').filter((line) => line.startsWith('|'));
      const headers = lines.filter((line) => line === `| ${HEADER.join(' | ')} |`).length;
      // Each table has a header and a line below it.
      assert.equal(lines.length, rows.length + 2 * headers, name);
    }
  });

  it('means the right row wherever its text gives a number', () => {
    // Each place with a number, in the order of the text, and what stands in these rows. A new row moves the numbers.
    const [look, code, handoff, tests] = ['visual-design', 'design-to-code', 'ux-handoff', 'frontend-testing'].map(hasSkill);
    const meant = {
      greenfield: [
        ['row 8', look], ['Rows 3 to 7', hasSkill('ux-brief'), hasSkill('interaction-design')],
        ['Row 7', hasSkill('interaction-design')], ['row 8', look], ['Row 15', hasSkill('ux-writing')], ['row 21', code],
      ],
      'new-feature': [
        ['rows 5 to 10', hasSkill('ux-brief'), isSigned('structure')], ['rows 11 and 12', hasSkill('ux-writing'), hasSkill('prototype-design')],
        ['rows 14 and 15', hasSkill('ux-critique'), hasSkill('accessibility-review')], ['rows 16, 17 and 19', handoff, code, tests],
        ['row 19', tests], ['row 19', tests], ['rows 20 and 21', isReviewed, hasSkill('ux-verification')],
      ],
      redesign: [
        ['row 25', hasSkill('ux-verification')], ['rows 10 to 12', look, hasSkill('design-system')],
        ['row 20', handoff], ['row 21', code],
      ],
      audit: [['Rows 3 to 5', hasSkill('ux-critique'), hasSkill('usability-testing')]],
    };
    for (const name of NAMES) {
      // "Its row 1" is a row of another playbook.
      const found = flat(read(fileOf(name))).match(/(?<!its )\brows? \d+(?:(?:, | and | to )\d+)*/gi) ?? [];
      assert.deepEqual(found, meant[name].map(([text]) => text), name);
      const rows = rowsOf(name);
      for (const [text, ...checks] of meant[name]) {
        text.match(/\d+/g).forEach((step, i) => assert.ok(checks[i](rows[step - 1]), `${name}: ${text}, ${step}`));
      }
    }
  });

  it('names in each row skills of one module, and the agent that has them', () => {
    for (const name of NAMES) {
      for (const { step, skills, module, who } of rowsOf(name)) {
        const where = `${name}, step ${step}`;
        assert.ok(['ux', 'frontend', 'all'].includes(module), where);
        for (const skill of skills) {
          assert.ok(skillOf(skill), `${where}: ${skill}`);
          assert.equal(skillOf(skill).module, module, `${where}: ${skill}`);
          assert.ok(spans(who).includes(skillOf(skill).agent), `${where}: ${skill} belongs to ${skillOf(skill).agent}`);
        }
        for (const one of spans(who)) assert.ok(agents.includes(one), `${where}: ${one}`);
      }
    }
  });

  it('every skill finds its input, also when a module is switched off', () => {
    for (const name of NAMES) {
      for (const modules of MODULES) {
        const there = new Set(name === 'greenfield' ? [] : ['running app']);
        for (const { step, skills, out } of rowsWith(name, modules)) {
          for (const skill of skills) {
            const { reads, oneOf, writes } = skillOf(skill);
            const where = `${name} with ${modules}, step ${step}: ${skill}`;
            for (const item of reads) assert.ok(there.has(item), `${where} needs ${item}`);
            if (oneOf) assert.ok(oneOf.some((item) => there.has(item)), `${where} needs one of ${oneOf}`);
            for (const item of writes) there.add(item);
            if (skill === 'design-to-code') there.add('running app');
          }
          // The main session does a step without a skill, and the row says what comes out.
          if (!skills.length) for (const item of spans(out)) there.add(item);
          // Without the frontend module somebody else builds the app from the handoff.
          if (skills.includes('ux-handoff') && !modules.includes('frontend')) there.add('running app');
        }
      }
    }
  });

  it('what a skill can use is there when it runs for the last time', () => {
    // In an app that exists these describe the project, before there is anything of the feature.
    const first = ['frontend-architecture', 'design-system'];
    // What is known about the people goes into the brief. An earlier brief would only narrow the question.
    const early = (name) => ['ux-research', ...(name === 'greenfield' ? [] : first)];
    for (const name of BUILDING) {
      const inOrder = rowsOf(name).flatMap(({ skills }) => skills);
      for (const skill of new Set(inOrder)) {
        if (early(name).includes(skill)) continue;
        for (const item of skillOf(skill).optional) {
          if (skill === 'accessibility-review' && item === 'PCMP') continue; // Only there when it reviews an app that is built.
          const writer = inOrder.find((other) => other !== skill && skillOf(other).writes.includes(item));
          if (writer) assert.ok(inOrder.indexOf(writer) < inOrder.lastIndexOf(skill), `${name}: ${skill} uses ${item} of ${writer}`);
        }
      }
    }
  });
});

describe('who reviews and who signs', () => {
  it('each signature has its place, in the order of the work', () => {
    const order = {
      greenfield: ['brief', 'foundation', 'structure', 'design'],
      'new-feature': ['foundation', 'structure', 'design'],
      redesign: ['foundation', 'structure', 'design'],
    };
    for (const [name, expected] of Object.entries(order)) {
      const found = rowsOf(name).flatMap(signaturesIn);
      assert.deepEqual([...new Set(found)], expected, name);
    }
  });

  it('signatures stay when the module frontend is switched off', () => {
    for (const name of BUILDING) {
      const signed = (rows) => [...new Set(rows.flatMap(signaturesIn))];
      assert.deepEqual(signed(rowsWith(name, ['ux'])), signed(rowsOf(name)), name);
    }
  });

  it('both reviews come after the prototype and before the design is signed, and other agents do them', () => {
    for (const name of BUILDING) {
      const rows = rowsOf(name);
      for (const [skill, agent] of [['ux-critique', 'ux-reviewer'], ['accessibility-review', 'ux-qa']]) {
        const isReview = hasSkill(skill);
        assertInOrder(rows, [hasSkill('prototype-design'), isReview, isSigned('design')], `${name}: ${skill}`);
        assert.deepEqual(spans(rows.find(isReview).who), [agent], name);
      }
    }
  });

  it('the code comes after the handoff, then tests, review of the code and the check of the running app', () => {
    for (const name of BUILDING) {
      assertInOrder(rowsOf(name), [isSigned('design'), hasSkill('ux-handoff'), hasSkill('design-to-code'), hasSkill('frontend-performance'),
        hasSkill('frontend-testing'), isReviewed, hasSkill('ux-verification')], name);
    }
  });

  // The skills end with their own review and request, because each can also be used alone.
  it('nobody is asked twice: a skill waits for the row of its review or signature', () => {
    for (const name of BUILDING) {
      assert.match(partOf(name, 'When'), /A skill that ends with a review or a request that has a row of its own here waits for that row\./, name);
    }
  });

  it('from the texts to the running app, the three playbooks say the same', () => {
    const TITLE = '## From the texts to the running app';
    const tails = BUILDING.map((name) => read(fileOf(name)).split(`${TITLE}\n`)[1]?.split(/^## /m)[0].trim().replace(/^\| \d+ \|/gm, '| n |'));
    assert.ok(tails[0]);
    for (const tail of tails) assert.equal(tail, tails[0]);
  });
});

describe('what is special about one kind of work', () => {
  it('in a new product the look is chosen before the arrangement is drawn, and foundation is signed before structure', () => {
    const rows = rowsOf('greenfield');
    const isLook = hasSkill('visual-design');
    const places = assertInOrder(rows, [isSigned('brief'), hasSkill('ux-blueprint'), hasSkill('information-architecture'),
      hasSkill('user-flow-design'), hasSkill('interaction-design'), isLook, hasSkill('wireframe-design'), hasSkill('ux-writing'),
      hasSkill('design-system'), hasSkill('frontend-architecture'), isSigned('foundation'), hasSkill('prototype-design')], 'greenfield');
    assert.equal(new Set(places).size, places.length);
    // The choice of a look is no signature.
    assert.deepEqual(signaturesIn(rows.find(isLook)), []);
    assert.ok(rows.find(hasSkill('design-system')).out.includes('system.html'));
  });

  it('in a new product pictures are possible before the look, and there is no code before the handoff', () => {
    const text = read(fileOf('greenfield'));
    const places = ['no browser tool', '| 8 | `visual-design`', '**The empty app is the start of row 21, not earlier.**'].map((part) => text.indexOf(part));
    assert.ok(!places.includes(-1), String(places));
    assert.deepEqual(places, [...places].sort((a, b) => a - b));
    assert.doesNotMatch(text, /After row 14/);
  });

  it('the first texts of a new product are given on as drafts, because an approved text is not rewritten', () => {
    assert.match(flat(read(fileOf('greenfield'))), /Row 15 then gives the texts the voice of `personality\.md`: say in its task that they are drafts and not approved/);
  });

  it('a later part adds to the system before its structure is signed', () => {
    const part = partOf('new-feature', 'The structure');
    assert.match(part, /\*\*Shared components\.\*\* Before `structure` is signed, .*`project\/system\.html`.*`design-system`.*`deps`.*signs `foundation` and `structure`, in this order/);
    assert.match(partOf('greenfield', 'Each later part'), /"Shared components"/);
  });

  it('in a small feature the work is joined, and each review has a new agent', () => {
    const part = partOf('new-feature', 'A small feature');
    for (const label of ['Reviews', 'Checks']) assert.match(part, new RegExp(`\\*\\*${label}, rows [^*]*\\*\\* two new agents`));
    assert.match(part, /people can act while a screen waits for an answer, `frontend-qa` does it/);
    // The agent has to accept what the playbook gives it.
    assert.match(flat(read('agents/ux-architect.md')), /Do the step or steps that the task names/);
  });

  it('a feature does not choose the look again, and a redesign can', () => {
    assert.ok(!rowsOf('new-feature').some(hasSkill('visual-design')));
    assertInOrder(rowsOf('redesign'), [hasSkill('interaction-design'), hasSkill('visual-design'), hasSkill('wireframe-design'),
      isSigned('foundation'), isSigned('structure')], 'redesign');
  });

  it('a redesign starts with an audit', () => {
    const line = read(fileOf('redesign')).split('\n').find((text) => text.startsWith('| 1 |'));
    assert.match(line, /\]\(audit\.md\)/);
  });

  // check-takeover.test.cjs does what it says.
  it('a redesign takes the code over from the old feature, after its handoff and before the code', () => {
    const part = partOf('redesign', 'The feature that these screens come from');
    assert.match(part, /after the handoff of the redesign has passed \(row 20\) and before the code \(row 21\)/);
    assert.match(part, /\]\(\.\.\/skills\/.*\/old-feature\.md\)/);
    assert.match(part, /Never delete its folder without the yes of the person/);
    assert.deepEqual(linkProblems(REPO, OLD_FEATURE), []);
    const stays = partOfText(read(OLD_FEATURE), 'Some of its screens stay');
    for (const word of ['`PCMP`', '`AC`', '`sources`', '`"outOfScope": true`', '`structure`', '`handoff`', '`config.json` names a person']) {
      assert.ok(stays.includes(word), word);
    }
  });

  it('the folder of an old feature goes only without open findings, committed and with the yes of a person', () => {
    const gone = partOfText(read(OLD_FEATURE), 'Nothing of it is left');
    const steps = [/no screen/i, /each of its files,? .* `PCMP`/i, /no open finding.*ux finding <audit>/i, /commit/i, /ask the person/i, /git rm -r/]
      .map((step) => gone.search(step));
    assert.ok(!steps.includes(-1), String(steps));
    assert.deepEqual(steps, [...steps].sort((x, y) => x - y));
    // Wide sources match files of other features. Nobody may be led to delete those.
    assert.match(gone, /Delete only what nothing uses any more.*`src\/\*\*`.*files of other features/);
    assert.match(gone, /does not solve a critical one.*in the redesign instead/);
  });

  // The critique once asked for more than the prototype skill makes and a designer is asked for, so it could only say `not-verified`.
  it('the critique asks for the pictures that the prototype skill makes, and every text names the same ones', () => {
    const SET = 'the default and the hardest one also at 768';
    const formats = 'skills/orchestration/using-ux-superpowers/references/file-formats.md';
    for (const text of [read(formats), ...NAMES.map((name) => read(fileOf(name)))]) {
      assert.match(flat(text), new RegExp(`pictures of each state (?:that can be reached, )?narrow and wide, ${SET}`));
    }
    assert.match(flat(read('skills/ux/ux-critique/SKILL.md')), new RegExp(`each state narrow \\([^)]*\\) and wide \\([^)]*\\), ${SET}`));
    assert.match(flat(read('skills/ux/prototype-design/SKILL.md')), /every state, narrow and wide, and of the default and the hardest one at 768/);
    // `ux design request` asks for the medium window in the default state only.
    assert.match(flat(read('skills/ux/ux-critique/SKILL.md')), /design from outside, the default state is enough at 768/);
  });

  it('a design that came back as a picture has a way on, in the skill and in the route', () => {
    for (const file of ['skills/ux/prototype-design/references/outside.md', 'providers/manual/README.md']) {
      assert.match(flat(read(file)), /`accessibility-design` stays `not-verified`.*`design` does not pass.*for pages.*`prototype\/`.*`ux waive`/, file);
    }
  });

  it('an audit changes nothing: its skills write no design and no code, and nobody signs', () => {
    const rows = rowsOf('audit');
    // Results of a review or a session with people, and what is known about them.
    const allowed = ['accessibility/', 'usability/', 'research.md', 'feature.json'];
    for (const row of rows) {
      for (const skill of row.skills) assert.deepEqual(skillOf(skill).writes.filter((item) => !allowed.includes(item)), [], skill);
      assert.deepEqual(signaturesIn(row), []);
    }
    for (const skill of ['ux-critique', 'accessibility-review', 'usability-testing']) assert.ok(rows.some(hasSkill(skill)), skill);
    assert.match(read(fileOf('audit')), /changes nothing/);
    // The review skills go on with corrections and another round.
    assert.match(partOf('audit', 'The steps'), /One round\. Leave out what a review skill says about correcting and reviewing again/);
  });
});

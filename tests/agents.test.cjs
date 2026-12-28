'use strict';

// The reviewers of the plugin: what they may do, which skills they load and what they are told to return.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EVIDENCE_COVERS } = require('../scripts/lib/gates.cjs');
const { endsWithVerdict } = require('../scripts/hooks/subagent-stop.cjs');
const { makeProject } = require('./helpers.cjs');
const { MAX_DESCRIPTION, countWords, read, readFrontmatter } = require('./skill-checks.cjs');
const catalog = require('../references/skill-catalog.json');
const evidenceSchema = require('../schemas/evidence.schema.json');
const findingSchema = require('../schemas/finding.schema.json');

const REPO = path.join(__dirname, '..');
const MAX_WORDS = 500;
/** The tools of each reviewer, and the checks that it judges. */
const REVIEWERS = {
  'ux-reviewer': { tools: 'Read, Grep, Glob', checks: ['ux-critique'] },
  'ux-qa': { tools: 'Read, Grep, Glob, Bash', checks: ['accessibility-design', 'ux-verification'] },
  'frontend-reviewer': { tools: 'Read, Grep, Glob', checks: ['frontend-review'] },
};
/** Any other field could give more rights, such as `memory`, or does nothing in a plugin, such as `permissionMode`. */
const FIELDS = ['name', 'description', 'tools', 'skills'];

const fileOf = (name) => `agents/${name}.md`;

/** What is wrong with the agent file. A skill that does not exist yet would be left out without a word. */
function agentProblems(root, name) {
  const text = read(root, fileOf(name));
  const { fields, problems } = readFrontmatter(text);
  if (fields.name !== name) problems.push(`the name is "${fields.name}"`);
  if (!fields.description) problems.push('has no description');
  else if (fields.description.length >= MAX_DESCRIPTION) problems.push(`the description has ${fields.description.length} characters`);
  if (countWords(text) >= MAX_WORDS) problems.push(`has ${countWords(text)} words`);
  for (const field of Object.keys(fields)) if (!FIELDS.includes(field)) problems.push(`has the field ${field}`);
  if (fields.tools !== REVIEWERS[name].tools) problems.push(`has the tools ${fields.tools}`);
  for (const skill of fields.skills?.split(',').map((part) => part.trim()) ?? []) {
    const entry = catalog.find((one) => one.name === skill);
    if (!entry) problems.push(`${skill} is not in the catalog`);
    else if (entry.agent !== name) problems.push(`${skill} belongs to ${entry.agent}`);
    else if (!fs.existsSync(path.join(root, 'skills', entry.module, skill, 'SKILL.md'))) problems.push(`${skill} does not exist yet`);
  }
  return problems;
}

describe('the reviewers', () => {
  it('each has its tools, only known fields and skills, and keeps to the limits', () => {
    for (const name of Object.keys(REVIEWERS)) assert.deepEqual(agentProblems(REPO, name), [], name);
  });

  it('each names its checks, and every check that needs another agent has one reviewer', () => {
    for (const [name, { checks }] of Object.entries(REVIEWERS)) {
      const text = read(REPO, fileOf(name));
      const named = Object.keys(EVIDENCE_COVERS).filter((check) => text.includes(`\`${check}\``));
      assert.deepEqual(named.sort(), [...checks].sort(), name);
    }
    const judged = Object.values(REVIEWERS).flatMap(({ checks }) => checks);
    assert.deepEqual([...judged, 'engineering-tests'].sort(), Object.keys(EVIDENCE_COVERS).sort());
  });

  it('each explains every severity and verdict that can be recorded, and the hook accepts these verdicts', () => {
    const verdicts = evidenceSchema.properties.verdict.enum;
    for (const name of Object.keys(REVIEWERS)) {
      const text = read(REPO, fileOf(name));
      for (const value of [...findingSchema.properties.severity.enum, ...verdicts]) {
        assert.match(text, new RegExp(`^- \`${value}\`: \\S`, 'm'), `${name}: ${value}`);
      }
      assert.ok(text.includes('| Severity | Node | Evidence | Recommendation |'), name);
      // The form that the agent is shown, with each verdict in it.
      const [, form] = /`(Verdict: )<verdict>`/.exec(text) ?? assert.fail(`${name} shows no last line`);
      for (const verdict of verdicts) assert.ok(endsWithVerdict(`Text\n\n${form}${verdict}`), verdict);
    }
  });
});

describe('the checks of an agent', () => {
  const problemsOf = (t, { skills, files = {}, more = '', tools = 'Read, Grep, Glob', body = 'Text.' } = {}) => {
    const lines = ['name: ux-reviewer', 'description: "Reviews."', `tools: ${tools}`, ...(skills ? [`skills: ${skills}`] : [])];
    const project = makeProject({ [fileOf('ux-reviewer')]: `---\n${lines.join('\n')}${more}\n---\n\n${body}\n`, ...files });
    t.after(project.cleanup);
    return agentProblems(project.root, 'ux-reviewer');
  };

  it('a skill has to be in the catalog, belong to the agent and exist', (t) => {
    const files = { 'skills/ux/ux-critique/SKILL.md': 'x', 'skills/ux/usability-testing/SKILL.md': 'x' };
    assert.deepEqual(problemsOf(t), []);
    assert.deepEqual(problemsOf(t, { skills: 'ux-critique, usability-testing', files }), []);
    assert.deepEqual(problemsOf(t, { skills: 'ux-critique' }), ['ux-critique does not exist yet']);
    assert.deepEqual(problemsOf(t, { skills: 'ux-critique, ux-magic', files }), ['ux-magic is not in the catalog']);
    assert.deepEqual(problemsOf(t, { skills: 'ux-verification', files }), ['ux-verification belongs to ux-qa']);
  });

  it('a right to edit, another field and too many words are problems', (t) => {
    assert.deepEqual(problemsOf(t, { tools: 'Read, Grep, Glob, Edit' }), ['has the tools Read, Grep, Glob, Edit']);
    // `memory` would add Read, Write and Edit.
    assert.deepEqual(problemsOf(t, { more: '\nmemory: project' }), ['has the field memory']);
    assert.match(problemsOf(t, { body: 'word '.repeat(MAX_WORDS) }).join(), /has 5\d\d words/);
  });
});

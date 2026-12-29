'use strict';

// The profiles are knowledge that agents load one file at a time. Each rule has to say where it comes from.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { profileOf } = require('../scripts/lib/stack.cjs');
const { countWords, linkProblems, read, titles } = require('./skill-checks.cjs');

const REPO = path.join(__dirname, '..');
const MAX_WORDS = 450;
const MAX_README_WORDS = 850;
const TOPICS = ['accessibility', 'components', 'data', 'performance', 'routing', 'security', 'state', 'structure', 'testing', 'tokens'];
/** What section 4 of the extension asks of a profile, and the file or the heading of the README that answers it. */
const REQUIRED = {
  'Framework detection rules': '#Detection', 'Supported versions': '#Versions', 'Recommended architecture patterns': 'structure.md',
  'Component conventions': 'components.md', 'Styling and theming': 'tokens.md', 'Design token translation': 'tokens.md',
  'Routing and navigation': 'routing.md', 'State management': 'state.md', 'Data fetching': 'data.md', Accessibility: 'accessibility.md',
  Performance: 'performance.md', Testing: 'testing.md', 'Build and verification commands': '#Commands',
  'Official documentation references': '#Official documentation', 'Known limitations': '#Known limitations',
};
/** A link with the day on which it was read, or the mark of a rule that has no source but us. */
const SOURCE = /\(\[[^\]]+\]\(https:\/\/[^)\s]+\)(?:, \[[^\]]+\]\(https:\/\/[^)\s]+\))*, \d{4}-\d{2}-\d{2}\)$|\(our rule\)$/;

const profiles = fs.readdirSync(path.join(REPO, 'profiles'));
const filesOf = (profile) => fs.readdirSync(path.join(REPO, 'profiles', profile)).map((name) => `profiles/${profile}/${name}`);
/** The items of all lists, with their further lines, as one line each. */
const rulesIn = (text) => [...text.matchAll(/^- .*(?:\n {2}\S.*)*/gm)].map(([rule]) => rule.replace(/\s+/g, ' ').trim());

test('there is a profile for each framework that "ux stack" sends to one', () => {
  assert.deepEqual(profiles, ['react-vite']);
  const { file } = profileOf({ framework: 'react-vite', versions: {} });
  assert.equal(path.relative(REPO, file).split(path.sep).join('/'), 'profiles/react-vite/README.md');
});

for (const profile of profiles) {
  const readme = `profiles/${profile}/README.md`;

  test(`${profile}: one short file for each topic, and the README leads to all of them`, () => {
    assert.deepEqual(filesOf(profile).sort(), [readme, ...TOPICS.map((topic) => `profiles/${profile}/${topic}.md`)].sort());
    for (const file of filesOf(profile)) {
      const words = countWords(read(REPO, file));
      assert.ok(words <= (file === readme ? MAX_README_WORDS : MAX_WORDS), `${file} has ${words} words`);
      assert.deepEqual(linkProblems(REPO, file), []);
    }
    for (const topic of TOPICS) assert.ok(read(REPO, readme).includes(`](${topic}.md)`), topic);
  });

  test(`${profile}: it answers what the extension asks of a profile`, () => {
    const headings = titles(read(REPO, readme), '##');
    for (const [what, where] of Object.entries(REQUIRED)) {
      const isThere = where.startsWith('#') ? headings.includes(where.slice(1))
        : fs.existsSync(path.join(REPO, 'profiles', profile, where));
      assert.ok(isThere, `${what}: ${where}`);
    }
  });

  test(`${profile}: every rule names its source and the day, or says that it is ours`, () => {
    for (const file of filesOf(profile).filter((name) => name !== readme)) {
      const rules = rulesIn(read(REPO, file));
      assert.ok(rules.length >= 3, `${file} has ${rules.length} rules`);
      for (const rule of rules) assert.match(rule, SOURCE, file);
      const own = rules.filter((rule) => rule.endsWith('(our rule)'));
      assert.ok(own.length < rules.length, `${file} has only rules of ours`);
    }
  });

  test(`${profile}: it installs and upgrades nothing`, () => {
    const changing = /@latest|\b(?:npm|pnpm|yarn|bun) (?:i|install|add|update|upgrade)\b|npx (?!--no-install)/;
    for (const file of filesOf(profile)) {
      assert.doesNotMatch(read(REPO, file), changing, file);
    }
  });
}

'use strict';

// The page that shows the whole system: what ux writes into it, what the lint rule asks of it, and that it is signed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { loadProject } = require('../scripts/lib/artifacts.cjs');
const { deriveFeature, deriveProject } = require('../scripts/lib/derive.cjs');
const { lint } = require('../scripts/lib/lint.cjs');
const { makeFeature, makeNode } = require('./helpers.cjs');

const UX = path.join(__dirname, '..', 'scripts', 'ux.cjs');
const DIR = 'docs/ux-superpowers/project';
const PAGE = `${DIR}/system.html`;
const BUTTON = 'CMP-button-aaaa';
const token = (id, name, $type, $value, more = {}) => makeNode(id, [], { title: name, name, $type, $value, ...more });
const TOKENS = [
  token('TOK-paper-aaaa', '--color-paper', 'color', '#fdfcf8'),
  token('TOK-ink-aaaa', '--color-ink', 'color', '#23211c'),
  token('TOK-body-aaaa', '--text-body', 'dimension', '17px', { title: 'Text size of everything' }),
  token('TOK-face-aaaa', '--font-body', 'fontFamily', 'Vollkorn, Georgia, serif', { title: 'Typeface' }),
  token('TOK-gap-aaaa', '--space-2', 'dimension', '12px', { title: 'Spacing in a control' }),
];
const EXAMPLES = `<div data-show-variant="primary" data-show-state="default"><button class="button">Send</button></div>
<div data-show-variant="quiet" data-show-state="focus"><button class="button is-focus">Back</button></div>`;
const STYLE = '.button { color: var(--color-paper); background: var(--color-ink); font: 1em var(--font-body); padding: var(--space-2); }';
const entry = ({ id = BUTTON, style = STYLE, examples = EXAMPLES } = {}) =>
  `<section id="${id}">\n<h2>Button</h2>\n<style>\n${style}\n</style>\n${examples}\n</section>\n`;

/** A project with tokens and one component in two variants and two states. Without `page` there is no page yet. */
function setup(t, { changeType = 'greenfield', page = null, button = {} } = {}) {
  const f = makeFeature({ changeType });
  t.after(f.cleanup);
  f.write(`${DIR}/tokens.json`, { schema: 'ux/nodes@1', nodes: TOKENS });
  f.write(`${DIR}/components.json`, { schema: 'ux/nodes@1', nodes: [
    makeNode(BUTTON, ['TOK-ink-aaaa'], { title: 'Button', variants: ['primary', 'quiet'], states: ['default', 'focus'], ...button }),
  ] });
  const run = (...args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [UX, ...args], { cwd: f.root, encoding: 'utf8' });
    return { status, out: `${stdout}${stderr}` };
  };
  const render = () => run('render', 'project');
  const found = () => lint(f.root, 'project').filter(({ rule }) => rule === 'system-page');
  if (page !== null) {
    f.write(PAGE, `<!doctype html>\n<title>System</title>\n<!-- ux:tokens -->\n<!-- /ux:tokens -->\n${page}`);
    const { status, out } = render();
    assert.equal(status, 0, out);
  }
  return { ...f, run, render, found };
}
const messages = (problems, severity = 'error') => {
  assert.deepEqual(problems.filter((problem) => problem.severity !== severity), []);
  return problems.map(({ message }) => message);
};

// ---- What has to be there

test('a page that shows everything has no problem', (t) => {
  assert.deepEqual(setup(t, { page: entry() }).found(), []);
});

test('without a page there is one problem: an error for a new product, a note for a system that comes from existing code', (t) => {
  for (const [changeType, severity] of [['greenfield', 'error'], ['feature', 'note']]) {
    const [message, ...others] = messages(setup(t, { changeType }).found(), severity);
    assert.deepEqual(others, []);
    assert.match(message, /project\/system\.html.*render project/);
  }
});

test('nobody is asked for a page without the module ux, without a system, or in a run for a feature', (t) => {
  const f = setup(t);
  assert.deepEqual(lint(f.root, 'checkout').filter(({ rule }) => rule === 'system-page'), []);
  f.write('docs/ux-superpowers/config.json', { schema: 'ux/config@1', modules: ['frontend'] });
  assert.deepEqual(f.found(), []);
  f.write('docs/ux-superpowers/config.json', { schema: 'ux/config@1', modules: ['ux'] });
  assert.equal(f.found().length, 1);
  for (const name of ['tokens.json', 'components.json']) f.write(`${DIR}/${name}`, { schema: 'ux/nodes@1', nodes: [] });
  assert.deepEqual(f.found(), []);
});

test('a component, a variant, a state and a width that are missing are named', (t) => {
  const [none] = setup(t, { page: '<p>Nothing yet</p>\n' }).found();
  assert.deepEqual([none.id, none.file, none.severity], [BUTTON, PAGE, 'error']);
  assert.match(none.message, /no entry.*<section id="CMP-button-aaaa">/);

  const one = '<div data-show-variant="primary" data-show-state="default"><button>Send</button></div>';
  const f = setup(t, { changeType: 'feature', page: entry({ examples: one }), button: { widths: ['narrow', 'wide'] } });
  const [message, ...others] = messages(f.found(), 'note');
  assert.deepEqual(others, []);
  assert.match(message, /variant "quiet".*state "focus".*width "narrow", "wide"/);
  assert.equal(f.found()[0].line, f.read(PAGE).split('\n').findIndex((line) => line.includes(`id="${BUTTON}"`)) + 1);
});

test('an example that is empty, in a comment, in a template or in another entry shows nothing', (t) => {
  const first = '<div data-show-variant="primary" data-show-state="default"><button>Send</button></div>';
  const second = '<div data-show-variant="quiet" data-show-state="focus"><button>Back</button></div>';
  const isMissing = (page) => messages(setup(t, { page }).found()).some((message) => /variant "quiet".*state "focus"/.test(message));
  assert.equal(isMissing(entry({ examples: first + second })), false);
  for (const examples of [`${first}<div data-show-variant="quiet" data-show-state="focus"> </div>`, `${first}<!-- ${second} -->`,
    `${first}<template>${second}</template>`]) assert.equal(isMissing(entry({ examples })), true, examples);
  assert.equal(isMissing(entry({ examples: first }) + entry({ id: 'CMP-link-aaaa', examples: second })), true);
});

test('what the page shows and no node names is a problem too', (t) => {
  const odd = `${EXAMPLES}<div data-show-state="blinking"><button>Send</button></div>`;
  assert.match(messages(setup(t, { page: entry({ examples: odd }) }).found()).join(), /shows the state "blinking", which.*components\.json/);
  const [lost, ...others] = setup(t, { page: entry() + entry({ id: 'CMP-link-aaaa' }) }).found();
  assert.deepEqual([lost.id, lost.severity, others], ['CMP-link-aaaa', 'error', []]);
  assert.match(lost.message, /no component with this ID/);
  assert.match(messages(setup(t, { page: entry() + entry() }).found()).join(), /two entries/);
});

test('a component that exists in the code names its file, and one that the project shows elsewhere needs only a link', (t) => {
  const button = { exists: 'src/ui/Button.tsx' };
  assert.match(messages(setup(t, { page: entry(), button }).found()).join(), /src\/ui\/Button\.tsx/);
  assert.deepEqual(setup(t, { page: entry({ examples: `<p>src/ui/Button.tsx</p>${EXAMPLES}` }), button }).found(), []);
  const link = '<p>src/ui/Button.tsx: <a data-shown-in="Storybook" href="http://localhost:6006/?path=/docs/button">Storybook</a></p>';
  assert.deepEqual(setup(t, { page: entry({ examples: link }), button }).found(), []);
  // Nothing can show a component that does not exist yet.
  assert.match(messages(setup(t, { page: entry({ examples: link }) }).found()).join(), /variant "primary"/);
});

// ---- It cannot show what is not in the list

test('a color, a size, a typeface or a distance of its own is an error', (t) => {
  for (const [style, expected] of [['color: #b4232c', /#b4232c/], ['font-size: 23px', /23px/], ['font-family: Lato', /Lato/], ['padding: 13px', /13px/]]) {
    const problems = setup(t, { page: entry({ style: `${STYLE}\n.odd { ${style}; }` }) }).found();
    assert.equal(problems.length, 1, style);
    assert.match(messages(problems).join(), expected);
    assert.ok(problems[0].line > 1);
  }
});

test('a variable that no token has, or that gets another value on the page, is an error', (t) => {
  const of = (style) => messages(setup(t, { page: entry({ style: `${STYLE}\n${style}` }) }).found()).join();
  assert.match(of('.odd { color: var(--color-red); }'), /--color-red.*no token/);
  assert.match(of('.odd { --color-ink: var(--color-paper); }'), /--color-ink.*tokens\.json/);
  assert.match(of('.odd { --edge: 13px; }'), /--edge/);
  assert.equal(of('.odd { --edge: var(--space-2); --columns: 3; margin: var(--edge); }'), '');
});

test('the page loads nothing, because only the page is signed', (t) => {
  for (const [more, name] of [['<link rel="stylesheet" href="kit.css">', 'kit.css'], ['<script>show()</script>', 'script'], ['<img src="logo.png" alt="">', 'logo.png'],
    ['<style>@import "kit.css";</style>', 'kit.css'], ['<style>.a { background: url(paper.png); }</style>', 'paper.png'], ['<iframe src="button.html"></iframe>', 'iframe']]) {
    const text = messages(setup(t, { page: entry({ examples: EXAMPLES + more }) }).found()).join();
    assert.ok(text.includes(name), `${more}: ${text}`);
  }
  const own = '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt=""><svg><use href="#mark"></use></svg><a href="https://example.com/">Docs</a>';
  assert.deepEqual(setup(t, { page: entry({ examples: EXAMPLES + own }) }).found(), []);
});

test('a token that changed, and a list that somebody edited, are errors until ux render project ran', (t) => {
  const f = setup(t, { page: entry(), changeType: 'feature' });
  f.editNode('tokens.json', 'TOK-ink-aaaa', { $value: '#101010' }, 'project');
  assert.match(messages(f.found()).join(), /older than tokens\.json.*render project/);
  assert.match(f.render().out, /Wrote/);
  assert.deepEqual(f.found(), []);
  assert.match(f.read(PAGE), /--color-ink: #101010;/);

  f.write(PAGE, f.read(PAGE).replace('--color-ink: #101010;', '--color-ink: #202020;'));
  assert.match(messages(f.found()).join(), /edited by hand.*render project/);
  f.write(PAGE, entry());
  assert.match(messages(f.found()).join(), /no place for the tokens.*<!-- ux:tokens -->/s);
});

test('what does not change the page does not make it old: notes, places, and Windows line ends', (t) => {
  const f = setup(t, { page: entry() });
  f.editNode('tokens.json', 'TOK-ink-aaaa', { notes: 'Asked in May', places: ['src/a.css:3'] }, 'project');
  f.write(PAGE, f.read(PAGE).replaceAll('\n', '\r\n'));
  assert.deepEqual(f.found(), []);
  const before = f.read(PAGE);
  assert.match(f.render().out, /up to date/);
  assert.equal(f.read(PAGE), before);
});

test('a second value for one name needs its theme, and a value that CSS cannot take is reported', (t) => {
  const f = setup(t, { page: entry() });
  f.addNodes('tokens.json', [token('TOK-dark-aaaa', '--color-ink', 'color', '#eeeeee')], 'project');
  f.render();
  assert.match(messages(f.found()).join(), /TOK-ink-aaaa.*"theme"/);
  f.editNode('tokens.json', 'TOK-dark-aaaa', { theme: 'dark' }, 'project');
  f.render();
  assert.deepEqual(f.found(), []);
  assert.match(f.read(PAGE), /:root:has\(#ux-theme-dark:checked\) \{\n--color-ink: #eeeeee;\n\}/);

  f.editNode('tokens.json', 'TOK-gap-aaaa', { $value: { small: '4px' } }, 'project');
  f.render();
  assert.ok(messages(f.found()).some((message) => /as it stands in CSS/.test(message)));
});

// ---- What ux writes

test('ux render project makes the page, keeps what a person wrote, and changes one line for one token', (t) => {
  const f = setup(t);
  assert.match(f.render().out, /Wrote docs\/ux-superpowers\/project\/system\.html/);
  const empty = f.read(PAGE);
  for (const { id, name, title } of TOKENS.map(({ id: one, name, title }) => ({ id: one, name, title }))) {
    assert.ok(empty.includes(`id="${id}"`) && empty.includes(name) && empty.includes(title), id);
  }
  f.write(PAGE, `${empty.trimEnd()}\n${entry()}`);
  assert.deepEqual(f.found(), []);
  f.addNodes('tokens.json', [token('TOK-line-aaaa', '--color-line', 'color', '{TOK-ink-aaaa}', { deps: ['TOK-ink-aaaa'] })], 'project');
  const before = f.read(PAGE).split('\n');
  f.render();
  const after = f.read(PAGE).split('\n');
  assert.ok(after.join('\n').endsWith(entry()));
  // The variable, its row, and the line with the hashes.
  assert.equal(after.filter((line) => !before.includes(line)).length, 3);
  assert.ok(after.includes('--color-line: var(--color-ink);'));
});

test('no text of a token can become HTML or CSS of the page', (t) => {
  const f = setup(t, { page: entry() });
  f.editNode('tokens.json', 'TOK-ink-aaaa', { title: '</style><script>alert(1)</script>' }, 'project');
  f.addNodes('tokens.json', [token('TOK-bad-aaaa', '--x"><b>', 'color', 'red;} body{display:none')], 'project');
  f.render();
  const text = f.read(PAGE);
  assert.doesNotMatch(text, /<script|<b>/);
  assert.doesNotMatch(text.slice(0, text.indexOf('</style>')), /red|--x/);
  assert.equal(messages(f.found()).filter((message) => /as it stands in CSS/.test(message)).length, 1);
});

test('ux render project does not touch a page without a place for the tokens, or while a file is broken', (t) => {
  const f = setup(t);
  f.write(PAGE, '<p>Mine</p>\n');
  const refused = f.render();
  assert.equal(refused.status, 1);
  assert.match(refused.out, /<!-- ux:tokens -->/);
  assert.equal(f.read(PAGE), '<p>Mine</p>\n');
  f.write(`${DIR}/tokens.json`, '{');
  assert.equal(f.render().status, 2);
  f.write(`${DIR}/tokens.json`, { schema: 'ux/nodes@1', nodes: [] });
  assert.match(f.render().out, /no TOK node/);
});

// ---- The signature

test('the page is signed with the foundation, and a project signed without one stays signed', (t) => {
  const f = setup(t, { changeType: 'feature' });
  f.passUpTo('verified');
  const foundation = () => deriveProject(f.root).checkpoints.foundation;
  assert.equal(foundation().status, 'passed');
  f.render();
  assert.match(foundation().missing.join(), /DOC-system-root in docs\/ux-superpowers\/project\/system\.html/);
  assert.equal(deriveFeature(f.root, 'checkout').checkpoints.verified.status, 'passed'); // Nothing in a feature is based on it.
  f.decide('project', 'foundation');
  assert.equal(foundation().status, 'passed');
  const hash = () => loadProject(f.root).nodes.get('DOC-system-root').own;
  const before = hash();
  f.write(PAGE, f.read(PAGE) + entry());
  assert.notEqual(hash(), before);
  assert.notEqual(foundation().status, 'passed');
  assert.deepEqual(deriveProject(f.root).problems, []);
});

test('the request names the page to open, and only when there is one', (t) => {
  const f = setup(t);
  assert.doesNotMatch(f.run('request', 'project', 'foundation').out, /Open this page/);
  f.render();
  const { out } = f.run('request', 'project', 'foundation');
  assert.match(out, /Open this page in a browser[^\n]*\n {2}- docs\/ux-superpowers\/project\/system\.html\n/);
  assert.match(out, /From "ux lint project"[^]*system-page: CMP-button-aaaa/);
});

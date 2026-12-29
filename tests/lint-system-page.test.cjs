'use strict';

// The page that shows the whole system: what ux writes into it, what the lint rule asks of it, and that it is signed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { loadProject } = require('../scripts/lib/artifacts.cjs');
const { deriveFeature, deriveProject } = require('../scripts/lib/derive.cjs');
const { lint } = require('../scripts/lib/lint.cjs');
const { cssValue } = require('../scripts/lib/system-page.cjs');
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
/** Nothing that this line does not name is loaded or run. */
const POLICY = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; font-src data:; '
  + 'media-src data:; base-uri \'none\'; form-action \'none\'">';
const MARKS = '<!-- ux:tokens -->\n<!-- /ux:tokens -->';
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
    f.write(PAGE, `<!doctype html>\n<meta charset="utf-8">\n${POLICY}\n<title>System</title>\n${MARKS}\n${page}`);
    const { status, out } = render();
    assert.equal(status, 0, out);
  }
  /** The problems with something else below the tokens. This is faster than a new project. */
  const foundWith = (body) => {
    const text = f.read(PAGE);
    f.write(PAGE, `${text.slice(0, text.indexOf('<!-- /ux:tokens -->'))}<!-- /ux:tokens -->\n${body}`);
    return found();
  };
  const setTokens = (nodes) => f.write(`${DIR}/tokens.json`, { schema: 'ux/nodes@1', nodes });
  const setButton = (more) => f.editNode('components.json', BUTTON, more, 'project');
  return { ...f, run, render, found, foundWith, setTokens, setButton };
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

test('a component without variants and states needs one example too', (t) => {
  const f = setup(t, { page: entry() });
  const head = `<section id="${BUTTON}"><h2>Page header</h2></section>\n`;
  const shown = `<section id="${BUTTON}"><h2>Page header</h2><div data-show-state="default"><p>Orders</p></div></section>\n`;
  for (const fields of [{ variants: undefined, states: undefined }, { variants: [], states: [] }]) {
    f.setButton(fields);
    assert.match(messages(f.foundWith(head)).join(), /no example.*data-show-state="default"/);
    assert.deepEqual(f.foundWith(shown), []);
  }
  assert.match(messages(f.foundWith(shown.replace('default', 'busy'))).join(), /shows the state "busy"/);
});

test('variants, states and widths that are no lists of texts are named', (t) => {
  const f = setup(t, { page: entry() });
  for (const [field, value] of [['variants', [{ name: 'primary' }]], ['states', { default: 'x' }], ['widths', 'narrow'], ['states', ['default', ' ']]]) {
    f.setButton({ variants: ['primary', 'quiet'], states: ['default', 'focus'], widths: undefined, [field]: value });
    assert.ok(messages(f.found()).some((message) => message.includes(`"${field}"`) && /list of texts/.test(message)), field);
  }
});

test('an example counts only with something in it that people see', (t) => {
  const f = setup(t, { page: entry() });
  f.setButton({ variants: undefined, states: ['default', 'busy'] });
  const isShown = (inner, box = 'div') => !f.foundWith(entry({ examples: `<div data-show-state="default"><p>Send</p></div><${box} data-show-state="busy">${inner}</${box}><p>After</p>` })).length;
  for (const inner of ['<span></span>', '<button></button>', '<div><div></div></div>', '<br>', '<input type="hidden">']) assert.equal(isShown(inner), false, inner);
  assert.equal(isShown('', 'button'), false);
  assert.match(messages(f.foundWith(entry({ examples: '<div data-show-state="default">A</div><div data-show-state="busy"><div class="skeleton"></div></div>' }))).join(), /empty boxes.*aria-label/);
  for (const inner of ['Sending', '<div><span></span><b>Sending</b></div>', '<input>', '<svg><path d="M0 0h9"/></svg>', '<span role="status" aria-label="Sending"></span>',
    '<div></div><div>Sending</div>']) assert.equal(isShown(inner), true, inner);
  // One box in another: the text belongs to both.
  f.setButton({ variants: ['quiet'], states: ['default', 'busy'] });
  assert.deepEqual(f.foundWith(entry({ examples: '<div data-show-variant="quiet"><div data-show-state="default"><i></i>A</div><div data-show-state="busy">B</div></div>' })), []);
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
  assert.match(of('@property --color-ink { syntax: "<length>"; inherits: true; initial-value: 0; }'), /--color-ink.*tokens\.json/);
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
  const [edited, ...rest] = messages(f.found());
  assert.deepEqual(rest, []);
  assert.match(edited, /not written by ux.*Move it below the end mark/);
  assert.doesNotMatch(edited, /Run ux render project/); // It refuses, so nobody is sent there first.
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

test('what CSS hides from a simple reader is found: a style without quotes, entities, and CSS in an HTML comment', (t) => {
  const f = setup(t, { page: entry() });
  for (const [more, expected] of [['<p style=color:#b4232c>No</p>', /#b4232c/], ['<p style="colo&#114;: #b4232c">No</p>', /#b4232c/],
    ['<style><!--\n.odd { color: #b4232c; }\n--></style>', /#b4232c/], ['<p style=\'font-family: "Lato"\'>No</p>', /Lato/],
    ['<p style=color:var(--color-red)>No</p>', /--color-red/], ['<style>.odd { --edge: red; color: var(--edge); }</style>', /--edge to red/]]) {
    const problems = f.foundWith(`${entry()}\n${more}`);
    assert.equal(problems.length, 1, `${more}: ${JSON.stringify(problems)}`);
    assert.match(messages(problems).join(), expected);
    const line = f.read(PAGE).split('\n').findIndex((text) => /No<|odd/.test(text)) + 1;
    assert.equal(problems[0].line, line, more);
  }
  for (const more of ['<p title="color: #b4232c">Don\'t</p>', '<!-- <p style="color: #b4232c">Old</p> -->']) assert.deepEqual(f.foundWith(entry() + more), [], more);
});

test('an escape in CSS is an error where it can hide a name, and not in a text or before the colon of a class', (t) => {
  const f = setup(t, { page: entry() });
  for (const style of [':root { --\\63olor-ink: red; }', '.odd { background: \\72 ed; }', '.odd { background: u\\rl(x.png); }']) {
    assert.match(messages(f.foundWith(entry({ style: `${STYLE}\n${style}` }))).join(), /backslash/, style);
  }
  assert.match(messages(f.foundWith(`${entry()}<p style="background: \\72 ed">No</p>`)).join(), /backslash/);
  for (const name of ['.ux\\-tokens', '.\\32xl', '.a\\_b']) {
    assert.match(messages(f.foundWith(entry({ style: `${STYLE}\n${name} { margin: 0; }` }))).join(), /backslash.*or give the class another name/, name);
  }
  // The class names of Tailwind. What follows them is still read.
  for (const name of ['.bg-\\[var\\(--color-ink\\)\\]', '.\\!mt-0', '.w-1\\/2', ".a\\'b", '.a\\"b', '.a\\{b', '.a\\/*b', '.a\\(b']) {
    assert.deepEqual(f.foundWith(entry({ style: `${STYLE}\n${name} { margin: 0; }` })), [], name);
    const text = messages(f.foundWith(entry({ style: `${STYLE}\n${name} { margin: 0; }\n.odd { background: url(x.png); color: #b4232c; }` }))).join();
    assert.ok(text.includes('x.png') && text.includes('#b4232c'), `${name}: ${text}`);
  }
  // In a comment a backslash is no escape, so this one ends where it seems to end.
  const afterComment = messages(f.foundWith(entry({ style: `${STYLE}\n/* src\\ui\\*/ .odd { background: url(x.png); color: #b4232c; }` }))).join();
  assert.ok(afterComment.includes('x.png') && afterComment.includes('#b4232c'), afterComment);
  assert.deepEqual(f.foundWith(entry({ style: `${STYLE}\n/* src\\ui\\*/ .even { margin: 0; }` })), []);
  assert.deepEqual(f.foundWith(entry({ style: `${STYLE}\n.md\\:odd::before { content: "\\2192"; } /* a\\b */` })), []);
});

test('no CSS outside of the marks can repaint or hide the list of tokens', (t) => {
  const f = setup(t, { page: entry() });
  for (const style of ['#TOK-ink-aaaa .ux-sample { background: var(--color-paper); }', '.ux-tokens { display: none; }', '[id^="TOK"] { display: none; }', '[class*="ux-sample"] { display: none; }',
    '@media (min-width: 1px) { .ux-token { order: 2; } }']) {
    const problems = f.foundWith(entry({ style: `${STYLE}\n${style}` }));
    assert.equal(problems.length, 1, style);
    assert.match(messages(problems).join(), /the list of tokens/, style);
  }
  assert.deepEqual(f.foundWith(entry({ style: `${STYLE}\n#${BUTTON} .button { margin: 0; }\nsection[id="${BUTTON}"] h2, [id^='CMP-'] p { margin: 0; }` })), []);
});

test('nothing runs or loads, in whatever way it is written', (t) => {
  const f = setup(t, { page: entry() });
  for (const more of ['<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" onerror="alert(1)">', '<button onclick="go()">Go</button>', '<a href="javascript:go()">Go</a>',
    '<a href="java&#10;script:go()">Go</a>', '<a href="javascript&colon;go()">Go</a>', '<a href="https://example.com/" ping="https://example.com/seen">Go</a>',
    '<link rel="stylesheet" href="data:text/css,.button{color:red}">', '<link rel="preconnect" href="#">', '<base href="#">',
    '<style>@import url(data:text/css,.button{});</style>', '<style>@import "#a";</style>', '<meta http-equiv="refresh" content="0;url=#x">',
    '<img srcset="data:image/gif;base64,R0lGODlhAQABAAAAACw= 1x, big.png 2x">', '<table background="x.png"><tr><td>1</td></tr></table>',
    '<style>.a { background: image-set("x.png" 1x); }</style>', '<style>.a { background: -webkit-image-set("x.png" 1x); }</style>',
    '<style>.a { background: URL( "x.png" ); }</style>', '<p style=background:url(x.png)>No</p>', '<img src="data:text/html,x">',
    '<svg><use href="kit.svg#mark"></use></svg>', '<svg><image xlink:href="x.png"></image></svg>', '<embed src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">']) {
    const text = messages(f.foundWith(entry() + more)).join();
    assert.match(text, /loads nothing and runs nothing/, more);
  }
  for (const more of ['<style>.a::before { content: "url(x.png) @import"; } /* url(x.png) */</style>', '<a href="mailto:help@example.com">Write</a>',
    '<a href="../../src/ui/Button.tsx?a=1&amp;b=2">Code</a>', '<a href="#CMP-button-aaaa">Up</a>',
    '<style>.a { background: url("data:image/svg+xml,%3Csvg/%3E"); }</style>']) assert.deepEqual(f.foundWith(entry() + more), [], more);
});

test('the page itself tells the browser to load and run nothing, before anything else stands on it', (t) => {
  const f = setup(t);
  f.render();
  const text = f.read(PAGE);
  assert.ok(text.includes(POLICY));
  assert.doesNotMatch(messages(f.found()).join(), /Content-Security-Policy/);
  for (const other of [text.replace(`${POLICY}\n`, ''), text.replace(POLICY, POLICY.replace("default-src 'none'", 'default-src *')),
    text.replace(POLICY, `<style></style>${POLICY}`), text.replace(POLICY, `<!-- ${POLICY} -->`), text.replace(POLICY, `Hello ${POLICY}`)]) {
    f.write(PAGE, other);
    assert.ok(messages(f.found()).some((message) => message.includes(POLICY)), other.slice(0, 300));
  }
});

test('two values for one name in one theme are a problem, and the page shows the first', (t) => {
  const f = setup(t, { page: entry() });
  f.setTokens([...TOKENS, token('TOK-night-aaaa', '--color-ink', 'color', '#eeeeee', { theme: 'dark' }), token('TOK-dusk-aaaa', '--color-ink', 'color', '#dddddd', { theme: 'Dark' })]);
  f.render();
  const [problem, ...others] = f.found();
  assert.deepEqual([problem.id, problem.severity, others], ['TOK-dusk-aaaa', 'error', []]);
  assert.match(problem.message, /--color-ink.*TOK-night-aaaa.*dark/);
  assert.match(f.read(PAGE), /:checked\) \{\n--color-ink: #eeeeee;\n\}/);
});

test('a theme that swaps two tokens shows the value of the token that is named, not what the name means there', (t) => {
  const f = setup(t, { page: entry() });
  f.setTokens([...TOKENS, token('TOK-inkdark-aaaa', '--color-ink', 'color', '{TOK-paper-aaaa}', { theme: 'dark', deps: ['TOK-paper-aaaa'] }),
    token('TOK-paperdark-aaaa', '--color-paper', 'color', '{TOK-ink-aaaa}', { theme: 'dark', deps: ['TOK-ink-aaaa'] }),
    token('TOK-edge-aaaa', '--edge', 'border', '1px solid var(--color-ink)', { theme: 'dark' }),
    token('TOK-soft-aaaa', '--soft', 'color', 'var(--none, rgb(0 0 0 / 0.5))')]);
  f.render();
  assert.deepEqual(f.found(), []);
  assert.match(f.read(PAGE), /:checked\) \{\n--color-ink: #fdfcf8;\n--color-paper: #23211c;\n--edge: 1px solid #fdfcf8;\n\}/);
  assert.match(f.read(PAGE), /--soft: rgb\(0 0 0 \/ 0\.5\);/);
  assert.doesNotMatch(f.read(PAGE).split('</style>')[0], /: [^;]*var\(--color/);
  assert.ok(f.read(PAGE).includes('<code>#fdfcf8, as {TOK-paper-aaaa}</code>'));
});

test('a value with var() follows the theme like the same CSS in an app, also through other tokens', (t) => {
  const f = setup(t, { page: entry() });
  f.setTokens([token('TOK-edge-aaaa', '--edge', 'border', '1px solid var(--line-color)'), token('TOK-field-aaaa', '--field', 'border', '{TOK-edge-aaaa}', { deps: ['TOK-edge-aaaa'] }), ...TOKENS,
    token('TOK-linecolor-aaaa', '--line-color', 'color', 'var(--color-ink)'), token('TOK-quiet-aaaa', '--quiet', 'border', '1px solid var(--color-paper)'),
    token('TOK-night-aaaa', '--color-ink', 'color', '#eeeeee', { theme: 'dark' }), token('TOK-high-aaaa', '--color-ink', 'color', '#000000', { theme: 'high' }),
    token('TOK-linehigh-aaaa', '--line-color', 'color', '#111111', { theme: 'high' })]);
  f.render();
  assert.deepEqual(f.found(), []);
  const text = f.read(PAGE);
  assert.match(text, /\n--edge: 1px solid #23211c;\n--field: 1px solid #23211c;\n/);
  assert.match(text, /dark:checked\) \{\n--color-ink: #eeeeee;\n--edge: 1px solid #eeeeee;\n--field: 1px solid #eeeeee;\n--line-color: #eeeeee;\n\}/);
  assert.match(text, /high:checked\) \{\n--color-ink: #000000;\n--line-color: #111111;\n--edge: 1px solid #111111;\n--field: 1px solid #111111;\n\}/);
  assert.ok(text.includes('<code>var(--color-ink), dark: #eeeeee</code>'));
});

test('a long chain of tokens has its value, and one that leads back to itself has none', (t) => {
  const f = setup(t, { page: entry() });
  const chain = Array.from({ length: 6000 }, (_, i) => token(`TOK-${i}-aaaa`, `--c${i}`, 'color', `var(--c${i + 1})`));
  const nodes = (list) => new Map(list.map((data) => [data.id, { id: data.id, kind: 'TOK', data }]));
  const all = nodes([...chain, token('TOK-6000-aaaa', '--c6000', 'color', '#123456')]);
  assert.equal(cssValue(all.get('TOK-0-aaaa'), all), '#123456');
  const loop = nodes([token('TOK-a-aaaa', '--a', 'color', 'var(--b)'), token('TOK-b-aaaa', '--b', 'color', 'var(--a, red)')]);
  assert.deepEqual([...loop.values()].map((node) => cssValue(node, loop)), [null, null]);
});

test('a value that CSS cannot take is reported and does not touch the other tokens', (t) => {
  const f = setup(t, { page: entry() });
  const values = ['x[ 3px', ') 3px (', '(3px]', "O'Reilly", '"open', 'red !important', 'var(--nowhere)', 'var(--color-odd)', 'a\fb', 'url(https://example.com/x.png)', 'url(photo.png)',
    'image-set("x.png" 1x)', 'linear-gradient(red, blue), src("x.png")'];
  f.setTokens([...values.map(($value, i) => token(`TOK-odd${'abcdefghijklmnop'[i]}-aaaa`, `--color-odd${i || ''}`, 'color', $value)), ...TOKENS]);
  f.render();
  assert.equal(messages(f.found()).filter((message) => /as it stands in CSS/.test(message)).length, values.length);
  const [css] = f.read(PAGE).split('</style>');
  assert.match(css, /:root \{\n--color-paper: #fdfcf8;/);
  assert.doesNotMatch(f.read(PAGE), /--ux: [^"]*(?:example|\.png|3px [([])/);
  f.setTokens([...TOKENS, token('TOK-dots-aaaa', '--dots', 'gradient', 'url("data:image/gif;base64,R0lGODlhAQABAAAAACw=")')]);
  f.render();
  assert.deepEqual(f.found(), []);
});

test('the name of a typeface gets quotes when it is no name in CSS, and a variable keeps its letters', (t) => {
  const f = setup(t, { page: entry() });
  f.setTokens([...TOKENS, token('TOK-sans-aaaa', '--font-sans', 'fontFamily', "O'Reilly Sans, 'Source Serif 4', 8bit, sans-serif"),
    token('TOK-size-aaaa', '--größe', 'dimension', '18px', { title: 'Text size of a head' })]);
  f.render();
  assert.match(f.read(PAGE), /\n--font-sans: "O'Reilly Sans", 'Source Serif 4', "8bit", sans-serif;\n--größe: 18px;\n/);
  assert.deepEqual(f.foundWith(entry({ style: `${STYLE}\n.big { font-size: var(--größe); }` })), []);
});

// ---- What ux writes

test('ux render project never deletes what somebody wrote between the marks', (t) => {
  const f = setup(t);
  const before = `<!doctype html>\n${POLICY}\n`;
  const refused = (text) => {
    f.write(PAGE, text);
    const { status, out } = f.render();
    assert.equal(status, 1, out);
    assert.equal(f.read(PAGE), text);
    assert.match(out, /not written by ux.*Move it below the end mark/);
    assert.ok(out.includes(MARKS), out);
    assert.doesNotMatch(messages(f.found()).join(), /Run ux render project/);
  };
  refused(`${before}<!-- ux:tokens -->\n${entry()}<!-- /ux:tokens -->\n`);
  refused(`${before}<!-- ux:tokens my own note -->\n<!-- /ux:tokens -->\n`);
  f.write(PAGE, `${before}${MARKS}\n`);
  f.render();
  const page = f.read(PAGE);
  refused(page.replace('<!-- /ux:tokens -->', `${entry()}<!-- /ux:tokens -->`));
  f.editNode('tokens.json', 'TOK-ink-aaaa', { $value: '#101010' }, 'project');
  refused(page.replace('--color-ink: #23211c', '--color-ink: #202020'));
  // The way out that the message names.
  f.write(PAGE, `${page.replace(/<!-- ux:tokens[^]*<!-- \/ux:tokens -->/, MARKS)}${entry()}`);
  assert.match(messages(f.found()).join(), /Run ux render project/);
  assert.equal(f.render().status, 0);
  assert.deepEqual(f.found(), []);
  assert.ok(f.read(PAGE).endsWith(entry()));
});

test('ux render project does not touch a page that is not UTF-8', (t) => {
  const f = setup(t);
  for (const bytes of [Buffer.from(`<p>Größe für Müller</p>\n${MARKS}\n`, 'latin1'), Buffer.from(`${MARKS}\n`, 'utf16le')]) {
    f.write(PAGE, '');
    fs.writeFileSync(path.join(f.root, PAGE), bytes);
    const { status, out } = f.render();
    assert.equal(status, 1, out);
    assert.match(out, /system\.html is not UTF-8\. Save it with that encoding/);
    assert.deepEqual(fs.readFileSync(path.join(f.root, PAGE)), bytes);
  }
});

test('a page is made for components alone, and stays right when the last token is gone', (t) => {
  const f = setup(t);
  f.setTokens([]);
  assert.match(f.render().out, /Wrote/);
  assert.match(messages(f.found()).join(), /^has no entry on the page[^]*$/);
  f.setTokens(TOKENS);
  f.render();
  f.setTokens([]);
  assert.match(messages(f.found()).join(), /older than tokens\.json/);
  assert.match(f.render().out, /Wrote/);
  assert.doesNotMatch(messages(f.found()).join(), /older/);
});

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
  assert.ok(after.includes('--color-line: #23211c;'));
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
  for (const name of ['tokens.json', 'components.json']) f.write(`${DIR}/${name}`, { schema: 'ux/nodes@1', nodes: [] });
  fs.rmSync(path.join(f.root, PAGE));
  const nothing = f.render();
  assert.deepEqual([nothing.status, fs.existsSync(path.join(f.root, PAGE))], [0, false]);
  assert.match(nothing.out, /no TOK and no CMP node/);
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

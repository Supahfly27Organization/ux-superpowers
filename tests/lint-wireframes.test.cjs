'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { lint } = require('../scripts/lib/lint.cjs');
const { STYLESHEETS } = require('../scripts/lib/lint/wireframes.cjs');
const { assertGrowsInProportion, makeFeature, makeNode } = require('./helpers.cjs');

const REPO = path.join(__dirname, '..');
const STYLES = path.join(REPO, 'providers', 'manual', 'wireframe.css');
const CSS = fs.readFileSync(STYLES, 'utf8');
const BEHAVIOR = {
  focus: 'After a refused card, on the card number',
  keyboard: { notApplicable: 'One field and one button, which the browser handles' },
  feedback: 'The button says Paying until the answer is there',
  undo: 'None, because money moves. The button names the amount, so pressing it is the confirmation',
  responsive: {
    narrow: 'One column: amount, card number, button',
    medium: 'The same column, no wider than a line that can be read, because there is nothing to compare',
    wide: 'The list of the tickets stands beside the form, so that the buyer sees what the amount is for',
  },
};
const windowOf = (width) => `<div class="window" data-window="${width}"><h1>Pay</h1></div>\n`;
const page = (content = '', head = '<link rel="stylesheet" href="wireframe.css">') =>
  `<!doctype html>\n<title>Pay</title>\n${head}\n${windowOf('narrow')}${windowOf('wide')}${content}\n`;

/** A feature whose one screen has a behavior and a wireframe. `found` gives what the rule says, as [severity, message]. */
function setup(t, options) {
  const f = makeFeature(options);
  t.after(f.cleanup);
  const folder = `${f.dir}/wireframes`;
  const [html, css] = [`${folder}/pay.html`, `${folder}/wireframe.css`];
  f.write(html, page());
  f.write(css, CSS);
  f.edit('screens.json', (data) => {
    data.nodes = [...data.nodes.filter(({ kind }) => kind !== 'WIRE'), makeNode('WIRE-pay-aaaa', ['SCR-pay-aaaa'], { files: [html, css] })];
  });
  f.editNode('screens.json', 'SCR-pay-aaaa', { behavior: BEHAVIOR });
  const problems = (owner = f.slug) => lint(f.root, owner).filter(({ rule }) => rule === 'wireframes');
  const found = () => problems().map(({ severity, message }) => [severity, message]);
  /** The one problem that there is now. */
  const only = (severity = 'error') => {
    const [first, ...others] = problems();
    assert.ok(first, 'no problem was found');
    assert.deepEqual([first.severity, others], [severity, []], first.message);
    return first;
  };
  const setBehavior = (behavior) => f.editNode('screens.json', 'SCR-pay-aaaa', { behavior });
  const setWire = (fields) => f.editNode('screens.json', 'WIRE-pay-aaaa', fields);
  return { ...f, html, css, problems, found, only, setBehavior, setWire };
}

test('a screen with its behavior and a grey wireframe has no problem', (t) => {
  assert.deepEqual(setup(t).found(), []);
});

test('a color, font or image of its own is an error at its line', (t) => {
  const f = setup(t);
  const own = [
    '<p style="color: red">x</p>', '<p STYLE=color:red>x</p>', '<p\n style = \'font-family: Georgia\'>x</p>', '<style>p { color: red }</style>',
    '<style>@import "https://example.com/a.css";</style>', '<font color="red">x</font>', '<table bgcolor="#ff0000"><tr><td>x</table>',
    '<table background="a.png"></table>', '<img src="logo.png" alt="Logo">', '<img src="data:image/png;base64,iVBORw0KGgo=" alt="">',
    '<svg><rect fill="red" width="9" height="9"/></svg>', '<picture><source srcset="a.webp"></picture>', '<input type="image" src="a.png">',
    '<input type=" COLOR " value="#ff0000">', '<iframe src="a.html"></iframe>', '<object data="a.svg"></object>', '<embed src="a.svg">',
    '<video poster="a.png"></video>', '<canvas></canvas>', '<script>document.body.style.color = "red"</script>',
    '<p onclick="this.style.color=\'red\'">x</p>', '<link rel="icon" href="a.png">', '<link rel="stylesheet" href="https://example.com/a.css">',
    '<link rel=stylesheet href="data:text/css,p{color:red}">', '<base href="https://example.com/">', '<body text="red">', '<image href="a.png">',
    '<math><mi mathcolor="red">x</mi></math>', '<meta http-equiv="refresh" content="0; url=a.html">',
  ];
  for (const text of own) {
    f.write(f.html, page(text));
    const found = f.problems();
    assert.ok(found.length > 0, text);
    for (const { id, file, severity, line } of found) {
      assert.deepEqual([id, file, severity, line], ['WIRE-pay-aaaa', f.html, 'error', 6], text);
    }
  }
});

test('words, comments and links that only look like it are no problem', (t) => {
  const f = setup(t);
  f.write(f.html, page([
    '<!-- <img src="a.png"> <style> -->', '<textarea><img src="a.png" style="color: red"></textarea>', '<p title="style=&quot;color: red&quot;">color: red</p>',
    '<p>5 < 7, and a <b class="strong">font</b></p>', '<a href="#top">Top</a>', '<label>Color <input type="text" value="red"></label>',
    '<p title=it\'s>One</p>', '<table width="100%"><caption>Colors</caption></table>', '<div class="image">Photo of the ticket</div>',
  ].join('\n')));
  assert.deepEqual(f.found(), []);
});

test('an image after a comment, a text field or an odd tag is still seen', (t) => {
  const f = setup(t);
  for (const before of ['<!-->', '<!--->', '<!-- a --!>', '<textarea></textarea>', '<title>a</title>', '<p title=it\'s>', '<p title="a>b">', '<? a >', '</ x>']) {
    f.write(f.html, page(`${before}<img src="a.png">`));
    assert.match(f.only().message, /<img>/, before);
  }
});

test('the stylesheet is the unchanged copy that the node lists', (t) => {
  const f = setup(t);
  // What git and editors do to a file is no change.
  f.write(f.css, `\uFEFF${CSS.replaceAll('\n', '\r\n')}`);
  assert.deepEqual(f.found(), []);

  f.write(f.css, `${CSS}\np { color: red; }\n`);
  assert.deepEqual([f.only().file, f.only().id], [f.css, 'WIRE-pay-aaaa']);
  assert.match(f.only().message, /providers\/manual\/wireframe\.css/);
  f.write(f.css, CSS);

  f.write(f.html, page('', ''));
  assert.match(f.only().message, /<link rel="stylesheet" href="wireframe\.css">/);
  f.write(f.html, page('', '<link rel="stylesheet" href="./wireframe.css?v=1">'));
  assert.deepEqual(f.found(), []);

  // A file that is not listed is not part of what is signed.
  f.write(f.html, page());
  f.setWire({ files: [f.html] });
  assert.match(f.only().message, /"files"/);
  f.setWire({ files: [f.css] });
  assert.match(f.only().message, /HTML/);
  f.setWire({ files: [f.html, f.css, 'prototype/logo.svg'] });
  f.write('prototype/logo.svg', '<svg/>');
  assert.equal(f.only().file, 'prototype/logo.svg');
});

test('the copy of an older version stays valid, and the current version is the last one that is known', (t) => {
  assert.equal(STYLESHEETS.at(-1), hashFile(STYLES), 'after a change of wireframe.css, add its hash to STYLESHEETS and keep the older ones');
  const f = setup(t);
  f.write(f.css, '.window { color: #222; }\n');
  assert.equal(f.only().file, f.css);
  STYLESHEETS.unshift(hashFile(path.join(f.root, f.css)));
  t.after(() => STYLESHEETS.shift());
  assert.deepEqual(f.found(), []);
});

test('the stylesheet itself has only greys and loads nothing', () => {
  const text = CSS.replace(/\/\*[^]*?\*\//g, '');
  const colors = text.match(/#[\da-f]{3,8}\b|\brgb\([^)]*\)/gi);
  assert.ok(colors.length > 10);
  for (const color of colors) {
    const parts = color.startsWith('#') ? color.slice(1).match(color.length > 5 ? /../g : /./g) : color.match(/\d+/g);
    assert.equal(new Set(parts.slice(0, 3)).size, 1, color);
  }
  assert.doesNotMatch(text, /url\(|@import|@font-face|\bhsl|\boklch|\bred\b|\bblue\b/i);
});

test('a screen in scope needs a wireframe', (t) => {
  const f = setup(t);
  f.removeNode('screens.json', 'WIRE-pay-aaaa');
  const { id, file, message } = f.only();
  assert.deepEqual([id, file], ['SCR-pay-aaaa', `${f.dir}/screens.json`]);
  assert.match(message, /wireframe-design/);

  f.editNode('screens.json', 'SCR-pay-aaaa', { outOfScope: true });
  assert.deepEqual(f.found(), []);
  // A screen that serves only what is out of scope is out of scope too.
  f.editNode('screens.json', 'SCR-pay-aaaa', { outOfScope: false });
  f.editNode('requirements.json', 'REQ-pay-aaaa', { outOfScope: true });
  assert.deepEqual(f.found(), []);
  f.addNodes('requirements.json', [makeNode('REQ-more-aaaa')]);
  f.editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa', 'REQ-more-aaaa'] });
  assert.equal(f.only().id, 'SCR-pay-aaaa');
});

test('a wireframe names its screen, and shows a narrow and a wide window', (t) => {
  const f = setup(t);
  f.write(f.html, `<link rel="stylesheet" href="wireframe.css">${windowOf('narrow')}`);
  assert.match(f.only().message, /no window for: wide/);
  f.setBehavior({ ...BEHAVIOR, responsive: { ...BEHAVIOR.responsive, wide: { notApplicable: 'The app runs only on the scanner, 360 pixels wide' } } });
  assert.deepEqual(f.found(), []);
  f.write(f.html, page('<div data-window="wdie"></div>'));
  assert.match(f.only().message, /"wdie"/);

  f.write(f.html, page());
  f.setBehavior(BEHAVIOR);
  f.setWire({ deps: ['FLOW-pay-aaaa'] });
  assert.deepEqual(f.problems().map(({ id }) => id).sort(), ['SCR-pay-aaaa', 'WIRE-pay-aaaa']);
});

test('a class that the stylesheet does not have is a note', (t) => {
  const f = setup(t);
  f.write(f.html, page('<div class="body sidebar-grid\n hero">x</div>'));
  assert.match(f.only('note').message, /sidebar-grid, hero/);
});

test('a behavior without one of its parts or widths is an error', (t) => {
  const f = setup(t);
  for (const width of ['narrow', 'medium', 'wide']) {
    const { [width]: _, ...responsive } = BEHAVIOR.responsive;
    f.setBehavior({ ...BEHAVIOR, responsive });
    assert.match(f.only().message, new RegExp(`\\b${width}\\b`));
  }
  for (const part of Object.keys(BEHAVIOR)) {
    const { [part]: _, ...behavior } = BEHAVIOR;
    f.setBehavior(behavior);
    assert.match(f.only().message, new RegExp(`\\b${part}\\b`));
  }
});

test('an empty text, an empty reason, an unknown name or another form is an error', (t) => {
  const f = setup(t);
  const { responsive } = BEHAVIOR;
  const wrong = [
    { ...BEHAVIOR, focus: ' ' }, { ...BEHAVIOR, undo: { notApplicable: '' } }, { ...BEHAVIOR, keyboard: ['Tab'] }, { ...BEHAVIOR, motion: 'None' },
    { ...BEHAVIOR, responsive: 'The same everywhere' }, { ...BEHAVIOR, responsive: { ...responsive, wide: '' } },
    { ...BEHAVIOR, responsive: { ...responsive, tablet: 'Two columns' } }, 'Everything as usual', [], null,
  ];
  for (const behavior of wrong) {
    f.setBehavior(behavior);
    f.only();
  }
});

test('a reason is given for each width, and no message offers one for all of them', (t) => {
  const f = setup(t);
  const reason = { notApplicable: 'Phone first' };
  f.setBehavior({ ...BEHAVIOR, responsive: reason });
  const { message } = f.only();
  assert.match(message, /"behavior\.responsive".*one reason for all.*narrow, medium, wide.*of its own/);
  assert.match(message, /content or the task/);

  // What a message about the whole behavior offers has to be accepted.
  const { responsive, ...others } = BEHAVIOR;
  for (const behavior of [others, { responsive }, {}, 'Fine']) {
    f.setBehavior(behavior);
    const said = f.only().message;
    if (behavior.responsive) assert.doesNotMatch(said, /"responsive"/);
    else assert.match(said, /"responsive" is an object with a text or a reason for each of narrow, medium, wide/);
  }
  f.setBehavior({ ...BEHAVIOR, responsive: { narrow: reason, medium: BEHAVIOR.responsive.medium, wide: BEHAVIOR.responsive.wide } });
  assert.deepEqual(f.found(), []);
});

test('"the same, wider" does not say what the room is for', (t) => {
  const f = setup(t);
  const { responsive } = BEHAVIOR;
  for (const text of ['The same, wider', 'Same as narrow.', 'As medium, only with more space', 'Like the narrow layout, but centered', responsive.narrow]) {
    f.setBehavior({ ...BEHAVIOR, responsive: { ...responsive, wide: text } });
    assert.match(f.only().message, /what the room is for/, text);
  }
  for (const text of ['The same order, with the tickets beside the form', 'The same column: one number to type, and nothing to compare it with']) {
    f.setBehavior({ ...BEHAVIOR, responsive: { ...responsive, wide: text } });
    assert.deepEqual(f.found(), [], text);
  }
});

test('a screen from before, without a behavior, gets only a note', (t) => {
  const f = setup(t);
  f.setBehavior(undefined);
  assert.match(f.only('note').message, /interaction-design/);
});

test('nothing missing is asked for where no design is signed, but what is wrong is said', (t) => {
  for (const changeType of ['bugfix', 'refactor', 'emergency', 'audit']) {
    const f = setup(t, { changeType });
    f.setBehavior({ focus: 'On the card number', responsive: { narrow: 'One column' } });
    f.write(f.html, '<p>Pay</p>');
    assert.deepEqual(f.found(), [], changeType);
    f.setBehavior({ focus: '' });
    assert.match(f.only().message, /focus/, changeType);
    f.setBehavior(undefined);
    f.write(f.html, '<p style="color: red">Pay</p>');
    assert.match(f.only().message, /style/, changeType);
    f.removeNode('screens.json', 'WIRE-pay-aaaa');
    assert.deepEqual(f.found(), [], changeType);
  }
  for (const changeType of ['greenfield', 'redesign']) {
    const f = setup(t, { changeType });
    f.removeNode('screens.json', 'WIRE-pay-aaaa');
    assert.equal(f.only().id, 'SCR-pay-aaaa', changeType);
  }
});

test('a run for the shared files says nothing', (t) => {
  const f = setup(t);
  f.removeNode('screens.json', 'WIRE-pay-aaaa');
  assert.deepEqual(f.problems('project'), []);
});

test('the time grows in proportion to the size of a file', async (t) => {
  const f = setup(t);
  const run = (text) => () => {
    f.write(f.html, page(text));
    f.problems();
  };
  const parts = { 'open comments': '<!-- ', 'open tags': '<p a="', 'open text fields': '<textarea>', names: '<p a a a>', brackets: '<<<<<<', spaces: '<p      ' };
  for (const [what, part] of Object.entries(parts)) {
    await assertGrowsInProportion(t, what, run(part.repeat(50_000)), run(part.repeat(100_000)), 1500);
  }
});

test('the wireframes and behaviors in the texts of the skills have no problem', (t) => {
  const texts = ['skills/ux/interaction-design/references/example.md', 'skills/ux/wireframe-design/references/example.md',
    'skills/orchestration/using-ux-superpowers/references/file-formats.md'];
  const blocksOf = (file, language) => [...fs.readFileSync(path.join(REPO, file), 'utf8').replaceAll('\r\n', '\n')
    .matchAll(new RegExp(`^\`\`\`${language}\\n(.*?)^\`\`\`$`, 'gms'))].map(([, block]) => block);
  const f = setup(t);
  let [behaviors, wireframes] = [0, 0];
  for (const file of texts) {
    for (const { behavior } of blocksOf(file, 'json').flatMap((block) => JSON.parse(block).nodes ?? []).filter((node) => node.behavior)) {
      behaviors += 1;
      f.setBehavior(behavior);
      assert.deepEqual(f.found(), [], file);
    }
    for (const html of blocksOf(file, 'html')) {
      wireframes += 1;
      f.write(f.html, html);
      assert.deepEqual(f.found(), [], file);
    }
  }
  assert.ok(behaviors >= 2 && wireframes >= 1, `${behaviors} behaviors, ${wireframes} wireframes`);
});

test('the example checkout has no problem', () => {
  assert.deepEqual(lint(path.join(REPO, 'examples', 'checkout'), 'checkout').filter(({ rule }) => rule === 'wireframes'), []);
});

test('the skill explains every class of the stylesheet, and no other', () => {
  const table = fs.readFileSync(path.join(REPO, 'skills/ux/wireframe-design/references/classes.md'), 'utf8');
  const named = [...table.matchAll(/`\.([a-z][\w-]*)`/g)].map(([, name]) => name);
  const known = [...CSS.replace(/\/\*[^]*?\*\//g, '').matchAll(/\.([a-z][\w-]*)/g)].map(([, name]) => name);
  assert.deepEqual([...new Set(named)].sort(), [...new Set(known)].sort());
});

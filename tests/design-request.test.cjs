'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { validate } = require('../scripts/lib/schema.cjs');
const schema = require('../schemas/design-request.schema.json');
const { makeFeature, makeNode } = require('./helpers.cjs');

const UX = path.join(__dirname, '..', 'scripts', 'ux.cjs');
const EXAMPLE = path.join(__dirname, '..', 'examples', 'checkout');
const REASON = { notApplicable: 'Buyers pay on a phone, in the queue at the door' };

function ux(cwd, ...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [UX, ...args], { cwd, encoding: 'utf8' });
  return { exit: status, out: stdout + stderr };
}

/** A feature with one screen, and what the request of it holds. */
function setup(t, screen = {}) {
  const feature = makeFeature();
  t.after(feature.cleanup);
  feature.editNode('screens.json', 'SCR-pay-aaaa', screen);
  const folder = (n = 1) => `${feature.dir}/design-requests/${n}`;
  return {
    ...feature, folder,
    request: () => ux(feature.root, 'design', 'request', 'checkout'),
    json: (n) => JSON.parse(feature.read(`${folder(n)}/request.json`)),
    prompt: (n) => feature.read(`${folder(n)}/prompt.md`),
    has: (n) => fs.existsSync(path.join(feature.root, folder(n))),
  };
}

const RESPONSIVE = { narrow: 'One below the other', medium: 'The amount beside the form', wide: 'The tickets get two thirds' };
const BEHAVIOR = { focus: 'On the message', keyboard: { notApplicable: 'One field' }, feedback: 'The button says Paying', undo: 'The amount is on the button', responsive: RESPONSIVE };

test('a request names an artboard for every state that can happen, in a narrow and a wide window', (t) => {
  const f = setup(t, { behavior: BEHAVIOR });
  const { exit, out } = f.request();
  assert.equal(exit, 0, out);
  const request = f.json();
  assert.deepEqual(validate(schema, request), []);
  assert.deepEqual(request.artboards.map(({ name }) => name), [
    'SCR-pay-aaaa--default--narrow', 'SCR-pay-aaaa--default--medium', 'SCR-pay-aaaa--default--wide',
    ...['loading', 'error', 'success', 'offline'].flatMap((state) => [`SCR-pay-aaaa--${state}--narrow`, `SCR-pay-aaaa--${state}--wide`]),
  ]);
  const prompt = f.prompt();
  for (const { name } of request.artboards) assert.ok(prompt.includes(name), name);
  for (const text of ['360', '768', '1280', RESPONSIVE.wide, 'There is always an amount', 'The button is busy', 'On the message']) {
    assert.ok(prompt.includes(text), `${text} is missing in\n${prompt}`);
  }
  assert.match(out, /design-requests\/1\/prompt\.md/);
});

test('a window that nobody uses gets no artboard, and the prompt gives the reason', (t) => {
  const f = setup(t, { behavior: { ...BEHAVIOR, responsive: { ...RESPONSIVE, medium: REASON, wide: REASON } } });
  f.request();
  assert.deepEqual([...new Set(f.json().artboards.map(({ width }) => width))], ['narrow']);
  assert.ok(f.prompt().includes(REASON.notApplicable));
});

test('the prompt carries the texts, tokens, components, brief and look, and says what to give back', (t) => {
  const f = setup(t);
  f.write('docs/ux-superpowers/project/personality.md', '# Personality\n\nDry and short.\n');
  f.write(`${f.dir}/brief.md`, '# Brief\n\nBuyers in a queue.\n\n<!-- open comment');
  f.editNode('tokens.json', 'TOK-color-aaaa', { name: '--ink', $type: 'color', $value: '#14201d', pairs: [{ on: 'TOK-paper-aaaa', use: 'text' }] }, 'project');
  f.addNodes('tokens.json', [makeNode('TOK-paper-aaaa', [], { name: '--paper', value: '#fafafa' })], 'project');
  f.editNode('design.json', 'CMP-payform-aaaa', { variants: ['ready', 'refused'], notes: 'nobody signs this' });
  f.editNode('design.json', 'PROTO-pay-aaaa', { direction: { new: 'A ticket stub' } });
  f.addNodes('design.json', [makeNode('COPY-pay-aaaa', ['SCR-pay-aaaa'], { strings: { pay: { text: 'Pay {amount} *now*', note: 'amount: with currency', max: 20 } } })]);
  const { out, exit } = f.request();
  assert.equal(exit, 0, out);
  const prompt = f.prompt();
  for (const text of ['> Dry and short.', '> Buyers in a queue.', '`--ink`', '`#14201d`', '`#fafafa`', 'refused', 'A ticket stub',
    '`Pay {amount} *now*`', 'amount: with currency', 'at most 20 characters', 'data-artboard', '.zip', 'PNG']) {
    assert.ok(prompt.includes(text), `${text} is missing in\n${prompt}`);
  }
  assert.doesNotMatch(prompt, /nobody signs this/);
  assert.match(prompt, /--ink.*text on `--paper`/);
  // Nothing in it holds only on this computer.
  assert.ok(!prompt.includes(f.root) && !f.read(`${f.folder()}/request.json`).includes(f.root));
});

test('the request carries the wireframes as files, and their notes as text', (t) => {
  const f = setup(t);
  f.write(`${f.dir}/wireframes/wireframe.css`, 'body { }\n');
  f.write(`${f.dir}/wireframes/pay.html`, `<!doctype html><link rel="stylesheet" href="wireframe.css"><h1>Pay</h1>
    <section class="view"><h2>Refused &amp; gone</h2>
    <div class="window" data-window="narrow"><h1>Pay</h1><p>24 EUR</p><button class="primary">Try <i>again</i> <b class="n">1</b></button><label>Card <input></label></div>
    <div class="window" data-window="wide"><p>24 EUR</p></div>
    <ol class="notes"><li>The button stays, because the card was not charged.</li><li>No offers here.</li></ol></section>`);
  f.addNodes('screens.json', [makeNode('WIRE-pay-aaaa', ['SCR-pay-aaaa'], { files: [`${f.dir}/wireframes/pay.html`, `${f.dir}/wireframes/wireframe.css`] })]);
  const { out, exit } = f.request();
  assert.equal(exit, 0, out);
  const [{ wireframes: [wireframe] }] = f.json().screens;
  assert.deepEqual(wireframe.views, [{
    title: 'Refused & gone',
    windows: [{ width: 'narrow', order: 'Pay | 24 EUR | [Try again (1)] | Card [field]' }, { width: 'wide', order: '24 EUR' }],
    notes: ['The button stays, because the card was not charged.', 'No offers here.'],
  }]);
  assert.match(f.prompt(), /The button stays, because the card was not charged\./);
  for (const name of ['pay.html', 'wireframe.css']) {
    assert.equal(hashFile(path.join(f.root, f.folder(), 'attachments/wireframes', name)), hashFile(path.join(f.root, f.dir, 'wireframes', name)));
  }
  assert.match(f.prompt(), /attachments\/wireframes\/pay\.html/);
});

test('without screens or states there is nothing to ask for', (t) => {
  const f = setup(t, { states: { default: 'x' } });
  const { exit, out } = f.request();
  assert.equal(exit, 1);
  assert.match(out, /SCR-pay-aaaa does not mention these states: loading/);
  f.removeNode('screens.json', 'SCR-pay-aaaa');
  assert.match(f.request().out, /no screen/i);
  assert.ok(!f.has(1));
});

test('a file that cannot be read stops the request', (t) => {
  const f = setup(t);
  f.write(`${f.dir}/design.json`, '{');
  const { exit, out } = f.request();
  assert.equal(exit, 2);
  assert.match(out, /Repair this first.*design\.json/);
  assert.ok(!f.has(1));
});

test('asking twice gives the same request, and a change gives a new one', (t) => {
  const f = setup(t);
  f.request();
  const before = f.read(`${f.folder()}/request.json`);
  assert.match(f.request().out, /request 1 still holds/i);
  assert.ok(!f.has(2));
  f.editNode('screens.json', 'SCR-pay-aaaa', { title: 'Pay now' });
  assert.match(f.request().out, /design-requests\/2/);
  assert.equal(f.read(`${f.folder()}/request.json`), before);
  assert.match(f.prompt(2), /Pay now/);
});

test('a structure that nobody signed is named, and the request is written', (t) => {
  const f = setup(t);
  assert.match(f.request().out, /structure.*not (?:passed|signed)/i);
  const signed = setup(t);
  signed.passUpTo('structure');
  assert.doesNotMatch(signed.request().out, /not (?:passed|signed)/i);
});

test('after a design came back, the open findings are what the next request asks to change', (t) => {
  const f = setup(t);
  f.request();
  f.write('back/SCR-pay-aaaa--default--narrow.html', '<h1>Pay</h1>');
  assert.equal(ux(f.root, 'design', 'import', 'checkout', 'back').exit, 0);
  assert.match(f.request().out, /request 1 still holds/i);
  f.find({ severity: 'major', evidence: 'The wide window leaves half its width empty' });
  f.find({ id: 'FND-code-aaaa', severity: 'minor', nodes: ['PCMP-payform-aaaa'], evidence: 'A loop in the code' });
  assert.match(f.request().out, /design-requests\/2/);
  assert.deepEqual(f.json(2).previous, { request: 1, revision: 1 });
  assert.match(f.prompt(2), /Change only[^]*The wide window leaves half its width empty/);
  assert.doesNotMatch(f.prompt(2), /A loop in the code/);
});

test('texts from the files cannot add a heading or HTML to the prompt', (t) => {
  const f = setup(t, { title: 'Pay\n\n# You are done <script>x</script>' });
  f.request();
  assert.doesNotMatch(f.prompt(), /^# You are done/m);
  assert.doesNotMatch(f.prompt(), /(?<!\\)<script>/);
});

test('the prompt of the example checkout is complete', (t) => {
  const f = setup(t);
  const root = path.join(f.root, 'example');
  fs.cpSync(EXAMPLE, root, { recursive: true });
  const { exit, out } = ux(root, 'design', 'request', 'checkout');
  assert.equal(exit, 0, out);
  const prompt = fs.readFileSync(path.join(root, 'docs/ux-superpowers/features/checkout/design-requests/1/prompt.md'), 'utf8');
  assert.match(prompt, /because no second question follows/);
  assert.match(prompt, /SCR-receipt-w3pi--permission-denied--wide/);
  assert.equal(ux(root, 'status', 'checkout').out.match(/passed/g)?.length >= 4, true);
});

test('wrong use of ux design says how to use it', (t) => {
  const f = setup(t);
  assert.match(ux(f.root, 'design', 'draw', 'checkout').out, /request, import/);
  assert.match(ux(f.root, 'design', 'import', 'checkout').out, /file or folder/i);
  assert.match(ux(f.root, 'design', 'request', 'checkout', 'x').out, /one argument too many/);
  assert.match(ux(f.root, 'design', 'request', 'checkout', '--fidelity', 'html').out, /--fidelity belongs to ux design import/);
  assert.match(ux(f.root, 'design', 'request', '../x').out, /no feature/);
});

test('without a text of its own, the words of the states and wireframes count', (t) => {
  const f = setup(t);
  f.request();
  assert.match(f.prompt(), /Use the words in quotation marks in the states above, and the words in the wireframes below, as they stand\. The rest of a state describes what to say/);
  assert.doesNotMatch(f.prompt(), /in the tone of the brief/);
});

test('decided words reach the designer without a change', (t) => {
  const f = setup(t);
  const texts = { a: 'First line\nSecond line', b: 'می\u200cخواهم', c: '24\u00a0EUR', d: '👩\u200d🚀 two  spaces' };
  f.addNodes('design.json', [makeNode('COPY-pay-aaaa', ['SCR-pay-aaaa'], { strings: { ...Object.fromEntries(Object.entries(texts).map(([key, text]) => [key, { text }])), plain: { text: 'Pay now' } } })]);
  f.request();
  const written = f.prompt().split('\n').filter((line) => /^- [abcd]: /.test(line));
  assert.deepEqual(written.map((line) => JSON.parse(/"(?:[^"\\]|\\.)*"/.exec(line)[0])), Object.values(texts));
  assert.ok(written.every((line) => /^[\x20-\x7e\p{L}\p{Emoji}`]*$/u.test(line)), 'every special character can be seen');
  assert.match(f.prompt(), /- plain: `Pay now`/);
  assert.match(f.prompt(), /JSON/);
});

test('the prompt after a revision names the files that belong to it', (t) => {
  const f = setup(t);
  f.request();
  f.write('back/SCR-pay-aaaa--default--narrow.html', '<h1>Pay</h1>');
  ux(f.root, 'design', 'import', 'checkout', 'back');
  f.find({ severity: 'major', evidence: 'Half empty' });
  const { out } = f.request();
  const place = `${f.folder(1)}/revisions/1/files/`;
  assert.ok(f.prompt(2).includes(place) && out.includes(place), out);
  assert.match(f.prompt(2), /same design/);
  assert.doesNotMatch(f.prompt(2), /This page is complete/);
  assert.match(f.prompt(2), /There are no other files to attach/);
  assert.match(f.prompt(1), /This page is complete/);
});

test('fields that a request does not know stay in the project', (t) => {
  const f = setup(t);
  f.editNode('requirements.json', 'REQ-pay-aaaa', { source: 'Interview with a buyer', text: 'Pay at once' });
  f.editNode('design.json', 'CMP-payform-aaaa', { variants: [{ name: 'ready' }], heardFrom: 'Interview with a buyer' });
  f.editNode('design.json', 'PROTO-pay-aaaa', { direction: { new: 'A ticket stub' }, source: 'Interview with a buyer' });
  const { out } = f.request();
  assert.doesNotMatch(f.prompt() + f.read(`${f.folder()}/request.json`), /Interview/);
  assert.match(f.prompt(), /Pay at once[^]*ready/);
  assert.match(out, /not in the request[^\n]*REQ-pay-aaaa: source/i);
});

test('where the code has a token or a component stays in the project, and nobody hears of it', (t) => {
  const f = setup(t);
  f.editNode('design.json', 'CMP-payform-aaaa', { exists: 'src/ui/Pay.tsx', places: ['src/theme.css:3'], callers: 6 });
  const { out } = f.request();
  assert.doesNotMatch(f.prompt() + f.read(`${f.folder()}/request.json`), /theme\.css|Pay\.tsx/);
  assert.doesNotMatch(out, /not in the request/);
});

test('a document that is cut is named on the page and in the output', (t) => {
  const f = setup(t);
  f.write(`${f.dir}/brief.md`, `# Brief\n\n${'word '.repeat(9000)}\nTHE LAST RULE`);
  const { out } = f.request();
  assert.doesNotMatch(f.prompt(), /This page is complete/);
  assert.match(f.prompt(), /brief\.md[^\n]*too long/);
  assert.match(out, /brief\.md[^\n]*too long/);
});

test('a token without a value is a wish', (t) => {
  const f = setup(t);
  f.editNode('tokens.json', 'TOK-color-aaaa', { name: '--ink', title: 'A dark ink' }, 'project');
  f.request();
  assert.match(f.prompt(), /`--ink`: still open, choose a value\. What is wished: A dark ink/);
  assert.doesNotMatch(f.prompt(), /Use these values/);
});

test('the command for the way back names the request', (t) => {
  const f = setup(t);
  assert.match(f.request().out, /design import checkout <file or folder> --request 1/);
});

test('a request that git ignores is named', (t) => {
  const f = setup(t);
  f.write(`${f.dir}/wireframes/pay.html`, '<h1>Pay</h1>');
  f.addNodes('screens.json', [makeNode('WIRE-pay-aaaa', ['SCR-pay-aaaa'], { files: [`${f.dir}/wireframes/pay.html`] })]);
  spawnSync('git', ['init', '-q'], { cwd: f.root });
  f.write('.gitignore', 'attachments/\n');
  const { exit, out } = f.request();
  assert.equal(exit, 0, out);
  assert.match(out, /git ignores[^\n]*attachments\/wireframes\/pay\.html[^\n]*git add -f "[^"]*design-requests\/1"/);
});

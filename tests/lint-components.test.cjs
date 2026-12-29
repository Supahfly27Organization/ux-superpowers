'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { DESIGNED } = require('../scripts/lib/gates.cjs');
const { lint } = require('../scripts/lib/lint.cjs');
const { check } = require('../scripts/lib/lint/components.cjs');
const { makeFeature, makeNode } = require('./helpers.cjs');

const PCMP = 'PCMP-payform-aaaa';
const CONTRACT = {
  props: { amount: 'number, in cents' }, variants: ['main', 'quiet'], states: ['default', 'busy'], reuses: [], searched: ['src/ui/'],
};
const ofRule = (problems) => problems.filter(({ rule }) => rule === 'components');

/** A feature whose component has a contract. `found` writes one of its files and gives [severity, line, message] for each problem. */
function setup(t, options) {
  const f = makeFeature(options);
  t.after(f.cleanup);
  const setContract = (value) => f.editNode('handoff.json', PCMP, { contract: value });
  setContract(CONTRACT);
  const problems = (slug = f.slug) => ofRule(lint(f.root, slug));
  const found = (file, text) => {
    f.editNode('handoff.json', PCMP, { files: [file] });
    f.write(file, text);
    return problems().map(({ severity, line, message }) => [severity, line, message]);
  };
  /** The severities and lines alone. */
  const places = (file, text) => found(file, text).map(([severity, line]) => [severity, line]);
  return { ...f, setContract, problems, found, places };
}

// ---- Raw colors in styles

test('a raw color in a style file is an error at its line, and the message says what to do', (t) => {
  const f = setup(t);
  f.write('src/Pay.css', '.pay {\n  color: var(--color-ink);\n  border: 1px solid #B3261E;\n}\n');
  f.editNode('handoff.json', PCMP, { files: ['src/PayForm.tsx', 'src/Pay.css'] });
  const [{ message, ...problem }, ...others] = f.problems();
  assert.deepEqual(others, []);
  assert.deepEqual(problem, { rule: 'components', id: PCMP, file: 'src/Pay.css', line: 3, severity: 'error' });
  assert.match(message, /#B3261E.*name of a token/);
});

test('the message names the token that has this value, however it is written', (t) => {
  const f = setup(t);
  f.editNode('tokens.json', 'TOK-color-aaaa', { name: '--color-wrong', value: '#aabbcc' }, 'project');
  for (const color of ['#abc', '#AABBCC']) {
    assert.match(f.found('src/Pay.css', `.pay { color: ${color}; }`)[0][2], /TOK-color-aaaa \(--color-wrong\)/, color);
  }
  assert.doesNotMatch(f.found('src/Pay.css', '.pay { color: #aabbcd; }')[0][2], /TOK-/);
  // Another notation is the same color, and a token can stand for another one.
  assert.match(f.found('src/Pay.css', '.pay { color: rgb(170 187 204); }')[0][2], /TOK-color-aaaa \(--color-wrong\)/);
  f.editNode('tokens.json', 'TOK-color-aaaa', { value: undefined, $type: 'color', $value: { colorSpace: 'srgb', components: [1, 1, 1] } }, 'project');
  assert.match(f.found('src/Pay.css', '.pay { color: #fff; }')[0][2], /TOK-color-aaaa/);
});

test('a token that only uses the color in its value is not named', (t) => {
  const f = setup(t);
  for (const value of ['0 1px 2px #123456', { color: '#123456', blur: '2px' }]) {
    f.editNode('tokens.json', 'TOK-color-aaaa', { name: '--shadow', value }, 'project');
    const [[severity, , message]] = f.found('src/Pay.css', '.pay { color: #123456; }');
    assert.equal(severity, 'error');
    assert.doesNotMatch(message, /TOK-|--shadow/);
  }
});

test('one color in one file is one problem that names the other lines', (t) => {
  const f = setup(t);
  const [[severity, line, message], [, otherLine], ...others] = f.found('src/Pay.css',
    'a { color: #111; }\nb { color: #222; }\ni { color: #111; }\nu { fill: #111; }\n');
  assert.deepEqual([severity, line, otherLine, others], ['error', 1, 2, []]);
  assert.match(message, /also in lines 3, 4/);
});

test('raw colors in every way of styling are errors', (t) => {
  const f = setup(t);
  const cases = {
    'src/Pay.module.css': '.pay { background: white }',
    'src/Pay.scss': '.pay {\n  &:hover { color: rgb(0 0 0 / 80%); }\n}',
    'src/Pay.less': '.pay { .mixin(); outline: 2px solid tomato; }',
    'src/nested.css': '@media (width > 40rem) { .pay { @supports (color: red) { box-shadow: 0 1px 2px rgba(0,0,0,.2) } } }',
    'src/last.css': '.pay { color: #b3261e }',
    'src/Class.tsx': 'export const Pay = () => <button className="p-4 bg-[#b3261e] text-white">Pay</button>;',
    'src/Hover.jsx': 'const x = <a className={`link hover:text-[rgb(179,38,30)] ${more}`} />;',
    'src/Inline.tsx': "export const Pay = () => <p style={{ color: '#b3261e' }}>Pay</p>;",
    'src/Choice.tsx': "export const Pay = ({ bad }) => <p style={{ padding: 0, color: bad ? 'red' : undefined }}>Pay</p>;",
    'src/Other.tsx': "export const Pay = ({ bad }) => <p style={{ color: bad ? undefined : 'red' }}>Pay</p>;",
    'src/Border.tsx': "const line: React.CSSProperties = { border: 0, borderColor: '#b3261e' };",
    'src/Hole.tsx': "<p className={`p-4 ${bad ? 'bg-[#b3261e]' : ''}`} />",
    'src/Row.tsx': "<StripedRow style={{ color: '#b3261e' }} />",
    'src/Prop.tsx': '<Card backgroundColor="#b3261e" />',
    'src/screen.html': '<style media="screen, print">\n.pay { color: #b3261e; }\n</style>',
    'src/Screen.jsx': 'const x = <style media="screen, print">{`.pay { color: #b3261e; }`}</style>;',
    'src/screen.css': '@media screen, print { .pay { color: #b3261e; } }',
    'src/no-paper.css': '@media not print { .pay { color: #b3261e; } }',
    'src/both.css': '.pay { background: url(/images/gold.png) #b3261e; }',
    'src/Styled.ts': 'export const Pay = styled.button<{ $bad: boolean }>`\n  ${base}\n  color: #b3261e;\n`;',
    'src/Emotion.ts': 'const pay = css`color: ${ink}; background: hsl(0 50% 50%);`;',
    'src/Join.tsx': "<p className={cn('p-4', bad && 'bg-[#b3261e]')} />",
    'src/variants.ts': "const pay = cva('p-4', { variants: { wrong: { true: 'text-[#b3261e]' } } });",
    'src/Class.vue': '<template><p :class="{ \'bg-[#b3261e]\': bad }">Pay</p></template>',
    'src/apply.css': '.pay { @apply p-4 bg-[#b3261e]; }',
    'src/Typed.tsx': "const look: CSSProperties = { color: 'red' };",
    'src/mixed.css': ':root { --ink: #111; }\n.pay { color: #b3261e; }',
    'src/Sx.tsx': '<Box sx={{ p: 2, bgcolor: "#b3261e" }} />',
    'src/canvas.ts': "context.fillStyle = '#b3261e';",
    'src/assign.js': "Object.assign(button.style, { boxShadow: '0 1px 3px red' });",
    'src/dom.js': "button.style.color = 'red';",
    'src/pay.html': '<!doctype html>\n<p style="color: #b3261e">Pay</p>',
    'src/head.html': '<style>\n.pay { color: #b3261e; }\n</style>',
    'src/Pay.vue': '<template><p :style="{ color: \'#b3261e\' }">Pay</p></template>',
    'src/Block.vue': '<template><p class="pay">Pay</p></template>\n<style scoped>\n.pay { color: #b3261e; }\n</style>',
    'src/Pay.svelte': '<p style:color="#b3261e">Pay</p>',
  };
  for (const [file, text] of Object.entries(cases)) {
    const list = f.places(file, text);
    assert.deepEqual(list.map(([severity]) => severity), ['error'], `${file}: ${JSON.stringify(list)}`);
  }
  assert.equal(f.found('src/Styled.ts', cases['src/Styled.ts'])[0][1], 3);
  assert.equal(f.found('src/head.html', cases['src/head.html'])[0][1], 2);
});

test('a constant that the file uses as a class or a style is as certain as the place itself', (t) => {
  const f = setup(t);
  const cases = {
    'src/Variants.tsx': 'const variants = { danger: "bg-[#b3261e] text-white" };\nexport const Pay = ({ v }) => <p className={variants[v]} />;',
    'src/Typed.tsx': 'const variants: Record<Variant, string> = { danger: "bg-[#b3261e]" };\nexport const Pay = ({ v }) => <p className={cn("p-4", variants[v])} />;',
    'src/Base.tsx': 'const base = "px-4 bg-[#b3261e]"\nexport const Pay = () => <p className={base} />',
    'src/Hole.tsx': 'const base = "px-4 bg-[#b3261e]";\nexport const Pay = () => <p className={`mt-2 ${base}`} />;',
    'src/Joined.tsx': 'const base = "px-4 bg-[#b3261e]";\nfunction Pay() {\n  const all = [base, more].join(" ");\n  return <p className={all} />;\n}',
    'src/Chosen.tsx': 'const getClasses = (v) => {\n  if (v === "danger") return "bg-[#b3261e]";\n  return "";\n};\nexport const Pay = ({ v }) => <p className={getClasses(v)} />;',
    'src/Pay.vue': '<script setup>\nconst classes = { danger: "bg-[#b3261e]" }\n</script>\n<template><p :class="classes[v]">Pay</p></template>',
    'src/Pay.svelte': '<script>\nconst base = "bg-[#b3261e]";\n</script>\n<p class="p-4 {base}">Pay</p>',
    'src/Card.tsx': 'const card = { backgroundColor: "#b3261e" };\nexport const Pay = () => <p style={card} />;',
    'src/Cards.tsx': 'const cards = { wrong: { color: "red" } };\nexport const Pay = ({ v }) => <p style={{ ...cards[v], margin: 0 }} />;',
    'src/Get.tsx': 'function getStyle(bad) {\n  return { backgroundColor: bad ? "#b3261e" : undefined };\n}\nexport const Pay = () => <p style={getStyle(true)} />;',
    'src/Arrow.tsx': 'const getStyle = () => ({ color: "red" });\nexport const Pay = () => <p style={bad ? getStyle() : undefined} />;',
    'src/SxCard.tsx': 'const card = { backgroundColor: "#b3261e" };\nexport const Pay = () => <Box sx={card} />;',
    'src/Computed.vue': '<script setup>\nconst style = computed(() => ({ color: "#b3261e" }))\n</script>\n<template><p :style="style">Pay</p></template>',
    'src/Data.vue': '<script>\nexport default { data() { return { cardStyle: { color: "#b3261e" } } } }\n</script>\n<template><p :style="cardStyle">Pay</p></template>',
    'src/Method.vue': '<template><p :style="cardStyle">Pay</p></template>\n<script>\nexport default { computed: { cardStyle() { return { color: "#b3261e" } } } }\n</script>',
    'src/Satisfies.tsx': 'const all = { card: { color: "red" } } satisfies Record<string, CSSProperties>;',
    'src/Returns.tsx': 'const look = (): CSSProperties => ({ color: "red" });',
    'src/stylex.ts': 'const styles = stylex.create({ card: { color: "red" } });',
    'src/pay.css.ts': 'export const card = style({ color: "red" });',
    'src/jss.ts': 'const useStyles = createUseStyles({ card: { color: "red" } });',
    'src/mantine.ts': 'const useStyles = createStyles((theme) => ({ card: { color: "red" } }));',
    'src/pandas.ts': 'const Pay = styled("a", { base: { color: "#b3261e" } });',
    'src/Border.tsx': '<p style={{ border: `1px solid ${bad ? "red" : ink}` }} />',
  };
  for (const [file, text] of Object.entries(cases)) {
    const list = f.places(file, text);
    assert.deepEqual(list.map(([severity]) => severity), ['error'], `${file}: ${JSON.stringify(list)}`);
  }
});

test('only a logo and the sign of a company have colors of their own', (t) => {
  const f = setup(t);
  const error = {
    'src/LogoutButton.tsx': '<svg><path fill={ink} /></svg>; <p style={{ color: "#b3261e" }} />',
    'src/Logout.tsx': '<LogoutItem style={{ color: "red" }} />',
    'src/Dialog.tsx': '<DialogOverlay style={{ color: "red" }} />',
    'src/Brand.tsx': '<BrandHeader style={{ color: "red" }} />',
    'src/Visa.tsx': '<VisaApplicationForm className="bg-[#b3261e]" />',
    'src/Slack.tsx': '<SlackTimeCell style={{ color: "red" }} />',
    'src/Stripe.tsx': '<StripeRow style={{ color: "red" }} />',
    'src/Pineapple.tsx': '<PineappleIcon style={{ color: "red" }} />',
    'src/After.tsx': 'const x = <form><GoogleIcon /></form>;\nconst s = StyleSheet.create({ card: { color: "red" } });',
    'src/Row.tsx': '<Row icon={<SlackIcon />} className="bg-[#b3261e]" />',
    'src/Child.tsx': '<GoogleIcon><p style={{ color: "red" }} /></GoogleIcon>',
  };
  for (const [file, text] of Object.entries(error)) assert.deepEqual(f.places(file, text), [['error', file.includes('After') ? 2 : 1]], file);
  const note = {
    'src/Apple.tsx': '<AppleIcon style={{ color: "#000" }} />',
    'src/GitHub.tsx': '<Icons.GitHubMark className="text-[#24292f]" />',
    'src/SignIn.tsx': '<GoogleSignInButton onClick={() => go(1)} style={{ backgroundColor: "#4285f4" }} />',
    'src/google.vue': '<template><google-icon class="text-[#4285f4]" /></template>',
    'src/Site.tsx': '<SiteLogo className={`p-4 ${on ? "text-[#b3261e]" : ""}`} />',
  };
  for (const [file, text] of Object.entries(note)) assert.deepEqual(f.places(file, text), [['note', 1]], file);
  // Without a word only in the file of the logo itself. This one is about logging out.
  assert.deepEqual(f.places('src/LogoutButton.tsx', '<svg><path fill="#b3261e" /></svg>'), [['note', 1]]);
  assert.deepEqual(f.places('src/DialogOverlay.tsx', '<svg><path fill="#b3261e" /></svg>'), [['note', 1]]);
});

test('what only looks like a raw color, or has no other way, is no problem', (t) => {
  const f = setup(t);
  const cases = {
    'src/words.css': '/* was #fff */\n#add, #face:hover { color: var(--red); fill: currentColor; background: transparent; }\n'
      + '.red { mask: linear-gradient(#000, transparent); animation: tan 1s; grid-area: gold; content: "#fff"; }',
    'src/urls.css': `.pay { background: url(#fade) no-repeat; filter: url("#add"); background-image: url("data:image/svg+xml,%3Csvg fill='#fff'%3E"); }`,
    'src/Photo.tsx': "<p style={{ background: 'url(/images/gold.png)' }} />",
    'src/Photos.tsx': "<p style={{ backgroundImage: 'url(red.png)', filter: 'url(#fade)', borderImage: 'url(#bed)' }} />",
    'src/Folder.tsx': '<p style={{ background: `url(/tan/${name}.png)` }} />',
    'src/Photo.vue': '<template><p :style="{ background: \'url(/images/gold.png)\' }">Pay</p></template>',
    'src/Class-photo.tsx': '<p className="bg-[url(#fade)] bg-[url(/red/#fff.png)]" />',
    'src/photo.html': '<p style="background: url(gold.png)">Pay</p>',
    'src/clear.css': '.pay { -webkit-tap-highlight-color: rgba(0, 0, 0, 0); border-color: #0000; }',
    'src/system.css': '@media (forced-colors: active) { .pay { border-color: ButtonText; } }',
    'src/lines.scss': '// color: #fff;\n.pay { width: calc(100% - #{$gap}); color: map.get($colors, red); }',
    'src/empty.css': '',
    'src/Links.tsx': "// '#ffffff'\n/* '#ffffff' */\n{/* <p style={{ color: 'red' }} /> */}\n<a href=\"#add\">Add</a>; <Link to='#facade' />; get('#bed');",
    'src/Order.tsx': "const order = '#100234'; const other = `Order #abc123 is paid`; <p>Order #ffffff, don't #fff</p>;",
    'src/Words.tsx': '<Badge color="red">Red</Badge>; const shirt = { color: "red" }; if (color === "#ffffff") stop();',
    'src/Uses.tsx': "<p style={{ color: 'var(--color-ink)', background: 'none' }} className='text-[var(--ink)] bg-[url(#add)] w-[12px]' />",
    'src/Address.tsx': 'const a = "https://example.com/#ffffff"; // "#ffffff"',
    'src/meta.html': '<meta name="theme-color" content="#dbe3e1"><input type="color" value="#ff0000"><!-- <p style="color: #fff"> -->&#169;',
    'src/icons.svg': '<svg><path fill="#fff"/></svg>',
    'src/Logo.tsx': '<svg><path fill="#ea4335"/></svg>',
    'src/Header.tsx': '<svg aria-label="Logo of the bank"><path fill="#ea4335"/></svg>',
    'src/Pay.test.tsx': "<p style={{ color: '#fff' }} />",
    'src/Pay.stories.tsx': "<p style={{ color: '#fff' }} />",
    'src/__tests__/pay.css': 'a { color: #fff }',
    'src/notes.txt': 'color: #fff;',
  };
  for (const [file, text] of Object.entries(cases)) assert.deepEqual(f.found(file, text), [], file);
});

test('the file that defines the tokens may hold them, and so may a theme', (t) => {
  const f = setup(t);
  const cases = {
    'src/app.css': ':root { --color-ink: #111; }\n:root[data-theme="dark"], html.dark { --color-ink: white; }\n@media print { :root { --color-ink: black; } }',
    'src/tailwind.css': '@import "tailwindcss";\n@theme { --color-ink: #111; }\n@property --color-ink { syntax: "<color>"; initial-value: #111; }',
    'src/_brand.scss': '$ink: #111;\n$all: (ink: #111, paper: #fff);',
    'src/styles/tokens.css': '.anything { color: #111; }',
    'src/theme.ts': "export const theme = { ink: '#111111', backgroundColor: '#fff' };",
    'tailwind.config.js': "module.exports = { theme: { colors: { ink: '#111111' } } };",
    'src/theme/index.ts': "export const theme = { backgroundColor: '#fff' };",
    'src/constants/Colors.ts': "export default { backgroundColor: '#fff' };",
    'src/look.ts': "export const look = createTheme({ palette: { backgroundColor: '#111111' } });",
  };
  for (const [file, text] of Object.entries(cases)) assert.deepEqual(f.found(file, text), [], file);
  // A token can name its file.
  f.editNode('tokens.json', 'TOK-color-aaaa', { files: ['src/shared.css'] }, 'project');
  assert.deepEqual(f.found('src/shared.css', 'a { color: #111 }'), []);
  // A component is no theme because of its name.
  assert.deepEqual(f.places('src/theme-switch.css', 'a { color: #111 }'), [['error', 1]]);
  assert.deepEqual(f.places('src/ThemeSwitch.tsx', "<p style={{ color: '#111' }} />"), [['error', 1]]);
  assert.deepEqual(f.places('src/Palette.tsx', "<p style={{ color: '#111' }} />"), [['error', 1]]);
});

test('where a raw color may be right, it is a note', (t) => {
  const f = setup(t);
  const cases = {
    'src/own.css': '.pay { --pay-ground: #b3261e; }',
    'src/fallback.css': '.pay { color: var(--color-ink, #111); }',
    'src/shade.css': '.pay { color: color-mix(in srgb, var(--color-ink) 80%, white); }',
    'src/print.css': '@media print { .pay { color: black; } }',
    'src/Pay.scss': '$wrong: #b3261e;\n.pay { color: $wrong; }',
    'src/Icon.tsx': '<svg viewBox="0 0 8 8"><path fill="#b3261e" /></svg>',
    'src/Part.tsx': 'const part = <path stroke="#b3261e" />;',
    'src/Named.tsx': "const wrong = '#b3261e';",
    'src/List.tsx': "const all = { wrong: '#b3261e' };",
    'src/Custom.tsx': "<p style={{ '--tone': '#b3261e' }} />",
    'src/White.tsx': '<Box sx={{ color: "white" }} />',
    'src/CssProp.tsx': "<p css={{ background: 'tomato' }} />",
    'src/panda.ts': "const pay = css({ color: 'white' });",
    'src/Stop.tsx': 'const part = <stop stopColor="#b3261e" />;',
    'src/Flood.tsx': '<FeDropShadow floodColor="#b3261e" />',
    'src/Line.tsx': "const line = { border: 0, borderColor: '#b3261e' };",
    'src/Themed.tsx': "const theme = { backgroundColor: '#b3261e' };",
    'src/Provider.tsx': "<ThemeProvider theme={{ dark: { borderColor: '#b3261e' } }}><Pay /></ThemeProvider>",
    'src/paper.html': '<style media="print">\n.pay { color: #000; }\n</style>',
    'src/Paper.jsx': 'const x = <style media="print">{`.pay { color: #000; }`}</style>;',
    'src/print.scss': '.pay { color: #000; }',
    'src/Google.tsx': '<GoogleIcon fill="#4285F4" />',
    'src/GoogleStyle.tsx': "<GoogleIcon style={{ color: '#4285F4' }} />",
    'src/Chart.tsx': '<Bar dataKey="paid" fill="#b3261e" />',
    'src/Help.tsx': "const help = 'Use bg-[#b3261e]';",
    'src/print-too.css': '@media only print and (color), print { .pay { color: #000; } }',
    'src/ThemeUse.tsx': 'const theme = { backgroundColor: "#b3261e" };\nexport const Pay = () => <p style={{ color: theme.backgroundColor }} />;',
    'src/Data.tsx': 'const banks = [{ backgroundColor: "#b3261e" }];\nexport const Pay = () => banks.map((bank) => <Bank {...bank} />);',
    'src/HelpUse.tsx': 'const help = "Use bg-[#b3261e]";\nexport const Pay = () => <p className={help ? "p-4" : "help"} style={{ margin: 0 }}>{help}</p>;',
    'src/After.tsx': 'const base = "p-4"\nconst help = "Use bg-[#b3261e]"\nexport const Pay = () => <p className={base}>{help}</p>',
    'src/Words.tsx': 'const card = { color: "white" };\nexport const Pay = () => <Box sx={card} />;',
    'src/Swatch.tsx': '<Swatch color="#b3261e" />',
  };
  for (const [file, text] of Object.entries(cases)) {
    const list = f.found(file, text);
    assert.deepEqual(list.map(([severity]) => severity), ['note'], `${file}: ${JSON.stringify(list)}`);
  }
});

test('markup in a text of the code is a note, because it can be an email, a printed page or a sample', (t) => {
  const f = setup(t);
  for (const [file, text] of Object.entries({
    'src/mail.ts': `send({ subject: 'Paid', html: '<p style="color:#333333">Paid</p>' });`,
    'src/mails.ts': 'send({ html: `<p style="color:#333333">${name}</p>` });',
    'src/styled.ts': "const mail = '<style>p { color: #333333; }</style><p>Paid</p>';",
    'src/pdf.ts': `await page.pdf({ displayHeaderFooter: true, footerTemplate: '<div style="font-size:8px;color:#333333">Page</div>' });`,
    'src/sample.tsx': `<pre>{'<b style="color:#333333">x</b>'}</pre>`,
    'src/clean.ts': `const safe = sanitize('<b style="color:#333333">x</b>');`,
    'src/markup.js': 'export const pay = () => `<p style="color:#333333">Pay</p>`;',
    // On the page stands the sample, not the element, and the next statement is another one.
    'src/escaped.ts': `el.innerHTML = escape('<b style="color:#333333">x</b>');`,
    'src/hole.ts': 'el.innerHTML = `<pre>${escape(\'<b style="color:#333333">x</b>\')}</pre>`;',
    'src/next.ts': `el.innerHTML = text\nsend('<b style="color:#333333">x</b>')`,
    'src/after.ts': `el.innerHTML = text\nconst mail = '<b style="color:#333333">x</b>'`,
    'src/beside.ts': `use({ __html: text, mail: '<b style="color:#333333">x</b>' });`,
    'src/compared.ts': `if (el.innerHTML === text) mail = '<b style="color:#333333">x</b>';`,
  })) {
    const list = f.found(file, text).filter(([, , message]) => !message.includes('spacing'));
    assert.deepEqual(list.map(([severity]) => severity), ['note'], `${file}: ${JSON.stringify(list)}`);
  }
});

test('markup that is put on the page is an error', (t) => {
  const f = setup(t);
  const red = '<b style="color:#333333">x</b>';
  for (const [i, text] of [
    `el.innerHTML = '${red}';`, `el.innerHTML = \`${red}\`;`, `el.innerHTML += '<i>a</i>' +\n  '${red}';`, `el.innerHTML = bad ? '${red}' : '';`,
    `el.outerHTML = '${red}';`, `el.insertAdjacentHTML('beforeend', '${red}');`, `el.insertAdjacentHTML('beforeend', \`${red}\`);`,
    `<p dangerouslySetInnerHTML={{ __html: '${red}' }} />`, `const x = { __html: \`${red}\` };`,
    `el.innerHTML = list.map((one) => \`${red}\`).join('');`, `el.innerHTML = \`<ul>\${list.map((one) => { return \`${red}\`; })}</ul>\`;`,
  ].entries()) assert.deepEqual(f.found(`src/Shown${i}.tsx`, text).map(([severity]) => severity), ['error'], text);
});

test('in a repair, an emergency and an audit a raw color is only a note, and nothing is asked for that is missing', (t) => {
  for (const changeType of [...DESIGNED, 'bugfix', 'refactor', 'emergency', 'audit']) {
    const f = setup(t, { changeType });
    const isDesigned = DESIGNED.includes(changeType);
    assert.deepEqual(f.places('src/Pay.css', 'a { color: #111 }'), [[isDesigned ? 'error' : 'note', 1]], changeType);
    f.write('src/Pay.css', '');
    for (const contract of [undefined, { ...CONTRACT, searched: [] }]) {
      f.setContract(contract);
      assert.equal(f.problems().length, isDesigned ? 1 : 0, changeType);
    }
  }
});

test('files that are not written yet, are listed twice or belong to others', (t) => {
  const f = setup(t);
  f.editNode('handoff.json', PCMP, { files: ['src/None.css', 'src/Pay.css'] });
  assert.deepEqual(f.problems(), []);
  f.write('src/Pay.css', 'a { color: #111 }');
  f.addNodes('handoff.json', [makeNode('PCMP-second-aaaa', [], { files: ['./src/Pay.css'], contract: CONTRACT })]);
  assert.deepEqual(f.problems().map(({ id }) => id), [PCMP]);
  // Code of the project's own components is reported in the run for the project.
  f.write('src/Shared.css', 'a { color: #222 }');
  f.addNodes('components.json', [makeNode('PCMP-shared-aaaa', [], { files: ['src/Shared.css'], contract: CONTRACT })], 'project');
  assert.deepEqual(f.problems().map(({ id }) => id), [PCMP]);
  assert.deepEqual(f.problems('project').map(({ id, file, severity }) => [id, file, severity]), [['PCMP-shared-aaaa', 'src/Shared.css', 'error']]);
});

test('broken code is no reason to fail', (t) => {
  const f = setup(t);
  for (const text of ['/* open', 'a { content: "#fff', '}}} a { color: ((( }', '`${`${', "<p style={{ color: '", 'url(', '${', '<style>', '<svg']) {
    for (const file of ['src/a.css', 'src/a.scss', 'src/a.tsx', 'src/a.vue', 'src/a.html']) {
      assert.deepEqual(f.found(file, text), [], `${file}: ${text}`);
    }
  }
});

test('a large file takes no time that anybody notices', (t) => {
  const nodes = new Map([['PCMP-a-aaaa', { id: 'PCMP-a-aaaa', kind: 'PCMP', scope: 'feature', file: 'x.json', data: {} }],
    ['TOK-space-aaaa', { id: 'TOK-space-aaaa', kind: 'TOK', scope: 'project', data: { title: 'Space', value: '8px' } }]]);
  const files = {
    'src/a.css': '.a { color: var(--ink); margin: 3px; } /* x */\n'.repeat(20_000),
    'src/a.tsx': "const a = <p style={{ color: ink }} className='b'>{f(`x${y}`)}</p>; // it's\n".repeat(5_000),
    'src/b.tsx': '`${'.repeat(100_000),
    'src/c.tsx': '<svg '.repeat(100_000),
    'src/d.css': 'a{'.repeat(100_000),
    'src/e.tsx': '{('.repeat(100_000),
    'src/f.tsx': "a = b ? '' : ".repeat(40_000),
    'src/g.vue': '<style>'.repeat(100_000),
    'src/o.tsx': 'const a = {b: '.repeat(40_000),
    'src/p.tsx': 'className={'.repeat(60_000),
    'src/q.tsx': 'const a: '.repeat(60_000),
    'src/r.tsx': "const a = b\nconst c = <p className={a} style={c} title='x' />\n".repeat(10_000),
    'src/s.vue': 'a: (a) :class="a" '.repeat(20_000),
    'src/t.tsx': 'const a = a + '.repeat(40_000) + 'className={a}',
    'src/j.css': `a { color: ${'a.'.repeat(40_000)}; }`,
    'src/k.css': `a { margin: ${'1'.repeat(80_000)}; }`,
    'src/l.css': `a { margin: ${'a'.repeat(80_000)}; color: ${'a'.repeat(80_000)}#111; }`,
    'src/m.css': `a { ${'a'.repeat(80_000)} b: red; }`,
    'src/n.css': `a { margin: ${'('.repeat(40_000)}; }`,
    'src/h.css': `:root ${' '.repeat(28)}.a { color: var(--ink); }`,
    'src/i.css': `:root /* ${'x'.repeat(50_000)} */ .a { color: var(--ink); }`,
  };
  for (const [file, text] of Object.entries(files)) {
    const start = performance.now();
    // Not through lint: a virus scanner can hold a new file for seconds.
    nodes.get('PCMP-a-aaaa').data = { files: [file], contract: CONTRACT };
    check({ slug: 'x', changeType: 'feature', nodes, config: { ui: { exclude: [] } }, readText: () => text });
    const time = Math.round(performance.now() - start);
    t.diagnostic(`${file}: ${time} ms`);
    assert.ok(time < 3000, `${file}: ${time} ms`);
  }
});

// ---- Spacing

test('spacing outside the tokens is one note for each file', (t) => {
  const f = setup(t);
  const css = '.pay {\n  margin: 0 auto 13px;\n  padding: 1rem 8px;\n  gap: var(--space);\n  row-gap: 0.8rem;\n  width: 77px;\n}\n';
  assert.deepEqual(f.found('src/Pay.css', css), []); // Nobody said what the spacing is.
  f.addNodes('tokens.json', [makeNode('TOK-space-aaaa', [], { name: '--space', value: '1rem' }),
    makeNode('TOK-gaps-aaaa', [], { title: 'Smaller spacing', values: { small: 8, smaller: '4px' } }),
    makeNode('TOK-gutter-aaaa', [], { $value: { value: 1.5, unit: 'rem' } })], 'project');
  const [[severity, line, message], ...others] = f.found('src/Pay.css', css);
  assert.deepEqual([severity, line, others], ['note', 2, []]);
  assert.match(message, /13px.*0\.8rem/);
  assert.doesNotMatch(message, /1rem|8px|77px|auto/);
  for (const text of ['a { margin: -1px }', 'a { margin: -1rem -16px }', 'a { gap: 24px }', 'a { padding: 5% 2em calc(1rem - 3px) }', 'a { --gap: 13px }', '/* a { margin: 13px } */']) {
    assert.deepEqual(f.found('src/Pay.css', text), [], text);
  }
  assert.deepEqual(f.places('src/Pay.tsx', '<p className="p-[13px]" style={{ marginTop: "11px" }} />'), [['note', 1]]);
  assert.deepEqual(f.found('src/Pay.tsx', '<p className="w-[13px] p-4" style={{ width: "11px" }} />'), []);
});

test('spacing tokens can also stand in a listed style file', (t) => {
  const f = setup(t);
  f.write('src/tokens.css', ':root { --space-1: 4px; --radius: 13px; }');
  f.write('src/Pay.css', 'a { margin: 4px }\nb { margin: 7px }');
  f.editNode('handoff.json', PCMP, { files: ['src/tokens.css', 'src/Pay.css'] });
  assert.deepEqual(f.problems().map(({ file, line, severity }) => [file, line, severity]), [['src/Pay.css', 2, 'note']]);
});

// ---- The contract

test('a new component whose contract names no place that was searched is an error', (t) => {
  const f = setup(t);
  assert.deepEqual(f.problems(), []);
  const { searched, ...without } = CONTRACT;
  for (const contract of [without, { ...without, searched: [] }, { ...without, searched: [' '] }, { ...without, searched: 'src' },
    { ...without, searched: [], reuses: ['src/ui/Button.tsx'] }]) {
    f.setContract(contract);
    const [{ message, ...problem }, ...others] = f.problems();
    assert.deepEqual(others, []);
    assert.deepEqual(problem, { rule: 'components', id: PCMP, file: `${f.dir}/handoff.json`, line: null, severity: 'error' });
    assert.match(message, /searched.*reuses/);
  }
});

test('a component that was there before and is extended is not new', (t) => {
  const f = setup(t);
  f.setContract({ ...CONTRACT, searched: [], reuses: ['./src/PayForm.tsx'] });
  assert.deepEqual(f.problems(), []);
});

test('a contract in another form is an error, and one with gaps a note', (t) => {
  const f = setup(t);
  for (const contract of ['none', [], null, 3]) {
    f.setContract(contract);
    assert.deepEqual(f.problems().map(({ severity }) => severity), ['error'], JSON.stringify(contract));
    assert.match(f.problems()[0].message, /props, variants, states, reuses, searched/);
  }
  f.setContract({ searched: ['src/'], reuses: [], props: {} });
  assert.deepEqual(f.problems().map(({ severity }) => severity), ['note']);
  assert.match(f.problems()[0].message, /nothing about variants, states/);
  for (const fields of [{ props: 'x' }, { variants: 'main' }, { states: {} }, { props: { amount: 1 } }, { states: [1] }, { searched: ['src/ui/', 1] }, { reuses: 'src/ui/Button.tsx' }]) {
    f.setContract({ ...CONTRACT, ...fields });
    assert.deepEqual(f.problems().map(({ severity }) => severity), ['note'], JSON.stringify(fields));
    assert.match(f.problems()[0].message, new RegExp(`another form: ${Object.keys(fields)[0]}`));
  }
  f.setContract({ searched: ['src/'], reuses: [], props: {}, variants: [], states: ['default'] });
  assert.deepEqual(f.problems(), []);
});

test('components without a contract are one note, because they can be older than contracts', (t) => {
  const f = setup(t);
  f.setContract(undefined);
  f.addNodes('handoff.json', [makeNode('PCMP-second-aaaa', [], { files: ['src/Second.tsx'] })]);
  const [{ message, ...problem }, ...others] = f.problems();
  assert.deepEqual(others, []);
  assert.deepEqual(problem, { rule: 'components', id: null, file: `${f.dir}/handoff.json`, line: null, severity: 'note' });
  assert.match(message, /PCMP-payform-aaaa, PCMP-second-aaaa/);
});

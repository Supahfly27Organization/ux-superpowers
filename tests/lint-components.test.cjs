'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { DESIGNED } = require('../scripts/lib/gates.cjs');
const { lint } = require('../scripts/lib/lint.cjs');
const { check } = require('../scripts/lib/lint/components.cjs');
const { maskCode, maskCss } = require('../scripts/lib/style-source.cjs');
const { assertGrowsInProportion, makeFeature, makeNode } = require('./helpers.cjs');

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

test('a constant of another function with the same name is no style', (t) => {
  const f = setup(t);
  const draw = 'function draw(c) {\n  const card = { color: "#b3261e" };\n  c.paint(card);\n}\n';
  const page = (body) => `export function Pay() {\n${body}\n}`;
  const none = {
    'src/Beside.tsx': draw + page('  const card = { margin: 0 };\n  return <p style={card} />;'),
    'src/Above.tsx': `const card = { margin: 0 };\n${draw}${page('  return rows.map((row) => { return <p style={card} />; });')}`,
    'src/Below.tsx': page('  const card = { margin: 0 };\n  const paint = () => {\n    const card = { color: "#b3261e" };\n    c.paint(card);\n  };\n  return <p style={card} />;'),
  };
  for (const [file, text] of Object.entries(none)) assert.deepEqual(f.places(file, text).filter(([severity]) => severity === 'error'), [], file);
  const errors = {
    'src/Own.tsx': `const card = { margin: 0 };\n${page('  const card = { color: "#b3261e" };\n  return rows.map((row) => { return <p style={card} />; });')}`,
    // The name in the function is its own one, and not that of the file.
    'src/Inside.tsx': `const card = { margin: 0 };\nconst look = (size) => {\n  const text = \`\${size}px\`;\n  if (size) {\n    const card = { color: "#b3261e" };\n    return card;\n  }\n};\n${page('  return <p style={look(1)} />;')}`,
    // A "var" is known in the whole function.
    'src/Var.jsx': page('  if (isBad) { var card = { color: "#b3261e" }; }\n  return <p style={card} />;'),
  };
  for (const [file, text] of Object.entries(errors)) assert.deepEqual(f.places(file, text).map(([severity]) => severity), ['error'], file);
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

test('an address that never ends holds nothing up, and one that ends is still no color', async (t) => {
  const tails = { lines: '.c{color:#123456;padding:4px}\n', letters: 'x', spaces: ' ', addresses: 'url(a ', texts: 'url("a" ' };
  for (const start of ['.b{background:url( img.png;}\n', '.b{background:url("a.png" ', ".b{background:url('a.png' "]) {
    for (const [name, part] of Object.entries(tails)) {
      const mask = (length) => {
        const css = start + part.repeat(length / part.length);
        return () => maskCss(css);
      };
      await assertGrowsInProportion(t, `${start.slice(14, 26)}, ${name}`, mask, 60_000, 60);
    }
  }
  for (const address of ['url(a.png#fff)', 'url( a.png )', 'url("a)b.png")', "url('a(b.png')", 'url( "a" format )', 'url()', 'url(a "b" c)', 'URL(\n a\n)', 'url(data:x,%23fff;y)']) {
    assert.equal(maskCss(`a{b:${address} red}`), `a{b:${address.replace(/[^\n]/g, ' ')} red}`, address);
  }
  // What stands after one that never ends is still read.
  assert.equal(maskCss('a{b:url(a;}\nc{d:#fff}'), 'a{b:url(a;}\nc{d:#fff}');
});

test('a quote after a backslash starts no text, and very many of them hold nothing up', async (t) => {
  assert.equal(maskCode(String.raw`a.replace(/\"/g, 'b') + "c"`), String.raw`a.replace(/\"/g, '_') + "_"`);
  assert.equal(maskCode(String.raw`"a\"b" + 'c\\' + 'd'`), String.raw`"____" + '___' + '_'`);
  assert.equal(maskCode('`${a.replace(/\\"/g, "}")} b` + "c"'), `\`${'_'.repeat(26)}\` + "_"`);
  for (const [name, start] of [['code', 'const a = '], ['the code in a template', 'const a = `${']]) {
    for (const sign of [String.raw`\"`, String.raw`\'`]) {
      const mask = (length) => {
        const code = start + sign.repeat(length / 2);
        return () => maskCode(code);
      };
      await assertGrowsInProportion(t, `${name}, ${sign}`, mask, 40_000, 60);
    }
  }
});

test('a large file takes no time that anybody notices', async (t) => {
  const nodes = new Map([['PCMP-a-aaaa', { id: 'PCMP-a-aaaa', kind: 'PCMP', scope: 'feature', file: 'x.json', data: {} }],
    ['TOK-space-aaaa', { id: 'TOK-space-aaaa', kind: 'TOK', scope: 'project', data: { title: 'Space', value: '8px' } }],
    ['TOK-size-aaaa', { id: 'TOK-size-aaaa', kind: 'TOK', scope: 'project', data: { title: 'Text size', value: '14px' } }],
    ['TOK-face-aaaa', { id: 'TOK-face-aaaa', kind: 'TOK', scope: 'project', data: { title: 'Typeface', value: 'Lora' } }]]);
  const filesOf = (size) => ({
    'src/a.css': '.a { color: var(--ink); margin: 3px; } /* x */\n'.repeat(size / 5),
    'src/a.tsx': "const a = <p style={{ color: ink }} className='b'>{f(`x${y}`)}</p>; // it's\n".repeat(size / 20),
    'src/b.tsx': '`${'.repeat(size),
    'src/c.tsx': '<svg '.repeat(size),
    'src/d.css': 'a{'.repeat(size),
    'src/e.tsx': '{('.repeat(size),
    'src/f.tsx': "a = b ? '' : ".repeat(0.4 * size),
    'src/g.vue': '<style>'.repeat(size),
    'src/o.tsx': 'const a = {b: '.repeat(0.4 * size),
    'src/p.tsx': 'className={'.repeat(0.6 * size),
    'src/q.tsx': 'const a: '.repeat(0.6 * size),
    'src/r.tsx': "const a = b\nconst c = <p className={a} style={c} title='x' />\n".repeat(size / 10),
    'src/u.tsx': 'function a() { const b = 1; return <p style={b} />; }\n'.repeat(size / 10),
    'src/v.tsx': `${'{ <p style={b} /> '.repeat(size / 5)}${'}'.repeat(size / 5)}${' const b = 1; { const b = 2; }'.repeat(size / 10)}`,
    'src/s.vue': 'a: (a) :class="a" '.repeat(size / 5),
    'src/t.tsx': 'const a = a + '.repeat(0.4 * size) + 'className={a}',
    'src/j.css': `a { color: ${'a.'.repeat(0.4 * size)}; }`,
    'src/k.css': `a { margin: ${'1'.repeat(0.8 * size)}; }`,
    'src/l.css': `a { margin: ${'a'.repeat(0.8 * size)}; color: ${'a'.repeat(0.8 * size)}#111; }`,
    'src/m.css': `a { ${'a'.repeat(0.8 * size)} b: red; }`,
    'src/n.css': `a { margin: ${'('.repeat(0.4 * size)}; }`,
    'src/h.css': `:root ${' '.repeat(28 * size / 100_000)}.a { color: var(--ink); }`,
    'src/i.css': `:root /* ${'x'.repeat(size / 2)} */ .a { color: var(--ink); }`,
    'src/type-a.css': 'a { font-size: 13px; font-family: "Open Sans" }\n'.repeat(size / 10),
    'src/type-b.css': `a { font: ${'700 '.repeat(0.4 * size)}; }`,
    'src/type-c.css': `a { font-family: ${'"a",'.repeat(0.4 * size)}; }`,
    'src/type-d.css': `a { font-size: 13px${' '.repeat(0.8 * size)}!x; border-radius: ${'a('.repeat(0.4 * size)}; }`,
    'src/type-e.tsx': 'fontSize: 13 ? '.repeat(0.4 * size),
    'src/type-f.tsx': `fontSize: ${' '.repeat(0.8 * size)}`,
    'src/type-g.tsx': `<p className="${'text-sm text-[13px] '.repeat(size / 10)}" />`,
  });
  for (const file of Object.keys(filesOf(0))) {
    // Not through lint: a virus scanner can hold a new file for seconds.
    const read = (size) => {
      const text = filesOf(size)[file];
      return () => {
        nodes.get('PCMP-a-aaaa').data = { files: [file], contract: CONTRACT };
        check({ slug: 'x', changeType: 'feature', nodes, config: { ui: { exclude: [] } }, readText: () => text });
      };
    };
    await assertGrowsInProportion(t, file, read, 100_000, 1000);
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

test('a page that offers a download, or that shows emails, is a page', (t) => {
  const f = setup(t);
  for (const [file, text] of [
    ['src/OrdersPage.tsx', 'import jsPDF from "jspdf";\n<p style={{ color: "#123456" }} />'],
    ['src/OrdersPage.tsx', 'import { PDFDownloadLink } from "@react-pdf/renderer";\n<p style={{ color: "#123456" }} />'],
    ['src/OrdersPage.tsx', 'import type { Document } from "@react-pdf/renderer";\n<p style={{ color: "#123456" }} />'],
    ['src/OrdersPage.tsx', 'import { renderToStaticMarkup } from "react-dom/server";\nimport { Paid } from "./Paid";\nrenderToStaticMarkup(<Paid />);\n<p style={{ color: "#123456" }} />'],
    ['src/emails/EmailList.tsx', '<p style={{ color: "#123456" }} />'],
    ['src/features/emails/page.css', '.a { color: #123456 }'],
    ['src/templates/email-editor/Editor.tsx', '<p style={{ color: "#123456" }} />'],
    ['src/templates/EmailList.tsx', '<p style={{ color: "#123456" }} />'],
    ['src/app/mailer/Compose.tsx', '<p style={{ color: "#123456" }} />'],
  ]) assert.deepEqual(f.found(file, text).map(([severity]) => severity), ['error'], `${file}: ${text}`);
  for (const [file, text] of [
    ['src/Paper.tsx', 'import { Document, Page } from "@react-pdf/renderer";\n<Page style={{ color: "#123456" }} />'],
    ['src/PaidEmail.tsx', 'import { renderToStaticMarkup } from "react-dom/server";\nfunction Paid() { return <p style={{ color: "#123456" }} />; }\nrenderToStaticMarkup(<Paid />);'],
    ['src/email-templates/Paid.tsx', '<p style={{ color: "#123456" }} />'],
  ]) assert.deepEqual(f.found(file, text).map(([severity]) => severity), ['note'], `${file}: ${text}`);
});

test('a module of styles that no component lists is a note', (t) => {
  const f = setup(t);
  f.write('src/Pay.module.css', '.a { color: #123456 }');
  const text = "import styles from './Pay.module.css';\nexport const Pay = () => <p className={styles.a} />;";
  const [[severity, line, message], ...others] = f.found('src/Pay.tsx', text);
  assert.deepEqual([severity, line, others], ['note', 1, []]);
  assert.match(message, /src\/Pay\.module\.css.*no component lists/);
  assert.deepEqual(f.found('src/Pay.tsx', text.replace('Pay.module', 'Gone.module')), []);
  f.addNodes('handoff.json', [makeNode('PCMP-second-aaaa', [], { files: ['src/Pay.module.css'], contract: CONTRACT })]);
  assert.deepEqual(f.found('src/Pay.tsx', text).map(([one]) => one), ['error']);
});

test('one run of lint lists the folders of the project once', (t) => {
  const f = setup(t);
  f.write('src/deep/a.css', ':root { --text-a: 14px }');
  f.write('src/deep/DataTable.tsx', '<table />');
  f.editNode('handoff.json', PCMP, { files: ['src/deep/a.css', 'src/OrdersTable.tsx'] });
  f.write('src/OrdersTable.tsx', '<table className="text-[13px]" />');
  const real = fs.readdirSync;
  let count = 0;
  t.mock.method(fs, 'readdirSync', (folder, ...rest) => { if (path.basename(String(folder)) === 'deep') count += 1; return real(folder, ...rest); });
  lint(f.root, f.slug);
  assert.equal(count, 1);
});

// ---- Type and corners

/** A project with tokens for type and corners. `other` gives the problems that are not about spacing or a raw color. */
function setupType(t, options) {
  const f = setup(t, options);
  f.addNodes('tokens.json', [
    makeNode('TOK-body-aaaa', [], { name: '--font-body', $type: 'fontFamily', $value: ['Figtree', 'sans-serif'] }),
    makeNode('TOK-small-aaaa', [], { name: '--text-small', $type: 'dimension', $value: { value: 0.875, unit: 'rem' } }),
    makeNode('TOK-normal-aaaa', [], { name: '--text-normal', $type: 'dimension', $value: '1rem' }),
    makeNode('TOK-strong-aaaa', [], { $type: 'fontWeight', $value: 600 }),
    makeNode('TOK-leading-aaaa', [], { name: '--leading', $type: 'number', $value: 1.5, title: 'Line height' }),
    makeNode('TOK-corner-aaaa', [], { name: '--radius', $type: 'dimension', $value: '6px' }),
  ], 'project');
  return f;
}
const severities = (list) => list.map(([severity]) => severity);

test('a text size and a typeface that no token has are errors, and the message names the nearest token', (t) => {
  const f = setupType(t);
  const found = f.found('src/Pay.css', '.pay {\n  font-size: 13px;\n  font-family: "Open Sans", sans-serif;\n}\np { font-size: 13px }\nb { font-size: 27px }\n');
  assert.deepEqual(found.map(([severity, line]) => [severity, line]), [['error', 2], ['error', 6], ['error', 3]]);
  assert.match(found[0][2], /13px.*also in line 5.*TOK-small-aaaa \(--text-small\)/);
  assert.match(found[1][2], /27px.*TOK-normal-aaaa/);
  assert.match(found[2][2], /Open Sans.*TOK-body-aaaa \(--font-body\)/);
});

test('foreign type in every way of styling is an error', (t) => {
  const f = setupType(t);
  const cases = {
    'src/short.css': '.pay { font: 600 13px/1 var(--font-body); }',
    'src/family.css': ".pay { font: 600 var(--text-small)/1.5 'Open Sans', sans-serif; }",
    'src/rem.scss': '.pay { &:hover { font-size: .8rem; } }',
    'src/important.css': '.pay { font-size: 13px !important; }',
    'src/media.css': '@media (width > 40rem) { .pay { font-size: 13px } }',
    'src/Class.tsx': '<p className="p-4 text-[13px] text-small" />',
    'src/Hover.tsx': '<p className={cn("md:text-[length:0.8rem]", more)} />',
    'src/ClassFont.tsx': "<p className=\"font-['Open_Sans']\" />",
    'src/apply.css': '.pay { @apply p-4 text-[13px]; }',
    'src/Property.tsx': '<p className="[font-size:13px]" />',
    'src/Inline.tsx': "<p style={{ fontSize: '13px' }} />",
    'src/Number.tsx': '<p style={{ margin: 0, fontSize: 13 }} />',
    'src/Choice.tsx': '<p style={{ fontSize: big ? 27 : undefined }} />',
    'src/InlineFont.tsx': "<p style={{ fontFamily: \"'Open Sans', sans-serif\" }} />",
    'src/Constant.tsx': 'const small = { fontSize: 13 };\nexport const Pay = () => <p style={small} />;',
    'src/Styled.ts': 'export const Pay = styled.p`\n  color: ${ink};\n  font-size: 13px;\n`;',
    'src/Sx.tsx': '<Box sx={{ fontSize: "13px" }} />',
    'src/pay.html': '<p style="font-size:13px">Pay</p>',
    'src/Pay.vue': '<template><p :style="{ fontSize: \'13px\' }">Pay</p></template>',
    'src/Pay.svelte': '<p style:font-size="13px">Pay</p>',
    'src/shown.ts': `el.innerHTML = '<p style="font-size:13px">Pay</p>';`,
  };
  for (const [file, text] of Object.entries(cases)) {
    const list = f.found(file, text);
    assert.deepEqual(severities(list), ['error'], `${file}: ${JSON.stringify(list)}`);
  }
  assert.equal(f.found('src/Styled.ts', cases['src/Styled.ts'])[0][1], 3);
});

test('type and corners that say nothing of their own, or use a name, are no problem', (t) => {
  const f = setupType(t);
  const cases = {
    'src/keep.css': '.pay { font: inherit; font-size: inherit; font-family: inherit; font-weight: normal; line-height: 1; border-radius: 0; }\n'
      + 'sup { font-size: 1em } p { font-size: 100%; line-height: normal } i { font-size: 0 } b { border-radius: 50% }',
    'src/names.css': '.pay { font: 600 var(--text-small)/1.5 var(--font-body); font-size: min(var(--text-normal), 13vw); border-radius: calc(var(--radius) - 2px); }\n'
      + 'p { font-size: var(--text-small, 13px); font-family: var(--font-body), Arial; }',
    'src/lines.scss': '.pay { font-size: $small; font-size: map.get($sizes, 13px); font-family: #{$font}; }',
    'src/face.css': '@font-face { font-family: "Open Sans"; font-weight: 550; src: url(a.woff2) }',
    'src/icons.css': '.arrow { font-family: "Material Symbols Outlined"; font-size: 22px; }',
    'src/theme.css': ':root { --text-large: 27px; --radius-large: 13px }',
    'src/root.css': 'html { font-size: 100%; }\nhtml { font-size: 18px }',
    'src/body.css': 'body { font: 1rem/1.5 var(--font-body) }',
    'src/Names.tsx': '<p className="text-sm text-small rounded-md rounded-[50%] text-[var(--text-small)] text-[length:var(--x)] font-[family-name:var(--font-body)]" />',
    'src/Same.tsx': '<p style={{ fontSize: "inherit", fontWeight: 600, lineHeight: 1.5, borderRadius: 6 }} className="rounded-[6px] font-[600] leading-[1.5]" />',
    'src/Props.tsx': '<Text fontSize="small" font="Open Sans" /> ; <Box sx={{ fontSize: "body2", fontFamily: "heading" }} />',
    'src/Drawing.tsx': '<svg viewBox="0 0 90 90"><text fontSize={13} style={{ fontSize: 7 }}>A</text></svg>',
    'src/Pay.test.tsx': '<p style={{ fontSize: 13 }} />',
    'src/note.ts': 'const text = "Set font-size: 13px"; // font-size: 13px',
  };
  for (const [file, text] of Object.entries(cases)) assert.deepEqual(f.found(file, text), [], file);
});

test('type that may be right where it stands is a note', (t) => {
  const f = setupType(t);
  const cases = {
    'src/same.css': '.pay { font-size: 14px }',
    'src/Same.tsx': '<p className="text-[1rem]" />',
    'src/samefont.css': '.pay { font-family: Figtree, Arial, sans-serif }',
    'src/variable.css': '.pay { font-family: "Figtree Variable", sans-serif }',
    'src/system.css': '.pay { font-family: system-ui, sans-serif }',
    'src/generic.css': '.pay { font-family: sans-serif }',
    'src/code.css': 'code { font-family: Menlo, monospace }',
    'src/relative.css': 'code { font-size: 0.85em }',
    'src/fluid.css': 'h1 { font-size: clamp(2rem, 5vw, 3rem) }',
    'src/window.css': 'h1 { font-size: 5vw }',
    'src/word.css': '.pay { font-size: small }',
    'src/print.css': '.pay { font-size: 11pt }',
    'src/glyph.css': '.close::before { content: "x"; font-size: 22px }',
    'src/icon.css': '.pay-icon { font-size: 22px }',
    'src/apply.css': '.pay-icon { @apply text-[22px] }',
    'src/zoom.css': 'input { font-size: 18px }',
    'src/Icon.tsx': '<SearchIcon style={{ fontSize: 22 }} />',
    'src/IconClass.tsx': '<span className="icon text-[22px]" />',
    'src/Own.css': '.pay { --pay-font-size: 13px }',
    'src/Chart.tsx': '<XAxis tick={{ fontSize: 13 }} />',
    'src/SxNumber.tsx': '<Box sx={{ fontSize: 13 }} />',
    'src/canvas.ts': "context.font = '13px Figtree';",
    'src/mail.ts': `send({ html: '<p style="font-size:13px;font-family:Figtree">Paid</p>' });`,
    'src/pdf.ts': `await page.pdf({ footerTemplate: '<div style="font-size:8px">Page</div>' });`,
    'src/Mail.tsx': 'import { Text } from "@react-email/components";\nexport const Mail = () => <Text style={{ fontSize: "13px" }}>Paid</Text>;',
    'src/Paper.tsx': "import { StyleSheet } from '@react-pdf/renderer';\nconst s = StyleSheet.create({ a: { fontSize: 13 } });",
    'src/PaidEmail.tsx': 'import { renderToStaticMarkup } from "react-dom/server";\nconst Paid = () => <p style={{ fontSize: "13px" }} />;\nexport const html = renderToStaticMarkup(<Paid />);',
    'src/emails/templates/Paid.tsx': '<p style={{ fontSize: "13px" }} />',
    'api/templates/emails/auth/paid.html': '<p style="font-size: 13px">Paid</p>',
    'api/templates/email/paid.html': '<p style="font-size: 13px">Paid</p>',
    'src/server/mail/emails/Paid.tsx': '<p style={{ fontSize: "13px" }} />',
    'packages/email/src/Paid.tsx': '<p style={{ fontSize: "13px" }} />',
    'src/Share.tsx': 'import { ImageResponse } from "next/og";\nexport default () => new ImageResponse(<p style={{ fontSize: 64 }} />);',
  };
  for (const [file, text] of Object.entries(cases)) {
    const list = f.found(file, text);
    // Print and mail can have a note for the typeface too.
    assert.deepEqual([...new Set(severities(list))], ['note'], `${file}: ${JSON.stringify(list)}`);
  }
  assert.match(f.found('src/same.css', cases['src/same.css'])[0][2], /14px is TOK-small-aaaa \(--text-small\)/);
});

test('a weight, a line height and corners that no token has are one note for each kind and file', (t) => {
  const f = setupType(t);
  const list = f.found('src/Pay.css', '.a { font-weight: 550; line-height: 1.7 }\n.b { border-radius: 9px 9px 0 0; border-top-left-radius: 11px }\n.c { font-weight: bold; border-radius: 9999px }');
  assert.deepEqual(list.map(([severity, line]) => [severity, line]), [['note', 1], ['note', 1], ['note', 2]]);
  const [weight, height, corner] = list.map(([, , message]) => message);
  assert.match(weight, /550, bold/);
  assert.match(height, /1\.7/);
  assert.match(corner, /9px, 11px, 9999px/);
  assert.deepEqual(severities(f.found('src/Pay.tsx', '<p className="rounded-t-[9px] font-[550] leading-[1.7]" style={{ borderRadius: 11 }} />')), ['note', 'note', 'note']);
});

test('without a token of that kind it is one note for the whole project', (t) => {
  const f = setup(t);
  f.write('src/a.css', '.a { font-size: 13px; font-family: "Open Sans"; border-radius: 9px; font-weight: 550; line-height: 1.7 }');
  f.write('src/b.css', '.b { font-size: 15px }');
  f.editNode('handoff.json', PCMP, { files: ['src/a.css', 'src/b.css'] });
  const [{ message, ...problem }, ...others] = f.problems();
  assert.deepEqual(others, []);
  assert.deepEqual(problem, { rule: 'components', id: null, file: null, line: null, severity: 'note' });
  assert.match(message, /text sizes \(13px, 15px\).*typefaces \(Open Sans\).*corners \(9px\).*design-system/);
  // One kind has a token, the others have none.
  f.addNodes('tokens.json', [makeNode('TOK-text-aaaa', [], { title: 'Text size', value: '15px' })], 'project');
  assert.deepEqual(f.problems().map(({ severity, file }) => [severity, file]), [['error', 'src/a.css'], ['note', 'src/b.css'], ['note', null]]);
});

test('a token that only shares a word with type is no token for type', (t) => {
  const f = setup(t);
  f.addNodes('tokens.json', [
    makeNode('TOK-text-aaaa', [], { name: '--color-text', $type: 'color', $value: '#111' }),
    makeNode('TOK-gap-aaaa', [], { name: '--text-gap', $type: 'dimension', $value: '8px' }),
    makeNode('TOK-tracking-aaaa', [], { name: '--font-letter-spacing', value: '1px' }),
    makeNode('TOK-code-aaaa', [], { name: '--font-code', $type: 'fontFamily', $value: 'Menlo, monospace' }),
  ], 'project');
  assert.deepEqual(severities(f.found('src/a.css', '.a { font-size: 13px; font-family: "Open Sans" }')), ['note']);
  assert.deepEqual(severities(f.found('src/a.css', '.a { font-family: Courier, monospace }')), ['error']);
});

test('variables of the code are tokens too, by their name or by their use', (t) => {
  const f = setup(t);
  f.write('src/styles/base.css', ':root { --size-room: 22px; --size-floor: 40px; --font-text: "Figtree", sans-serif; --radius-card: 6px }\n@theme { --text-tiny: 11px; }');
  const names = '.x { font-size: var(--size-room) }\n.y { font: 700 var(--size-floor)/1 var(--font-text) }\n';
  assert.deepEqual(f.found('src/Pay.css', names), []);
  const list = f.found('src/Pay.css', `${names}.z { font-size: 22px }\n.w { font-size: 23px; font-family: Arial; border-radius: 7px }`);
  assert.deepEqual(list.map(([severity, line]) => [severity, line]), [['error', 4], ['note', 3], ['error', 4], ['note', 4]]);
  assert.match(list[1][2], /22px is --size-room/);
  // Only one size in the code can be that of a single place.
  f.write('src/styles/base.css', ':root { --text-of-badge: 11px }');
  assert.deepEqual(severities(f.found('src/Pay.css', '.z { font-size: 23px }')), ['note']);
});

test('a token whose value nobody can see here makes no error, unless the nodes say what there is', (t) => {
  const f = setup(t);
  f.write('src/styles/base.css', ':root { --font-title: var(--font-next); --text-lead: var(--from-a-package) }');
  const css = '.pay { font-size: 13px; font-family: "Open Sans" }';
  assert.deepEqual(severities(f.found('src/Pay.css', css)), ['note', 'note']);
  const other = setupType(t);
  other.write('src/styles/base.css', ':root { --font-title: var(--font-next); --text-lead: var(--from-a-package) }');
  assert.deepEqual(severities(other.found('src/Pay.css', css)), ['error', 'error']);
  other.addNodes('tokens.json', [makeNode('TOK-lead-aaaa', [], { title: 'Text size of the lead' })], 'project');
  assert.deepEqual(severities(other.found('src/Pay.css', css)), ['note', 'error']);
});

test('composite tokens and references count, and a part of a token is not named', (t) => {
  const f = setup(t);
  f.addNodes('tokens.json', [
    makeNode('TOK-title-aaaa', [], { name: '--type-title', $type: 'typography', $value: { fontFamily: ['Lora', 'serif'], fontSize: '27px', fontWeight: 600, lineHeight: 1.2 } }),
    makeNode('TOK-lead-aaaa', [], { name: '--type-lead', value: { fontFamily: 'Figtree', fontSize: { value: 18, unit: 'px' } } }),
    makeNode('TOK-small-aaaa', [], { name: '--text-small', $type: 'dimension', $value: '13px' }),
    makeNode('TOK-note-aaaa', ['TOK-small-aaaa'], { name: '--text-note', $type: 'dimension', $value: '{TOK-small-aaaa}' }),
  ], 'project');
  const [[severity, , message], ...others] = f.found('src/a.css', '.a { font: 600 27px/1.2 Lora, serif } .b { font-size: 18px; font-family: Figtree }');
  assert.deepEqual([severity, severities(others)], ['note', ['note']]);
  assert.doesNotMatch(message, /TOK-title|TOK-lead/);
  assert.deepEqual(severities(f.found('src/a.css', '.a { font-weight: 550 } .b { line-height: 1.7 } .c { font-size: 14px }')), ['error', 'note', 'note']);
});

test('a value under a condition is a value of the token too', (t) => {
  const f = setup(t);
  for (const more of ['@media (width > 50rem) { :root { --text-body: 16px } }', '[data-density=roomy] { --text-body: 16px }', '.dark { --text-body: 16px }']) {
    f.write('src/styles/base.css', `:root { --text-body: 14px; --text-title: 20px; --text-lead: var(--text-body) }\n${more}`);
    const names = '.a { font-size: var(--text-body) } .b { font-size: var(--text-title) }\n';
    const list = f.found('src/Pay.css', `${names}.c { font-size: 16px }\n.d { font-size: 17px }`);
    assert.deepEqual(list.map(([severity, line]) => [severity, line]), [['error', 3], ['note', 2]], more);
    assert.match(list[1][2], /16px is --text-(?:body|lead)/);
  }
});

test('variables that the styles of the project do not use make no error', (t) => {
  const f = setup(t);
  f.write('src/styles/base.css', ':root { --toastify-font-size: 14px; --editor-font-size: 12px; --toastify-font-family: sans-serif; --editor-font-family: Lora }');
  const css = '.a { font-size: 16px; font-family: "Open Sans" }';
  assert.deepEqual([...new Set(severities(f.found('src/Pay.css', css)))], ['note']);
  // Any style file of the project can use them.
  f.write('src/styles/type.css', '.b { font-size: var(--editor-font-size) } .c { font: 700 var(--toastify-font-size)/1 var(--editor-font-family) }');
  assert.deepEqual(severities(f.found('src/Pay.css', css)), ['error', 'error']);
});

test('a variable of the page is known, however its selector says it, and one of another place makes no error', (t) => {
  const f = setup(t);
  const css = '.a { font-size: 16px }\n.b { font-size: 17px }\n.c { font-size: var(--text-a) } .d { font-size: var(--text-h) }';
  const read = (more) => {
    f.write('src/styles/base.css', `:root { --text-a: 12px; --text-h: 20px }\n${more}`);
    return f.found('src/Pay.css', css);
  };
  for (const more of [':root, [data-theme=light] { --text-body: 16px }', 'body { --text-body: 16px }', '@media (width > 50rem) { :root { --text-body: 16px } }',
    '.dark { --text-body: 16px }', 'html.dark, body[data-mode="dark"] { --text-body: 16px }', '@layer base { [data-theme=light] { --text-body: 16px } }']) {
    const list = read(more);
    assert.deepEqual(list.map(([severity, line]) => [severity, line]), [['error', 2], ['note', 1]], more);
    assert.match(list[1][2], /16px is --text-body\b/, more);
  }
  // Who reads the name has to know where it has this value. A variable that has it on the whole page is the better one.
  for (const [more, name] of [['.dark { --text-body: 16px }', '--text-body in .dark'], ['@media (width > 50rem) { :root { --text-body: 16px } }', '--text-body in @media (width > 50rem)'],
    ['.dark { --text-body: 16px } :root { --text-lead: 16px }', '--text-lead'], [':root, [data-theme=light] { --text-body: 16px }', '--text-body'],
    [':root { --text-lead: var(--text-body); --text-body: 14px } .dark { --text-body: 16px }', '--text-body in .dark'],
    // The same in every theme that has it.
    ['.light { --text-body: 16px } .dark { --text-body: 16px }', '--text-body'],
    ['.light { --text-body: 14px } .dark { --text-body: 16px }', '--text-body in .dark']]) {
    assert.ok(read(more)[1][2].includes(`16px is ${name}. Use the name`), `${more}: ${read(more)[1][2]}`);
  }
  for (const more of ['[data-d=a] { --text-body: 14px } [data-d=b] { --text-body: 16px }', '.card { --text-body: 16px }', '.card { --card-size: 16px; font-size: var(--card-size) }']) {
    const list = read(more);
    assert.deepEqual(list.map(([severity, line]) => [severity, line]), [['error', 2], ['note', 1]], more);
    assert.match(list[1][2], /16px is --(?:text-body|card-size) in (?:\[data-d=b\]|\.card)/, more);
    assert.doesNotMatch(list[1][2], /no token has/, more);
  }
  // The same number for something else says nothing about text.
  for (const more of ['.card { --card-gap: 16px }', '.card { --icon-size: 16px }']) assert.deepEqual(severities(read(more)), ['error', 'error'], more);
  // Where nodes say what there is, the size of one button is none for the page. A variable of a theme still is.
  const other = setupType(t);
  other.write('src/styles/base.css', '.button { --button-font-size: 13px } [data-theme=dark] { --text-dark: 19px }');
  assert.deepEqual(severities(other.found('src/Pay.css', '.a { font-size: 13px }')), ['error']);
  assert.deepEqual(severities(other.found('src/Pay.css', '.a { font-size: 19px }')), ['note']);
  // Variables of another place alone are no scale of the project.
  f.write('src/styles/base.css', '.card { --text-a: 12px; --text-h: 20px }');
  assert.deepEqual([...new Set(severities(f.found('src/Pay.css', css)))], ['note']);
});

test('a size that only Sass or the configuration of Tailwind has a name for is a note with that name', (t) => {
  const f = setup(t);
  f.write('src/styles/base.css', ':root { --text-a: 12px; --text-h: 20px }\n.c { font-size: var(--text-a) } .d { font-size: var(--text-h) }');
  const css = '.a { font-size: 18px }\n.b { font-size: 17px }';
  assert.deepEqual(severities(f.found('src/Pay.css', css)), ['error', 'error']);
  const named = (name) => {
    const list = f.found('src/Pay.css', css);
    assert.deepEqual(list.map(([severity, line]) => [severity, line]), [['error', 2], ['note', 1]], name);
    assert.ok(list[1][2].includes(`18px is ${name}. Use that name where this file can`), list[1][2]);
    assert.doesNotMatch(list[1][2], /another place/);
  };
  f.write('src/styles/_type.scss', '// $text-old: 17px;\n$text-lead: 18px !default;\n$icon-size: 17px;\n');
  named('$text-lead in src/styles/_type.scss');
  f.write('src/styles/_type.scss', '');
  f.write('src/styles/type.less', '@font-size-lead: 18px;\n@media (width > 17px) { }\n');
  named('@font-size-lead in src/styles/type.less');
  f.write('src/styles/type.less', '');
  f.write('tailwind.config.js', "module.exports = { theme: { extend: { fontSize: { lead: ['18px', { lineHeight: '17px' }], 'fine-print': '11px' }, spacing: { gap: '17px' } } } };");
  named('text-lead in tailwind.config.js');
  // It is a better name than that of a variable for one card.
  f.write('src/styles/card.css', '.card { --card-size: 18px; font-size: var(--card-size) }');
  named('text-lead in tailwind.config.js');
  // What stands in a comment is no name.
  f.write('src/styles/card.css', '');
  f.write('tailwind.config.js', "module.exports = { theme: { extend: { fontSize: {\n  // lead: '18px',\n  /* old: '18px', */\n  fine: '11px' } } } };");
  f.write('src/styles/_type.scss', '/*\n$text-old: 18px;\n*/\n');
  assert.deepEqual(severities(f.found('src/Pay.css', css)), ['error', 'error']);
  // Nor does a sign in a text or an address start one.
  f.write('src/styles/_type.scss', '$path: "/*";\n$text-lead: 18px;\n$other: "*/";\n');
  named('$text-lead in src/styles/_type.scss');
});

test('one variable with two values is no scale, and the size of an icon is no text size', (t) => {
  const f = setup(t);
  const css = '.a { font-size: 17px }';
  f.write('src/styles/base.css', ':root { --size-lead: 20px }\n@media (width > 50rem) { :root { --size-lead: 22px } }\n.b { font-size: var(--size-lead) }');
  assert.deepEqual(severities(f.found('src/Pay.css', css)), ['note']);
  f.write('src/styles/base.css', ':root { --icon-size-small: 20px; --icon-size-large: 28px }\n.b { font-size: var(--icon-size-small) } .c { font-size: var(--icon-size-large) }');
  assert.deepEqual(severities(f.found('src/Pay.css', css)), ['note']);
});

test('a variable for a whole font has a size and a typeface', (t) => {
  const f = setup(t);
  f.write('src/styles/base.css', ':root { --font-title: 600 27px/1.2 Lora, serif; --heading: 700 31px Figtree; --text-a: 14px }');
  const list = f.found('src/Pay.css', '.a { font: var(--font-title) } .b { font: var(--heading) } .c { font-size: var(--text-a) }\n.d { font-size: 27px; font-family: Lora }\n.e { font-size: 31px }\n.f { font-size: 26px }');
  assert.deepEqual(list.map(([severity, line]) => [severity, line]), [['error', 4], ['note', 2], ['note', 2]]);
});

test('a name of Tailwind itself, whose value no token has, is a note, and nobody advises it', (t) => {
  const f = setupType(t);
  const only = (text) => f.found('src/Pay.tsx', text).map(([severity, , message]) => [severity, message]);
  const [[severity, message], ...others] = only('<p className="text-lg text-sm" />');
  assert.deepEqual([severity, others], ['note', []]);
  assert.match(message, /text-lg \(18px\)/);
  assert.doesNotMatch(message, /text-sm/);
  assert.match(only('<p className="font-serif font-mono" />')[0][1], /font-serif, font-mono/);
  const list = only('<p className="text-[18px]" style={{ fontSize: 18 }} />');
  assert.deepEqual(list.map(([one]) => one), ['error']);
  assert.doesNotMatch(list[0][1], /text-lg/);
  // The project says what they are.
  f.write('src/styles/theme.css', '@theme { --text-lg: 14px; --font-serif: Lora; --font-mono: "Fira Code" }');
  assert.deepEqual(only('<p className="text-lg font-serif font-mono" />'), []);
  f.write('src/styles/theme.css', '');
  f.write('tailwind.config.js', "module.exports = { theme: { extend: { fontSize: { lg: '14px' }, fontFamily: { serif: ['Lora'] } } } };");
  assert.deepEqual(only('<p className="text-lg font-serif" />'), []);
});

test('without nodes, the sizes that Tailwind has are those of the project, however they are written', (t) => {
  const f = setup(t);
  f.write('src/styles/base.css', '@theme { --text-tiny: 11px; --text-huge: 90px }');
  assert.deepEqual(f.found('src/Pay.tsx', '<p className="text-lg font-serif" />'), []);
  const list = f.found('src/Pay.tsx', '<p className="text-[18px]" />\n<p style={{ fontSize: 18 }} />\n<p style={{ fontSize: 19 }} />');
  assert.deepEqual(list.map(([severity, line]) => [severity, line]), [['error', 3], ['note', 1]]);
  assert.match(list[1][2], /18px is text-lg/);
});

test('only the size of the icon itself is that of an icon', (t) => {
  const f = setupType(t);
  for (const [file, text] of Object.entries({
    'src/Row.tsx': '<p className="flex icon-row text-[13px]">Text</p>', 'src/Variant.tsx': '<td className="[&>.icon]:mr-2 text-[13px]" />',
    'src/Button.tsx': '<IconButton style={{ fontSize: 13 }}>Save</IconButton>', 'src/with.css': '.btn-with-icon { font-size: 13px }',
    'src/inside.css': '.icon-row td { font-size: 13px }', 'src/both.css': '.icon, .label { font-size: 13px }',
  })) assert.deepEqual(severities(f.found(file, text)), ['error'], file);
  for (const [file, text] of Object.entries({
    'src/A.tsx': '<span className="pay__icon text-[22px]" />', 'src/B.tsx': '<IconHome style={{ fontSize: 22 }} />', 'src/a.css': '.row .icon { font-size: 22px }',
    'src/b.scss': '.icon { &:hover { font-size: 22px } }', 'src/c.css': '.row svg { font-size: 22px }',
  })) assert.deepEqual(severities(f.found(file, text)), ['note'], file);
});

test('the usual names for the icon itself, and those of icon libraries, are the icon', (t) => {
  const f = setupType(t);
  for (const name of ['icon-lg', 'icon--big', 'icon_small', 'icon-close', 'icon-search', 'icon-container', 'pay__icon--big', 'emoji-big', 'material-symbols-outlined',
    'material-symbols-rounded', 'material-icons', 'material-icons-round', 'bi bi-x', 'ti ti-x', 'fa fa-list', 'fas fa-times', 'fa-solid fa-x', 'codicon codicon-close']) {
    const css = `.row .${name.split(' ').at(-1)} { font-size: 22px }`;
    if (!/^(?:bi|ti) /.test(name)) assert.deepEqual(severities(f.found('src/a.css', css)), ['note'], css);
    for (const code of [`<span className="${name} text-[22px]" />`, `<span className="${name}" style={{ fontSize: 22 }} />`, `<span style={{ fontSize: "22px" }} className="${name}" />`]) {
      assert.deepEqual(severities(f.found('src/A.tsx', code)), ['note'], code);
    }
  }
  for (const css of ['.icon span', '.icon > *', '.pay-icon span', '.bi', '.ti', '.codicon']) assert.deepEqual(severities(f.found('src/a.css', `${css} { font-size: 22px }`)), ['note'], css);
  for (const inner of ['span', '> span', '& > span', '& span', '&:hover > span', '> *']) {
    assert.deepEqual(severities(f.found('src/a.scss', `.icon { ${inner} { font-size: 22px } }`)), ['note'], inner);
    assert.deepEqual(severities(f.found('src/a.scss', `.pay { ${inner} { font-size: 22px } }`)), ['error'], inner);
  }
  for (const code of ['<i className="close text-[22px]" />', '<i className="close" style={{ fontSize: 22 }} />', '<FaTimes style={{ fontSize: 22 }} />', '<FaTimes className="text-[22px]" />']) {
    assert.deepEqual(severities(f.found('src/A.tsx', code)), ['note'], code);
  }
  assert.deepEqual(severities(f.found('src/a.html', '<i class="close" style="font-size: 22px"></i>')), ['note']);
});

test('what stands beside an icon, or only starts like one, is text', (t) => {
  const f = setupType(t);
  for (const name of ['icon-row', 'icon-button', 'icon-btn', 'icon-label', 'icon-text', 'icon-list', 'icon-list-item', 'icon-group', 'icon__label', 'icon-nav', 'icon-header', 'iconic', 'tool-icon__keybinding',
    'fade-in', 'fancy', 'fa-ul', 'bit', 'tile', 'material']) {
    assert.deepEqual(severities(f.found('src/a.css', `.${name} { font-size: 22px }`)), ['error'], name);
    assert.deepEqual(severities(f.found('src/A.tsx', `<p className="${name} text-[22px]" />`)), ['error'], name);
    assert.deepEqual(severities(f.found('src/A.tsx', `<p className="${name}" style={{ fontSize: 22 }} />`)), ['error'], name);
  }
  // Here the words say which way an arrow points or what a cross closes.
  for (const name of ['icon-nav-left', 'icon-header-close']) assert.deepEqual(severities(f.found('src/a.css', `.${name} { font-size: 22px }`)), ['note'], name);
  assert.deepEqual(severities(f.found('src/a.css', '.icon-nav--open { font-size: 22px }')), ['error']);
  for (const css of ['.icon-row span', '.icon p', 'span', '.icon + span']) assert.deepEqual(severities(f.found('src/a.css', `${css} { font-size: 22px }`)), ['error'], css);
  for (const code of ['<div><i className="icon-x" /><p style={{ fontSize: 22 }} /></div>', '<div className="icon-x"><p style={{ fontSize: 22 }} /></div>', '<p style={{ fontSize: 22 }}><i className="icon-x" /></p>',
    '<i style={{ fontSize: 22 }}>Text</i>', '<FaqList style={{ fontSize: 22 }} />']) assert.deepEqual(severities(f.found('src/A.tsx', code)), ['error'], code);
});

test('1rem is what the project says', (t) => {
  const f = setupType(t);
  assert.deepEqual(severities(f.found('src/Pay.css', '.pay { font-size: 10px }')), ['error']);
  f.write('src/styles/base.css', 'html { font-size: 62.5% }');
  assert.deepEqual(severities(f.found('src/Pay.css', '.pay { font-size: 10px }')), ['note']);
  assert.deepEqual(severities(f.found('src/Pay.css', '.pay { font-size: 16px }')), ['error']);
  // With another size for a wide window nobody can compare the two.
  f.write('src/styles/base.css', 'html { font-size: 62.5% }\n@media (width > 90rem) { html { font-size: 75% } }');
  assert.deepEqual(severities(f.found('src/Pay.css', '.pay { font-size: 16px }')), ['note']);
});

test('a class of Tailwind that the theme cleared is a note', (t) => {
  const f = setupType(t);
  assert.deepEqual(f.found('src/Pay.tsx', '<p className="text-sm md:text-base" />'), []);
  f.write('src/styles/base.css', '@theme { --text-*: initial; --text-sm: 14px; }');
  const [[severity, , message], ...others] = f.found('src/Pay.tsx', '<p className="text-sm md:text-2xl" />');
  assert.deepEqual([severity, others], ['note', []]);
  assert.match(message, /text-2xl/);
  assert.doesNotMatch(message, /text-sm/);
});

test('in a repair foreign type is only a note', (t) => {
  const f = setupType(t, { changeType: 'bugfix' });
  assert.deepEqual(severities(f.found('src/Pay.css', '.pay { font-size: 13px }')), ['note']);
});

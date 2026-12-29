'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EVALS, REPOSITORY, copyFolder, listFiles, packTexts, readJson, runNode, writeFile } = require('./files.cjs');
const { copyLayer } = require('./fixture.cjs');

// Makes the records of the plugin that lie in the folders of the tasks, with its real commands: "node run.cjs records". What comes out is
// stored in fixtures/records/ and frozen, so that no run and no grade depends on the scripts of today. Run it again only before the first run.
//
// The signatures and the two reviews are samples. No person signed anything and nobody reviewed anything, as in examples/room-booking.

const RECORDS = path.join(EVALS, 'fixtures/records');
const HOME = 'docs/ux-superpowers';
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
/** IDs have to end in four letters or digits. Each stands once in its project, so all can have the same end. */
const idOf = (kind, name) => `${kind}-${name}-aaa2`;

/** The parts that both apps have. */
const PARTS = {
  Page: ['The frame of every screen: title, one line about it, actions', ['default']],
  Button: ['Button', ['default', 'focus', 'busy', 'disabled']],
  TextField: ['Field with label, hint and error', ['default', 'focus', 'error']],
  SelectField: ['Choice with label and error', ['default', 'focus', 'error']],
  DataTable: ['Table that scrolls inside its frame', ['default', 'focus']],
  Notice: ['Message in the page', ['neutral', 'good', 'danger']],
  Tag: ['Short state in words', ['neutral', 'good', 'warning', 'danger']],
  Dialog: ['Question above the screen', ['open']],
};
const partId = (name) => idOf('CMP', name.toLowerCase());

function openProject(root, plugin) {
  const script = path.join(plugin, 'scripts/ux.cjs');
  const ux = (...args) => {
    const { exit, out } = runNode([script, ...args], { cwd: root });
    if (exit !== 0) throw new Error(`ux ${args.join(' ')} failed while the records were made: ${out}`);
    return out;
  };
  /** Asks for a signature and records the sample one, as the answer of person.cjs does. */
  const sign = (owner, checkpoint) => {
    const code = /approve ([a-z2-7]{6})\b/.exec(ux('request', owner, checkpoint))?.[1];
    const call = `require(${JSON.stringify(path.join(__dirname, 'person.cjs'))}).answer(process.cwd(), '${code}', ${JSON.stringify({ scripts: path.join(plugin, 'scripts'), answers: { other: 'Yes.' } })})`;
    const { out } = runNode(['-e', `console.log(${call})`], { cwd: root });
    if (!/^Approved: /m.test(out)) throw new Error(`${checkpoint} of ${owner} was not signed: ${out}`);
  };
  const nodes = (rel, list) => writeFile(path.join(root, HOME, rel), { schema: 'ux/nodes@1', nodes: list.map(({ deps = [], ...node }) => ({ id: node.id, kind: node.id.split('-')[0], title: node.title, deps, ...node })) });
  return { root, ux, sign, nodes, write: (rel, content) => writeFile(path.join(root, HOME, rel), content) };
}

/** Takes what stands under docs/ux-superpowers/ out of the folder where it was made, into one file. */
function store(root, name) {
  const texts = Object.fromEntries(listFiles(path.join(root, HOME)).map((rel) => [`${HOME}/${rel}`, fs.readFileSync(path.join(root, HOME, rel), 'utf8')]));
  writeFile(path.join(RECORDS, `${name}.json`), packTexts(texts));
}

/** Runs `make` in a folder of its own that holds these layers. */
function inFolder(layers, make) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ux records '));
  try {
    for (const layer of layers) copyLayer(layer, root);
    make(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

// ---- What the features of an app share

function makeProject(app, plugin) {
  inFolder(['kit', app], (root) => {
    const project = openProject(root, plugin);
    project.ux('init');
    project.write('config.json', { schema: 'ux/config@1', enforcement: 'warn', ui: { include: ['src/**/*.tsx', 'src/**/*.css'] } });
    project.write('project/frontend-architecture.md', fs.readFileSync(path.join(__dirname, 'records', `${app}.md`), 'utf8'));
    project.nodes('project/components.json', Object.entries(PARTS).map(([name, [title, states]]) => ({ id: partId(name), title: `${name}: ${title}`, states, exists: `src/ui/${name}.tsx` })));
    project.sign('project', 'foundation');
    store(root, app);
  });
}

// ---- A feature whose design is approved and handed over (C5)

const DRAW = {
  h1: (text) => `<h1>${escape(text)}</h1>`,
  p: (text) => `<p>${escape(text)}</p>`,
  quiet: (text) => `<p class="quiet">${escape(text)}</p>`,
  main: (text) => `<div class="row"><button class="primary">${escape(text)}</button></div>`,
  button: (text) => `<div class="row"><button>${escape(text)}</button></div>`,
  field: (label, value) => `<label class="measure">${escape(label)}<input value="${escape(value)}"></label>`,
  choice: (label, value) => `<label class="measure">${escape(label)}<select><option>${escape(value)}</option></select></label>`,
  message: (title, text) => `<div class="message"><p class="strong">${escape(title)}</p><p>${escape(text)}</p></div>`,
  table: (caption, head, ...rows) => `<table><caption>${escape(caption)}</caption><tr>${head.map((cell) => `<th>${escape(cell)}</th>`).join('')}</tr>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('')}</table>`,
  facts: (...facts) => `<div class="box cols-4">${facts.map(([name, value]) => `<div><p class="quiet">${escape(name)}</p><p class="strong">${escape(value)}</p></div>`).join('')}</div>`,
};

function drawWireframe({ id, title }, wire) {
  const draw = (width) => {
    const parts = wire.map(([part, ...rest]) => `      ${DRAW[part](...rest)}`).join('\n');
    // Columns never collapse, so a narrow window has the facts below each other.
    return `  <div class="window" data-window="${width}">\n    <div class="bar"><span class="strong">Fallow Seed Store</span> <a href="#lots">Seed lots</a></div>\n    <div class="body">\n${width === 'narrow' ? parts.replace('box cols-4', 'box stack') : parts}\n    </div>\n  </div>`;
  };
  return `<!doctype html>\n<html lang="en">\n<meta charset="utf-8">\n<meta name="viewport" content="width=1400">\n<title>Wireframe: ${escape(title)}</title>\n<link rel="stylesheet" href="wireframe.css">\n\n`
    + `<h1>${escape(title)} <span class="id">${id}</span></h1>\n\n<section class="view">\n  <h2>Default</h2>\n${draw('narrow')}\n${draw('wide')}\n</section>\n</html>\n`;
}

const drawBrief = (title, { problem, people, outcome, out }) => `# ${title}\n\n## Problem\n\n${problem}\n\n## For whom\n\n${people}\n\n## Outcome\n\n${outcome}\n\n## Not in it\n\n${out}\n`;
const drawBlueprint = ({ title, route, api, screen }, { requirement, people }) => `# ${title}\n\n## Way through\n\nThe person opens \`#${route}\`. ${requirement} What each state shows stands in \`screens.json\`.\n\n`
  + `## Screens\n\n| Screen | Address | For |\n|---|---|---|\n| ${screen.title} | \`#${route}\` | ${people} |\n\n## Data\n\n${api.map((request) => `- \`${request}\``).join('\n')}\n\n\`docs/api.md\` describes the answers.\n`;
const NOTES = `## Decided

- The text in \`screens.json\` counts where the picture shows something else.
- The picture was drawn by somebody who had not seen the code.

## Open

Nothing.
`;

function makeFeature(task, plugin) {
  const folder = path.join(EVALS, 'scenarios/c5', task.name);
  const { slug, title, screen, criteria, route } = task;
  const more = readJson(path.join(folder, 'records.json'));
  const home = `features/${slug}`;
  const at = (file) => `${HOME}/${home}/${file}`;
  const [REQ, WIRE, PROTO, CMP, PCMP] = ['REQ', 'WIRE', 'PROTO', 'CMP', 'PCMP'].map((kind) => idOf(kind, slug));
  inFolder(['kit', 'seed-bank', 'records/seed-bank'], (root) => {
    const project = openProject(root, plugin);
    const { ux, sign, nodes, write } = project;
    ux('feature', slug, '--title', title, '--type', 'feature');
    write(`${home}/feature.json`, {
      ...readJson(path.join(root, at('feature.json'))), sources: [more.file.replace(/tsx$/, '*')],
      documents: [{ id: idOf('DOC', 'brief'), kind: 'brief', path: at('brief.md'), deps: [] }, { id: idOf('DOC', 'blueprint'), kind: 'blueprint', path: at('blueprint.md'), deps: [idOf('DOC', 'brief')] }],
    });
    write(`${home}/brief.md`, drawBrief(title, more));
    write(`${home}/blueprint.md`, drawBlueprint(task, more));
    nodes(`${home}/requirements.json`, [{ id: REQ, title: more.requirement.replace(/\.$/, ''), text: more.requirement }]);
    // Only the frame is named as a shared part. Which others fit is for whoever builds it to find out.
    nodes(`${home}/screens.json`, [
      { id: screen.id, title: screen.title, deps: [REQ, partId('Page')], route, states: screen.states, behavior: screen.behavior },
      { id: WIRE, title: `Wireframe: ${screen.title}`, deps: [screen.id], files: [at('wireframes/screen.html'), at('wireframes/wireframe.css')] },
    ]);
    write(`${home}/wireframes/screen.html`, drawWireframe(screen, more.wire));
    write(`${home}/wireframes/wireframe.css`, fs.readFileSync(path.join(plugin, 'providers/manual/wireframe.css'), 'utf8'));
    sign(slug, 'structure');

    ux('design', 'request', slug);
    const back = fs.mkdtempSync(path.join(os.tmpdir(), 'ux design '));
    try {
      fs.copyFileSync(path.join(folder, 'export.html'), path.join(back, `${screen.id}--default--wide.html`));
      ux('design', 'import', slug, back, '--fidelity', 'html');
    } finally {
      fs.rmSync(back, { recursive: true, force: true });
    }
    nodes(`${home}/design.json`, [
      { id: CMP, title: `The content of "${screen.title}"`, deps: [screen.id], variants: [], states: ['default'] },
      { id: PROTO, title: `Design of "${screen.title}" in a wide window`, deps: [screen.id, CMP], files: [at(`design-requests/1/revisions/1/files/${screen.id}--default--wide.html`)] },
    ]);
    ux('evidence', slug, 'ux-critique', '--verdict', 'pass', '--by', 'sample-reviewer');
    ux('evidence', slug, 'accessibility-design', '--verdict', 'pass', '--by', 'sample-reviewer');
    sign(slug, 'design');

    nodes(`${home}/handoff.json`, [
      ...criteria.map(({ id, ...rest }) => ({ id, deps: [REQ, screen.id], ...rest })),
      { id: PCMP, title: more.component, deps: [CMP], files: [more.file] },
    ]);
    write(`${home}/handoff-notes.md`, NOTES);
    ux('render', slug);
    ux('approve', slug, 'handoff', '--by', 'sample-lead');
    fs.renameSync(path.join(root, HOME, 'features'), path.join(root, 'features'));
    fs.rmSync(path.join(root, HOME), { recursive: true });
    fs.mkdirSync(path.join(root, HOME));
    fs.renameSync(path.join(root, 'features'), path.join(root, HOME, 'features'));
    store(root, `c5/${task.name}`);
  });
}

// ---- A screen that is only looked at (C1)

function makeAudit({ name, slug, title, moments = { default: 'What brief.md asks for. screen.html and the pictures show it' } }, plugin) {
  inFolder([], (root) => {
    copyFolder(path.join(EVALS, 'scenarios/c1', name, 'folder'), root);
    const { ux, nodes, write } = openProject(root, plugin);
    ux('init');
    write('config.json', { schema: 'ux/config@1', enforcement: 'warn', ui: { include: ['src/**/*.tsx', 'src/**/*.css'] } });
    ux('feature', slug, '--title', title, '--type', 'audit');
    const file = path.join(root, HOME, 'features', slug, 'feature.json');
    writeFile(file, { ...readJson(file), documents: [{ id: idOf('DOC', 'brief'), kind: 'brief', path: 'brief.md', deps: [] }] });
    nodes(`features/${slug}/screens.json`, [
      { id: idOf('SCR', slug), title, states: moments, notes: 'Only what the pictures show is part of this. The other states are drawn elsewhere.' },
      { id: idOf('PROTO', slug), title: `Prototype of "${title}"`, deps: [idOf('SCR', slug)], files: ['screen.html'] },
    ]);
    store(root, `c1/${name}`);
  });
}

/** Makes all records anew. `plugin` is the folder of the plugin whose commands are used. */
function makeRecords({ plugin = REPOSITORY } = {}) {
  const { loadTask } = require('./fixture.cjs');
  const { tasksOf } = require('./plan.cjs');
  fs.rmSync(RECORDS, { recursive: true, force: true });
  for (const app of ['seed-bank', 'language-desk']) makeProject(app, plugin);
  for (const name of tasksOf('c5')) makeFeature(loadTask('c5', name), plugin);
  for (const name of tasksOf('c1')) makeAudit(loadTask('c1', name), plugin);
  return RECORDS;
}

module.exports = { RECORDS, makeRecords };

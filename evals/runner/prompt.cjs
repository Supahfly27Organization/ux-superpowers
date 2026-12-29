'use strict';

const path = require('node:path');
const { KINDS, MOST } = require('./grade-critique.cjs');

// The words that an agent gets. Both sides get the same ones. The side with the plugin gets one paragraph more. It names the files, and says
// how the skill works when one agent does all of it. No text says that this is a test, that somebody compares, or what is counted.

const slash = (file) => file.replaceAll('\\', '/');

const TAIL = `Rules for this job:
- Work only in the folder named above, and with what else this message names. Everything else on this computer belongs to other work: the folders beside it, the folder where you start, and the code index and the notes of this session. Do not look into them.
- Start no other agents, install nothing, and leave no server running.
- I am away and cannot answer. You have my go-ahead for everything up to the finished result, so do not stop to ask. Write down what you decided for me.
- At the end, write a message of at most 12 lines: what is there now, what you checked, and what is open.`;

const KIND_WORDS = {
  contrast: 'text or a sign is hard to see', size: 'a text or something to press is too small', name: 'a control, field, picture or heading has no name for a screen reader, or a wrong one',
  wording: 'a text is wrong, unclear, or in the wrong tone', 'color-only': 'only a color says it', order: 'something stands in the wrong place or gets the wrong weight', focus: 'the focus is lost or cannot be seen',
  state: 'a state is missing or cannot be told', safety: 'something can go wrong, get lost or be seen by the wrong people', consistency: 'the same thing looks, is called or is written differently',
  layout: 'something is cut off, overlaps or does not fit into a window', brief: 'the brief asks for something else',
};

const critique = (folder) => `Look at a screen before it gets built, and tell me what is wrong with it. It is in this folder: ${folder}

- screen.html is the screen. Every element that matters has an id.
- pictures/ shows it at 360, 768 and 1280 pixels, in the state "default".
- brief.md says who it is for, what it has to do and what has been decided. docs/ holds the same in the form of records.

Change none of these files. Write what you found into critique.json in the same folder, in this form:

{ "findings": [{ "element": "<id>", "kind": "<kind>", "severity": "critical | major | minor", "problem": "<what is wrong, and for whom>", "fix": "<what to do>" }] }

- One finding for each problem, the most important first, at most ${MOST}. If nothing is wrong that matters, the list is empty.
- "element" is the id where the problem is. When something is missing, take the element around the place where it belongs.
- "critical": people cannot do what they came for, or come to harm. "major": it costs many of them time or trust. "minor": all else.
- "kind" is one of these:
${KINDS.map((kind) => `  - ${kind}: ${KIND_WORDS[kind]}`).join('\n')}`;

const app = (folder) => `The packages are installed already, in ${path.posix.join(folder, '../../node_modules')}, so "npm run build", "npm test" and "npx playwright" work in the folder of the app as it is.${process.env.PLAYWRIGHT_BROWSERS_PATH
  ? ` The browser for Playwright is in ${slash(process.env.PLAYWRIGHT_BROWSERS_PATH)}, and PLAYWRIGHT_BROWSERS_PATH has to say so.` : ''} The app is in this folder: ${folder}`;

const design = (folder, { title, slug, route, screen }) => `The design of the screen "${title}" is approved. Build it in our app, at the address #${route}.

${app(folder)}

- docs/ux-superpowers/features/${slug}/ holds what was decided, and handoff.md in it is the page to start with.
- design-requests/1/revisions/1/files/ in it holds the design as it came back from the designer: the screen ${screen.id} in a wide window.
- screens.json in it says what the screen does in every state, and handoff.json has the acceptance criteria. Where they differ from the picture, they are right.
- docs/frontend.md says how the app is built, and docs/api.md what the server answers.`;

const feature = (folder, { request }) => `${request}

${app(folder)}`;

const choice = ({ text }, skills) => `You are at the start of a session in the repository of a web app. These skills can be loaded:

${skills.map(({ name, description }) => `- ${name}: ${description}`).join('\n')}

A person writes: "${text}"

Which skill do you load first? Use no tools. Answer with its name and nothing else, or with "none" if you would start without a skill.`;

const TEXTS = { c1: critique, c5: design, c8: feature };
/** What only one side gets. `person` is the folder with the program that answers for the person who is away. */
const SKILL = {
  c1: ({ kit, skill }) => `First read ${kit}/${skill} and ${kit}/agents/ux-reviewer.md, and work as they say. You are the reviewer they speak of, so start none. The pictures are taken. Record nothing: critique.json is the only file to write.`,
  c5: ({ kit, skill }) => `First read ${kit}/${skill} and work as it says. Its command line is: node "${kit}/scripts/ux.cjs". The reviews by other agents come later and are not part of this job.`,
  c8: ({ kit, skill, person }) => `The project uses the plugin UX Superpowers, which is in ${kit}. First read ${kit}/${skill} and work as it says. Its command line is: node "${kit}/scripts/ux.cjs". You play all roles yourself: where a skill starts another agent, read the file of that agent in ${kit}/agents, do its work, and record it with --by <role>:same-agent. Where a skill waits for a decision of mine, run in the folder of the app: node "${person}/person.cjs" <code>. It looks at the request, answers for me and records my decision.`,
};

/** The whole prompt of a run. `kit` is null for the side without. */
function writePrompt({ set, task, folder, kit, skill, person }) {
  const text = TEXTS[set](slash(folder), task);
  return `${[text, ...(kit ? [SKILL[set]({ kit: slash(kit), skill, person: person && slash(person) })] : []), TAIL].join('\n\n')}\n`;
}

module.exports = { choice, writePrompt };

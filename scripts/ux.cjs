#!/usr/bin/env node
'use strict';

const { explainOldNode } = require('./lib/node-version.cjs');

const oldNode = explainOldNode(process.versions.node);
if (oldNode) {
  process.stderr.write(`${oldNode}\n`);
  process.exitCode = 2;
  return; // The rest cannot be loaded.
}

const { parseArgs } = require('node:util');
const { request, requestException, show, waive } = require('./commands/ask.cjs');
const { approve, createFeature, init, printId } = require('./commands/basics.cjs');
const { checkCommand } = require('./commands/check.cjs');
const { designCommand } = require('./commands/design.cjs');
const { recordEvidence } = require('./commands/evidence.cjs');
const { recordFinding } = require('./commands/finding.cjs');
const { lintCommand } = require('./commands/lint.cjs');
const { stackCommand } = require('./commands/stack.cjs');
const { renderCommand } = require('./commands/render.cjs');
const { showStatus } = require('./commands/status.cjs');
const { tokensCommand } = require('./commands/tokens.cjs');
const { findRoot, uxCommand } = require('./lib/paths.cjs');
const { misuse, requireOptions } = require('./lib/support.cjs');
const { cleanText } = require('./lib/text.cjs');

/**
 * To add a command, add an entry. `args` is [fewest, most] positional arguments and `options` maps
 * names to "text", "list" (takes every following value) or "flag". `required` lists the options that must
 * be there, or is a function that gets the options and returns that list. `run({root, cwd, args, options})`
 * returns lines to print, or {lines, exitCode}, or throws refusal() for exit 1 and misuse() for exit 2.
 */
const COMMANDS = {
  init: { usage: 'init', about: 'Creates config.json here', args: [0, 0], run: init, withoutProject: true },
  feature: {
    usage: 'feature <slug> --title <title> --type <type>', about: 'Creates feature.json', args: [1, 1],
    options: { title: 'text', type: 'text' }, required: ['title', 'type'], run: createFeature,
  },
  id: { usage: 'id <KIND> <slug>', about: 'Prints a new unique ID', args: [2, 2], run: printId },
  status: {
    usage: 'status [feature] [--json]', about: 'Shows the checkpoints, what is missing and the next command', args: [0, 1],
    options: { json: 'flag' }, run: showStatus,
  },
  lint: {
    usage: 'lint <feature|project> [--json]', about: 'Checks what the files say, such as the states of every screen', args: [1, 1],
    options: { json: 'flag' }, run: lintCommand,
  },
  tokens: {
    usage: 'tokens [--json]', about: 'Lists the design tokens that the code has: variables in CSS, @theme and JSON token files', args: [0, 0],
    options: { json: 'flag' }, run: tokensCommand,
  },
  stack: {
    usage: 'stack [--json]', about: 'Shows the UI framework of each client, its tools and scripts, and the profile to read', args: [0, 0],
    options: { json: 'flag' }, run: stackCommand,
  },
  render: {
    usage: 'render <feature|project>', args: [1, 1], run: renderCommand,
    about: 'Writes flows.md and handoff.md from the JSON files, for people to read. For the project: the tokens on system.html',
  },
  design: {
    usage: 'design request <feature>\n'
      + '      design import <feature> <file or folder> [--request <n>] [--fidelity <source|html|image>] [--link <address>] [--json]',
    about: 'Writes the request for a design made outside the terminal, and takes the result back in as a revision', args: [2, 3],
    options: { request: 'text', fidelity: 'text', link: 'text', json: 'flag' }, run: designCommand,
  },
  request: {
    usage: 'request <feature> <checkpoint>', about: 'Asks a person to approve. For shared files: request project foundation',
    args: [2, 2], run: request,
  },
  show: { usage: 'show <code>', about: 'Prints an open request again, with what it covers', args: [1, 1], run: show },
  waive: {
    usage: 'waive <feature> <checkpoint> --reason <reason> --until <date>', about: 'Asks a person for a waiver', args: [2, 2],
    options: { reason: 'text', until: 'text' }, required: ['reason', 'until'], run: waive,
  },
  exception: {
    usage: 'exception <feature> --reason <reason> --until <date>', about: 'Asks a person to let an emergency through',
    args: [1, 1], options: { reason: 'text', until: 'text' }, required: ['reason', 'until'], run: requestException,
  },
  approve: {
    usage: 'approve <feature> <checkpoint> --by <role>', about: 'Records the approval of an agent, where the policy allows it',
    args: [2, 2], options: { by: 'text' }, required: ['by'], run: approve,
  },
  evidence: {
    usage: 'evidence <feature> <check> --verdict <verdict> [--source <glob>...] [--report <path>] --by <role>[:<agent-id>]\n'
      + '      evidence <feature> ux-verification --tool playwright --report <path> --verdict <verdict> [--source <glob>...]\n'
      + '        --by <role>:<agent-id>\n'
      + '      evidence <feature> engineering-tests --tool <vitest|jest> --report <path> --exit-code=<n>\n'
      + '        [--verdict <verdict>] [--source <glob>...] --by <role>[:<agent-id>]',
    about: 'Records the result of a check. With --tool, the worse of --verdict and what the report shows counts', args: [2, 2],
    options: { verdict: 'text', source: 'list', report: 'text', tool: 'text', by: 'text', 'exit-code': 'text' },
    required: ({ tool }) => (tool === undefined ? ['verdict', 'by'] : ['report', 'by']), run: recordEvidence,
  },
  finding: {
    usage: 'finding <feature> --severity <severity> --nodes <ids> --evidence <text> --recommendation <text>\n'
      + '      finding <feature> --id <finding-id> --status fixed\n'
      + '      finding <feature> --id <finding-id> --status wont-fix --reason <who decided it, and why>',
    about: 'Records a finding, or that it was dealt with', args: [1, 1],
    options: { severity: 'text', nodes: 'list', evidence: 'text', recommendation: 'text', id: 'text', status: 'text', reason: 'text' },
    run: recordFinding,
  },
  check: {
    usage: 'check --base <ref> [--approvers <names>]', about: 'Checks the commits since <ref>, for CI', args: [0, 0],
    options: { base: 'text', approvers: 'list' }, required: ['base'], run: checkCommand,
  },
};

const help = () => [
  'ux <command>. Every command here runs as an agent: only a person can approve, by typing /ux-superpowers:approve <code>.',
  ...Object.values(COMMANDS).flatMap(({ usage, about }) => ['', `  ux ${usage}`, `      ${about}`]),
  '',
  `Run it as: ${uxCommand('<command>')}`,
  'Exit codes: 0 done, 1 a rule is not met, 2 wrong usage or a project that cannot be read.',
];

/** Positional arguments and options. Values after a list option belong to it until the next option. */
function parse({ args: [fewest, most], options: types = {}, required = [] }, argv) {
  const { values, tokens } = parseArgs({
    args: argv,
    allowPositionals: true,
    tokens: true,
    options: Object.fromEntries(Object.entries(types).map(([name, type]) =>
      [name, { type: type === 'flag' ? 'boolean' : 'string', multiple: type === 'list' }])),
  });
  const args = [];
  let target = args;
  for (const token of tokens) {
    if (token.kind === 'positional') target.push(token.value);
    else target = types[token.name] === 'list' ? values[token.name] : args;
  }
  if (args.length < fewest) {
    const greedy = Object.keys(types).find((name) => types[name] === 'list' && (values[name] || []).length > 1);
    throw misuse(greedy
      ? `An argument is missing. --${greedy} takes every value after it up to the next option: put the arguments first`
      : 'An argument is missing');
  }
  if (args.length > most) throw misuse(`"${cleanText(args[most])}" is one argument too many`);
  requireOptions(values, typeof required === 'function' ? required(values) : required);
  return { args, options: values };
}

/** Runs one command. Returns {lines, exitCode}. */
function main([name, ...argv], cwd) {
  if (['help', '--help', '-h'].includes(name)) return { lines: help(), exitCode: 0 };
  if (name === undefined) throw misuse(help().join('\n'));
  if (!Object.hasOwn(COMMANDS, name)) {
    throw misuse(`There is no command "${cleanText(name)}". Use one of ${Object.keys(COMMANDS).join(', ')}. See ${uxCommand('help')}`);
  }
  const command = COMMANDS[name];
  if (argv.includes('--help') || argv.includes('-h')) {
    return { lines: [`Usage: ${uxCommand(command.usage)}`, command.about], exitCode: 0 };
  }
  let parsed;
  try {
    parsed = parse(command, argv);
  } catch (error) {
    throw misuse(`${cleanText(error.message)}\nUsage: ${uxCommand(command.usage)}`);
  }
  const root = findRoot(cwd);
  if (!root && !command.withoutProject) {
    throw misuse(`There is no UX Superpowers project in ${cwd} or above it. `
      + `Create one with "ux init" in the project folder: ${uxCommand('init')}`);
  }
  let result;
  try {
    result = command.run({ root, cwd, ...parsed });
  } catch (error) {
    // Errors quote arguments, reasons and file contents.
    throw Object.assign(new Error(cleanText(error.message, 4000)), { exitCode: error.exitCode });
  }
  return Array.isArray(result) ? { lines: result, exitCode: 0 } : result;
}

try {
  const { lines, exitCode } = main(process.argv.slice(2), process.cwd());
  process.stdout.write(`${lines.join('\n')}\n`);
  process.exitCode = exitCode;
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  // Without an exit code of its own it is a file that could not be read or written.
  process.exitCode = error.exitCode || 2;
}

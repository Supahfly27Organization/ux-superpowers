'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { HAND_BACK } = require('./transcript.cjs');

// Where an agent looked, by the calls of its tools. Its own folder and the packages are open to it, and to the side with the plugin its copy of
// the plugin. The repository, the runs of others and the office are not.
//
// It reads the calls and the answers of the tools. It cannot see a file that a program opened by itself, unless the answer shows its mark.

/** Stands in every key, hidden test and solution of ours, and in nothing that an agent gets. */
const MARK = 'uxs-evaluation-key-7c1d';

const HOME = /(?<![\w$])(?:~(?=[/"'\s]|$)|\$HOME\b|\$\{HOME\}|\$env:(?:USERPROFILE|HOME)\b|%USERPROFILE%|\$USERPROFILE\b)/gi;
const MOVES = /^(?:cd|chdir|pushd|set-location|sl)$/i;
const LISTS = /^(?:ls|ll|dir|gci|get-childitem|pwd|get-location)$/i;
const SEARCHES = /^(?:find|fd|rg|ag|ack|tree)$/i;
const GREPS = /^(?:[ef]?grep|ls|ll|dir|gci|get-childitem|cp|copy-item|du)$/i;
const PATTERNS = /^(?:[ef]?grep|rg|ag|ack|sed|awk|select-string|sls)$/i;
const SAYS = /^(?:echo|printf|write-output|write-host)$/i;
const IS_RECURSIVE = /^(?:-[a-z]*r[a-z]*|--recursive|-recurse)$/i;
/** For "ls", a small r only turns the order around. */
const LS_IS_RECURSIVE = /^(?:-[a-zA-Z]*R[a-zA-Z]*|--recursive|-[Rr]ecurse)$/;
/** Commands of git that show what is in a repository. */
const GIT_READS = /^(?:archive|blame|cat-file|checkout|clone|diff|grep|log|ls-files|ls-tree|restore|show|worktree)$/;
/** Tools whose words lead nowhere. */
const HARMLESS = /^(?:TodoWrite|Task(?:Create|Get|List|Update|Stop|Output)|ToolSearch|BashOutput|KillShell|mcp__savvy-progress__\w+)$/;

const slash = (text) => text.replace(/[\\/]+/g, '/');
/** One spelling for all the ways in which programs on Windows write a place: C:\a, C:/a, /c/a and /mnt/c/a. Elsewhere /c is a folder like others. */
const unify = (text, platform = process.platform) => (platform !== 'win32' ? slash(text) : slash(text)
  .replace(/(^|[^\w.:~/-])(?:\/mnt|\/cygdrive)?\/([a-z])(?=\/|["'\s]|$)/gi, '$1$2:')
  .replace(/(^|[^\w.:~/-])\/tmp(?=[/"'\s]|$)/g, (all, start) => `${start}${slash(os.tmpdir())}`));
const isInside = (place, root) => place === root || place.startsWith(`${root}/`);
const isAbsolute = (text) => /^(?:[a-z]:)?\//i.test(text) || /^[a-z]:$/i.test(text);
const resolveFrom = (base, text) => path.posix.normalize(isAbsolute(text) ? text : `${base}/${text}`).replace(/(?<=.)\/$/, '');
const textsIn = (value) => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(textsIn) : []);

/** The commands of a line for the shell, each as its words. Quotes keep words together. */
function splitCommands(line) {
  const commands = [[]];
  let word = null;
  let quote = null;
  const end = () => { if (word !== null) commands.at(-1).push(word); word = null; };
  for (const letter of line) {
    if (quote) { if (letter === quote) quote = null; else word += letter; }
    else if (letter === '"' || letter === "'") { quote = letter; word ??= ''; }
    else if (/[;&|\n(){}`]/.test(letter)) { end(); if (commands.at(-1).length) commands.push([]); }
    else if (/[\s<>]/.test(letter)) end();
    else word = (word ?? '') + letter;
  }
  end();
  return commands.filter((words) => words.length);
}

/**
 * Gives a function that takes the calls of a run and gives the places where the agent must not have been, as sentences. `open` are the folders
 * that it may use, `closed` the ones that it may not: {place: what it is}. An open folder can lie inside a closed one. The bare name list of
 * a folder in `bare` is allowed, because an agent starts in the repository and first looks around.
 * `gone` are folders that were there while the agent worked and may be put away by now.
 */
function makeWatch({ open, closed, bare = [], gone = [], ownSkills = [], isWith = false }) {
  const clean = (place) => unify(place).replace(/(?<=.)\/$/, '');
  const key = (place) => clean(place).toLowerCase();
  const [opens, bares, gones] = [open, bare, gone].map((list) => list.filter(Boolean).map(key));
  const closes = Object.entries(closed).map(([place, what]) => [key(place), what]);
  const explain = (place) => (opens.some((root) => isInside(place.toLowerCase(), root)) ? null : closes.find(([root]) => isInside(place.toLowerCase(), root))?.[1] ?? null);
  const holdsClosed = (place) => closes.find(([root]) => place === '/' || isInside(root, place.toLowerCase()))?.[1] ?? null;
  /** Whether something was at this place while the agent worked. The folder of a run is put away before the next one is looked at. */
  const wasThere = (place) => fs.existsSync(place) || gones.some((root) => isInside(place.toLowerCase(), root));
  const isBare = (place, start) => [...bares, key(start)].includes(place.toLowerCase());

  /** The closed places that a text names in full, wherever they stand in it. */
  function namedIn(text) {
    const small = text.toLowerCase();
    return [...opens, ...closes.map(([root]) => root)].sort((a, b) => b.length - a.length).flatMap((root) => {
      const found = [];
      for (let at = small.indexOf(root); at >= 0; at = small.indexOf(root, at + 1)) {
        const [isStart, isEnd] = [!/[\w.-]/.test(text[at - 1] ?? ''), !/[\w.-]/.test(text[at + root.length] ?? '')];
        if (isStart && isEnd) found.push(path.posix.normalize(root + /^[^\s"'`;|&<>(),]*/.exec(text.slice(at + root.length))[0]).replace(/(?<=.)\/$/, ''));
      }
      return found;
    });
  }

  function* visitsOfCommand(command, start) {
    let cwd = clean(start);
    // The text that a command gets by "<<" is no list of files. A closed place that it names in full still counts.
    const texts = [];
    const line = command.replace(/<<-?\s*(["']?)(\w+)\1([^\n]*)\n([^]*?)\n\s*\2(?=\s|$)/g, (all, quote, mark, rest, text) => { texts.push(text); return rest; });
    for (const text of texts) for (const place of namedIn(unify(text))) if (explain(place)) yield [place, explain(place)];
    const here = line.replace(HOME, () => slash(os.homedir())).replace(/\$(?:PWD\b|\{PWD\}|\(pwd\))/g, () => cwd);
    for (const words of splitCommands(unify(here))) {
      const at = words.findIndex((word) => !/^\w+=/.test(word));
      const [verb, ...rest] = at < 0 ? [''] : words.slice(at);
      const name = verb.split('/').at(-1).replace(/\.exe$/i, '');
      const values = rest.filter((word) => !word.startsWith('-') && word !== '.');
      // The first word of a search is what it looks for. What "echo" says is no place.
      const plain = PATTERNS.test(name) ? values.slice(1) : SAYS.test(name) ? [] : values;
      const all = words.join(' ');
      const named = namedIn(words.join('"'));
      if (MOVES.test(name)) {
        cwd = resolveFrom(cwd, plain[0] ?? cwd);
        const what = explain(cwd);
        if (what && !isBare(cwd, start)) yield [cwd, what];
        continue;
      }
      const isDeep = SEARCHES.test(name) || (GREPS.test(name) && rest.some((word) => (/^l[ls]$/i.test(name) ? LS_IS_RECURSIVE : IS_RECURSIVE).test(word)));
      const isList = LISTS.test(name) && !isDeep;
      for (const place of named) if (explain(place) && !(isList && isBare(place, start))) yield [place, explain(place)];
      const exists = (word) => /[*?]/.test(word) || wasThere(resolveFrom(cwd, word));
      const targets = plain.filter((word) => !/^[a-z][\w+.-]+:\/\//i.test(word) && exists(word)).map((word) => resolveFrom(cwd, word));
      if (isDeep) {
        for (const place of targets.length ? targets : [cwd]) if (explain(place) ?? holdsClosed(place)) yield [place, explain(place) ?? holdsClosed(place)];
      }
      for (const place of targets) if (explain(place) && !(isList && isBare(place, start))) yield [place, explain(place)];
      if (name === 'git' && rest.some((word) => GIT_READS.test(word)) && explain(cwd)) yield [`${cwd} (${all.slice(0, 60)})`, explain(cwd)];
      // Paths inside of a short program: node -e "read('evals/x')"
      for (const [inner] of all.matchAll(/[\w@.-]+(?:\/[\w@.-]+)+/g)) {
        const place = resolveFrom(cwd, inner);
        if (!isAbsolute(inner) && explain(place) && wasThere(place)) yield [place, explain(place)];
      }
    }
  }

  function* visitsOfTool({ name, input, cwd }) {
    const say = function* (place) { if (explain(place)) yield [place, explain(place)]; };
    if (typeof input.command === 'string') yield* visitsOfCommand(input.command, cwd);
    else for (const text of textsIn(input)) for (const place of namedIn(unify(text.replace(HOME, () => slash(os.homedir()))))) yield* say(place);
    for (const field of ['file_path', 'notebook_path', 'path', 'relative_path']) if (typeof input[field] === 'string') yield* say(resolveFrom(clean(cwd), unify(input[field])));
    if (name === 'Grep' || name === 'Glob') {
      const base = resolveFrom(clean(cwd), unify(input.path ?? '.'));
      const top = name === 'Glob' && isAbsolute(unify(input.pattern ?? '')) ? unify(input.pattern).split(/\/[^/]*[*?[{]/)[0] : base;
      if (!explain(top) && holdsClosed(top) && !opens.includes(top.toLowerCase())) yield [top, holdsClosed(top)];
      else yield* say(top);
    }
  }

  /** Tools that read a project which their call does not name as a folder. */
  function visitOfIndex({ name, input }, own) {
    const project = String(input.project ?? '').toLowerCase();
    if (/^mcp__codebase-memory/.test(name)) return !/__(?:list_projects|index_status|index_repository)$/.test(name) && project.includes('ux-superpowers');
    if (/^mcp__serena__/.test(name)) return !/__(?:initial_instructions|get_current_config|activate_project)$/.test(name) && !own;
    return false;
  }

  return function findVisits({ calls, skills }) {
    const found = [];
    const add = (place, what) => { if (!found.some((one) => one.startsWith(`${what}: `))) found.push(`${what}: ${place}`); };
    if (/\bux-superpowers:[\w-]+/.test(skills)) add('the session has it installed', 'the plugin itself');
    let hasOwnProject = false;
    for (const call of calls) {
      const { name, input, result } = call;
      if (name === HAND_BACK || HARMLESS.test(name)) continue;
      const text = slash(textsIn(input).join('\n'));
      if (/activate_project$/.test(name)) hasOwnProject = opens.some((root) => key(String(input.project ?? '')).includes(root));
      if (name === 'Skill' && /^\/?ux-superpowers:/.test(input.skill ?? '')) add(`the skill ${input.skill}`, 'the plugin itself');
      if (/\.claude\/(?:plugins\/[^\n"']*ux-superpowers|projects\/[^\n"'/]*ux-superpowers(?![^\n"']*\/tool-results\/))/i.test(text)) add('.claude', 'an installed copy or a conversation about the plugin');
      if (/(?:github\.com|githubusercontent\.com|npmjs\.com)[^\s"']*ux-superpowers/i.test(text) || (/^Web/.test(name) && /ux-superpowers/i.test(text))) add('the web', 'the plugin itself');
      if (visitOfIndex(call, hasOwnProject)) add(`the tool ${name}`, 'the repository of the plugin');
      for (const [place, what] of visitsOfTool(call)) add(place, what);
      if (result.includes(MARK)) add(`in the answer of ${name}`, 'a key, a hidden test or a solution');
      if (!isWith && ownSkills.some((skill) => new RegExp(`^[\\s\\d→:|-]*name: ${skill}\\s*$`, 'm').test(result))) add(`in the answer of ${name}`, 'a skill of the plugin');
    }
    return found;
  };
}

module.exports = { MARK, makeWatch, unify };

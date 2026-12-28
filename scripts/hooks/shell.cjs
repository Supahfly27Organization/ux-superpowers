'use strict';

// Finds a few commands in what a shell is asked to run. Best effort: there are ways around it, and
// text that only talks about these commands, such as a commit message, must not count.

/** A longer command is not checked. */
const MAX_LENGTH = 100_000;

/** The text without here-documents and PowerShell here-strings, which are content. */
function dropBlocks(text) {
  const kept = [];
  let end = null;
  for (const line of text.split('\n')) {
    if (end?.word !== undefined) {
      if (line.trim() === end.word) end = null;
      continue;
    }
    if (end) {
      if (!line.startsWith(end.quote)) continue;
      kept.push(line.slice(end.quote.length));
      end = null;
      continue;
    }
    const start = /(?<!<)<<-?[ \t]*(['"]?)(\w+)\1/.exec(line);
    const [, quote] = /@(['"])[ \t\r]*$/.exec(line) ?? [];
    if (start) end = { word: start[2] };
    else if (quote) end = { quote: `${quote}@` };
    kept.push(quote && !start ? line.replace(/@['"][ \t\r]*$/, '') : line);
  }
  return kept.join('\n');
}

/** What is left of quoted text: the name of a program, or the commands that a shell runs inside double quotes. */
function reduceQuoted(text, mark) {
  const [, program] = /(?:^|[\\/])((?:claude|gh|npm|node)(?:\.exe|\.cmd)?|hook\.cjs|user-prompt-expansion)$/i.exec(text.slice(-300)) ?? [];
  if (program) return program;
  return mark === "'" ? "''" : `''${(text.match(/(?<!\\)\$\([^)]*/g) ?? []).map((part) => `${part} `).join('')}`;
}

// A shell that is told to run the quoted text that comes next. Elsewhere `-c` means other things.
const RUNS_TEXT = new RegExp('(?:^|[\\s;&|()\'"\\\\/])(?:bash|sh|zsh|pwsh|powershell|cmd)(?:\\.exe)?["\']?[ \\t]+'
  + '(?:-[^\\s;&|]+(?:[ \\t]+[^\\s;&|-][^\\s;&|]*)?[ \\t]+){0,5}(?:-[a-z]*c|-Command|/[ck])[ \\t]+$|(?:^|[\\s;&|(])eval[ \\t]+$', 'i');
/** How much of the text before a quotation is looked at. */
const LOOK_BACK = 200;

/** Where the double quote at `start` is closed, or -1. */
function findClosing(text, start) {
  for (let i = start + 1; i < text.length; i += 1) {
    if (text[i] === '\\') i += 1;
    else if (text[i] === '"') return i;
  }
  return -1;
}

/** Replaces what is quoted, in one pass. Text that a shell is told to run becomes commands of its own. */
function dropQuoted(text, depth = 0) {
  const parts = [];
  const isOpen = {}; // A kind of quote that is not closed is not closed further on either: it is ordinary text.
  let from = 0;
  for (const { index, 0: mark } of text.matchAll(/['"]/g)) {
    if (index < from || isOpen[mark]) continue;
    const end = mark === "'" ? text.indexOf(mark, index + 1) : findClosing(text, index);
    if (end < 0) {
      isOpen[mark] = true;
      continue;
    }
    const inside = text.slice(index + 1, end);
    const isCommand = depth < 3 && RUNS_TEXT.test(text.slice(Math.max(0, index - LOOK_BACK), index));
    const command = mark === '"' ? inside.replaceAll('\\"', '"') : inside;
    parts.push(text.slice(from, index), isCommand ? `\n${dropQuoted(command, depth + 1)}\n` : reduceQuoted(inside, mark));
    from = end + 1;
  }
  return parts.join('') + text.slice(from);
}

/** The command with everything replaced that is content, so that what is left can be searched for commands. */
const bareCommand = (command) => dropQuoted(dropBlocks(command.replace(/[\\`]\r?\n/g, ' ')));

// Where a program name can stand: at the start of a command, after assignments and words that run another command.
const START = '(?:^|[;&|(){}`\\n]|\\b(?:then|do|else)\\s)[ \\t]*'
  + '(?:(?:\\w+=[^\\s;&|]*|(?:sudo|env|command|time|timeout|exec|nohup|xargs|npx|start|Start-Process)'
  + '(?:[ \\t]+(?:-[^\\s;&|]+|\\d+[smhd]?(?=[ \\t])))*)[ \\t]+)*(?:[^\\s;&|(){}`]*[\\\\/])?';
const OPTIONS = '(?:-[^\\s;&|]+(?:[ \\t]+[^\\s;&|-][^\\s;&|]*)?[ \\t]+)*?';
const RELEASE = new RegExp(`${START}(?:(gh)(?:\\.exe)?[ \\t]+${OPTIONS}(?:(pr)[ \\t]+(create|new|merge)|(release)[ \\t]+(create|new))`
  + `|(npm)(?:\\.cmd)?[ \\t]+${OPTIONS}(publish))(?![\\w-])([^;&|\\n)]*)`, 'g');
/** With one of these nothing is released. */
const ONLY_SHOWS = /\s(?:--dry-run(?:=true)?|--help|-h)(?=\s|$)/;
const CLAUDE = new RegExp(`${START}claude(?:-code)?(?:\\.exe|\\.cmd)?(?![\\w.-])`, 'i');

/** The release command in a shell command, such as "gh pr create", or null. */
function findRelease(command) {
  if (typeof command !== 'string' || command.length > MAX_LENGTH || !/\b(?:gh|npm)\b/.test(command)) return null;
  for (const [whole, ...words] of bareCommand(command).matchAll(RELEASE)) {
    if (!ONLY_SHOWS.test(whole)) return words.slice(0, -1).filter(Boolean).join(' ');
  }
  return null;
}

/** True for a command that starts Claude Code and contains a typed approval or rejection. */
function startsApproval(command) {
  if (typeof command !== 'string' || command.length > MAX_LENGTH) return false;
  return /\/ux-superpowers:(?:approve|reject)\b/i.test(command) && CLAUDE.test(bareCommand(command));
}

const APPROVAL_HOOK = /hook\.cjs[ \t]+user-prompt-expansion(?![\w.-])/gi;
/** What stands before the call in the same command: a program that runs the file, or only its folder. */
const RUNS_HOOK = new RegExp(`${START}(?:(?:node|bun|deno)(?:\\.exe)?[ \\t][^;&|\\n]*)?$`, 'i');

/** True for a command that runs the hook for typed approvals itself. */
function runsApprovalHook(command) {
  if (typeof command !== 'string' || command.length > MAX_LENGTH || !/hook\.cjs[^]*user-prompt-expansion/i.test(command)) return false;
  const text = bareCommand(command);
  return [...text.matchAll(APPROVAL_HOOK)].some(({ index }) => {
    const [before] = /[^;&|(){}`\n]*$/.exec(text.slice(Math.max(0, index - LOOK_BACK), index));
    return RUNS_HOOK.test(before);
  });
}

module.exports = { findRelease, runsApprovalHook, startsApproval };

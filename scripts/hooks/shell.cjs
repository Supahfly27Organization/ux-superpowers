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
function reduceQuoted(whole, single, double) {
  const text = single ?? double;
  const [, program] = /(?:^|[\\/])((?:claude|gh|npm)(?:\.exe|\.cmd)?)$/i.exec(text.slice(-300)) ?? [];
  if (program) return program;
  return double === undefined ? "''" : `''${(double.match(/(?<!\\)\$\([^)]*/g) ?? []).map((part) => `${part} `).join('')}`;
}

/** The command with everything replaced that is content, so that what is left can be searched for commands. */
function bareCommand(command) {
  return dropBlocks(command.replace(/[\\`]\r?\n/g, ' '))
    // What another shell is told to run is a command again.
    .replace(/(\s-(?:l?c|Command)|\beval)[ \t]+(?:'([^']*)'|"((?:\\[\s\S]|[^"\\])*)")/gi,
      (whole, option, single, double) => `${option}\n${single ?? double.replaceAll('\\"', '"')}\n`)
    .replace(/'([^']*)'|"((?:\\[\s\S]|[^"\\])*)"/g, reduceQuoted);
}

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

module.exports = { findRelease, startsApproval };

'use strict';

// Two things that only a reader of the files can notice: an API node that points to nothing in the contract of the server, and a
// secret in the code of a component, which everybody who opens the app can read.

const path = require('node:path');

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';

// ---- The contract of an API node

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace', 'query'];
/** Of a path that differs in its parameters, its capitals, its end or its start, the contract still has this much. */
const plainPath = (name) => name.toLowerCase().replace(/\{[^}]*\}/g, '{}').replace(/(.)\/$/, '$1');

/** The value at a place in the same file, such as "#/paths/~1orders", or undefined. */
function resolve(contract, ref) {
  let steps;
  try {
    steps = decodeURIComponent(ref.slice(1)).split('/').slice(1).map((step) => step.replaceAll('~1', '/').replaceAll('~0', '~'));
  } catch {
    return undefined; // A "%" that begins no character.
  }
  return steps.reduce((value, step) => (isObject(value) && Object.hasOwn(value, step) ? value[step] : undefined), contract);
}

/** The operations of a path. `isElsewhere` says that more of them are in a file that the rule does not follow. */
function operationsOf(contract, item) {
  const methods = [];
  const seen = new Set();
  let own = item;
  // A path can refer to another one, and that to a third.
  while (isObject(own) && !seen.has(own)) {
    seen.add(own);
    const more = isObject(own.additionalOperations) ? own.additionalOperations : {}; // From OpenAPI 3.2 on.
    for (const [method, operation] of [...METHODS.map((name) => [name, own[name]]), ...Object.entries(more)]) {
      if (isObject(operation)) methods.push({ method: method.toLowerCase(), id: operation.operationId });
    }
    if (!isText(own.$ref)) break;
    if (!own.$ref.startsWith('#')) return { methods, isElsewhere: true };
    own = resolve(contract, own.$ref);
  }
  return { methods, isElsewhere: false };
}

/** What the contract has instead of the operation, as the end of a sentence. */
function suggest(paths, operation, wanted) {
  const all = [...paths].flatMap(([name, { methods }]) => methods.map(({ method, id }) => ({ text: `${method.toUpperCase()} ${name}`, name, id })));
  const byId = all.find(({ id }) => id === operation);
  if (byId) return `write its method and path instead of its operationId: "${byId.text}"`;
  if (!wanted) return `write its method and path${all.length ? `, such as "${all[0].text}"` : ''}`;
  const here = paths.get(wanted.name)?.methods ?? [];
  if (here.length) return `this path has ${here.map(({ method }) => method.toUpperCase()).join(', ')}`;
  const [plain, method] = [plainPath(wanted.name), wanted.method.toUpperCase()];
  const near = all.filter(({ text }) => text.startsWith(`${method} `));
  const similar = near.find(({ name }) => plainPath(name) === plain)
    ?? near.find(({ name }) => name !== '/' && plain.endsWith(plainPath(name)))
    ?? near.find(({ name }) => plain !== '/' && plainPath(name).endsWith(plain));
  return similar ? `did you mean "${similar.text}"?` : 'correct the operation, or have it added to the contract';
}

/** The contract in the text of a file, as {contract}, or {message, severity} when it cannot be used. */
function readContract(file, text) {
  let contract;
  try {
    contract = JSON.parse(text);
  } catch {
    // The reason of the parser would quote the file.
    if (/\.ya?ml$/i.test(file) || /^(?:openapi|swagger)\s*:/m.test(text)) {
      return { message: `${file} is YAML, which this rule cannot read, so the operation was not checked: look it up, or point to a JSON file`, severity: 'note' };
    }
    return { message: 'is not valid JSON, so no API node that points to it was checked', severity: 'error' };
  }
  const version = isObject(contract) ? contract.openapi ?? contract.swagger : undefined;
  if (!isText(version)) return { message: 'is no OpenAPI file: it has no "openapi" with a version', severity: 'error' };
  if (/^3\./.test(version)) return { contract };
  return { message: `${file} has the version ${version}. This rule knows OpenAPI 3.0 and 3.1, so the operation was not checked`, severity: 'note' };
}

/** What is wrong with the contract of one API node, or null. */
function contractProblem({ id, file: place, data: { contract: pointer } }, readText) {
  const problem = (message, severity = 'error', file = place) => ({ id, file, message, severity });
  if (!isText(pointer?.file) || !isText(pointer.operation)) {
    return problem('"contract" needs "file" and "operation", such as { "file": "openapi.json", "operation": "GET /orders/{id}" }');
  }
  const { file } = pointer;
  const text = readText(file);
  if (text === null) {
    return problem(`the contract ${file} cannot be read: give the path of a text file from the project folder. It lies inside the project and has 5 MiB at most`);
  }
  const { contract, message, severity } = readContract(file, text);
  if (!contract) return problem(message, severity, severity === 'error' ? file : place);

  const operation = pointer.operation.trim();
  const [, method, name] = /^([a-z][\w-]*) +(\/.*)$/i.exec(operation) ?? [];
  const wanted = method && { method: method.toLowerCase(), name };
  const paths = new Map(Object.entries(isObject(contract.paths) ? contract.paths : {})
    .map(([key, item]) => [key, operationsOf(contract, item)]));
  const found = wanted && paths.get(name);
  if (found?.methods.some((one) => one.method === wanted.method)) return null;
  if (found?.isElsewhere) return problem(`${file} describes ${name} in another file, so the operation was not checked`, 'note');
  return problem(`${file} has no operation "${operation}": ${suggest(paths, operation, wanted)}`);
}

// ---- Secrets in component files

/** Tests, stories and stand-ins use made-up secrets, and they are not part of the app. */
const NOT_THE_APP = /(?:^|\/)(?:__tests__|__mocks__|__fixtures__|tests?|e2e|mocks?|fixtures?)\/|\.(?:test|tests|spec|stories|story|mock|mocks|fixture)\.[^/]+$/i;

/** Nothing of a longer word or number stands before it. */
const START = '(?<![\\w+/-])';
const token = (source) => new RegExp(START + source, 'g');

/** The content of a JWT, or null. */
function readJwt(text) {
  try {
    const content = JSON.parse(Buffer.from(text.split('.')[1], 'base64url').toString('utf8'));
    return isObject(content) ? content : null;
  } catch {
    return null;
  }
}

/** Whether a text only shows how a key looks, such as "xxxx", "1234567890" or "YourKeyHere". */
const isSample = (text) => new Set(text.slice(-16).toLowerCase()).size <= 4 || /your|example|placeholder|123456|abcdef/i.test(text);

/** Whether a value has a long part that nobody would write by hand, with letters and digits in turns. */
function isRandom(value) {
  if (!/^[\w+/=.~-]{16,400}$/.test(value)) return false;
  return value.split(/[-_.~=/+]/).some((part) => part.length >= 16 && (part.match(/\d+/g) ?? []).length >= 2 && /[a-z]/i.test(part));
}
/** Whether a password looks generated: characters of three sorts and a digit between letters, but not "Passw0rd". */
const isRandomPassword = (value) => isRandom(value) || (value.length >= 8 && /\p{L}\d+\p{L}/u.test(value) && !/p[a4]ssw[o0]r/i.test(value)
  && [/[a-z]/, /[A-Z]/, /\d/, /[^\w]/].filter((sort) => sort.test(value)).length >= 3);

/** An address with a name, a password and a host. */
const ADDRESS = /(?<![\w+.-])[a-z][a-z0-9+.-]{1,20}:\/\/([^\s/:@?#'"`]{0,100}):(?<key>[^\s/:@?#'"`]{3,200})@([\w.-]{1,200})/gi;
const EXAMPLE_HOST = /^(?:[\w.-]+\.)?example(?:\.(?:com|org|net))?$|\.(?:test|invalid)$/i;
/** A part that is filled in later, a word that stands for the password, or a version. */
const PLACEHOLDER = /[${}<>*]|%[sd]$|^(?:pass(?:word|wd)?|pwd|pw|secret|token|x+|\.+|[\d.]+)$|your|change[-_]?(?:me|it)|example/i;
const hasPassword = ([, user, password, host]) => !PLACEHOLDER.test(password) && password !== user && !EXAMPLE_HOST.test(host);
/** The password of a server on the own computer is often the one that everybody has. */
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|host\.docker\.internal)$/i;
const isCertainPassword = ([, , password, host]) => !LOCAL_HOST.test(host) && isRandomPassword(password);

/** Between two lines of a key, also when they are put together from texts. */
const LINE_END = '(?:\\s|\\\\[nr]|[\'"`+,]){1,40}';

/**
 * What is a secret by its form alone. `isMeant` sorts out what only has the form.
 * The secret itself is the group `key` of `form`, and without that group all of it.
 */
const CERTAIN = [
  // Only with its content: a form that asks for a key may name the first line.
  { what: 'a private key', form: new RegExp(`-----BEGIN (?:[A-Z]{2,12} ){0,2}PRIVATE KEY(?: BLOCK)?-----(?=${LINE_END}(?:[A-Z][\\w-]{2,12}: [^\\n\\\\]{1,80}${LINE_END}){0,4}(?<key>[A-Za-z0-9+/=]{40}))`, 'g') },
  { what: 'an AWS access key', form: token('A(?:KIA|SIA)[A-Z0-9]{16}(?!\\w)') },
  { what: 'a GitHub token', form: token('(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_\\w{60})') },
  { what: 'a GitLab token', form: token('glpat-[\\w-]{20}') },
  { what: 'a Slack token', form: token('xox[abeoprs]-\\d{6,20}-[\\w-]{10}') },
  { what: 'the address of a Slack webhook', form: /https:\/\/hooks\.slack\.com\/services\/T\w{6,20}\/B\w{6,20}\/\w{16}/g },
  { what: 'a secret key of Stripe', form: token('(?:[rs]k_(?:live|test)|whsec)_[A-Za-z0-9]{16}') },
  { what: 'an Anthropic key', form: token('sk-ant-[a-z]{2,8}\\d\\d-[\\w-]{40}') },
  { what: 'an OpenAI key', form: token('sk-[\\w-]{20,200}?T3BlbkFJ[\\w-]{16}') },
  { what: 'a Google client secret', form: token('GOCSPX-[\\w-]{20}') },
  { what: 'a SendGrid key', form: token('SG\\.[\\w-]{22}\\.[\\w-]{43}') },
  { what: 'an npm token', form: token('npm_[A-Za-z0-9]{36}') },
  { what: 'a secret key of Supabase', form: token('sb_secret_[\\w-]{20}') },
  { what: 'the key of an Azure storage account', form: /\bAccountKey=[A-Za-z0-9+/]{86}==/g },
  {
    what: 'a key that may do everything (role "service_role")', form: token('eyJ[\\w-]{8,2000}\\.eyJ[\\w-]{8,4000}\\.[\\w-]{16}'),
    isMeant: ([text]) => readJwt(text)?.role === 'service_role',
  },
  { what: 'a password in an address', form: ADDRESS, isMeant: (match) => hasPassword(match) && isCertainPassword(match) },
];

/** Names of values that are secret, unless the name also says that they are public. */
const KEY_NAME = /(?:api|secret|private|access|auth|client|encryption|signing)[_-]?(?:key|token|secret)$|(?:secret|token)$/i;
const PASSWORD_NAME = /(?:password|passwd|passphrase|pwd|(?:^|_)(?:pw|pass))$/i;
const PUBLIC_NAME = /public|publishable|anon|site[_-]?key|search/i;
const PUBLIC_VALUE = /^(?:pk[_.]|sb_publishable_)/;

/** Whether a value could be a real password: no word, no key of a translation. */
const isPassword = (value) => /^\S{6,60}$/.test(value) && /\d/.test(value) && /[A-Z]/.test(value) && /[a-z]/.test(value)
  && /[^\w.:/-]/.test(value) && !/[${}<>]/.test(value);

/** A name and what gives it a value or compares it. The text in quotes is only looked at: it can be the next name. */
const NAMED = /(?<![\w-])([\w-]{2,60})['"]?(?:\s{0,3}:\s{0,3}string)?\s{0,3}(?:[:=]|={2,3}|,)\s{0,3}\{?\s{0,3}(?=(['"`])(?<key>[^'"`\s]{6,400})\2)/g;
const isNamedSecret = ([, name, , value]) => !PUBLIC_NAME.test(name) && !PUBLIC_VALUE.test(value)
  && ((KEY_NAME.test(name) && isRandom(value)) || (PASSWORD_NAME.test(name) && isPassword(value)));
/** Firebase and Maps keys of Google are meant for the browser. The same form is secret for other services. */
const GOOGLE_IN_BROWSER = /firebase|authDomain|google\.maps|maps\.google|\bmaps?_?(?:api)?_?key/i;

/** What only looks like a secret. */
const LIKELY = [
  { what: 'a key or a password', form: NAMED, isMeant: isNamedSecret, isGoogle: ([, , , value]) => value.startsWith('AIza') },
  {
    what: 'a key in an address',
    form: /[?&](?:api[_-]?key|access[_-]?token|auth[_-]?token|token|secret)=(?<key>[\w+/=.~-]{16,400})/gi,
    isMeant: ([, value]) => isRandom(value) && !PUBLIC_VALUE.test(value),
    isGoogle: ([, value]) => value.startsWith('AIza'),
  },
  { what: 'a token for a sign-in', form: /\b(?:Bearer|Basic) (?<key>[\w+/=.~-]{16,4000})/g, isMeant: ([, value]) => isRandom(value.slice(0, 400)) && !PUBLIC_VALUE.test(value) },
  { what: 'a token for a sign-in', form: token('eyJ[\\w-]{8,2000}\\.eyJ[\\w-]{8,4000}\\.[\\w-]{16}'), isMeant: ([text]) => readJwt(text)?.role !== 'anon' },
  { what: 'a password in an address', form: ADDRESS, isMeant: hasPassword },
  { what: 'a key of Google', form: token('AIza[\\w-]{35}'), isGoogle: () => true },
];

/** The secrets in a text, one for each line, as {line, message, severity}. The messages never repeat the secret. */
function secretsIn(text) {
  const byLine = new Map();
  const starts = [0];
  for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', at + 1)) starts.push(at + 1);
  const lineAt = (index) => {
    let [low, high] = [0, starts.length];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (starts[middle] <= index) low = middle;
      else high = middle;
    }
    return low + 1;
  };
  const mayUseGoogle = GOOGLE_IN_BROWSER.test(text);
  const collect = (list, severity, describe) => {
    for (const { what, form, isMeant = () => true, isGoogle = () => false } of list) {
      for (const match of text.matchAll(form)) {
        if (isSample(match.groups?.key ?? match[0]) || !isMeant(match) || (mayUseGoogle && isGoogle(match))) continue;
        const line = lineAt(match.index);
        if (!byLine.has(line)) byLine.set(line, { line, message: describe(what), severity });
      }
    }
  };
  collect(CERTAIN, 'error', (what) => `has ${what}. Everybody who opens the app can read it, so it is no secret any more: have it `
    + 'replaced where it was issued, take it out, and let the server make the request that needs it');
  collect(LIKELY, 'note', (what) => `has a text that looks like ${what}. If it is secret, the browser is the wrong place for it. `
    + 'If it is meant to be public, let its name say so');
  return [...byLine.values()].sort((a, b) => a.line - b.line);
}

const ownNodes = ({ slug, nodes }) => {
  const scope = slug === 'project' ? 'project' : 'feature';
  return [...nodes.values()].filter((node) => node.scope === scope);
};

function contractProblems(context) {
  return ownNodes(context).filter(({ kind, data }) => kind === 'API' && data.contract !== undefined)
    .map((node) => contractProblem(node, context.readText)).filter(Boolean);
}

/** The secrets in the files of components. This also runs after each edit, so it reads nothing else. */
function secretProblems(context) {
  /** Each component file with the first component that lists it. */
  const files = new Map();
  for (const { id, kind, data } of ownNodes(context)) {
    for (const file of (kind === 'PCMP' && data.files) || []) {
      const name = path.posix.normalize(file.replaceAll('\\', '/'));
      if (!files.has(name) && !NOT_THE_APP.test(name)) files.set(name, id);
    }
  }
  return [...files].flatMap(([file, id]) => secretsIn(context.readText(file) ?? '').map((secret) => ({ id, file, ...secret })));
}

const check = (context) => [...contractProblems(context), ...secretProblems(context)];

module.exports = { rule: 'api', check, afterEdit: secretProblems };

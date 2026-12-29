'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { normalizeText, canonicalJson, sha256, hashBuffer, hashFile, hashLoosely } = require('../scripts/lib/hash.cjs');
const { makeProject } = require('./helpers.cjs');

test('line endings and trailing spaces do not change a hash', () => {
  assert.equal(sha256(normalizeText('a  \r\nb\r\n')), sha256(normalizeText('a\nb\n')));
});

test('composed and decomposed accents hash the same', () => {
  assert.equal(normalizeText('e\u0301'), normalizeText('\u00e9'));
});

test('changes to indentation, blank lines and the final newline are kept', () => {
  assert.notEqual(normalizeText('  a\n'), normalizeText('a\n'));
  assert.notEqual(normalizeText('a\n\nb\n'), normalizeText('a\nb\n'));
  assert.notEqual(normalizeText('a\n'), normalizeText('a'));
});

test('sha256 is the hex digest of a string or a buffer', () => {
  const abc = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  assert.equal(sha256('abc'), abc);
  assert.equal(sha256(Buffer.from('abc')), abc);
});

test('key order does not change canonical JSON', () => {
  assert.equal(canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }] }), '{"a":[2,{"c":2,"d":1}],"b":1}');
});

test('canonical JSON keeps a __proto__ key', () => {
  assert.equal(canonicalJson(JSON.parse('{"__proto__":1,"a":2}')), '{"__proto__":1,"a":2}');
});

test('binary files are hashed raw', () => {
  assert.notEqual(hashBuffer(Buffer.from([0, 13, 10])), hashBuffer(Buffer.from([0, 10])));
});

test('a NUL byte after the first 8,000 bytes does not make a file binary', () => {
  const late = 'a'.repeat(8000) + '\0';
  assert.equal(hashBuffer(Buffer.from(late + '\r\n')), hashBuffer(Buffer.from(late + '\n')));
});

test('a byte order mark does not change a hash', () => {
  assert.equal(normalizeText('\uFEFFa\n'), 'a\n');
  assert.equal(hashBuffer(Buffer.from('\uFEFFa\n')), hashBuffer(Buffer.from('a\n')));
});

test('line endings and trailing spaces do not change the hash of a non-UTF-8 text file', () => {
  const windows = Buffer.from('caf\u00e9 \t\r\nb\r\n', 'latin1');
  const unix = Buffer.from('caf\u00e9\nb\n', 'latin1');
  assert.equal(hashBuffer(windows), hashBuffer(unix));
});

test('a non-UTF-8 file keeps bytes that are not ASCII whitespace', () => {
  // 0xA0 can be half of a character in another encoding.
  assert.notEqual(hashBuffer(Buffer.from([0xe9, 0xa0, 0x0a])), hashBuffer(Buffer.from([0xe9, 0x0a])));
});

test('the same letters in another encoding hash differently', () => {
  assert.notEqual(hashBuffer(Buffer.from('caf\u00e9', 'latin1')), hashBuffer(Buffer.from('caf\u00e9', 'utf8')));
});

test('different bytes that are not valid UTF-8 hash differently', () => {
  // Decoding would turn both bytes into the same replacement character.
  assert.notEqual(hashBuffer(Buffer.from([0x61, 0xe9])), hashBuffer(Buffer.from([0x61, 0xe8])));
});

test('a formatter that changes the quotes of a text does not change its loose hash', () => {
  const loose = (text) => hashLoosely(Buffer.from(text));
  // A backslash goes or comes with the kind of quotes around it.
  assert.equal(loose("say('it\\'s \"new\"');\n"), loose('say("it\'s \\"new\\"")\n'));
  assert.equal(loose('a = `\\``'), loose("a = '`'"));
  assert.notEqual(loose("'a\\n'"), loose("'an'"));
  assert.notEqual(loose("'a\\\\'"), loose("'a'"));
});

test('a text file hashes the same with Windows and Unix line endings', (t) => {
  const p = makeProject({ 'win.md': '# Title\r\ntext \r\n', 'unix.md': '# Title\ntext\n' });
  t.after(p.cleanup);
  assert.equal(hashFile(path.join(p.root, 'win.md')), hashFile(path.join(p.root, 'unix.md')));
  assert.equal(hashFile(path.join(p.root, 'unix.md')), sha256('# Title\ntext\n'));
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateEntry, normalizeEntry, buildEntry, processEntry, MAX_TITLE, MAX_CONTENT, HashChain } = require('../src/entries');
const { ValidationError } = require('../src/models/errors');

// Fictional demo data only
const good = { title: 'First day of school', content: 'I wore a blue bag.', classification: 'childhood' };
const NOW = new Date('2026-11-29T08:00:00.000Z');

// ---------- validateEntry ----------
test('validateEntry accepts a normal entry', () => assert.equal(validateEntry(good), true));
test('validateEntry accepts an entry without classification', () => {
  assert.equal(validateEntry({ title: 'a', content: 'b' }), true);
});
test('validateEntry accepts the exact maximum lengths', () => {
  assert.equal(validateEntry({ title: 'a'.repeat(MAX_TITLE), content: 'b'.repeat(MAX_CONTENT) }), true);
});
test('validateEntry rejects non-objects', () => {
  for (const bad of [null, undefined, 'text', 42, [], true]) assert.throws(() => validateEntry(bad), ValidationError);
});
test('validateEntry rejects a missing, blank or non-string title', () => {
  for (const title of [undefined, '', '   ', 5, null]) {
    assert.throws(() => validateEntry({ ...good, title }), ValidationError);
  }
});
test('validateEntry rejects a title that is too long', () => {
  assert.throws(() => validateEntry({ ...good, title: 'a'.repeat(MAX_TITLE + 1) }), ValidationError);
});
test('validateEntry rejects missing, blank or non-string content', () => {
  for (const content of [undefined, '', '  \n ', 5, null]) {
    assert.throws(() => validateEntry({ ...good, content }), ValidationError);
  }
});
test('validateEntry rejects content that is too long', () => {
  assert.throws(() => validateEntry({ ...good, content: 'b'.repeat(MAX_CONTENT + 1) }), ValidationError);
});
test('validateEntry rejects a bad classification', () => {
  for (const classification of [123, 'Bad Class!', 'a'.repeat(31), 'tab\tbed']) {
    assert.throws(() => validateEntry({ ...good, classification }), ValidationError);
  }
});

// ---------- normalizeEntry ----------
test('normalizeEntry trims and collapses spaces in the title', () => {
  assert.equal(normalizeEntry({ ...good, title: '  Hello    big \n world  ' }).title, 'Hello big world');
});
test('normalizeEntry turns CRLF into LF and trims content', () => {
  assert.equal(normalizeEntry({ ...good, content: '  line1\r\nline2\rline3  ' }).content, 'line1\nline2\nline3');
});
test('normalizeEntry removes control characters but keeps tabs and new lines', () => {
  const out = normalizeEntry({ ...good, title: 'a\u0000b', content: 'x\u0007y\tz\nw' });
  assert.equal(out.title, 'ab');
  assert.equal(out.content, 'xy\tz\nw');
});
test('normalizeEntry lowercases classification and defaults to general', () => {
  assert.equal(normalizeEntry({ ...good, classification: '  FAMILY ' }).classification, 'family');
  assert.equal(normalizeEntry({ title: 'a', content: 'b' }).classification, 'general');
  assert.equal(normalizeEntry({ ...good, classification: '   ' }).classification, 'general');
});
test('normalizeEntry does not change the original object', () => {
  const raw = { title: '  A  ', content: ' B ', classification: ' C ' };
  const copy = { ...raw };
  normalizeEntry(raw);
  assert.deepEqual(raw, copy);
});

// ---------- buildEntry ----------
test('buildEntry makes a frozen record with an ISO timestamp', () => {
  const e = buildEntry({ title: 'T', content: 'C', classification: 'general' }, { id: 'e1', now: NOW });
  assert.deepEqual(e, { id: 'e1', title: 'T', content: 'C', classification: 'general', createdAt: '2026-11-29T08:00:00.000Z' });
  assert.equal(Object.isFrozen(e), true);
  assert.throws(() => { 'use strict'; e.title = 'changed'; }, TypeError);
});
test('buildEntry rejects a missing id or an invalid date', () => {
  const n = { title: 'T', content: 'C', classification: 'general' };
  assert.throws(() => buildEntry(n, { now: NOW }), ValidationError);
  assert.throws(() => buildEntry(n, { id: '', now: NOW }), ValidationError);
  assert.throws(() => buildEntry(n, { id: 'e1' }), ValidationError);
  assert.throws(() => buildEntry(n, { id: 'e1', now: new Date('nope') }), ValidationError);
  assert.throws(() => buildEntry(n, { id: 'e1', now: '2026-11-29' }), ValidationError);
});

// ---------- processEntry ----------
test('processEntry validates, cleans and appends to the chain', () => {
  const chain = new HashChain();
  const block = processEntry({ title: '  Trip ', content: 'Beach\r\n', classification: 'FAMILY' }, chain, { id: 'e1', now: NOW });
  assert.equal(chain.length, 1);
  assert.equal(block.entry.title, 'Trip');
  assert.equal(block.entry.content, 'Beach');
  assert.equal(block.entry.classification, 'family');
  assert.equal(block.entry.createdAt, NOW.toISOString());
  assert.equal(chain.verify().valid, true);
});
test('processEntry creates an id and a date when none are given', () => {
  const chain = new HashChain();
  const { entry } = processEntry(good, chain);
  assert.match(entry.id, /^[0-9a-f-]{36}$/);
  assert.ok(!Number.isNaN(Date.parse(entry.createdAt)));
});
test('processEntry links two entries in order', () => {
  const chain = new HashChain();
  const a = processEntry(good, chain, { id: 'a', now: NOW });
  const b = processEntry(good, chain, { id: 'b', now: NOW });
  assert.equal(b.prevHash, a.hash);
  assert.equal(chain.head, b.hash);
});
test('processEntry leaves the chain unchanged when the entry is invalid', () => {
  const chain = new HashChain();
  processEntry(good, chain, { id: 'a', now: NOW });
  const before = chain.head;
  assert.throws(() => processEntry({ title: '', content: 'x' }, chain), ValidationError);
  assert.equal(chain.length, 1);
  assert.equal(chain.head, before);
});
test('processEntry rejects a duplicate id', () => {
  const chain = new HashChain();
  processEntry(good, chain, { id: 'a', now: NOW });
  assert.throws(() => processEntry(good, chain, { id: 'a', now: NOW }), ValidationError);
  assert.equal(chain.length, 1);
});

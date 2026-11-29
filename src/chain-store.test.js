// Run with:  node src/chain-store.test.js
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const { EntryStore, TamperDetected, verifyChain, sha256, GENESIS_HASH } = require('./chain-store');

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ok -', name); };

function build() {
  const s = new EntryStore();
  s.append({ date: '2026-11-01', text: 'First entry', tags: ['a'] });
  s.append({ date: '2026-11-02', text: 'Second entry', tags: [] });
  s.append({ date: '2026-11-03', text: 'Third entry', tags: ['b'] });
  s.append({ date: '2026-11-04', text: 'Fourth entry', tags: [] });
  return s;
}
const clone = recs => JSON.parse(JSON.stringify(recs));
const tamperMsg = (fn) => { try { fn(); } catch (e) { return e; } assert.fail('TamperDetected was not raised'); };

test('sha256 matches Node crypto (incl. unicode and long input)', () => {
  for (const s of ['', 'abc', 'Alaala', 'ang pag-ibig ay 💛 niño', 'x'.repeat(1000)])
    assert.strictEqual(sha256(s), crypto.createHash('sha256').update(s, 'utf8').digest('hex'));
});

test('entries can only be appended: no edit or delete exists', () => {
  const s = build();
  for (const name of ['edit', 'update', 'delete', 'remove', 'set', 'pop', 'splice', 'clear'])
    assert.strictEqual(typeof s[name], 'undefined', `${name} must not exist`);
  assert.strictEqual(s.size, 4);
});

test('records are frozen and the store hands out copies only', () => {
  const s = build();
  const recs = s.records();
  assert.throws(() => { recs[0].data.text = 'hacked'; }, TypeError);
  assert.throws(() => { recs[0].hash = 'x'; }, TypeError);
  recs.pop(); recs.length = 0;                       // changing the copy...
  assert.strictEqual(s.size, 4);                     // ...does not touch the store
  assert.strictEqual(s.verify(), true);
});

test('the input object is copied, so later changes to it do not matter', () => {
  const s = new EntryStore();
  const e = { text: 'original' };
  s.append(e);
  e.text = 'changed after append';
  assert.strictEqual(s.records()[0].data.text, 'original');
  assert.strictEqual(s.verify(), true);
});

test('each entry stores the hash of the previous entry', () => {
  const r = build().records();
  assert.strictEqual(r[0].prevHash, GENESIS_HASH);
  for (let i = 1; i < r.length; i++) assert.strictEqual(r[i].prevHash, r[i - 1].hash);
  assert.strictEqual(new Set(r.map(x => x.hash)).size, 4);
});

test('a valid chain (and an empty one) verifies', () => {
  assert.strictEqual(build().verify(), true);
  assert.strictEqual(new EntryStore().verify(), true);
  assert.strictEqual(verifyChain(build().records()), true);
});

test('detects a CHANGED entry and names the first broken link', () => {
  const recs = clone(build().records());
  recs[2].data.text = 'Third entry (edited)';
  const e = tamperMsg(() => verifyChain(recs));
  assert.ok(e instanceof TamperDetected && e.name === 'TamperDetected');
  assert.strictEqual(e.index, 2);
  assert.match(e.message, /Entry 2/);
});

test('detects a REMOVED entry', () => {
  const recs = clone(build().records());
  recs.splice(1, 1);
  const e = tamperMsg(() => verifyChain(recs));
  assert.ok(e instanceof TamperDetected);
  assert.strictEqual(e.index, 1);
  assert.match(e.message, /Broken link at entry 1/);
});

test('detects a REORDERED entry', () => {
  const recs = clone(build().records());
  [recs[1], recs[2]] = [recs[2], recs[1]];
  const e = tamperMsg(() => verifyChain(recs));
  assert.ok(e instanceof TamperDetected);
  assert.strictEqual(e.index, 1);
  assert.match(e.message, /Broken link at entry 1/);
});

test('detects an altered link (prevHash changed)', () => {
  const recs = clone(build().records());
  recs[3].prevHash = 'f'.repeat(64);
  const e = tamperMsg(() => verifyChain(recs));
  assert.strictEqual(e.index, 3);
});

test('reports the FIRST broken link when several are broken', () => {
  const recs = clone(build().records());
  recs[3].data.text = 'late tamper';
  recs[1].data.text = 'early tamper';
  assert.strictEqual(tamperMsg(() => verifyChain(recs)).index, 1);
});

test('entries cut off the end are caught when the head hash is known', () => {
  const s = build();
  const recs = clone(s.records());
  recs.pop();
  assert.strictEqual(verifyChain(recs), true);                       // chain alone cannot tell
  const e = tamperMsg(() => verifyChain(recs, s.headHash));          // head hash can
  assert.strictEqual(e.index, 3);
  assert.match(e.message, /missing from the end/);
});

test('append rejects non-objects', () => {
  assert.throws(() => new EntryStore().append('text'), TypeError);
  assert.throws(() => new EntryStore().append(null), TypeError);
});

console.log(`\n${passed} tests passed`);

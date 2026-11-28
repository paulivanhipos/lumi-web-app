'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  HashChain, verifyChain, computeHash, canonicalize, GENESIS_HASH, ChainIntegrityError, processEntry,
} = require('../src/entries');
const { ValidationError } = require('../src/models/errors');

const NOW = new Date('2026-11-29T08:00:00.000Z');
// Fictional demo data only
function makeChain(n = 4) {
  const chain = new HashChain();
  for (let i = 0; i < n; i++) {
    processEntry({ title: `Entry ${i}`, content: `Story number ${i}`, classification: 'general' }, chain, { id: `e${i}`, now: NOW });
  }
  return chain;
}
const types = (r) => r.errors.map((e) => e.type);

// ---------- basics ----------
test('canonicalize gives the same text whatever the key order', () => {
  assert.equal(canonicalize({ b: 1, a: { d: 2, c: [3, { z: 1, y: 2 }] } }), canonicalize({ a: { c: [3, { y: 2, z: 1 }], d: 2 }, b: 1 }));
});
test('computeHash is a repeatable 64-character hex hash and changes when any input changes', () => {
  const h = computeHash(0, GENESIS_HASH, { id: 'a' });
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(h, computeHash(0, GENESIS_HASH, { id: 'a' }));
  assert.notEqual(h, computeHash(1, GENESIS_HASH, { id: 'a' }));
  assert.notEqual(h, computeHash(0, 'f'.repeat(64), { id: 'a' }));
  assert.notEqual(h, computeHash(0, GENESIS_HASH, { id: 'b' }));
});
test('an empty chain is valid and its head is the genesis hash', () => {
  const chain = new HashChain();
  assert.equal(chain.length, 0);
  assert.equal(chain.head, GENESIS_HASH);
  assert.equal(chain.verify().valid, true);
});
test('append links each block to the one before it', () => {
  const blocks = makeChain(3).blocks;
  assert.equal(blocks[0].prevHash, GENESIS_HASH);
  assert.equal(blocks[1].prevHash, blocks[0].hash);
  assert.equal(blocks[2].prevHash, blocks[1].hash);
  assert.deepEqual(blocks.map((b) => b.index), [0, 1, 2]);
});
test('append rejects entries without a string id and duplicate ids', () => {
  const chain = new HashChain();
  for (const bad of [null, 'x', {}, { id: 5 }, { id: '' }]) assert.throws(() => chain.append(bad), ValidationError);
  chain.append({ id: 'a' });
  assert.throws(() => chain.append({ id: 'a' }), ValidationError);
});
test('an untouched chain verifies, even with the saved head', () => {
  const chain = makeChain(5);
  assert.deepEqual(chain.verify(chain.head), { valid: true, errors: [] });
});
test('blocks returns a copy: editing it does not change the chain', () => {
  const chain = makeChain(2);
  const copy = chain.blocks;
  copy[0].entry.title = 'HACKED';
  copy.pop();
  assert.equal(chain.blocks[0].entry.title, 'Entry 0');
  assert.equal(chain.length, 2);
  assert.equal(chain.verify().valid, true);
});
test('append stores its own copy of the entry', () => {
  const chain = new HashChain();
  const entry = { id: 'a', title: 'T' };
  chain.append(entry);
  entry.title = 'changed later';
  assert.equal(chain.blocks[0].entry.title, 'T');
  assert.equal(chain.verify().valid, true);
});

// ---------- tampering ----------
test('TAMPER 1: editing the content of a stored entry is detected', () => {
  const blocks = makeChain().blocks;
  blocks[1].entry.content = 'I never wrote this';
  const r = verifyChain(blocks);
  assert.equal(r.valid, false);
  assert.deepEqual(r.errors, [{ index: 1, type: 'hash-mismatch' }]);
});
test('TAMPER 2: editing an entry AND recomputing its hash still breaks the next link', () => {
  const blocks = makeChain().blocks;
  blocks[1].entry.content = 'forged';
  blocks[1].hash = computeHash(1, blocks[1].prevHash, blocks[1].entry);
  const r = verifyChain(blocks);
  assert.equal(r.valid, false);
  assert.deepEqual(r.errors, [{ index: 2, type: 'broken-link' }]);
});
test('TAMPER 3: deleting a block from the middle is detected', () => {
  const blocks = makeChain().blocks;
  blocks.splice(1, 1);
  const r = verifyChain(blocks);
  assert.equal(r.valid, false);
  assert.ok(types(r).includes('broken-link'));
  assert.ok(types(r).includes('bad-index'));
});
test('TAMPER 4: reordering blocks is detected', () => {
  const blocks = makeChain().blocks;
  [blocks[1], blocks[2]] = [blocks[2], blocks[1]];
  assert.equal(verifyChain(blocks).valid, false);
});
test('TAMPER 5: inserting a forged block is detected', () => {
  const blocks = makeChain().blocks;
  blocks.splice(2, 0, { index: 2, prevHash: blocks[1].hash, entry: { id: 'fake', title: 'x' }, hash: 'a'.repeat(64) });
  assert.equal(verifyChain(blocks).valid, false);
});
test('TAMPER 6: changing a stored hash or prevHash is detected', () => {
  const a = makeChain().blocks; a[2].hash = 'b'.repeat(64);
  assert.ok(types(verifyChain(a)).includes('hash-mismatch'));
  const b = makeChain().blocks; b[2].prevHash = 'c'.repeat(64);
  assert.ok(types(verifyChain(b)).includes('broken-link'));
});
test('TAMPER 7: deleting the LAST block is only caught when the saved head is checked', () => {
  const chain = makeChain();
  const savedHead = chain.head;
  const blocks = chain.blocks; blocks.pop();
  assert.equal(verifyChain(blocks).valid, true);            // the shorter chain looks fine on its own
  const r = verifyChain(blocks, savedHead);                  // ...but not against the saved head
  assert.equal(r.valid, false);
  assert.deepEqual(types(r), ['head-mismatch']);
});
test('TAMPER 8: malformed or missing blocks are reported, not crashed on', () => {
  const blocks = makeChain().blocks;
  blocks[1] = null;
  assert.ok(types(verifyChain(blocks)).includes('malformed'));
  assert.equal(verifyChain('not an array').valid, false);
  assert.equal(verifyChain([{ index: 0 }]).valid, false);
});
test('TAMPER 9: changing the index of a block is detected', () => {
  const blocks = makeChain().blocks;
  blocks[2].index = 7;
  assert.ok(types(verifyChain(blocks)).includes('bad-index'));
});

// ---------- restoring saved chains ----------
test('fromBlocks restores a good chain and lets it keep growing', () => {
  const saved = makeChain(3).blocks;
  const chain = HashChain.fromBlocks(saved);
  assert.equal(chain.length, 3);
  processEntry({ title: 'New', content: 'More' }, chain, { id: 'e9', now: NOW });
  assert.equal(chain.verify().valid, true);
});
test('fromBlocks refuses tampered blocks and says what is wrong', () => {
  const saved = makeChain(3).blocks;
  saved[0].entry.title = 'HACKED';
  assert.throws(() => HashChain.fromBlocks(saved), (err) => {
    assert.ok(err instanceof ChainIntegrityError);
    assert.deepEqual(err.errors, [{ index: 0, type: 'hash-mismatch' }]);
    return true;
  });
});
test('fromBlocks refuses a truncated chain when given the saved head', () => {
  const chain = makeChain(3);
  const saved = chain.blocks; saved.pop();
  assert.throws(() => HashChain.fromBlocks(saved, chain.head), ChainIntegrityError);
});

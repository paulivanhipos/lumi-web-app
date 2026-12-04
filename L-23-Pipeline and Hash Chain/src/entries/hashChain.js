'use strict';
const { createHash } = require('node:crypto');
const { ValidationError } = require('../models/errors');

/** The "previous hash" of the very first block. */
const GENESIS_HASH = '0'.repeat(64);

class ChainIntegrityError extends Error {
  constructor(message, errors = []) {
    super(message);
    this.name = 'ChainIntegrityError';
    this.errors = errors;
  }
}

/** JSON with sorted keys, so the same data always gives the same text (and the same hash). */
function canonicalize(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function computeHash(index, prevHash, entry) {
  return createHash('sha256').update(canonicalize({ index, prevHash, entry })).digest('hex');
}

/**
 * Check a list of blocks. Returns { valid, errors }.
 * Error types: malformed, bad-index, broken-link, hash-mismatch, head-mismatch.
 * Pass expectedHead (the last hash you saved somewhere safe) to also catch deleted tail blocks.
 */
function verifyChain(blocks, expectedHead) {
  const errors = [];
  if (!Array.isArray(blocks)) return { valid: false, errors: [{ index: null, type: 'malformed' }] };
  blocks.forEach((b, i) => {
    if (b === null || typeof b !== 'object' || typeof b.hash !== 'string' ||
        typeof b.prevHash !== 'string' || typeof b.entry !== 'object' || b.entry === null) {
      errors.push({ index: i, type: 'malformed' });
      return;
    }
    if (b.index !== i) errors.push({ index: i, type: 'bad-index' });
    const expectedPrev = i === 0 ? GENESIS_HASH : blocks[i - 1] && blocks[i - 1].hash;
    if (b.prevHash !== expectedPrev) errors.push({ index: i, type: 'broken-link' });
    if (computeHash(i, b.prevHash, b.entry) !== b.hash) errors.push({ index: i, type: 'hash-mismatch' });
  });
  if (expectedHead !== undefined) {
    const last = blocks.length ? blocks[blocks.length - 1] : null;
    const head = last && typeof last.hash === 'string' ? last.hash : GENESIS_HASH;
    if (head !== expectedHead) errors.push({ index: null, type: 'head-mismatch' });
  }
  return { valid: errors.length === 0, errors };
}

/** Append-only chain of entries. Each block stores the hash of the one before it. */
class HashChain {
  #blocks = [];

  /** Rebuild a chain from saved blocks. Throws ChainIntegrityError if they were tampered with. */
  static fromBlocks(blocks, expectedHead) {
    const result = verifyChain(blocks, expectedHead);
    if (!result.valid) throw new ChainIntegrityError('Saved blocks failed verification', result.errors);
    const chain = new HashChain();
    chain.#blocks = structuredClone(blocks);
    return chain;
  }

  get length() { return this.#blocks.length; }
  get head() { return this.#blocks.length ? this.#blocks[this.#blocks.length - 1].hash : GENESIS_HASH; }
  /** A deep copy, so changing it never changes the chain. */
  get blocks() { return structuredClone(this.#blocks); }

  append(entry) {
    if (entry === null || typeof entry !== 'object' || typeof entry.id !== 'string' || !entry.id) {
      throw new ValidationError('Chain entry needs a string id');
    }
    if (this.#blocks.some((b) => b.entry.id === entry.id)) {
      throw new ValidationError('Duplicate entry id');
    }
    const index = this.#blocks.length;
    const prevHash = this.head;
    const stored = structuredClone(entry);
    const block = { index, prevHash, entry: stored, hash: computeHash(index, prevHash, stored) };
    this.#blocks.push(block);
    return structuredClone(block);
  }

  verify(expectedHead) {
    return verifyChain(this.#blocks, expectedHead);
  }
}

module.exports = { HashChain, verifyChain, computeHash, canonicalize, GENESIS_HASH, ChainIntegrityError };

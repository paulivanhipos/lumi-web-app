'use strict';
/**
 * LUMI append-only, hash-chained entry store (Task L-18 / 2.05)
 *
 * - Entries can only be appended. There is no edit and no delete.
 * - Each record stores the hash of the previous record (a chain).
 * - verifyChain() walks the chain and throws TamperDetected, naming the
 *   first broken link, when an entry was changed, removed or reordered.
 *
 * Pure JavaScript SHA-256 so it works in Node and in the browser.
 */

// ---- SHA-256 (synchronous, UTF-8) ------------------------------------------
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8Bytes(str) {
  const out = [];
  for (const ch of str) {
    let c = ch.codePointAt(0);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

function sha256(message) {
  const bytes = utf8Bytes(String(message));
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
  for (const v of [hi, lo]) bytes.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);

  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
                             0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let off = 0; off < bytes.length; off += 64) {
    for (let t = 0; t < 16; t++) {
      const j = off + t * 4;
      W[t] = (bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3];
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
      const s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[t] + W[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return Array.from(H, x => x.toString(16).padStart(8, '0')).join('');
}

// ---- helpers ---------------------------------------------------------------
const GENESIS_HASH = '0'.repeat(64);

// JSON with sorted keys, so the same data always gives the same hash.
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object')
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
}

function deepFreeze(obj) {
  if (obj && typeof obj === 'object') {
    Object.values(obj).forEach(deepFreeze);
    Object.freeze(obj);
  }
  return obj;
}

function hashRecord(index, prevHash, data) {
  return sha256(`${index}|${prevHash}|${canonical(data)}`);
}

class TamperDetected extends Error {
  constructor(message, index) {
    super(message);
    this.name = 'TamperDetected';
    this.index = index;     // position of the first broken link
  }
}

// ---- verify ----------------------------------------------------------------
/**
 * Walks the chain from the start. Throws TamperDetected naming the FIRST
 * broken link. Detects: changed entry, removed entry, reordered entries.
 * Pass expectedHead (the hash of the last entry you trust) to also detect
 * entries cut off the END of the chain: a chain cannot prove that by itself.
 */
function verifyChain(records, expectedHead) {
  let prevHash = GENESIS_HASH;
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    if (hashRecord(r.index, r.prevHash, r.data) !== r.hash)
      throw new TamperDetected(`Entry ${i} has been altered: its content no longer matches its hash`, i);
    if (r.index !== i)
      throw new TamperDetected(`Broken link at entry ${i}: expected position ${i} but found entry ${r.index} (removed or reordered)`, i);
    if (r.prevHash !== prevHash)
      throw new TamperDetected(`Broken link at entry ${i}: it does not point to the hash of entry ${i - 1}`, i);
    prevHash = r.hash;
  }
  if (expectedHead !== undefined && prevHash !== expectedHead)
    throw new TamperDetected(`Broken link at entry ${records.length}: entries are missing from the end of the chain`, records.length);
  return true;
}

// ---- store -----------------------------------------------------------------
class EntryStore {
  #records = [];

  // The ONLY way to change the store. There is no edit and no delete.
  append(data) {
    if (data === null || typeof data !== 'object')
      throw new TypeError('entry must be an object');
    const snapshot = JSON.parse(JSON.stringify(data));   // private copy
    const index = this.#records.length;
    const prevHash = index === 0 ? GENESIS_HASH : this.#records[index - 1].hash;
    const record = deepFreeze({ index, prevHash, data: snapshot, hash: hashRecord(index, prevHash, snapshot) });
    this.#records.push(record);
    return record;
  }

  get size() { return this.#records.length; }
  get headHash() { return this.size ? this.#records[this.size - 1].hash : GENESIS_HASH; }

  // A copy: callers cannot change the real chain through it.
  records() { return this.#records.slice(); }

  verify() { return verifyChain(this.#records, this.headHash); }
}

if (typeof module !== 'undefined') {
  module.exports = { EntryStore, TamperDetected, verifyChain, sha256, GENESIS_HASH };
}

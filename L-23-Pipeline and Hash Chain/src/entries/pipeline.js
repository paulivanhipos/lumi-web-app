'use strict';
const { randomUUID } = require('node:crypto');
const { ValidationError } = require('../models/errors');

const MAX_TITLE = 120;
const MAX_CONTENT = 10000;
const CLASSIFICATION_PATTERN = /^[a-z0-9-]{1,30}$/;
// control characters except tab (\t) and new line (\n)
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Step 1: check the raw input. Returns true or throws ValidationError. */
function validateEntry(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Entry must be an object');
  }
  if (typeof raw.title !== 'string' || !raw.title.trim()) throw new ValidationError('Entry needs a title');
  if (raw.title.trim().length > MAX_TITLE) throw new ValidationError(`Title is longer than ${MAX_TITLE} characters`);
  if (typeof raw.content !== 'string' || !raw.content.trim()) throw new ValidationError('Entry needs content');
  if (raw.content.length > MAX_CONTENT) throw new ValidationError(`Content is longer than ${MAX_CONTENT} characters`);
  if (raw.classification !== undefined) {
    if (typeof raw.classification !== 'string') throw new ValidationError('Classification must be a string');
    const c = raw.classification.trim().toLowerCase();
    if (c && !CLASSIFICATION_PATTERN.test(c)) throw new ValidationError('Classification may only use a-z, 0-9 and -');
  }
  return true;
}

/** Step 2: clean the input. Never changes the original object. */
function normalizeEntry(raw) {
  const title = raw.title.replace(CONTROL_CHARS, '').replace(/\s+/g, ' ').trim();
  const content = raw.content.replace(/\r\n?/g, '\n').replace(CONTROL_CHARS, '').trim();
  const classification = (raw.classification ?? '').trim().toLowerCase() || 'general';
  return { title, content, classification };
}

/** Step 3: make the final record (frozen, so it cannot be edited by accident). */
function buildEntry(normalized, { id, now } = {}) {
  if (typeof id !== 'string' || !id) throw new ValidationError('buildEntry needs an id');
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) throw new ValidationError('buildEntry needs a valid Date');
  return Object.freeze({
    id,
    title: normalized.title,
    content: normalized.content,
    classification: normalized.classification,
    createdAt: now.toISOString(),
  });
}

/** Whole pipeline: validate -> normalize -> build -> append to the hash chain. Returns the new block. */
function processEntry(raw, chain, { id = randomUUID(), now = new Date() } = {}) {
  validateEntry(raw);
  const entry = buildEntry(normalizeEntry(raw), { id, now });
  return chain.append(entry);
}

module.exports = { validateEntry, normalizeEntry, buildEntry, processEntry, MAX_TITLE, MAX_CONTENT };

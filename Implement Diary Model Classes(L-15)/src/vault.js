'use strict';
const { randomUUID } = require('node:crypto');
const { Beneficiary } = require('./beneficiary');
const { AccessDeniedError, ValidationError } = require('./errors');

/**
 * Vault: stores the Owner's memories/messages.
 * The items live in a private field (#items). There is no property or getter that
 * returns them, so outside code can only reach them through the methods below.
 * Every method returns COPIES, so changing a result never changes the vault.
 */
class Vault {
  #ownerId;
  #items = new Map();

  constructor(ownerId) {
    if (typeof ownerId !== 'string' || !ownerId.trim()) {
      throw new ValidationError('Vault needs an ownerId');
    }
    this.#ownerId = ownerId;
  }

  get ownerId() { return this.#ownerId; }
  get size() { return this.#items.size; }

  #assertOwner(ownerId) {
    if (ownerId !== this.#ownerId) throw new AccessDeniedError();
  }

  #copy(entry) {
    return { ...entry, createdAt: new Date(entry.createdAt), updatedAt: new Date(entry.updatedAt) };
  }

  #find(id) {
    const entry = this.#items.get(id);
    if (!entry) throw new ValidationError('Item not found');
    return entry;
  }

  // ---- Owner operations (create, read, update, delete) ----

  addItem(ownerId, { title, content, classification = 'general' } = {}) {
    this.#assertOwner(ownerId);
    if (typeof title !== 'string' || !title.trim()) throw new ValidationError('Item needs a title');
    if (typeof content !== 'string' || !content.trim()) throw new ValidationError('Item needs content');
    const now = new Date();
    const id = randomUUID();
    this.#items.set(id, {
      id,
      title: title.trim(),
      content,
      classification: String(classification).trim() || 'general',
      createdAt: now,
      updatedAt: now,
    });
    return id;
  }

  readAsOwner(ownerId, id) {
    this.#assertOwner(ownerId);
    return this.#copy(this.#find(id));
  }

  listForOwner(ownerId) {
    this.#assertOwner(ownerId);
    return [...this.#items.values()].map((e) => this.#copy(e));
  }

  updateItem(ownerId, id, changes = {}) {
    this.#assertOwner(ownerId);
    const entry = this.#find(id);
    for (const key of ['title', 'content', 'classification']) {
      if (changes[key] === undefined) continue;
      if (typeof changes[key] !== 'string' || !changes[key].trim()) {
        throw new ValidationError(`${key} must be a non-empty string`);
      }
      entry[key] = key === 'content' ? changes[key] : changes[key].trim();
    }
    entry.updatedAt = new Date();
    return this.#copy(entry);
  }

  removeItem(ownerId, id) {
    this.#assertOwner(ownerId);
    this.#find(id);
    this.#items.delete(id);
  }

  // ---- Beneficiary operations (deny by default) ----

  #allowed(beneficiary, entry) {
    return beneficiary instanceof Beneficiary && beneficiary.permits(entry, this.#ownerId);
  }

  /** Same error whether the item is missing or just not shared, so nothing leaks. */
  readForBeneficiary(beneficiary, id) {
    const entry = this.#items.get(id);
    if (!entry || !this.#allowed(beneficiary, entry)) throw new AccessDeniedError();
    return this.#copy(entry);
  }

  listForBeneficiary(beneficiary) {
    return [...this.#items.values()]
      .filter((e) => this.#allowed(beneficiary, e))
      .map((e) => this.#copy(e));
  }
}

module.exports = { Vault };

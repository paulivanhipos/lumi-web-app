'use strict';
const { randomUUID } = require('node:crypto');
const { ValidationError } = require('./errors');

const SCOPE_TYPES = ['item', 'classification'];
const PERMISSIONS = ['read'];

/**
 * Grant: one permission given by an Owner.
 * It covers either ONE vault item (scopeType 'item', scopeValue = item id)
 * or a whole category (scopeType 'classification', scopeValue = e.g. 'general').
 */
class Grant {
  #id;
  #ownerId;
  #scopeType;
  #scopeValue;
  #permission;
  #grantedAt;
  #revokedAt = null;

  constructor({ ownerId, scopeType, scopeValue, permission = 'read' } = {}) {
    if (typeof ownerId !== 'string' || !ownerId.trim()) {
      throw new ValidationError('Grant needs an ownerId');
    }
    if (!SCOPE_TYPES.includes(scopeType)) {
      throw new ValidationError(`scopeType must be one of: ${SCOPE_TYPES.join(', ')}`);
    }
    if (typeof scopeValue !== 'string' || !scopeValue.trim()) {
      throw new ValidationError('Grant needs a scopeValue');
    }
    if (!PERMISSIONS.includes(permission)) {
      throw new ValidationError(`permission must be one of: ${PERMISSIONS.join(', ')}`);
    }
    this.#id = randomUUID();
    this.#ownerId = ownerId;
    this.#scopeType = scopeType;
    this.#scopeValue = scopeValue;
    this.#permission = permission;
    this.#grantedAt = new Date();
  }

  get id() { return this.#id; }
  get ownerId() { return this.#ownerId; }
  get scopeType() { return this.#scopeType; }
  get scopeValue() { return this.#scopeValue; }
  get permission() { return this.#permission; }
  get grantedAt() { return new Date(this.#grantedAt); }
  get revokedAt() { return this.#revokedAt ? new Date(this.#revokedAt) : null; }
  get isActive() { return this.#revokedAt === null; }

  /** Take the permission back. Safe to call more than once. */
  revoke() {
    if (this.#revokedAt === null) this.#revokedAt = new Date();
  }

  /**
   * Does this grant allow reading `entry` from the vault of `vaultOwnerId`?
   * Revoked grants and grants from a different owner never match.
   */
  covers(entry, vaultOwnerId) {
    if (!this.isActive || this.#ownerId !== vaultOwnerId) return false;
    return this.#scopeType === 'item'
      ? entry.id === this.#scopeValue
      : entry.classification === this.#scopeValue;
  }
}

module.exports = { Grant };

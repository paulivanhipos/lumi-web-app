'use strict';
const { randomUUID } = require('node:crypto');
const { Protocol } = require('./protocol');
const { ValidationError } = require('./errors');

/** Beneficiary: a person the Owner chose to share with. Holds one Protocol. */
class Beneficiary {
  #id;
  #name;
  #relationship;
  #protocol = null;

  constructor({ name, relationship = '' } = {}) {
    if (typeof name !== 'string' || !name.trim()) {
      throw new ValidationError('Beneficiary needs a name');
    }
    this.#id = randomUUID();
    this.#name = name.trim();
    this.#relationship = String(relationship).trim();
  }

  get id() { return this.#id; }
  get name() { return this.#name; }
  get relationship() { return this.#relationship; }
  get protocol() { return this.#protocol; }

  assignProtocol(protocol) {
    if (!(protocol instanceof Protocol)) throw new ValidationError('assignProtocol needs a Protocol');
    this.#protocol = protocol;
  }

  /** True if this beneficiary's protocol allows reading `entry` in the vault of `vaultOwnerId`. */
  permits(entry, vaultOwnerId) {
    return this.#protocol !== null && this.#protocol.permits(entry, vaultOwnerId);
  }

  /** Ask a vault for one item. The vault decides; it throws AccessDeniedError if not allowed. */
  readMemory(vault, itemId) {
    return vault.readForBeneficiary(this, itemId);
  }

  /** Everything this beneficiary is allowed to see in that vault. */
  listMemories(vault) {
    return vault.listForBeneficiary(this);
  }
}

module.exports = { Beneficiary };

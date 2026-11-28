'use strict';
const { randomUUID } = require('node:crypto');
const { Grant } = require('./grant');
const { ValidationError } = require('./errors');

/**
 * Protocol: the release rules held by a Beneficiary.
 * A Protocol holds Grants. It only allows access while it is 'active'.
 */
class Protocol {
  #id;
  #name;
  #status = 'active';
  #grants = [];

  constructor({ name } = {}) {
    if (typeof name !== 'string' || !name.trim()) {
      throw new ValidationError('Protocol needs a name');
    }
    this.#id = randomUUID();
    this.#name = name.trim();
  }

  get id() { return this.#id; }
  get name() { return this.#name; }
  get status() { return this.#status; }
  /** A copy of the list, so outside code cannot add or remove grants directly. */
  get grants() { return this.#grants.slice(); }

  activate() { this.#status = 'active'; }
  suspend() { this.#status = 'suspended'; }

  addGrant(grant) {
    if (!(grant instanceof Grant)) throw new ValidationError('addGrant needs a Grant');
    this.#grants.push(grant);
    return grant;
  }

  revokeGrant(grantId) {
    const grant = this.#grants.find((g) => g.id === grantId);
    if (!grant) throw new ValidationError('Grant not found in this protocol');
    grant.revoke();
    return grant;
  }

  /** Deny by default: true only if active AND at least one active grant covers the entry. */
  permits(entry, vaultOwnerId) {
    return this.#status === 'active' && this.#grants.some((g) => g.covers(entry, vaultOwnerId));
  }
}

module.exports = { Protocol };

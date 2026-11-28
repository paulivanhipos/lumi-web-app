'use strict';
const { randomUUID } = require('node:crypto');
const { Vault } = require('./vault');
const { Beneficiary } = require('./beneficiary');
const { Protocol } = require('./protocol');
const { Grant } = require('./grant');
const { ValidationError } = require('./errors');

/** Owner: the person who owns the Vault and decides who can see what. */
class Owner {
  #id;
  #name;
  #vault;
  #beneficiaries = new Map();

  constructor({ name } = {}) {
    if (typeof name !== 'string' || !name.trim()) {
      throw new ValidationError('Owner needs a name');
    }
    this.#id = randomUUID();
    this.#name = name.trim();
    this.#vault = new Vault(this.#id);
  }

  get id() { return this.#id; }
  get name() { return this.#name; }
  get vault() { return this.#vault; }
  get beneficiaries() { return [...this.#beneficiaries.values()]; }

  // ---- memories (go through the vault's methods) ----
  addMemory(data) { return this.#vault.addItem(this.#id, data); }
  getMemory(id) { return this.#vault.readAsOwner(this.#id, id); }
  listMemories() { return this.#vault.listForOwner(this.#id); }
  updateMemory(id, changes) { return this.#vault.updateItem(this.#id, id, changes); }
  deleteMemory(id) { this.#vault.removeItem(this.#id, id); }

  // ---- beneficiaries ----
  designateBeneficiary({ name, relationship } = {}) {
    const beneficiary = new Beneficiary({ name, relationship });
    this.#beneficiaries.set(beneficiary.id, beneficiary);
    return beneficiary;
  }

  /** Removing a beneficiary also suspends their protocol, so access stops immediately. */
  removeBeneficiary(beneficiaryId) {
    const beneficiary = this.#mine(beneficiaryId);
    if (beneficiary.protocol) beneficiary.protocol.suspend();
    this.#beneficiaries.delete(beneficiaryId);
  }

  #mine(beneficiaryId) {
    const beneficiary = this.#beneficiaries.get(beneficiaryId);
    if (!beneficiary) throw new ValidationError('Not one of your beneficiaries');
    return beneficiary;
  }

  // ---- grants ----
  /** scope example: { scopeType: 'item', scopeValue: memoryId } or { scopeType: 'classification', scopeValue: 'general' } */
  grantAccess(beneficiary, { scopeType, scopeValue, permission } = {}) {
    const mine = this.#mine(beneficiary.id);
    if (!mine.protocol) {
      mine.assignProtocol(new Protocol({ name: `${mine.name}'s release plan` }));
    }
    return mine.protocol.addGrant(new Grant({ ownerId: this.#id, scopeType, scopeValue, permission }));
  }

  revokeAccess(beneficiary, grantId) {
    const mine = this.#mine(beneficiary.id);
    if (!mine.protocol) throw new ValidationError('Beneficiary has no protocol');
    return mine.protocol.revokeGrant(grantId);
  }
}

module.exports = { Owner };

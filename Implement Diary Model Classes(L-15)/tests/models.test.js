'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  Owner, Beneficiary, Vault, Protocol, Grant, AccessDeniedError, ValidationError,
} = require('../src/models');

// Fictional demo data only
const memory = { title: 'First day of school', content: 'I wore a blue bag.', classification: 'childhood' };

function setup() {
  const owner = new Owner({ name: 'Rosa' });
  const memId = owner.addMemory(memory);
  const ben = owner.designateBeneficiary({ name: 'Ana', relationship: 'daughter' });
  return { owner, memId, ben };
}

// ---------------- Grant ----------------
test('Grant stores its details and starts active', () => {
  const g = new Grant({ ownerId: 'o1', scopeType: 'item', scopeValue: 'm1' });
  assert.equal(g.permission, 'read');
  assert.equal(g.isActive, true);
  assert.equal(g.revokedAt, null);
  assert.ok(g.grantedAt instanceof Date);
});

test('Grant rejects bad input', () => {
  assert.throws(() => new Grant({}), ValidationError);
  assert.throws(() => new Grant({ ownerId: 'o', scopeType: 'x', scopeValue: 'a' }), ValidationError);
  assert.throws(() => new Grant({ ownerId: 'o', scopeType: 'item', scopeValue: '' }), ValidationError);
  assert.throws(() => new Grant({ ownerId: 'o', scopeType: 'item', scopeValue: 'a', permission: 'write' }), ValidationError);
});

test('Grant.covers matches by item or by classification, and only for its owner', () => {
  const entry = { id: 'm1', classification: 'general' };
  const byItem = new Grant({ ownerId: 'o1', scopeType: 'item', scopeValue: 'm1' });
  const byClass = new Grant({ ownerId: 'o1', scopeType: 'classification', scopeValue: 'general' });
  assert.equal(byItem.covers(entry, 'o1'), true);
  assert.equal(byClass.covers(entry, 'o1'), true);
  assert.equal(byItem.covers({ id: 'm2', classification: 'general' }, 'o1'), false);
  assert.equal(byClass.covers(entry, 'other-owner'), false);
});

test('Grant.revoke stops it covering anything', () => {
  const g = new Grant({ ownerId: 'o1', scopeType: 'item', scopeValue: 'm1' });
  g.revoke();
  assert.equal(g.isActive, false);
  assert.ok(g.revokedAt instanceof Date);
  assert.equal(g.covers({ id: 'm1', classification: 'x' }, 'o1'), false);
});

// ---------------- Protocol ----------------
test('Protocol needs a name and starts active with no grants', () => {
  assert.throws(() => new Protocol({}), ValidationError);
  const p = new Protocol({ name: 'Plan A' });
  assert.equal(p.status, 'active');
  assert.deepEqual(p.grants, []);
});

test('Protocol can hold Grants, and only accepts Grant objects', () => {
  const p = new Protocol({ name: 'Plan A' });
  const g = p.addGrant(new Grant({ ownerId: 'o1', scopeType: 'item', scopeValue: 'm1' }));
  assert.equal(p.grants.length, 1);
  assert.equal(p.grants[0], g);
  assert.throws(() => p.addGrant({ fake: true }), ValidationError);
});

test('Protocol.grants returns a copy (cannot be changed from outside)', () => {
  const p = new Protocol({ name: 'Plan A' });
  p.grants.push('junk');
  assert.equal(p.grants.length, 0);
});

test('Protocol.permits is deny-by-default, and respects revoke and suspend', () => {
  const entry = { id: 'm1', classification: 'general' };
  const p = new Protocol({ name: 'Plan A' });
  assert.equal(p.permits(entry, 'o1'), false);
  const g = p.addGrant(new Grant({ ownerId: 'o1', scopeType: 'item', scopeValue: 'm1' }));
  assert.equal(p.permits(entry, 'o1'), true);
  p.suspend();
  assert.equal(p.permits(entry, 'o1'), false);
  p.activate();
  p.revokeGrant(g.id);
  assert.equal(p.permits(entry, 'o1'), false);
  assert.throws(() => p.revokeGrant('nope'), ValidationError);
});

// ---------------- Beneficiary ----------------
test('Beneficiary stores details and has no protocol at first', () => {
  const b = new Beneficiary({ name: ' Ana ', relationship: 'daughter' });
  assert.equal(b.name, 'Ana');
  assert.equal(b.relationship, 'daughter');
  assert.equal(b.protocol, null);
  assert.throws(() => new Beneficiary({}), ValidationError);
});

test('Beneficiary can hold a Protocol, and only a real Protocol', () => {
  const b = new Beneficiary({ name: 'Ana' });
  const p = new Protocol({ name: 'Plan A' });
  b.assignProtocol(p);
  assert.equal(b.protocol, p);
  assert.throws(() => b.assignProtocol({}), ValidationError);
});

test('Beneficiary.permits is false without a protocol', () => {
  const b = new Beneficiary({ name: 'Ana' });
  assert.equal(b.permits({ id: 'm1', classification: 'x' }, 'o1'), false);
});

// ---------------- Vault (encapsulation) ----------------
test('Vault contents cannot be read directly from outside', () => {
  const { owner } = setup();
  const vault = owner.vault;
  assert.equal(vault.items, undefined);
  assert.equal(vault._items, undefined);
  assert.deepEqual(Object.keys(vault), []);
  assert.equal(JSON.stringify(vault), '{}');
  assert.equal(vault.size, 1); // only the count is public
});

test('Vault rejects owner operations from anyone else', () => {
  const { owner, memId } = setup();
  assert.throws(() => owner.vault.readAsOwner('someone-else', memId), AccessDeniedError);
  assert.throws(() => owner.vault.addItem('someone-else', memory), AccessDeniedError);
  assert.throws(() => owner.vault.removeItem('someone-else', memId), AccessDeniedError);
});

test('Vault returns copies, so changing a result does not change the vault', () => {
  const { owner, memId } = setup();
  const copy = owner.getMemory(memId);
  copy.content = 'HACKED';
  assert.equal(owner.getMemory(memId).content, memory.content);
});

test('Vault validates new items', () => {
  const { owner } = setup();
  assert.throws(() => owner.addMemory({ content: 'x' }), ValidationError);
  assert.throws(() => owner.addMemory({ title: 'x' }), ValidationError);
});

test('Vault beneficiary access is denied by default, with one error for missing or hidden items', () => {
  const { owner, memId, ben } = setup();
  assert.throws(() => ben.readMemory(owner.vault, memId), AccessDeniedError);
  assert.throws(() => ben.readMemory(owner.vault, 'does-not-exist'), AccessDeniedError);
  assert.deepEqual(ben.listMemories(owner.vault), []);
});

test('Vault rejects fake beneficiary objects', () => {
  const { owner, memId } = setup();
  const fake = { permits: () => true };
  assert.throws(() => owner.vault.readForBeneficiary(fake, memId), AccessDeniedError);
});

test('A beneficiary of another owner cannot read this vault', () => {
  const { owner, memId } = setup();
  const other = new Owner({ name: 'Other' });
  const otherBen = other.designateBeneficiary({ name: 'Eve' });
  other.grantAccess(otherBen, { scopeType: 'classification', scopeValue: 'childhood' });
  assert.throws(() => otherBen.readMemory(owner.vault, memId), AccessDeniedError);
});

// ---------------- Owner (whole flow) ----------------
test('Owner can add, read, update, list and delete memories', () => {
  const { owner, memId } = setup();
  assert.equal(owner.getMemory(memId).title, 'First day of school');
  owner.updateMemory(memId, { title: 'Grade 1' });
  assert.equal(owner.getMemory(memId).title, 'Grade 1');
  assert.equal(owner.listMemories().length, 1);
  owner.deleteMemory(memId);
  assert.equal(owner.listMemories().length, 0);
  assert.throws(() => owner.getMemory(memId), ValidationError);
});

test('Owner grants access by item and the beneficiary can then read it', () => {
  const { owner, memId, ben } = setup();
  const other = owner.addMemory({ title: 'Private', content: 'secret', classification: 'private' });
  owner.grantAccess(ben, { scopeType: 'item', scopeValue: memId });
  assert.equal(ben.protocol.grants.length, 1); // Beneficiary holds Protocol that holds Grants
  assert.equal(ben.readMemory(owner.vault, memId).content, memory.content);
  assert.throws(() => ben.readMemory(owner.vault, other), AccessDeniedError);
  assert.equal(ben.listMemories(owner.vault).length, 1);
});

test('Owner grants access by classification', () => {
  const { owner, ben } = setup();
  owner.addMemory({ title: 'Trip', content: 'Beach', classification: 'childhood' });
  owner.addMemory({ title: 'Diary', content: 'Private', classification: 'private' });
  owner.grantAccess(ben, { scopeType: 'classification', scopeValue: 'childhood' });
  assert.deepEqual(ben.listMemories(owner.vault).map((m) => m.title).sort(), ['First day of school', 'Trip']);
});

test('Revoking a grant stops access right away', () => {
  const { owner, memId, ben } = setup();
  const grant = owner.grantAccess(ben, { scopeType: 'item', scopeValue: memId });
  assert.ok(ben.readMemory(owner.vault, memId));
  owner.revokeAccess(ben, grant.id);
  assert.throws(() => ben.readMemory(owner.vault, memId), AccessDeniedError);
});

test('Removing a beneficiary stops their access', () => {
  const { owner, memId, ben } = setup();
  owner.grantAccess(ben, { scopeType: 'item', scopeValue: memId });
  owner.removeBeneficiary(ben.id);
  assert.equal(owner.beneficiaries.length, 0);
  assert.throws(() => ben.readMemory(owner.vault, memId), AccessDeniedError);
});

test('Owner cannot grant to someone who is not their beneficiary', () => {
  const { owner, memId } = setup();
  const stranger = new Beneficiary({ name: 'Stranger' });
  assert.throws(() => owner.grantAccess(stranger, { scopeType: 'item', scopeValue: memId }), ValidationError);
});

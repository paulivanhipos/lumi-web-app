'use strict';
const { Owner } = require('./owner');
const { Beneficiary } = require('./beneficiary');
const { Vault } = require('./vault');
const { Protocol } = require('./protocol');
const { Grant } = require('./grant');
const { AccessDeniedError, ValidationError } = require('./errors');

module.exports = { Owner, Beneficiary, Vault, Protocol, Grant, AccessDeniedError, ValidationError };

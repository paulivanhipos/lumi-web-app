'use strict';

/** Thrown when someone tries to reach vault content they are not allowed to see. */
class AccessDeniedError extends Error {
  constructor(message = 'Access denied') {
    super(message);
    this.name = 'AccessDeniedError';
  }
}

/** Thrown when input to a model class is missing or invalid. */
class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

module.exports = { AccessDeniedError, ValidationError };

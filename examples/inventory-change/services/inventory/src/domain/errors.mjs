export class DomainError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class ValidationError extends DomainError {
  constructor(message) {
    super('VALIDATION', message);
  }
}

export class DuplicateError extends DomainError {
  constructor(message) {
    super('DUPLICATE', message);
  }
}

export class NotFoundError extends DomainError {
  constructor(message) {
    super('NOT_FOUND', message);
  }
}

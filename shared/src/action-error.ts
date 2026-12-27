export type ActionErrorCode = 'invalid' | 'not-found' | 'limit' | 'forbidden';

export class ActionError extends Error {
  readonly code: ActionErrorCode;

  constructor(code: ActionErrorCode) {
    super(code);
    this.code = code;
  }
}

export type ActionErrorCode = 'invalid' | 'not-found' | 'limit';

export class ActionError extends Error {
  readonly code: ActionErrorCode;

  constructor(code: ActionErrorCode) {
    super(code);
    this.code = code;
  }
}

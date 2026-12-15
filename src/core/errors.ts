export type VaultErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'INVALID_FILE'
  | 'UNSUPPORTED_FORMAT'
  | 'UNKNOWN';

export class VaultError extends Error {
  constructor(readonly code: VaultErrorCode) {
    super(code);
    this.name = 'VaultError';
  }
}

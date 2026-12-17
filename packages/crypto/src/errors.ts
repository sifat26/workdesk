export type CryptoErrorCode =
  'invalid_input' | 'unsupported_version' | 'invalid_kdf_params' | 'auth_failed' | 'not_ready';

const MESSAGES: Record<CryptoErrorCode, string> = {
  invalid_input: 'Invalid cryptographic input.',
  unsupported_version: 'Unsupported envelope version or suite.',
  invalid_kdf_params: 'Invalid KDF parameters.',
  auth_failed: 'Authenticated decryption failed.',
  not_ready: 'Cryptographic provider is not ready.',
};

export class CryptoError extends Error {
  readonly code: CryptoErrorCode;

  constructor(code: CryptoErrorCode) {
    super(MESSAGES[code]);
    this.name = 'CryptoError';
    this.code = code;
  }
}

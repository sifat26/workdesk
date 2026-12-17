import { decodeBase64Url } from './encoding.js';
import { CryptoError } from './errors.js';

export { CryptoError } from './errors.js';
export type { CryptoErrorCode } from './errors.js';

export const ENVELOPE_PURPOSES = [
  'vault-root-wrap',
  'keyring-wrap',
  'vault-record',
  'backup-manifest',
] as const;

export type EnvelopePurpose = (typeof ENVELOPE_PURPOSES)[number];

export interface EnvelopeContext {
  readonly vaultId: string;
  readonly objectId: string;
  readonly keyId: string;
  readonly epoch: number;
  readonly revision?: number;
}

export interface EncryptedEnvelope {
  readonly v: 1;
  readonly suite: 'xchacha20-poly1305-ietf';
  readonly purpose: EnvelopePurpose;
  readonly context: EnvelopeContext;
  readonly nonce: string;
  readonly ciphertext: string;
}

export interface KdfCost {
  readonly opslimit: number;
  readonly memlimit: number;
}

export interface KdfParams extends KdfCost {
  readonly algorithm: 'argon2id13';
  readonly salt: string;
}

export const KDF_LIMITS = Object.freeze({
  opslimit: Object.freeze({ min: 1, max: 10 }),
  memlimit: Object.freeze({ min: 8 * 1024 * 1024, max: 512 * 1024 * 1024 }),
  saltBytes: Object.freeze({ min: 16, max: 64 }),
  passwordBytes: Object.freeze({ min: 1, max: 1024 }),
});

const MAX_CONTEXT_STRING_LENGTH = 256;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyBoundedString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_CONTEXT_STRING_LENGTH;
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isEnvelopePurpose(value: unknown): value is EnvelopePurpose {
  return typeof value === 'string' && (ENVELOPE_PURPOSES as readonly string[]).includes(value);
}

export function assertValidKdfCost(input: unknown): asserts input is KdfCost {
  if (!isRecord(input)) throw new CryptoError('invalid_kdf_params');
  const opslimit = input['opslimit'];
  const memlimit = input['memlimit'];
  if (
    typeof opslimit !== 'number' ||
    !Number.isSafeInteger(opslimit) ||
    opslimit < KDF_LIMITS.opslimit.min ||
    opslimit > KDF_LIMITS.opslimit.max ||
    typeof memlimit !== 'number' ||
    !Number.isSafeInteger(memlimit) ||
    memlimit < KDF_LIMITS.memlimit.min ||
    memlimit > KDF_LIMITS.memlimit.max
  ) {
    throw new CryptoError('invalid_kdf_params');
  }
}

export function validateKdfParams(input: unknown): KdfParams {
  if (!isRecord(input)) throw new CryptoError('invalid_kdf_params');
  if (input['algorithm'] !== 'argon2id13') throw new CryptoError('invalid_kdf_params');
  assertValidKdfCost(input);
  const salt = input['salt'];
  if (typeof salt !== 'string') throw new CryptoError('invalid_kdf_params');
  let saltBytes: Uint8Array;
  try {
    saltBytes = decodeBase64Url(salt);
  } catch {
    throw new CryptoError('invalid_kdf_params');
  }
  if (saltBytes.length < KDF_LIMITS.saltBytes.min || saltBytes.length > KDF_LIMITS.saltBytes.max) {
    throw new CryptoError('invalid_kdf_params');
  }
  return {
    algorithm: 'argon2id13',
    opslimit: input['opslimit'],
    memlimit: input['memlimit'],
    salt,
  };
}

export function validateEnvelopeContext(input: unknown): EnvelopeContext {
  if (!isRecord(input)) throw new CryptoError('invalid_input');
  const vaultId = input['vaultId'];
  const objectId = input['objectId'];
  const keyId = input['keyId'];
  const epoch = input['epoch'];
  if (
    !isNonEmptyBoundedString(vaultId) ||
    !isNonEmptyBoundedString(objectId) ||
    !isNonEmptyBoundedString(keyId) ||
    !isNonNegativeSafeInteger(epoch)
  ) {
    throw new CryptoError('invalid_input');
  }
  const revision = input['revision'];
  if (revision !== undefined && !isNonNegativeSafeInteger(revision)) {
    throw new CryptoError('invalid_input');
  }
  return revision === undefined
    ? { vaultId, objectId, keyId, epoch }
    : { vaultId, objectId, keyId, epoch, revision };
}

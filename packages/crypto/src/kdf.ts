import { CryptoError } from './errors.js';
import { getSodium, zeroBytes } from './sodium.js';
import { assertValidKdfCost, KDF_LIMITS, type KdfCost } from './types.js';

export const WRAPPING_KEY_BYTES = 32;

export const KDF_INTERACTIVE: KdfCost = Object.freeze({
  opslimit: 2,
  memlimit: 64 * 1024 * 1024,
});

export const KDF_MODERATE: KdfCost = Object.freeze({
  opslimit: 3,
  memlimit: 256 * 1024 * 1024,
});

export async function generateSalt(): Promise<Uint8Array> {
  const sodium = await getSodium();
  const salt = sodium.randombytes_buf(KDF_LIMITS.saltBytes.min);
  if (!(salt instanceof Uint8Array) || salt.length !== KDF_LIMITS.saltBytes.min) {
    throw new CryptoError('not_ready');
  }
  return salt;
}

export async function deriveWrappingKey(
  password: string,
  salt: Uint8Array,
  params: KdfCost,
): Promise<Uint8Array> {
  if (typeof password !== 'string') throw new CryptoError('invalid_input');
  if (
    !(salt instanceof Uint8Array) ||
    salt.length < KDF_LIMITS.saltBytes.min ||
    salt.length > KDF_LIMITS.saltBytes.max
  ) {
    throw new CryptoError('invalid_input');
  }
  assertValidKdfCost(params);

  const passwordBytes = new TextEncoder().encode(password);
  try {
    if (
      passwordBytes.length < KDF_LIMITS.passwordBytes.min ||
      passwordBytes.length > KDF_LIMITS.passwordBytes.max
    ) {
      throw new CryptoError('invalid_input');
    }
    const sodium = await getSodium();
    try {
      const key = sodium.crypto_pwhash(
        WRAPPING_KEY_BYTES,
        passwordBytes,
        salt,
        params.opslimit,
        params.memlimit,
        sodium.crypto_pwhash_ALG_ARGON2ID13,
      );
      if (!(key instanceof Uint8Array) || key.length !== WRAPPING_KEY_BYTES) {
        throw new CryptoError('invalid_kdf_params');
      }
      return key;
    } catch (error) {
      if (error instanceof CryptoError) throw error;
      throw new CryptoError('invalid_kdf_params');
    }
  } finally {
    zeroBytes(passwordBytes);
  }
}

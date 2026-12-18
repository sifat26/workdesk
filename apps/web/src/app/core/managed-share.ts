import { Unzlib, zlibSync } from 'fflate';
import { decodeBase64Url, encodeBase64Url } from './base64url';
import {
  SNAPSHOT_SHARE_MIN_PASSPHRASE_LENGTH,
  SnapshotShareError,
  validateSnapshotData,
  type SnapshotShareData,
} from './snapshot-share';

export const MANAGED_SHARE_ALGORITHM = 'AES-256-GCM';
export const MANAGED_SHARE_MIN_PASSPHRASE_LENGTH = SNAPSHOT_SHARE_MIN_PASSPHRASE_LENGTH;
const MANAGED_SHARE_PBKDF2_ITERATIONS = 310000;
const MANAGED_SHARE_KEY_BYTES = 32;
const MANAGED_SHARE_SALT_BYTES = 16;
const MANAGED_SHARE_IV_BYTES = 12;
const MANAGED_SHARE_GCM_TAG_BYTES = 16;
const MANAGED_SHARE_GCM_TAG_BITS = 128;
const MANAGED_SHARE_MAX_DECOMPRESSED_BYTES = 4 * 1024 * 1024;
const MANAGED_SHARE_MAX_ENCODED_CHARS = Math.ceil(((4 * 1024 * 1024 + 32) * 4) / 3);

export type ManagedShareErrorCode =
  | 'invalid-input'
  | 'too-large'
  | 'passcode-too-short'
  | 'passcode-required'
  | 'wrong-passcode'
  | 'invalid-format'
  | 'crypto-unavailable';

export interface ManagedShareEncryptedPayload {
  readonly ciphertext: string;
  readonly iv: string;
  readonly hasPasscode: boolean;
  readonly algorithm?: string;
}

export interface EncryptedManagedShare {
  readonly ciphertext: string;
  readonly iv: string;
  readonly hasPasscode: boolean;
  readonly algorithm: string;
  readonly fragmentKey: string;
}

export class ManagedShareError extends Error {
  readonly code: ManagedShareErrorCode;

  constructor(code: ManagedShareErrorCode, message: string) {
    super(message);
    this.name = 'ManagedShareError';
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidFormat(message = 'The managed share is invalid or corrupted.'): ManagedShareError {
  return new ManagedShareError('invalid-format', message);
}

function validateManagedPayload(input: unknown): SnapshotShareData {
  try {
    return validateSnapshotData(input);
  } catch (error) {
    if (error instanceof SnapshotShareError) {
      const code = error.code === 'too-large' ? 'too-large' : 'invalid-input';
      throw new ManagedShareError(code, error.message);
    }
    throw new ManagedShareError('invalid-input', 'The shared document data is invalid.');
  }
}

function passcodeLength(passcode: string): number {
  return Array.from(passcode).length;
}

function requireCrypto(): Crypto {
  const candidate: Crypto | undefined = globalThis.crypto;
  if (
    !candidate ||
    typeof candidate.getRandomValues !== 'function' ||
    !candidate.subtle ||
    typeof candidate.subtle.importKey !== 'function' ||
    typeof candidate.subtle.deriveBits !== 'function' ||
    typeof candidate.subtle.deriveKey !== 'function' ||
    typeof candidate.subtle.encrypt !== 'function' ||
    typeof candidate.subtle.decrypt !== 'function'
  ) {
    throw new ManagedShareError(
      'crypto-unavailable',
      'Web Crypto is not available in this browser.',
    );
  }
  return candidate;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function randomBytes(crypto: Crypto, length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

async function derivePasscodeKeyBytes(
  crypto: Crypto,
  passcode: string,
  salt: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(passcode)),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: MANAGED_SHARE_PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    MANAGED_SHARE_KEY_BYTES * 8,
  );
  return new Uint8Array(bits);
}

async function importAesKey(
  crypto: Crypto,
  keyBytes: Uint8Array,
  usage: 'encrypt' | 'decrypt',
): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', toArrayBuffer(keyBytes), { name: 'AES-GCM' }, false, [
    usage,
  ]);
}

async function importProtectedKey(
  crypto: Crypto,
  keyBytes: Uint8Array,
  passcode: string,
  salt: Uint8Array,
  usage: 'encrypt' | 'decrypt',
): Promise<CryptoKey> {
  const passcodeKey = await derivePasscodeKeyBytes(crypto, passcode, salt);
  try {
    const material = await crypto.subtle.importKey('raw', toArrayBuffer(keyBytes), 'HKDF', false, [
      'deriveKey',
    ]);
    return await crypto.subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: toArrayBuffer(passcodeKey),
        info: new TextEncoder().encode('WorkDesk managed share v1'),
      },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      [usage],
    );
  } finally {
    passcodeKey.fill(0);
  }
}

function compressPayload(payload: SnapshotShareData): Uint8Array {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(JSON.stringify(payload));
  if (bytes.byteLength > MANAGED_SHARE_MAX_DECOMPRESSED_BYTES) {
    throw new ManagedShareError('too-large', 'The managed share payload is too large.');
  }
  return zlibSync(bytes);
}

function decodeManagedPayload(plaintext: ArrayBuffer): SnapshotShareData {
  let decompressed: Uint8Array;
  try {
    const chunks: Uint8Array[] = [];
    let length = 0;
    let complete = false;
    const stream = new Unzlib((chunk, final) => {
      length += chunk.byteLength;
      if (length > MANAGED_SHARE_MAX_DECOMPRESSED_BYTES) {
        throw invalidFormat('The managed share payload is too large.');
      }
      chunks.push(chunk);
      complete = final;
    });
    const compressed = new Uint8Array(plaintext);
    // Small input chunks bound each inflate allocation before the output limit is checked.
    for (let offset = 0; offset < compressed.length; offset += 1024) {
      stream.push(compressed.subarray(offset, offset + 1024), offset + 1024 >= compressed.length);
    }
    if (!complete) throw invalidFormat();
    decompressed = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      decompressed.set(chunk, offset);
      offset += chunk.length;
    }
  } catch {
    throw invalidFormat();
  }
  if (decompressed.byteLength > MANAGED_SHARE_MAX_DECOMPRESSED_BYTES) {
    throw invalidFormat('The managed share payload is too large.');
  }
  let parsed: unknown;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(decompressed);
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw invalidFormat();
  }
  if (!isRecord(parsed)) throw invalidFormat('The managed share payload is invalid.');
  try {
    return validateSnapshotData(parsed);
  } catch {
    throw invalidFormat('The managed share payload is invalid.');
  }
}

function decodeFragmentKey(fragmentKey: string): Uint8Array {
  if (typeof fragmentKey !== 'string' || fragmentKey.length !== 43) {
    throw invalidFormat('The share decryption key is missing or invalid.');
  }
  let bytes: Uint8Array;
  try {
    bytes = decodeBase64Url(fragmentKey);
  } catch {
    throw invalidFormat('The share decryption key is missing or invalid.');
  }
  if (bytes.length !== MANAGED_SHARE_KEY_BYTES) {
    throw invalidFormat('The share decryption key is missing or invalid.');
  }
  return bytes;
}

function resolveKeyMaterial(
  crypto: Crypto,
  existingFragmentKey: string | undefined,
): Uint8Array<ArrayBuffer> {
  if (existingFragmentKey === undefined) {
    return randomBytes(crypto, MANAGED_SHARE_KEY_BYTES);
  }
  let existing: Uint8Array;
  try {
    existing = decodeFragmentKey(existingFragmentKey);
  } catch {
    throw new ManagedShareError('invalid-input', 'The existing share key is invalid.');
  }
  if (existing.length !== MANAGED_SHARE_KEY_BYTES) {
    throw new ManagedShareError('invalid-input', 'The existing share key is invalid.');
  }
  const copy = new Uint8Array(MANAGED_SHARE_KEY_BYTES);
  copy.set(existing);
  return copy;
}

export async function encryptManagedShare(
  payload: SnapshotShareData,
  passcode?: string,
  existingFragmentKey?: string,
): Promise<EncryptedManagedShare> {
  const validated = validateManagedPayload(payload);
  if (passcode !== undefined && typeof passcode !== 'string') {
    throw new ManagedShareError('invalid-input', 'The passcode must be a string.');
  }
  const passcodeValue = passcode ?? '';
  const hasPasscode = passcodeValue.length > 0;
  if (hasPasscode && passcodeLength(passcodeValue) < MANAGED_SHARE_MIN_PASSPHRASE_LENGTH) {
    throw new ManagedShareError(
      'passcode-too-short',
      `The passcode must be at least ${MANAGED_SHARE_MIN_PASSPHRASE_LENGTH} characters.`,
    );
  }
  if (existingFragmentKey !== undefined && typeof existingFragmentKey !== 'string') {
    throw new ManagedShareError('invalid-input', 'The existing share key is invalid.');
  }

  const crypto = requireCrypto();
  const compressed = compressPayload(validated);
  const keyBytes = resolveKeyMaterial(crypto, existingFragmentKey);
  const fragmentKey = encodeBase64Url(keyBytes);
  const iv = randomBytes(crypto, MANAGED_SHARE_IV_BYTES);

  try {
    let ciphertextBytes: Uint8Array;
    if (hasPasscode) {
      const salt = randomBytes(crypto, MANAGED_SHARE_SALT_BYTES);
      const key = await importProtectedKey(crypto, keyBytes, passcodeValue, salt, 'encrypt');
      const encrypted = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: toArrayBuffer(iv), tagLength: MANAGED_SHARE_GCM_TAG_BITS },
        key,
        toArrayBuffer(compressed),
      );
      const encryptedBytes = new Uint8Array(encrypted);
      ciphertextBytes = new Uint8Array(MANAGED_SHARE_SALT_BYTES + encryptedBytes.byteLength);
      ciphertextBytes.set(salt, 0);
      ciphertextBytes.set(encryptedBytes, MANAGED_SHARE_SALT_BYTES);
    } else {
      const key = await importAesKey(crypto, keyBytes, 'encrypt');
      const encrypted = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: toArrayBuffer(iv), tagLength: MANAGED_SHARE_GCM_TAG_BITS },
        key,
        toArrayBuffer(compressed),
      );
      ciphertextBytes = new Uint8Array(encrypted);
    }
    return {
      ciphertext: encodeBase64Url(ciphertextBytes),
      iv: encodeBase64Url(iv),
      hasPasscode,
      algorithm: MANAGED_SHARE_ALGORITHM,
      fragmentKey,
    };
  } catch (error) {
    if (error instanceof ManagedShareError) throw error;
    throw new ManagedShareError('crypto-unavailable', 'Unable to encrypt the shared document.');
  } finally {
    keyBytes.fill(0);
    compressed.fill(0);
  }
}

export async function decryptManagedShare(
  encrypted: ManagedShareEncryptedPayload,
  fragmentKey: string,
  passcode?: string,
): Promise<SnapshotShareData> {
  if (!isRecord(encrypted)) throw invalidFormat();
  const ciphertextValue = encrypted['ciphertext'];
  const ivValue = encrypted['iv'];
  const hasPasscode = encrypted['hasPasscode'];
  const algorithm = encrypted['algorithm'];
  if (
    typeof ciphertextValue !== 'string' ||
    ciphertextValue.length === 0 ||
    ciphertextValue.length > MANAGED_SHARE_MAX_ENCODED_CHARS ||
    typeof ivValue !== 'string' ||
    ivValue.length !== 16 ||
    typeof hasPasscode !== 'boolean'
  ) {
    throw invalidFormat('The managed share is missing required encrypted fields.');
  }
  if (algorithm !== undefined && algorithm !== MANAGED_SHARE_ALGORITHM) {
    throw invalidFormat('This share uses an unsupported encryption algorithm.');
  }
  if (hasPasscode && passcode !== undefined && typeof passcode !== 'string') {
    throw new ManagedShareError('invalid-input', 'The passcode must be a string.');
  }
  if (hasPasscode && (passcode === undefined || passcode.length === 0)) {
    throw new ManagedShareError(
      'passcode-required',
      'This shared document is passcode protected. Enter the passcode to decrypt it.',
    );
  }

  let ivBytes: Uint8Array;
  let ciphertextBytes: Uint8Array;
  try {
    ivBytes = decodeBase64Url(ivValue);
    ciphertextBytes = decodeBase64Url(ciphertextValue);
  } catch {
    throw invalidFormat('The managed share contains invalid encoded fields.');
  }
  if (ivBytes.length !== MANAGED_SHARE_IV_BYTES) {
    throw invalidFormat('The managed share IV has an invalid length.');
  }
  if (ciphertextBytes.length < MANAGED_SHARE_GCM_TAG_BYTES) {
    throw invalidFormat('The managed share ciphertext is invalid.');
  }
  if (
    hasPasscode &&
    ciphertextBytes.length <= MANAGED_SHARE_SALT_BYTES + MANAGED_SHARE_GCM_TAG_BYTES
  ) {
    throw invalidFormat('The managed share ciphertext is invalid.');
  }

  const crypto = requireCrypto();
  const keyBytes = decodeFragmentKey(fragmentKey);
  let plaintext: ArrayBuffer;
  if (hasPasscode) {
    const salt = ciphertextBytes.subarray(0, MANAGED_SHARE_SALT_BYTES);
    const data = ciphertextBytes.subarray(MANAGED_SHARE_SALT_BYTES);
    try {
      const key = await importProtectedKey(crypto, keyBytes, passcode ?? '', salt, 'decrypt');
      try {
        plaintext = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: toArrayBuffer(ivBytes), tagLength: MANAGED_SHARE_GCM_TAG_BITS },
          key,
          toArrayBuffer(data),
        );
      } catch {
        throw new ManagedShareError(
          'wrong-passcode',
          'The passcode is incorrect or the shared document is corrupted.',
        );
      }
    } catch (error) {
      if (error instanceof ManagedShareError) throw error;
      throw new ManagedShareError(
        'crypto-unavailable',
        'Unable to decrypt the shared document in this browser.',
      );
    } finally {
      keyBytes.fill(0);
    }
  } else {
    try {
      const key = await importAesKey(crypto, keyBytes, 'decrypt');
      try {
        plaintext = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: toArrayBuffer(ivBytes), tagLength: MANAGED_SHARE_GCM_TAG_BITS },
          key,
          toArrayBuffer(ciphertextBytes),
        );
      } catch {
        throw invalidFormat();
      }
    } catch (error) {
      if (error instanceof ManagedShareError) throw error;
      throw new ManagedShareError(
        'crypto-unavailable',
        'Unable to decrypt the shared document in this browser.',
      );
    } finally {
      keyBytes.fill(0);
    }
  }

  try {
    return decodeManagedPayload(plaintext);
  } finally {
    new Uint8Array(plaintext).fill(0);
  }
}

export function buildManagedShareUrl(
  slug: string,
  fragmentKey: string,
  baseUrl = globalThis.location?.origin ?? '',
): string {
  if (typeof slug !== 'string' || slug.trim().length === 0) {
    throw new ManagedShareError('invalid-input', 'A share slug is required.');
  }
  if (typeof fragmentKey !== 'string' || fragmentKey.length === 0) {
    throw new ManagedShareError('invalid-input', 'A share key is required.');
  }
  const base = baseUrl.replace(/\/$/u, '');
  return `${base}/s/${encodeURIComponent(slug)}#k=${encodeURIComponent(fragmentKey)}`;
}

export function parseManagedShareKey(hashOrUrl: string): string | null {
  if (typeof hashOrUrl !== 'string') return null;
  const trimmed = hashOrUrl.trim();
  if (trimmed.length === 0) return null;
  const hashIndex = trimmed.indexOf('#');
  const fragment = hashIndex >= 0 ? trimmed.slice(hashIndex + 1) : trimmed;
  if (fragment.length === 0) return null;
  try {
    const key = new URLSearchParams(fragment).get('k');
    return key !== null && key.length > 0 ? key : null;
  } catch {
    return null;
  }
}

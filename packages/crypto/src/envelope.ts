import { decodeBase64Url, encodeBase64Url } from './encoding.js';
import { CryptoError } from './errors.js';
import { getSodium, zeroBytes } from './sodium.js';
import {
  isEnvelopePurpose,
  validateEnvelopeContext,
  type EncryptedEnvelope,
  type EnvelopeContext,
  type EnvelopePurpose,
} from './types.js';

export const ENVELOPE_VERSION = 1 as const;
export const ENVELOPE_SUITE = 'xchacha20-poly1305-ietf' as const;
export const KEY_BYTES = 32;
export const NONCE_BYTES = 24;
const TAG_BYTES = 16;
const AAD_DOMAIN = 'workdesk.aad.v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertKeyBytes(key: Uint8Array): void {
  if (!(key instanceof Uint8Array) || key.length !== KEY_BYTES) {
    throw new CryptoError('invalid_input');
  }
}

function buildAad(
  version: 1,
  suite: typeof ENVELOPE_SUITE,
  purpose: EnvelopePurpose,
  context: EnvelopeContext,
): Uint8Array {
  const encoder = new TextEncoder();
  const fields = [
    AAD_DOMAIN,
    String(version),
    suite,
    purpose,
    context.vaultId,
    context.objectId,
    context.keyId,
    String(context.epoch),
    context.revision === undefined ? 'absent' : 'present',
    context.revision === undefined ? '' : String(context.revision),
  ];
  const encodedFields = fields.map((field) => encoder.encode(field));
  const totalLength = encodedFields.reduce((sum, field) => sum + 4 + field.length, 0);
  const output = new Uint8Array(totalLength);
  const view = new DataView(output.buffer, output.byteOffset, output.byteLength);
  let offset = 0;
  for (const field of encodedFields) {
    view.setUint32(offset, field.length, false);
    offset += 4;
    output.set(field, offset);
    offset += field.length;
  }
  return output;
}

function contextsMatch(left: EnvelopeContext, right: EnvelopeContext): boolean {
  return (
    left.vaultId === right.vaultId &&
    left.objectId === right.objectId &&
    left.keyId === right.keyId &&
    left.epoch === right.epoch &&
    left.revision === right.revision
  );
}

export async function generateKey(): Promise<Uint8Array> {
  const sodium = await getSodium();
  const key = sodium.randombytes_buf(KEY_BYTES);
  if (!(key instanceof Uint8Array) || key.length !== KEY_BYTES) {
    throw new CryptoError('not_ready');
  }
  return key;
}

export async function encryptEnvelope(
  plaintext: Uint8Array,
  key: Uint8Array,
  purpose: EnvelopePurpose,
  context: EnvelopeContext,
): Promise<EncryptedEnvelope> {
  if (!(plaintext instanceof Uint8Array)) throw new CryptoError('invalid_input');
  assertKeyBytes(key);
  if (!isEnvelopePurpose(purpose)) throw new CryptoError('invalid_input');
  const normalizedContext = validateEnvelopeContext(context);
  const sodium = await getSodium();
  const nonce = sodium.randombytes_buf(NONCE_BYTES);
  if (!(nonce instanceof Uint8Array) || nonce.length !== NONCE_BYTES) {
    throw new CryptoError('not_ready');
  }
  const aad = buildAad(ENVELOPE_VERSION, ENVELOPE_SUITE, purpose, normalizedContext);
  try {
    const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
      plaintext,
      aad,
      null,
      nonce,
      key,
    );
    if (!(ciphertext instanceof Uint8Array)) throw new CryptoError('not_ready');
    return {
      v: ENVELOPE_VERSION,
      suite: ENVELOPE_SUITE,
      purpose,
      context: normalizedContext,
      nonce: encodeBase64Url(nonce),
      ciphertext: encodeBase64Url(ciphertext),
    };
  } catch (error) {
    if (error instanceof CryptoError) throw error;
    throw new CryptoError('invalid_input');
  } finally {
    zeroBytes(nonce);
  }
}

export async function decryptEnvelope(
  envelope: EncryptedEnvelope,
  key: Uint8Array,
  expectedPurpose: EnvelopePurpose,
  expectedContext: EnvelopeContext,
): Promise<Uint8Array> {
  const raw = isRecord(envelope) ? envelope : undefined;
  if (raw === undefined) throw new CryptoError('invalid_input');

  const version = raw['v'];
  if (version !== ENVELOPE_VERSION) {
    if (typeof version === 'number') throw new CryptoError('unsupported_version');
    throw new CryptoError('invalid_input');
  }
  const suite = raw['suite'];
  if (suite !== ENVELOPE_SUITE) {
    if (typeof suite === 'string') throw new CryptoError('unsupported_version');
    throw new CryptoError('invalid_input');
  }
  if (!isEnvelopePurpose(expectedPurpose)) throw new CryptoError('invalid_input');
  const purpose = raw['purpose'];
  if (!isEnvelopePurpose(purpose)) throw new CryptoError('invalid_input');
  if (purpose !== expectedPurpose) throw new CryptoError('auth_failed');

  const context = validateEnvelopeContext(raw['context']);
  const normalizedExpectedContext = validateEnvelopeContext(expectedContext);
  if (!contextsMatch(context, normalizedExpectedContext)) {
    throw new CryptoError('auth_failed');
  }
  assertKeyBytes(key);

  const nonceValue = raw['nonce'];
  const ciphertextValue = raw['ciphertext'];
  if (typeof nonceValue !== 'string' || typeof ciphertextValue !== 'string') {
    throw new CryptoError('invalid_input');
  }
  const nonce = decodeBase64Url(nonceValue);
  if (nonce.length !== NONCE_BYTES) throw new CryptoError('invalid_input');
  const ciphertext = decodeBase64Url(ciphertextValue);
  if (ciphertext.length < TAG_BYTES) throw new CryptoError('auth_failed');

  const aad = buildAad(ENVELOPE_VERSION, ENVELOPE_SUITE, purpose, context);
  const sodium = await getSodium();
  try {
    const plaintext = sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
      null,
      ciphertext,
      aad,
      nonce,
      key,
    );
    if (!(plaintext instanceof Uint8Array)) throw new CryptoError('auth_failed');
    return plaintext;
  } catch (error) {
    if (error instanceof CryptoError) throw error;
    throw new CryptoError('auth_failed');
  }
}

export async function wrapKey(
  keyToWrap: Uint8Array,
  wrappingKey: Uint8Array,
  purpose: EnvelopePurpose,
  context: EnvelopeContext,
): Promise<EncryptedEnvelope> {
  if (!(keyToWrap instanceof Uint8Array) || keyToWrap.length !== KEY_BYTES) {
    throw new CryptoError('invalid_input');
  }
  return encryptEnvelope(keyToWrap, wrappingKey, purpose, context);
}

export async function unwrapKey(
  envelope: EncryptedEnvelope,
  wrappingKey: Uint8Array,
  expectedPurpose: EnvelopePurpose,
  expectedContext: EnvelopeContext,
): Promise<Uint8Array> {
  const key = await decryptEnvelope(envelope, wrappingKey, expectedPurpose, expectedContext);
  if (key.length !== KEY_BYTES) {
    zeroBytes(key);
    throw new CryptoError('invalid_input');
  }
  return key;
}

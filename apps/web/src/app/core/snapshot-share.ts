import { unzlibSync, zlibSync } from 'fflate';
import { toDataURL } from 'qrcode';
import { decodeBase64Url, encodeBase64Url } from './base64url';
import { NOTE_LANGUAGES } from './vault-items.service';

export const SNAPSHOT_SHARE_MIN_PASSPHRASE_LENGTH = 12;
export const SNAPSHOT_PBKDF2_ITERATIONS = 310000;
export const SNAPSHOT_MAX_MARKDOWN_CHARS = 512 * 1024;
export const SNAPSHOT_QR_WARN_LENGTH = 1800;

const SNAPSHOT_SHARE_VERSION = 1;
const SNAPSHOT_SALT_BYTES = 16;
const SNAPSHOT_IV_BYTES = 12;
const SNAPSHOT_AES_KEY_BITS = 256;
const SNAPSHOT_GCM_TAG_BITS = 128;
const SNAPSHOT_MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;
const SNAPSHOT_QR_MAX_BYTES = 2331;
const SNAPSHOT_QR_MAX_SIZE = 4096;
const DEFAULT_FILENAME = 'note.md';

export type SnapshotShareErrorCode =
  | 'invalid-format'
  | 'too-large'
  | 'password-required'
  | 'wrong-password'
  | 'passphrase-too-short'
  | 'unsupported'
  | 'crypto-unavailable'
  | 'invalid-input';

export interface SnapshotShareData {
  title: string;
  filename: string;
  markdown: string;
  language: string;
}

interface SnapshotSharePayload extends SnapshotShareData {
  v: 1;
}

interface SnapshotShareContainer {
  v: 1;
  salt: string;
  iv: string;
  ciphertext: string;
}

export class SnapshotShareError extends Error {
  readonly code: SnapshotShareErrorCode;

  constructor(code: SnapshotShareErrorCode, message: string) {
    super(message);
    this.name = 'SnapshotShareError';
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidInput(message: string): SnapshotShareError {
  return new SnapshotShareError('invalid-input', message);
}

function invalidFormat(message = 'The snapshot link is invalid or corrupted.'): SnapshotShareError {
  return new SnapshotShareError('invalid-format', message);
}

function unsupportedFormat(
  message = 'This snapshot link format is not supported.',
): SnapshotShareError {
  return new SnapshotShareError('unsupported', message);
}

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

export function validateSnapshotData(input: unknown): SnapshotShareData {
  if (!isRecord(input)) throw invalidInput('Snapshot data must be an object.');

  const rawTitle = input['title'];
  if (rawTitle !== undefined && typeof rawTitle !== 'string') {
    throw invalidInput('Snapshot title must be a string.');
  }
  if (typeof rawTitle === 'string' && hasControlCharacters(rawTitle)) {
    throw invalidInput('Snapshot title must not contain control characters.');
  }
  const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';

  const rawFilename = input['filename'];
  if (rawFilename !== undefined && typeof rawFilename !== 'string') {
    throw invalidInput('Snapshot filename must be a string.');
  }
  if (typeof rawFilename === 'string' && hasControlCharacters(rawFilename)) {
    throw invalidInput('Snapshot filename must not contain control characters.');
  }
  let filename = DEFAULT_FILENAME;
  if (typeof rawFilename === 'string') {
    const basename = rawFilename.trim().split(/[\\/]/u).pop()?.trim() ?? '';
    if (basename.length > 0 && basename !== '.' && basename !== '..') {
      filename = basename;
    }
  }

  const rawLanguage = input['language'];
  if (rawLanguage !== undefined && typeof rawLanguage !== 'string') {
    throw invalidInput('Snapshot language must be a string.');
  }
  if (typeof rawLanguage === 'string' && hasControlCharacters(rawLanguage)) {
    throw invalidInput('Snapshot language must not contain control characters.');
  }
  const requestedLanguage = typeof rawLanguage === 'string' ? rawLanguage.trim().toLowerCase() : '';
  if (requestedLanguage.length > 0 && hasControlCharacters(requestedLanguage)) {
    throw invalidInput('Snapshot language must not contain control characters.');
  }
  let language: string;
  if ((NOTE_LANGUAGES as readonly string[]).includes(requestedLanguage)) {
    language = requestedLanguage;
  } else {
    language = filename.toLowerCase().endsWith('.md') ? 'markdown' : 'plaintext';
  }

  const markdown = input['markdown'];
  if (typeof markdown !== 'string') {
    throw invalidInput('Snapshot markdown must be a string.');
  }
  if (markdown.length > SNAPSHOT_MAX_MARKDOWN_CHARS) {
    throw new SnapshotShareError(
      'too-large',
      `Snapshot markdown must be ${SNAPSHOT_MAX_MARKDOWN_CHARS} characters or fewer.`,
    );
  }

  return { title, filename, markdown, language };
}

function requireCrypto(): Crypto {
  const candidate: Crypto | undefined = globalThis.crypto;
  if (
    !candidate ||
    typeof candidate.getRandomValues !== 'function' ||
    !candidate.subtle ||
    typeof candidate.subtle.importKey !== 'function' ||
    typeof candidate.subtle.deriveKey !== 'function' ||
    typeof candidate.subtle.encrypt !== 'function' ||
    typeof candidate.subtle.decrypt !== 'function'
  ) {
    throw new SnapshotShareError(
      'crypto-unavailable',
      'Web Crypto is not available in this browser.',
    );
  }
  return candidate;
}

function passphraseLength(passphrase: string): number {
  return Array.from(passphrase).length;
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

async function deriveEncryptionKey(
  crypto: Crypto,
  passphrase: string,
  salt: Uint8Array,
  usage: 'encrypt' | 'decrypt',
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(passphrase)),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: SNAPSHOT_PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: SNAPSHOT_AES_KEY_BITS },
    false,
    [usage],
  );
}

function compressPayload(payload: SnapshotSharePayload): Uint8Array {
  const encoder = new TextEncoder();
  const json = encoder.encode(JSON.stringify(payload));
  return zlibSync(json);
}

function decompressPayload(compressed: Uint8Array): Uint8Array {
  let decompressed: Uint8Array;
  try {
    decompressed = unzlibSync(compressed);
  } catch {
    throw invalidFormat();
  }
  if (decompressed.byteLength > SNAPSHOT_MAX_PAYLOAD_BYTES) {
    throw new SnapshotShareError('too-large', 'The snapshot data is too large to decode.');
  }
  return decompressed;
}

function encodePayload(payload: SnapshotSharePayload): string {
  return `v1=${encodeBase64Url(compressPayload(payload))}`;
}

async function encodeEncryptedPayload(
  payload: SnapshotSharePayload,
  passphrase: string,
): Promise<string> {
  if (passphraseLength(passphrase) < SNAPSHOT_SHARE_MIN_PASSPHRASE_LENGTH) {
    throw new SnapshotShareError(
      'passphrase-too-short',
      `The passphrase must be at least ${SNAPSHOT_SHARE_MIN_PASSPHRASE_LENGTH} characters.`,
    );
  }
  const crypto = requireCrypto();
  const salt = randomBytes(crypto, SNAPSHOT_SALT_BYTES);
  const iv = randomBytes(crypto, SNAPSHOT_IV_BYTES);
  const key = await deriveEncryptionKey(crypto, passphrase, salt, 'encrypt');
  const compressed = compressPayload(payload);
  let encrypted: ArrayBuffer;
  try {
    encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv), tagLength: SNAPSHOT_GCM_TAG_BITS },
      key,
      toArrayBuffer(compressed),
    );
  } catch {
    throw new SnapshotShareError('crypto-unavailable', 'Unable to encrypt the snapshot data.');
  }
  const container: SnapshotShareContainer = {
    v: SNAPSHOT_SHARE_VERSION,
    salt: encodeBase64Url(salt),
    iv: encodeBase64Url(iv),
    ciphertext: encodeBase64Url(new Uint8Array(encrypted)),
  };
  const encoder = new TextEncoder();
  return `v1e=${encodeBase64Url(encoder.encode(JSON.stringify(container)))}`;
}

export async function encodeSnapshotShare(
  snapshot: SnapshotShareData,
  passphrase?: string,
): Promise<string> {
  const validated = validateSnapshotData(snapshot);
  const payload: SnapshotSharePayload = {
    v: SNAPSHOT_SHARE_VERSION,
    title: validated.title,
    filename: validated.filename,
    markdown: validated.markdown,
    language: validated.language,
  };
  if (passphrase === undefined || passphrase === '') return encodePayload(payload);
  if (typeof passphrase !== 'string') {
    throw invalidInput('The passphrase must be a string.');
  }
  return encodeEncryptedPayload(payload, passphrase);
}

export async function buildSnapshotShareUrl(
  snapshot: SnapshotShareData,
  passphrase?: string,
  baseUrl = '/share',
): Promise<string> {
  const fragment = await encodeSnapshotShare(snapshot, passphrase);
  const hashIndex = baseUrl.indexOf('#');
  const base = hashIndex >= 0 ? baseUrl.slice(0, hashIndex) : baseUrl;
  return `${base}#${fragment}`;
}

function extractFragment(input: string): string {
  if (typeof input !== 'string') throw invalidFormat();
  const trimmed = input.trim();
  if (trimmed.length === 0) throw invalidFormat('The snapshot link is empty.');
  const hashIndex = trimmed.indexOf('#');
  const fragment = hashIndex >= 0 ? trimmed.slice(hashIndex + 1) : trimmed;
  if (fragment.length === 0) throw invalidFormat('The snapshot link is missing its payload.');
  return fragment;
}

function parseFragmentParams(input: string): URLSearchParams {
  const fragment = extractFragment(input);
  try {
    return new URLSearchParams(fragment);
  } catch {
    throw invalidFormat();
  }
}

function decodeUtf8(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw invalidFormat();
  }
}

function parseJson(input: string): unknown {
  try {
    return JSON.parse(input) as unknown;
  } catch {
    throw invalidFormat();
  }
}

function assertSupportedVersion(value: Record<string, unknown>, label: string): void {
  if (!('v' in value)) throw invalidFormat(`The snapshot ${label} is missing its version.`);
  if (value['v'] !== SNAPSHOT_SHARE_VERSION) {
    throw unsupportedFormat(`Snapshot ${label} version is not supported.`);
  }
}

function decodePayload(compressed: Uint8Array): SnapshotShareData {
  const decompressed = decompressPayload(compressed);
  const text = decodeUtf8(decompressed);
  const parsed = parseJson(text);
  if (!isRecord(parsed)) throw invalidFormat('The snapshot payload is not an object.');
  assertSupportedVersion(parsed, 'payload');
  try {
    return validateSnapshotData(parsed);
  } catch (error) {
    if (error instanceof SnapshotShareError && error.code === 'too-large') throw error;
    throw invalidFormat('The snapshot payload is invalid.');
  }
}

function decodeContainer(raw: string): SnapshotShareContainer {
  if (raw.length === 0) throw invalidFormat('The encrypted snapshot payload is empty.');
  let outerBytes: Uint8Array;
  try {
    outerBytes = decodeBase64Url(raw);
  } catch {
    throw invalidFormat();
  }
  const parsed = parseJson(decodeUtf8(outerBytes));
  if (!isRecord(parsed)) throw invalidFormat('The encrypted snapshot container is invalid.');
  assertSupportedVersion(parsed, 'container');
  const salt = parsed['salt'];
  const iv = parsed['iv'];
  const ciphertext = parsed['ciphertext'];
  if (typeof salt !== 'string' || typeof iv !== 'string' || typeof ciphertext !== 'string') {
    throw invalidFormat('The encrypted snapshot container is missing required fields.');
  }
  if (salt.length === 0 || iv.length === 0 || ciphertext.length === 0) {
    throw invalidFormat('The encrypted snapshot container has empty fields.');
  }
  let saltBytes: Uint8Array;
  let ivBytes: Uint8Array;
  let ciphertextBytes: Uint8Array;
  try {
    saltBytes = decodeBase64Url(salt);
    ivBytes = decodeBase64Url(iv);
    ciphertextBytes = decodeBase64Url(ciphertext);
  } catch {
    throw invalidFormat('The encrypted snapshot container has invalid base64url fields.');
  }
  if (saltBytes.length !== SNAPSHOT_SALT_BYTES) {
    throw invalidFormat('The encrypted snapshot salt has an invalid length.');
  }
  if (ivBytes.length !== SNAPSHOT_IV_BYTES) {
    throw invalidFormat('The encrypted snapshot IV has an invalid length.');
  }
  if (ciphertextBytes.length === 0) {
    throw invalidFormat('The encrypted snapshot ciphertext is empty.');
  }
  return {
    v: SNAPSHOT_SHARE_VERSION,
    salt,
    iv,
    ciphertext,
  };
}

async function decodeEncryptedPayload(
  raw: string,
  passphrase?: string,
): Promise<SnapshotShareData> {
  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    throw new SnapshotShareError(
      'password-required',
      'This snapshot link is encrypted and requires a passphrase.',
    );
  }
  const container = decodeContainer(raw);
  const crypto = requireCrypto();
  const salt = decodeBase64Url(container.salt);
  const iv = decodeBase64Url(container.iv);
  const ciphertext = decodeBase64Url(container.ciphertext);
  const key = await deriveEncryptionKey(crypto, passphrase, salt, 'decrypt');
  let decrypted: ArrayBuffer;
  try {
    decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv), tagLength: SNAPSHOT_GCM_TAG_BITS },
      key,
      toArrayBuffer(ciphertext),
    );
  } catch {
    throw new SnapshotShareError(
      'wrong-password',
      'The passphrase is incorrect or the snapshot data is corrupted.',
    );
  }
  return decodePayload(new Uint8Array(decrypted));
}

export async function decodeSnapshotShare(
  fragmentOrUrl: string,
  passphrase?: string,
): Promise<SnapshotShareData> {
  const params = parseFragmentParams(fragmentOrUrl);
  const unprotected = params.getAll('v1');
  const encrypted = params.getAll('v1e');
  if (unprotected.length > 0 && encrypted.length > 0) {
    throw invalidFormat('The snapshot link contains conflicting payloads.');
  }
  if (unprotected.length > 1 || encrypted.length > 1) {
    throw invalidFormat('The snapshot link contains duplicate payloads.');
  }
  if (unprotected.length === 0 && encrypted.length === 0) {
    const keys = [...params.keys()];
    if (keys.some((key) => /^v\d+e?$/iu.test(key))) throw unsupportedFormat();
    throw invalidFormat('The snapshot link is missing its payload.');
  }
  if (unprotected.length === 1) {
    const raw = unprotected[0] ?? '';
    if (raw.length === 0) throw invalidFormat('The snapshot payload is empty.');
    let compressed: Uint8Array;
    try {
      compressed = decodeBase64Url(raw);
    } catch {
      throw invalidFormat();
    }
    return decodePayload(compressed);
  }
  return decodeEncryptedPayload(encrypted[0] ?? '', passphrase);
}

export function isEncryptedSnapshotLink(value: string): boolean {
  try {
    const params = parseFragmentParams(value);
    const unprotected = params.getAll('v1');
    const encrypted = params.getAll('v1e');
    return encrypted.length === 1 && (encrypted[0] ?? '').length > 0 && unprotected.length === 0;
  } catch {
    return false;
  }
}

export async function generateQrDataUrl(text: string, size = 320): Promise<string> {
  if (typeof text !== 'string' || text.length === 0) {
    throw invalidInput('QR code text must not be empty.');
  }
  if (new TextEncoder().encode(text).length > SNAPSHOT_QR_MAX_BYTES) {
    throw new SnapshotShareError(
      'too-large',
      `The text must be ${SNAPSHOT_QR_MAX_BYTES} UTF-8 bytes or fewer to fit in a QR code.`,
    );
  }
  if (!Number.isInteger(size) || size < 1 || size > SNAPSHOT_QR_MAX_SIZE) {
    throw invalidInput(
      `QR code size must be a positive integer up to ${SNAPSHOT_QR_MAX_SIZE} pixels.`,
    );
  }
  try {
    return await toDataURL(text, {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
    });
  } catch {
    throw invalidInput('Unable to generate a QR code for this text.');
  }
}

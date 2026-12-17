import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeBase64Url, encodeBase64Url } from '../src/encoding.js';
import {
  CryptoError,
  decryptEnvelope,
  encryptEnvelope,
  generateKey,
  unwrapKey,
  wrapKey,
  type CryptoErrorCode,
  type EncryptedEnvelope,
  type EnvelopeContext,
  type EnvelopePurpose,
} from '../src/index.js';

const PURPOSES: readonly EnvelopePurpose[] = [
  'vault-root-wrap',
  'keyring-wrap',
  'vault-record',
  'backup-manifest',
];

const CONTEXT: EnvelopeContext = {
  vaultId: 'vault-1',
  objectId: 'object-1',
  keyId: 'key-1',
  epoch: 1,
  revision: 2,
};

function isCryptoError(code: CryptoErrorCode): (error: unknown) => boolean {
  return (error: unknown) => {
    assert.ok(error instanceof CryptoError);
    assert.equal(error.code, code);
    return true;
  };
}

async function rejectsWithCode(
  action: () => Promise<unknown>,
  code: CryptoErrorCode,
): Promise<void> {
  await assert.rejects(action, isCryptoError(code));
}

function encodeText(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function decodeText(value: Uint8Array): string {
  return new TextDecoder().decode(value);
}

function mutateBytes(value: string, mutate: (bytes: Uint8Array) => Uint8Array): string {
  return encodeBase64Url(mutate(decodeBase64Url(value)));
}

function flipFirstBit(value: string): string {
  return mutateBytes(value, (bytes) => {
    const copy = bytes.slice();
    copy[0] = (copy[0] ?? 0) ^ 0x01;
    return copy;
  });
}

function flipLastBit(value: string): string {
  return mutateBytes(value, (bytes) => {
    const copy = bytes.slice();
    const lastIndex = copy.length - 1;
    copy[lastIndex] = (copy[lastIndex] ?? 0) ^ 0x80;
    return copy;
  });
}

function truncateLastByte(value: string): string {
  return mutateBytes(value, (bytes) => bytes.slice(0, Math.max(0, bytes.length - 1)));
}

test('encrypt/decrypt round-trips for every envelope purpose', async () => {
  const key = await generateKey();
  const plaintext = encodeText('synthetic vault payload');

  for (const purpose of PURPOSES) {
    const envelope = await encryptEnvelope(plaintext, key, purpose, CONTEXT);

    assert.equal(envelope.v, 1);
    assert.equal(envelope.suite, 'xchacha20-poly1305-ietf');
    assert.equal(envelope.purpose, purpose);
    assert.deepEqual(envelope.context, CONTEXT);
    assert.match(envelope.nonce, /^[A-Za-z0-9_-]+$/);
    assert.match(envelope.ciphertext, /^[A-Za-z0-9_-]+$/);

    const decrypted = await decryptEnvelope(envelope, key, purpose, CONTEXT);
    assert.deepEqual(decrypted, plaintext);
    assert.equal(decodeText(decrypted), 'synthetic vault payload');
  }
});

test('encrypt/decrypt round-trips an empty plaintext and omits undefined revision', async () => {
  const key = await generateKey();
  const context: EnvelopeContext = { vaultId: 'v', objectId: 'o', keyId: 'k', epoch: 0 };
  const envelope = await encryptEnvelope(new Uint8Array(0), key, 'vault-record', context);

  assert.equal('revision' in envelope.context, false);
  const decrypted = await decryptEnvelope(envelope, key, 'vault-record', context);
  assert.deepEqual(decrypted, new Uint8Array(0));
});

test('wrapKey/unwrapKey round-trips wrapped keys', async () => {
  const wrappingKey = await generateKey();
  const dataKey = await generateKey();

  for (const purpose of ['vault-root-wrap', 'keyring-wrap'] as const) {
    const wrapped = await wrapKey(dataKey, wrappingKey, purpose, CONTEXT);
    const unwrapped = await unwrapKey(wrapped, wrappingKey, purpose, CONTEXT);

    assert.equal(unwrapped.length, 32);
    assert.deepEqual(unwrapped, dataKey);
    await rejectsWithCode(
      () => unwrapKey(wrapped, wrappingKey, 'vault-record', CONTEXT),
      'auth_failed',
    );
  }
});

test('repeated encryptions of identical plaintext use unique nonces and ciphertexts', async () => {
  const key = await generateKey();
  const plaintext = encodeText('same plaintext every time');
  const nonces = new Set<string>();
  const ciphertexts = new Set<string>();

  for (let iteration = 0; iteration < 12; iteration += 1) {
    const envelope = await encryptEnvelope(plaintext, key, 'vault-record', CONTEXT);
    nonces.add(envelope.nonce);
    ciphertexts.add(envelope.ciphertext);
  }

  assert.equal(nonces.size, 12);
  assert.equal(ciphertexts.size, 12);
});

test('tampered ciphertext or nonce is rejected with auth_failed', async () => {
  const key = await generateKey();
  const envelope = await encryptEnvelope(encodeText('tamper target'), key, 'vault-record', CONTEXT);

  await rejectsWithCode(
    () =>
      decryptEnvelope(
        { ...envelope, ciphertext: flipFirstBit(envelope.ciphertext) },
        key,
        'vault-record',
        CONTEXT,
      ),
    'auth_failed',
  );
  await rejectsWithCode(
    () =>
      decryptEnvelope(
        { ...envelope, ciphertext: flipLastBit(envelope.ciphertext) },
        key,
        'vault-record',
        CONTEXT,
      ),
    'auth_failed',
  );
  await rejectsWithCode(
    () =>
      decryptEnvelope(
        { ...envelope, nonce: flipFirstBit(envelope.nonce) },
        key,
        'vault-record',
        CONTEXT,
      ),
    'auth_failed',
  );
});

test('truncated ciphertext/tag is rejected with auth_failed', async () => {
  const key = await generateKey();
  const envelope = await encryptEnvelope(
    encodeText('truncate target'),
    key,
    'vault-record',
    CONTEXT,
  );

  await rejectsWithCode(
    () =>
      decryptEnvelope(
        { ...envelope, ciphertext: truncateLastByte(envelope.ciphertext) },
        key,
        'vault-record',
        CONTEXT,
      ),
    'auth_failed',
  );
  await rejectsWithCode(
    () =>
      decryptEnvelope(
        {
          ...envelope,
          ciphertext: encodeBase64Url(decodeBase64Url(envelope.ciphertext).slice(0, 8)),
        },
        key,
        'vault-record',
        CONTEXT,
      ),
    'auth_failed',
  );
});

test('wrong key, wrong purpose, and cross-context replay are rejected', async () => {
  const key = await generateKey();
  const otherKey = await generateKey();
  const envelope = await encryptEnvelope(encodeText('bound payload'), key, 'vault-record', CONTEXT);

  await rejectsWithCode(
    () => decryptEnvelope(envelope, otherKey, 'vault-record', CONTEXT),
    'auth_failed',
  );
  await rejectsWithCode(
    () => decryptEnvelope(envelope, key, 'backup-manifest', CONTEXT),
    'auth_failed',
  );
  await rejectsWithCode(
    () =>
      decryptEnvelope({ ...envelope, purpose: 'backup-manifest' }, key, 'vault-record', CONTEXT),
    'auth_failed',
  );
  await rejectsWithCode(
    () =>
      decryptEnvelope(envelope, key, 'vault-record', {
        ...CONTEXT,
        objectId: 'object-2',
      }),
    'auth_failed',
  );
  await rejectsWithCode(
    () =>
      decryptEnvelope(envelope, key, 'vault-record', {
        ...CONTEXT,
        epoch: CONTEXT.epoch + 1,
      }),
    'auth_failed',
  );
  await rejectsWithCode(
    () =>
      decryptEnvelope(envelope, key, 'vault-record', {
        ...CONTEXT,
        revision: 3,
      }),
    'auth_failed',
  );
  await rejectsWithCode(
    () =>
      decryptEnvelope(
        { ...envelope, context: { ...CONTEXT, vaultId: 'vault-2' } },
        key,
        'vault-record',
        CONTEXT,
      ),
    'auth_failed',
  );
});

test('length-prefixed AAD prevents field-boundary context collisions', async () => {
  const key = await generateKey();
  const left: EnvelopeContext = { vaultId: 'ab', objectId: 'c', keyId: 'k', epoch: 1 };
  const right: EnvelopeContext = { vaultId: 'a', objectId: 'bc', keyId: 'k', epoch: 1 };
  const envelope = await encryptEnvelope(encodeText('boundary'), key, 'vault-record', left);

  await rejectsWithCode(() => decryptEnvelope(envelope, key, 'vault-record', right), 'auth_failed');
});

test('unsupported version and suite are rejected as unsupported_version', async () => {
  const key = await generateKey();
  const envelope = await encryptEnvelope(encodeText('versioned'), key, 'vault-record', CONTEXT);

  await rejectsWithCode(
    () =>
      decryptEnvelope(
        { ...envelope, v: 2 } as unknown as EncryptedEnvelope,
        key,
        'vault-record',
        CONTEXT,
      ),
    'unsupported_version',
  );
  await rejectsWithCode(
    () =>
      decryptEnvelope(
        { ...envelope, suite: 'aes-256-gcm' } as unknown as EncryptedEnvelope,
        key,
        'vault-record',
        CONTEXT,
      ),
    'unsupported_version',
  );
});

test('malformed base64url, nonce length, and key length are rejected as invalid_input', async () => {
  const key = await generateKey();
  const envelope = await encryptEnvelope(encodeText('malformed'), key, 'vault-record', CONTEXT);

  await rejectsWithCode(
    () => decryptEnvelope({ ...envelope, nonce: 'not*base64url' }, key, 'vault-record', CONTEXT),
    'invalid_input',
  );
  await rejectsWithCode(
    () =>
      decryptEnvelope(
        { ...envelope, ciphertext: 'not+standard/base64==' },
        key,
        'vault-record',
        CONTEXT,
      ),
    'invalid_input',
  );
  await rejectsWithCode(
    () =>
      decryptEnvelope(
        { ...envelope, nonce: encodeBase64Url(new Uint8Array(23)) },
        key,
        'vault-record',
        CONTEXT,
      ),
    'invalid_input',
  );
  await rejectsWithCode(
    () => decryptEnvelope(envelope, key.slice(0, 31), 'vault-record', CONTEXT),
    'invalid_input',
  );
});

test('encryptEnvelope validates inputs and rejects invalid keys/purposes/contexts', async () => {
  const key = await generateKey();
  const plaintext = encodeText('input validation');

  await rejectsWithCode(
    () => encryptEnvelope(plaintext, key.slice(0, 31), 'vault-record', CONTEXT),
    'invalid_input',
  );
  await rejectsWithCode(
    () => encryptEnvelope('text' as unknown as Uint8Array, key, 'vault-record', CONTEXT),
    'invalid_input',
  );
  await rejectsWithCode(
    () => encryptEnvelope(plaintext, key, 'not-a-purpose' as EnvelopePurpose, CONTEXT),
    'invalid_input',
  );
  await rejectsWithCode(
    () =>
      encryptEnvelope(plaintext, key, 'vault-record', {
        ...CONTEXT,
        epoch: -1,
      }),
    'invalid_input',
  );
  await rejectsWithCode(
    () =>
      encryptEnvelope(plaintext, key, 'vault-record', {
        ...CONTEXT,
        vaultId: '',
      }),
    'invalid_input',
  );
});

test('wrapKey rejects keys that are not 32 bytes', async () => {
  const wrappingKey = await generateKey();

  await rejectsWithCode(
    () => wrapKey(new Uint8Array(31), wrappingKey, 'vault-root-wrap', CONTEXT),
    'invalid_input',
  );
});

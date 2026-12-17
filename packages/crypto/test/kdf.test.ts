import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeBase64Url } from '../src/encoding.js';
import {
  CryptoError,
  KDF_INTERACTIVE,
  KDF_LIMITS,
  KDF_MODERATE,
  deriveWrappingKey,
  generateSalt,
  getSodium,
  validateKdfParams,
  type CryptoErrorCode,
  type KdfCost,
} from '../src/index.js';

const FAST_KDF: KdfCost = {
  opslimit: 1,
  memlimit: KDF_LIMITS.memlimit.min,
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

function throwsWithCode(action: () => unknown, code: CryptoErrorCode): void {
  assert.throws(action, isCryptoError(code));
}

test('generateSalt returns 16 random bytes and fresh salts differ', async () => {
  const first = await generateSalt();
  const second = await generateSalt();

  assert.ok(first instanceof Uint8Array);
  assert.equal(first.length, 16);
  assert.equal(second.length, 16);
  assert.notDeepEqual(first, second);
});

test('named KDF presets match libsodium and stay inside safe bounds', async () => {
  const sodium = await getSodium();

  assert.equal(KDF_INTERACTIVE.opslimit, sodium.crypto_pwhash_OPSLIMIT_INTERACTIVE);
  assert.equal(KDF_INTERACTIVE.memlimit, sodium.crypto_pwhash_MEMLIMIT_INTERACTIVE);
  assert.equal(KDF_MODERATE.opslimit, sodium.crypto_pwhash_OPSLIMIT_MODERATE);
  assert.equal(KDF_MODERATE.memlimit, sodium.crypto_pwhash_MEMLIMIT_MODERATE);
  for (const preset of [KDF_INTERACTIVE, KDF_MODERATE]) {
    assert.ok(preset.opslimit >= KDF_LIMITS.opslimit.min);
    assert.ok(preset.opslimit <= KDF_LIMITS.opslimit.max);
    assert.ok(preset.memlimit >= KDF_LIMITS.memlimit.min);
    assert.ok(preset.memlimit <= KDF_LIMITS.memlimit.max);
  }
});

test('deriveWrappingKey is deterministic for the same password and salt', async () => {
  const salt = await generateSalt();
  const first = await deriveWrappingKey('correct horse battery staple', salt, FAST_KDF);
  const second = await deriveWrappingKey('correct horse battery staple', salt, FAST_KDF);

  assert.ok(first instanceof Uint8Array);
  assert.equal(first.length, 32);
  assert.deepEqual(first, second);
});

test('deriveWrappingKey changes with a different salt or password', async () => {
  const firstSalt = await generateSalt();
  const secondSalt = await generateSalt();
  const base = await deriveWrappingKey('passphrase', firstSalt, FAST_KDF);
  const otherSalt = await deriveWrappingKey('passphrase', secondSalt, FAST_KDF);
  const otherPassword = await deriveWrappingKey('passphrase-2', firstSalt, FAST_KDF);

  assert.notDeepEqual(base, otherSalt);
  assert.notDeepEqual(base, otherPassword);
});

test('deriveWrappingKey works with the KDF_INTERACTIVE preset', async () => {
  const salt = await generateSalt();
  const key = await deriveWrappingKey('interactive-preset', salt, KDF_INTERACTIVE);

  assert.equal(key.length, 32);
});

test('deriveWrappingKey rejects empty and oversized passwords', async () => {
  const salt = await generateSalt();

  await rejectsWithCode(() => deriveWrappingKey('', salt, FAST_KDF), 'invalid_input');
  await rejectsWithCode(
    () => deriveWrappingKey('a'.repeat(KDF_LIMITS.passwordBytes.max + 1), salt, FAST_KDF),
    'invalid_input',
  );
  await rejectsWithCode(
    () => deriveWrappingKey('é'.repeat(KDF_LIMITS.passwordBytes.max / 2 + 1), salt, FAST_KDF),
    'invalid_input',
  );
});

test('deriveWrappingKey accepts a password at the 1024-byte limit', async () => {
  const salt = await generateSalt();
  const key = await deriveWrappingKey('a'.repeat(KDF_LIMITS.passwordBytes.max), salt, FAST_KDF);

  assert.equal(key.length, 32);
});

test('deriveWrappingKey rejects invalid salt lengths and non-buffers', async () => {
  await rejectsWithCode(
    () => deriveWrappingKey('passphrase', new Uint8Array(15), FAST_KDF),
    'invalid_input',
  );
  await rejectsWithCode(
    () => deriveWrappingKey('passphrase', new Uint8Array(65), FAST_KDF),
    'invalid_input',
  );
  await rejectsWithCode(
    () => deriveWrappingKey('passphrase', 'not-a-buffer' as unknown as Uint8Array, FAST_KDF),
    'invalid_input',
  );
});

test('deriveWrappingKey rejects out-of-bounds KDF parameters before hashing', async () => {
  const salt = await generateSalt();
  const invalidCosts: unknown[] = [
    { opslimit: 0, memlimit: KDF_LIMITS.memlimit.min },
    { opslimit: KDF_LIMITS.opslimit.max + 1, memlimit: KDF_LIMITS.memlimit.min },
    { opslimit: 1.5, memlimit: KDF_LIMITS.memlimit.min },
    { opslimit: 1, memlimit: KDF_LIMITS.memlimit.min - 1 },
    { opslimit: 1, memlimit: KDF_LIMITS.memlimit.max + 1 },
    { opslimit: 1, memlimit: Number.NaN },
    { opslimit: 1, memlimit: Number.POSITIVE_INFINITY },
    null,
    'invalid',
  ];

  for (const cost of invalidCosts) {
    await rejectsWithCode(
      () => deriveWrappingKey('passphrase', salt, cost as KdfCost),
      'invalid_kdf_params',
    );
  }
});

test('validateKdfParams accepts and normalizes a valid contract', async () => {
  const salt = await generateSalt();
  const params = validateKdfParams({
    algorithm: 'argon2id13',
    opslimit: KDF_INTERACTIVE.opslimit,
    memlimit: KDF_INTERACTIVE.memlimit,
    salt: encodeBase64Url(salt),
  });

  assert.equal(params.algorithm, 'argon2id13');
  assert.equal(params.opslimit, KDF_INTERACTIVE.opslimit);
  assert.equal(params.memlimit, KDF_INTERACTIVE.memlimit);
  assert.equal(params.salt, encodeBase64Url(salt));
});

test('validateKdfParams rejects malformed or unsafe KDF parameter contracts', async () => {
  const salt = encodeBase64Url(await generateSalt());
  const valid = {
    algorithm: 'argon2id13',
    opslimit: KDF_INTERACTIVE.opslimit,
    memlimit: KDF_INTERACTIVE.memlimit,
    salt,
  };
  const invalid: unknown[] = [
    null,
    'argon2id13',
    { ...valid, algorithm: 'argon2i13' },
    { ...valid, opslimit: KDF_LIMITS.opslimit.min - 1 },
    { ...valid, opslimit: KDF_LIMITS.opslimit.max + 1 },
    { ...valid, memlimit: KDF_LIMITS.memlimit.min - 1 },
    { ...valid, memlimit: KDF_LIMITS.memlimit.max + 1 },
    { ...valid, opslimit: '2' },
    { ...valid, salt: 123 },
    { ...valid, salt: 'not*base64url' },
    { ...valid, salt: encodeBase64Url(new Uint8Array(15)) },
    { ...valid, salt: encodeBase64Url(new Uint8Array(65)) },
  ];

  for (const candidate of invalid) {
    throwsWithCode(() => validateKdfParams(candidate), 'invalid_kdf_params');
  }
});

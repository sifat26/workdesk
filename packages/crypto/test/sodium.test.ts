import assert from 'node:assert/strict';
import test from 'node:test';
import { CryptoError, getSodium, zeroBytes } from '../src/index.js';

test('getSodium returns a ready singleton with CSPRNG available', async () => {
  const first = await getSodium();
  const second = await getSodium();

  assert.equal(first, second);
  assert.ok(first.SODIUM_VERSION_STRING.length > 0);
  const random = first.randombytes_buf(32);
  assert.ok(random instanceof Uint8Array);
  assert.equal(random.length, 32);
});

test('zeroBytes clears every byte of a buffer', () => {
  const buffer = new Uint8Array([1, 2, 3, 255, 128]);

  zeroBytes(buffer);

  assert.deepEqual(buffer, new Uint8Array(5));
  assert.ok(buffer.every((byte) => byte === 0));
});

test('zeroBytes handles an empty buffer and rejects non-buffers', () => {
  const empty = new Uint8Array(0);
  zeroBytes(empty);
  assert.equal(empty.length, 0);

  assert.throws(
    () => zeroBytes('not-a-buffer' as unknown as Uint8Array),
    (error: unknown) => error instanceof CryptoError && error.code === 'invalid_input',
  );
});

test('CryptoError exposes fixed sanitized codes and messages', () => {
  const error = new CryptoError('auth_failed');

  assert.ok(error instanceof Error);
  assert.equal(error.name, 'CryptoError');
  assert.equal(error.code, 'auth_failed');
  assert.equal(error.message, 'Authenticated decryption failed.');
});

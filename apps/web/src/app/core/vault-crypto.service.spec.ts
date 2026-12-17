import { TestBed } from '@angular/core/testing';
import { KDF_INTERACTIVE, type EnvelopeContext } from '@workdesk/crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { VaultCryptoService } from './vault-crypto.service';

const CONTEXT: EnvelopeContext = {
  vaultId: 'test-vault',
  objectId: 'note-1',
  keyId: 'key-1',
  epoch: 1,
  revision: 1,
};

describe('VaultCryptoService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('generates salts and keys and zeroes byte buffers', async () => {
    const service = TestBed.inject(VaultCryptoService);

    const salt = await service.generateSalt();
    const key = await service.generateKey();
    const copy = key.slice();
    service.zeroBytes(copy);

    expect(salt).toBeInstanceOf(Uint8Array);
    expect(salt.length).toBe(16);
    expect(key.length).toBe(32);
    expect(copy.every((byte) => byte === 0)).toBe(true);
  });

  it('round-trips a real envelope and rejects wrong keys and contexts', async () => {
    const service = TestBed.inject(VaultCryptoService);
    const salt = await service.generateSalt();
    const key = await service.deriveWrappingKey(
      'correct horse battery staple',
      salt,
      KDF_INTERACTIVE,
    );
    const plaintext = new TextEncoder().encode('local sandbox secret');
    const envelope = await service.encryptEnvelope(plaintext, key, 'vault-record', CONTEXT);

    expect(envelope.v).toBe(1);
    expect(envelope.suite).toBe('xchacha20-poly1305-ietf');
    expect(envelope.purpose).toBe('vault-record');
    expect(envelope.context).toEqual(CONTEXT);

    const decrypted = await service.decryptEnvelope(envelope, key, 'vault-record', CONTEXT);
    expect(new TextDecoder().decode(decrypted)).toBe('local sandbox secret');

    const otherKey = await service.generateKey();
    await expect(
      service.decryptEnvelope(envelope, otherKey, 'vault-record', CONTEXT),
    ).rejects.toMatchObject({ code: 'auth_failed' });
    await expect(
      service.decryptEnvelope(envelope, key, 'vault-record', { ...CONTEXT, epoch: 2 }),
    ).rejects.toMatchObject({ code: 'auth_failed' });
  });
});

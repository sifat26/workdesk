import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { VaultBootstrapInput, WorkDeskApiClient } from '@workdesk/api-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_CLIENT } from './api-client';
import { AuthService, type AuthUser } from './auth.service';
import { generateRecoveryKey, parseRecoveryKey } from './recovery-key';
import { VaultCryptoService } from './vault-crypto.service';
import { encodeBase64Url } from './base64url';
import {
  AUTOLOCK_STORAGE_KEY,
  CLIPBOARD_CLEAR_SECONDS,
  VaultSessionService,
} from './vault-session.service';

const AUTH_USER: AuthUser = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'vault@example.com',
  deviceId: '22222222-2222-2222-2222-222222222222',
  hasVaultBootstrap: false,
};

function setup() {
  localStorage.removeItem(AUTOLOCK_STORAGE_KEY);
  let stored: VaultBootstrapInput | null = null;
  const userState = signal<AuthUser | null>(AUTH_USER);
  const authStub = {
    user: userState.asReadonly(),
    withAuth: vi.fn(async <T>(operation: (token: string) => Promise<T>) => operation('token-1')),
    setVaultBootstrapped: vi.fn(),
    onSessionCleared: vi.fn(() => () => undefined),
  };
  const api = {
    putVaultBootstrap: vi.fn(async (_token: string, input: VaultBootstrapInput) => {
      stored = input;
      return { configured: true, ...input };
    }),
    getVaultBootstrap: vi.fn(async () =>
      stored === null
        ? {
            configured: false,
            vaultKdfSalt: null,
            vaultKdfParamsJson: null,
            encryptedVaultKeyJson: null,
          }
        : { configured: true, ...stored },
    ),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: authStub },
      { provide: API_CLIENT, useValue: api as unknown as WorkDeskApiClient },
    ],
  });
  const session = TestBed.inject(VaultSessionService);
  return { api, authStub, session, userState };
}

describe('VaultSessionService', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(AUTOLOCK_STORAGE_KEY);
    vi.restoreAllMocks();
  });

  it('bootstraps a vault and uploads only opaque salt, KDF params and wrapped key', async () => {
    const { api, authStub, session } = setup();

    const created = await session.bootstrap('vault passphrase');

    expect(created).toBe(true);
    expect(session.unlocked()).toBe(true);
    expect(session.getMasterKey()?.length).toBe(32);
    expect(authStub.setVaultBootstrapped).toHaveBeenCalledWith(true);
    expect(api.putVaultBootstrap).toHaveBeenCalledTimes(1);
    const payload = api.putVaultBootstrap.mock.calls[0]?.[1] as VaultBootstrapInput;
    expect(payload.vaultKdfSalt.length).toBeGreaterThan(0);
    const params = JSON.parse(payload.vaultKdfParamsJson) as Record<string, unknown>;
    expect(params['algorithm']).toBe('argon2id13');
    expect(params['salt']).toBe(payload.vaultKdfSalt);
    const envelope = JSON.parse(payload.encryptedVaultKeyJson) as Record<string, unknown>;
    expect(envelope['v']).toBe(1);
    expect(envelope['suite']).toBe('xchacha20-poly1305-ietf');
    expect(envelope['purpose']).toBe('vault-root-wrap');
    expect(envelope['context']).toMatchObject({
      vaultId: AUTH_USER.id,
      objectId: 'vault-master-key',
      keyId: 'vault-master-key',
    });
    const serializedPayload = JSON.stringify(payload);
    expect(serializedPayload).not.toContain('vault passphrase');
  });

  it('unlocks with the correct passphrase, decrypts records, and rejects a wrong passphrase', async () => {
    const { session } = setup();
    expect(await session.bootstrap('correct vault passphrase')).toBe(true);
    const originalMasterKey = session.getMasterKey()?.slice();
    expect(originalMasterKey).toBeDefined();

    session.lock();
    expect(session.unlocked()).toBe(false);

    expect(await session.unlock('wrong vault passphrase')).toBe(false);
    expect(session.unlocked()).toBe(false);
    expect(session.getMasterKey()).toBeNull();
    expect(session.error()).toContain('Incorrect vault passphrase');

    expect(await session.unlock('correct vault passphrase')).toBe(true);
    expect(session.unlocked()).toBe(true);
    expect(session.getMasterKey()).toEqual(originalMasterKey);

    const plaintext = new TextEncoder().encode('synced secret');
    const envelopeJson = await session.encryptRecord(plaintext, 'item-1');
    expect(envelopeJson).not.toContain('synced secret');
    const decrypted = await session.decryptRecord(envelopeJson, 'item-1');
    expect(new TextDecoder().decode(decrypted)).toBe('synced secret');
  });

  it('locks and zeroes the in-memory master key', async () => {
    const { session } = setup();
    expect(await session.bootstrap('lock passphrase')).toBe(true);
    const masterKey = session.getMasterKey();
    expect(masterKey).not.toBeNull();
    expect(masterKey?.length).toBe(32);

    session.lock();

    expect(session.unlocked()).toBe(false);
    expect(session.getMasterKey()).toBeNull();
    expect(masterKey?.every((byte) => byte === 0)).toBe(true);
  });

  it('uploads only an opaque recovery wrapper, preserves bootstrap fields and clears temporary bytes', async () => {
    const { session, api } = setup();
    expect(await session.bootstrap('original passphrase')).toBe(true);
    expect(session.hasRecoveryKey()).toBe(false);
    const original = api.putVaultBootstrap.mock.calls[0]?.[1];
    if (original === undefined) throw new Error('Missing bootstrap fixture');
    api.getVaultBootstrap.mockResolvedValueOnce({
      configured: true,
      ...original,
      vaultKdfParamsJson: JSON.stringify({
        ...JSON.parse(original.vaultKdfParamsJson),
        futureOption: { keep: true },
      }),
    });
    const crypto = TestBed.inject(VaultCryptoService);
    const zero = vi.spyOn(crypto, 'zeroBytes');
    const encrypt = vi.spyOn(crypto, 'encryptEnvelope');
    const store = vi.spyOn(Storage.prototype, 'setItem');
    const masterEncoded = encodeBase64Url(session.getMasterKey() ?? new Uint8Array());
    const key = await session.generateRecoveryKey();
    expect(key).toMatch(/^WDK1(?:-[0-9A-F]{4}){16}$/u);
    expect(session.hasRecoveryKey()).toBe(true);
    const payload = api.putVaultBootstrap.mock.calls.at(-1)?.[1];
    expect(payload?.encryptedVaultKeyJson).toBe(original?.encryptedVaultKeyJson);
    expect(payload?.vaultKdfSalt).toBe(original?.vaultKdfSalt);
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain(key);
    expect(serialized).not.toContain('original passphrase');
    expect(serialized).not.toContain(masterEncoded);
    expect(serialized).not.toContain(encodeBase64Url(parseRecoveryKey(key ?? '')));
    expect(serialized).not.toContain(Array.from(parseRecoveryKey(key ?? '')).join(','));
    expect(JSON.parse(payload?.vaultKdfParamsJson ?? '{}')).toMatchObject({
      futureOption: { keep: true },
      recovery: {
        version: 1,
        wrappedKeyEnvelope: {
          purpose: 'vault-root-wrap',
          context: {
            vaultId: AUTH_USER.id,
            objectId: 'vault-master-key-recovery',
            keyId: 'vault-recovery-key',
            epoch: 1,
          },
        },
      },
    });
    expect(encrypt.mock.calls[0]?.[0].every((byte) => byte === 0)).toBe(true);
    expect(encrypt.mock.calls[0]?.[1].every((byte) => byte === 0)).toBe(true);
    expect(zero).toHaveBeenCalledTimes(2);
    expect(store).not.toHaveBeenCalled();
  });

  it('recovers the same master key and records, changes the passphrase and preserves recovery metadata', async () => {
    const { session, api } = setup();
    await session.bootstrap('old passphrase');
    const original = session.getMasterKey()?.slice();
    const record = await session.encryptRecord(
      new TextEncoder().encode('retained record'),
      'record-1',
    );
    const key = await session.generateRecoveryKey();
    const before = api.putVaultBootstrap.mock.calls.at(-1)?.[1];
    session.lock();
    expect(await session.recoverWithKey(key ?? '', 'new passphrase')).toBe(true);
    expect(session.getMasterKey()).toEqual(original);
    expect(new TextDecoder().decode(await session.decryptRecord(record, 'record-1'))).toBe(
      'retained record',
    );
    const after = api.putVaultBootstrap.mock.calls.at(-1)?.[1];
    expect(after?.vaultKdfSalt).not.toBe(before?.vaultKdfSalt);
    expect(JSON.parse(after?.vaultKdfParamsJson ?? '{}').recovery).toEqual(
      JSON.parse(before?.vaultKdfParamsJson ?? '{}').recovery,
    );
    expect(JSON.stringify(after)).not.toContain('new passphrase');
    expect(JSON.stringify(after)).not.toContain(key);
    session.lock();
    expect(await session.unlock('old passphrase')).toBe(false);
    expect(await session.unlock('new passphrase')).toBe(true);
    expect(session.getMasterKey()).toEqual(original);
    expect(session.hasRecoveryKey()).toBe(true);
  });

  it('rejects wrong and malformed recovery keys without uploading or unlocking', async () => {
    const { session, api } = setup();
    await session.bootstrap('passphrase');
    await session.generateRecoveryKey();
    session.lock();
    const uploads = api.putVaultBootstrap.mock.calls.length;
    expect(await session.recoverWithKey(generateRecoveryKey(), 'new passphrase')).toBe(false);
    expect(session.error()).toBe('Incorrect recovery key or tampered recovery data.');
    expect(await session.recoverWithKey('invalid private input', 'new passphrase')).toBe(false);
    expect(session.error()).not.toContain('invalid private input');
    expect(api.putVaultBootstrap).toHaveBeenCalledTimes(uploads);
    expect(session.unlocked()).toBe(false);
    expect(session.getMasterKey()).toBeNull();
  });

  it('supports accounts without recovery and invalidates the previous recovery key on rotation', async () => {
    const { session } = setup();
    expect(await session.generateRecoveryKey()).toBeNull();
    await session.bootstrap('passphrase');
    session.lock();
    expect(await session.recoverWithKey(generateRecoveryKey(), 'new passphrase')).toBe(false);
    expect(session.error()).toBe('No supported recovery key is configured for this vault.');
    expect(await session.unlock('passphrase')).toBe(true);
    const oldKey = await session.generateRecoveryKey();
    const nextKey = await session.generateRecoveryKey();
    session.lock();
    expect(await session.recoverWithKey(oldKey ?? '', 'new passphrase')).toBe(false);
    expect(await session.recoverWithKey(nextKey ?? '', 'new passphrase')).toBe(true);
  });

  it('does not upload or reveal a generated key if the vault locks while fetching metadata', async () => {
    const { session, api } = setup();
    await session.bootstrap('passphrase');
    const stored = api.putVaultBootstrap.mock.calls[0]?.[1];
    if (stored === undefined) throw new Error('Missing bootstrap fixture');
    let release: (() => void) | undefined;
    api.getVaultBootstrap.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return { configured: true, ...stored };
    });
    const operation = session.generateRecoveryKey();
    session.lock();
    release?.();
    expect(await operation).toBeNull();
    expect(api.putVaultBootstrap).toHaveBeenCalledTimes(1);
    expect(session.getMasterKey()).toBeNull();
  });

  it('clears recovery buffers on upload failure and leaves the existing master key usable', async () => {
    const { session, api } = setup();
    await session.bootstrap('passphrase');
    const original = session.getMasterKey()?.slice();
    const crypto = TestBed.inject(VaultCryptoService);
    const encrypt = vi.spyOn(crypto, 'encryptEnvelope');
    api.putVaultBootstrap.mockRejectedValueOnce(new Error('network details must not be exposed'));
    expect(await session.generateRecoveryKey()).toBeNull();
    expect(session.error()).toContain('Recovery key update could not be confirmed.');
    expect(session.error()).not.toContain('network details');
    expect(session.getMasterKey()).toEqual(original);
    expect(session.hasRecoveryKey()).toBe(false);
    expect(encrypt.mock.calls[0]?.[0].every((byte) => byte === 0)).toBe(true);
    expect(encrypt.mock.calls[0]?.[1].every((byte) => byte === 0)).toBe(true);
  });

  it('rejects a recovery envelope bound to another account', async () => {
    const { session, userState, api } = setup();
    await session.bootstrap('passphrase');
    const key = await session.generateRecoveryKey();
    session.lock();
    userState.set({ ...AUTH_USER, id: '33333333-3333-3333-3333-333333333333' });
    const uploads = api.putVaultBootstrap.mock.calls.length;
    expect(await session.recoverWithKey(key ?? '', 'new passphrase')).toBe(false);
    expect(session.error()).toBe('Incorrect recovery key or tampered recovery data.');
    expect(api.putVaultBootstrap).toHaveBeenCalledTimes(uploads);
    expect(session.getMasterKey()).toBeNull();
  });

  it('immediately wipes operation-owned keys on lock even while an upload response remains pending', async () => {
    const { session, api } = setup();
    await session.bootstrap('passphrase');
    const crypto = TestBed.inject(VaultCryptoService);
    const encrypt = vi.spyOn(crypto, 'encryptEnvelope');
    let release: (() => void) | undefined;
    let entered: (() => void) | undefined;
    const uploading = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const originalPut = api.putVaultBootstrap.getMockImplementation();
    api.putVaultBootstrap.mockImplementationOnce(async (token, input) => {
      if (originalPut === undefined) throw new Error('Missing put fixture');
      const result = await originalPut(token, input);
      entered?.();
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return result;
    });
    const operation = session.generateRecoveryKey();
    await uploading;
    const masterCopy = encrypt.mock.calls[0]?.[0];
    const recoveryBytes = encrypt.mock.calls[0]?.[1];
    expect(masterCopy?.some((byte) => byte !== 0)).toBe(true);
    session.lock();
    expect(masterCopy?.every((byte) => byte === 0)).toBe(true);
    expect(recoveryBytes?.every((byte) => byte === 0)).toBe(true);
    release?.();
    expect(await operation).toBeNull();
    expect(session.error()).toContain('generate a new Recovery Kit');
    expect(session.unlocked()).toBe(false);
  });

  it('does not unlock if recovery finishes after a session change and clears temporary buffers', async () => {
    const { session, api, userState } = setup();
    await session.bootstrap('passphrase');
    const key = await session.generateRecoveryKey();
    session.lock();
    const crypto = TestBed.inject(VaultCryptoService);
    const decrypt = vi.spyOn(crypto, 'decryptEnvelope');
    const derive = vi.spyOn(crypto, 'deriveWrappingKey');
    const originalPut = api.putVaultBootstrap.getMockImplementation();
    api.putVaultBootstrap.mockImplementationOnce(async (token, input) => {
      userState.set(null);
      if (originalPut === undefined) throw new Error('Missing put fixture');
      return originalPut(token, input);
    });
    expect(await session.recoverWithKey(key ?? '', 'new passphrase')).toBe(false);
    expect(session.unlocked()).toBe(false);
    expect(session.getMasterKey()).toBeNull();
    const master = await decrypt.mock.results[0]?.value;
    const wrapping = await derive.mock.results[0]?.value;
    expect(master?.every((byte: number) => byte === 0)).toBe(true);
    expect(wrapping?.every((byte: number) => byte === 0)).toBe(true);
  });

  it('persists and validates the auto-lock preference', () => {
    const { session } = setup();

    session.setAutolockMinutes(5);
    expect(session.autolockMinutes()).toBe(5);
    expect(localStorage.getItem(AUTOLOCK_STORAGE_KEY)).toBe('5');

    session.setAutolockMinutes(0);
    expect(session.autolockMinutes()).toBe(0);
    expect(localStorage.getItem(AUTOLOCK_STORAGE_KEY)).toBe('0');

    expect(() => session.setAutolockMinutes(7)).toThrow(/Invalid auto-lock interval/u);
    expect(localStorage.getItem(AUTOLOCK_STORAGE_KEY)).toBe('0');
  });

  it('auto-locks and zeroes the master key after inactivity timeout', async () => {
    vi.useFakeTimers();
    try {
      const { session } = setup();
      session.setAutolockMinutes(5);
      expect(await session.bootstrap('timeout passphrase')).toBe(true);
      const masterKey = session.getMasterKey();
      expect(masterKey).not.toBeNull();

      await vi.advanceTimersByTimeAsync(4 * 60 * 1000);
      expect(session.unlocked()).toBe(true);

      await vi.advanceTimersByTimeAsync(60 * 1000 + 100);

      expect(session.unlocked()).toBe(false);
      expect(session.getMasterKey()).toBeNull();
      expect(masterKey?.every((byte) => byte === 0)).toBe(true);
      expect(session.lockReason()).toBe('auto');
    } finally {
      vi.useRealTimers();
    }
  });

  it('resets the auto-lock timer on user pointer and key activity', async () => {
    vi.useFakeTimers();
    try {
      const { session } = setup();
      session.setAutolockMinutes(5);
      expect(await session.bootstrap('activity passphrase')).toBe(true);

      await vi.advanceTimersByTimeAsync(4 * 60 * 1000);
      document.dispatchEvent(new Event('pointerdown'));
      await vi.advanceTimersByTimeAsync(4 * 60 * 1000);
      expect(session.unlocked()).toBe(true);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
      await vi.advanceTimersByTimeAsync(4 * 60 * 1000);
      expect(session.unlocked()).toBe(true);

      await vi.advanceTimersByTimeAsync(60 * 1000 + 100);
      expect(session.unlocked()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears copied secrets from the clipboard after 20 seconds when focused', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(async () => undefined);
    try {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      });
      vi.spyOn(document, 'hasFocus').mockReturnValue(true);
      const { session } = setup();
      session.setAutolockMinutes(0);

      const copied = await session.copySecret('copied-secret', 'password');

      expect(copied).toBe(true);
      expect(writeText).toHaveBeenCalledWith('copied-secret');
      expect(session.clipboardLabel()).toBe('password');
      expect(session.clipboardCountdown()).toBe(CLIPBOARD_CLEAR_SECONDS);

      await vi.advanceTimersByTimeAsync(19 * 1000);
      expect(session.clipboardCountdown()).toBe(1);
      expect(writeText).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(1000);
      expect(writeText).toHaveBeenLastCalledWith('');
      expect(session.clipboardLabel()).toBeNull();
      expect(session.clipboardCountdown()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

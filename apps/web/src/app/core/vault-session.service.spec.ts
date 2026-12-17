import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { VaultBootstrapInput, WorkDeskApiClient } from '@workdesk/api-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_CLIENT } from './api-client';
import { AuthService, type AuthUser } from './auth.service';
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

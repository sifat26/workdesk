import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { VaultBootstrapInput, WorkDeskApiClient } from '@workdesk/api-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_CLIENT } from './api-client';
import { AuthService, type AuthUser } from './auth.service';
import { VaultSessionService } from './vault-session.service';

const AUTH_USER: AuthUser = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'vault@example.com',
  deviceId: '22222222-2222-2222-2222-222222222222',
  hasVaultBootstrap: false,
};

function setup() {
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
});

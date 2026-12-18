import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService, type AuthUser } from './auth.service';
import type { LocalItemRecord } from './local-store.service';
import { SyncEngineService } from './sync-engine.service';
import { InvalidUrlError } from './vault-items.service';
import { type LoginSecret, VaultSecretsService } from './vault-secrets.service';
import { VaultSessionService } from './vault-session.service';

const USER: AuthUser = {
  id: 'user-1',
  email: 'vault@example.com',
  deviceId: 'device-1',
  hasVaultBootstrap: true,
};

class FakeStore {
  private readonly items = new Map<string, LocalItemRecord>();
  private readonly outbox = new Map<string, unknown>();
  private readonly meta = new Map<string, string>();

  async listItems(): Promise<LocalItemRecord[]> {
    return [...this.items.values()];
  }

  async getItem(_userId: string, id: string): Promise<LocalItemRecord | null> {
    return this.items.get(id) ?? null;
  }

  async putItem(_userId: string, item: LocalItemRecord): Promise<void> {
    this.items.set(item.id, item);
  }

  async deleteItem(_userId: string, id: string): Promise<void> {
    this.items.delete(id);
  }

  async listOutbox(): Promise<unknown[]> {
    return [...this.outbox.values()];
  }

  async putOutbox(_userId: string, mutation: { id: string }): Promise<void> {
    this.outbox.set(mutation.id, mutation);
  }

  async removeOutbox(_userId: string, id: string): Promise<void> {
    this.outbox.delete(id);
  }

  async getMeta(_userId: string, key: string): Promise<string | null> {
    return this.meta.get(key) ?? null;
  }

  async setMeta(_userId: string, key: string, value: string): Promise<void> {
    this.meta.set(key, value);
  }
}

class JsonVaultSession {
  readonly unlocked = signal(true);
  readonly onLock = vi.fn(() => () => undefined);

  encryptRecord(plaintext: Uint8Array, objectId: string): Promise<string> {
    let binary = '';
    for (const byte of plaintext) binary += String.fromCharCode(byte);
    return Promise.resolve(JSON.stringify({ objectId, payload: btoa(binary) }));
  }

  decryptRecord(envelopeJson: string, objectId: string): Promise<Uint8Array> {
    const parsed = JSON.parse(envelopeJson) as { objectId?: string; payload?: string };
    if (parsed.objectId !== objectId || typeof parsed.payload !== 'string') {
      return Promise.reject(new Error('Decryption failed.'));
    }
    const binary = atob(parsed.payload);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return Promise.resolve(bytes);
  }
}

function setup() {
  const store = new FakeStore();
  const vaultSession = new JsonVaultSession();
  const authStub = {
    status: signal('authenticated' as const),
    user: signal<AuthUser | null>(USER).asReadonly(),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: authStub },
      { provide: VaultSessionService, useValue: vaultSession },
    ],
  });
  const engine = TestBed.inject(SyncEngineService);
  Object.defineProperty(engine, 'store', { value: store });
  const vaultSecrets = TestBed.inject(VaultSecretsService);
  return { engine, store, vaultSecrets, vaultSession };
}

function loginPayload(overrides: Partial<LoginSecret> = {}): LoginSecret {
  return {
    kind: 'login',
    title: 'Example login',
    notes: 'test note',
    tags: ['Work', '#work'],
    customFields: [{ label: 'PIN', value: '1234', sensitive: true }],
    favorite: true,
    passwordHistory: [],
    updatedAt: '2026-12-17T00:00:00Z',
    url: 'https://example.com/login',
    username: 'alice',
    password: 'super-secret-password',
    ...overrides,
  };
}

describe('VaultSecretsService', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('round-trips multiple structured secret kinds through encrypted storage', async () => {
    const { vaultSecrets, store } = setup();

    const login = await vaultSecrets.createSecret(loginPayload());
    const apiKey = await vaultSecrets.createSecret({
      kind: 'api_key',
      title: 'Billing API',
      notes: '',
      tags: ['finance'],
      customFields: [],
      favorite: false,
      passwordHistory: [],
      updatedAt: '',
      provider: 'Stripe',
      key: 'pk_test',
      secret: 'api-secret-value',
    });
    const database = await vaultSecrets.createSecret({
      kind: 'database',
      title: 'Primary DB',
      notes: '',
      tags: [],
      customFields: [],
      favorite: false,
      passwordHistory: [],
      updatedAt: '',
      engine: 'PostgreSQL',
      host: 'db.internal',
      port: '5432',
      database: 'workdesk',
      username: 'workdesk',
      password: 'db-password',
      connectionString: 'postgres://workdesk:db-password@db.internal/workdesk',
    });
    const wifi = await vaultSecrets.createSecret({
      kind: 'wifi',
      title: 'Home Wi-Fi',
      notes: '',
      tags: [],
      customFields: [],
      favorite: false,
      passwordHistory: [],
      updatedAt: '',
      ssid: 'HomeNet',
      password: 'wifi-password',
      security: 'WPA2',
    });
    const recovery = await vaultSecrets.createSecret({
      kind: 'recovery_codes',
      title: 'Recovery',
      notes: '',
      tags: [],
      customFields: [],
      favorite: false,
      passwordHistory: [],
      updatedAt: '',
      service: 'Email',
      codes: ['code-1', 'code-2'],
    });
    const note = await vaultSecrets.createSecret({
      kind: 'note',
      title: 'Legacy-style note',
      notes: '',
      tags: ['note'],
      customFields: [],
      favorite: false,
      passwordHistory: [],
      updatedAt: '',
      content: 'Plain content',
    });

    expect(login.payload.kind).toBe('login');
    if (login.payload.kind === 'login') {
      expect(login.payload.url).toBe('https://example.com/login');
      expect(login.payload.tags).toEqual(['work']);
      expect(login.payload.customFields).toHaveLength(1);
      expect(login.payload.favorite).toBe(true);
    }
    expect(apiKey.payload.kind).toBe('api_key');
    expect(database.payload.kind).toBe('database');
    expect(wifi.payload.kind).toBe('wifi');
    expect(recovery.payload.kind).toBe('recovery_codes');
    if (recovery.payload.kind === 'recovery_codes') {
      expect(recovery.payload.codes).toEqual(['code-1', 'code-2']);
    }
    expect(note.payload.kind).toBe('note');

    await vaultSecrets.refresh();
    expect(vaultSecrets.secrets()).toHaveLength(6);
    const storedRows = await store.listItems();
    expect(storedRows).toHaveLength(6);
    expect(storedRows.every((row) => row.itemType === 'secret')).toBe(true);
    const serializedEnvelopes = storedRows.map((row) => row.envelopeJson).join('\n');
    expect(serializedEnvelopes).not.toContain('super-secret-password');
    expect(serializedEnvelopes).not.toContain('api-secret-value');
    expect(serializedEnvelopes).not.toContain('db-password');
  });

  it('rejects non-http(s) login URLs before saving', async () => {
    const { vaultSecrets, store } = setup();

    await expect(
      vaultSecrets.createSecret(loginPayload({ url: 'javascript:alert(1)' })),
    ).rejects.toBeInstanceOf(InvalidUrlError);
    expect(await store.listItems()).toHaveLength(0);
    expect(vaultSecrets.secrets()).toHaveLength(0);
  });

  it('keeps password history capped at the last five entries when passwords change', async () => {
    const { vaultSecrets } = setup();
    let saved = await vaultSecrets.createSecret(loginPayload({ password: 'pw-0' }));

    for (let index = 1; index <= 6; index += 1) {
      const current = saved.payload;
      if (current.kind !== 'login') throw new Error('Expected login payload');
      saved = await vaultSecrets.updateSecret(saved.id, { ...current, password: `pw-${index}` });
      const history = saved.payload.passwordHistory;
      expect(history.length).toBeLessThanOrEqual(5);
    }

    const history = saved.payload.passwordHistory;
    expect(history).toHaveLength(5);
    expect(history.map((entry) => entry.value)).toEqual(['pw-5', 'pw-4', 'pw-3', 'pw-2', 'pw-1']);
    expect(history.every((entry) => entry.changedAt.length > 0)).toBe(true);
  });

  it('reads legacy Phase 4B secret payloads as note secrets', async () => {
    const { vaultSecrets, store, vaultSession } = setup();
    const envelopeJson = await vaultSession.encryptRecord(
      new TextEncoder().encode(JSON.stringify({ title: 'Legacy note', body: 'old body text' })),
      'legacy-1',
    );
    await store.putItem('user-1', {
      id: 'legacy-1',
      itemType: 'secret',
      revision: 3,
      syncSeq: 3,
      envelopeJson,
      deletedAt: null,
      updatedAt: '2026-12-17T01:00:00Z',
      dirty: false,
    });

    await vaultSecrets.refresh();

    expect(vaultSecrets.secrets()).toHaveLength(1);
    const legacy = vaultSecrets.secrets()[0];
    expect(legacy?.payload.kind).toBe('note');
    if (legacy?.payload.kind === 'note') {
      expect(legacy.payload.title).toBe('Legacy note');
      expect(legacy.payload.content).toBe('old body text');
      expect(legacy.payload.tags).toEqual([]);
    }
  });

  it('skips mail records so they are not shown as secrets or unreadable entries', async () => {
    const { vaultSecrets, store, vaultSession } = setup();
    for (const [id, kind] of [
      ['mail-draft-1', 'mail_draft'],
      ['mail-profile-1', 'smtp_profile'],
      ['mail-history-1', 'mail_history'],
    ] as const) {
      const envelopeJson = await vaultSession.encryptRecord(
        new TextEncoder().encode(JSON.stringify({ kind, title: 'Mail record', html: '<p>x</p>' })),
        id,
      );
      await store.putItem('user-1', {
        id,
        itemType: 'secret',
        revision: 1,
        syncSeq: 1,
        envelopeJson,
        deletedAt: null,
        updatedAt: '2026-12-18T00:00:00Z',
        dirty: false,
      });
    }

    await vaultSecrets.refresh();

    expect(vaultSecrets.secrets()).toHaveLength(0);
    expect(vaultSecrets.unreadable()).toHaveLength(0);
  });

  it('queues a tombstone with the original ciphertext envelope on delete', async () => {
    const { engine, vaultSecrets } = setup();
    const saved = await vaultSecrets.createSecret(loginPayload());
    const queueSpy = vi.spyOn(engine, 'queueMutation');

    await vaultSecrets.deleteSecret(saved);

    expect(queueSpy).toHaveBeenCalledWith({
      id: saved.id,
      itemType: 'secret',
      envelopeJson: saved.envelopeJson,
      deleted: true,
    });
    expect(saved.envelopeJson.length).toBeGreaterThan(0);
    expect(vaultSecrets.secrets()).toHaveLength(0);
  });
});

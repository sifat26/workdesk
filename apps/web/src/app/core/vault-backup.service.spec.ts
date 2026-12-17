import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { encryptEnvelope, generateKey } from '@workdesk/crypto';
import type { WorkDeskApiClient } from '@workdesk/api-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_CLIENT } from './api-client';
import { AuthService, type AuthUser } from './auth.service';
import {
  LOCAL_STORE,
  type LocalItemRecord,
  type LocalStore,
  type OutboxMutation,
} from './local-store.service';
import {
  BACKUP_VERSION,
  BackupValidationError,
  parseBackupJson,
  VaultBackupService,
  type VaultBackupFile,
} from './vault-backup.service';

const USER: AuthUser = {
  id: 'user-1',
  email: 'backup@example.com',
  deviceId: 'device-1',
  hasVaultBootstrap: true,
};

class MemoryStore implements LocalStore {
  readonly items = new Map<string, LocalItemRecord>();
  readonly outbox = new Map<string, OutboxMutation>();
  readonly meta = new Map<string, string>();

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

  async listOutbox(): Promise<OutboxMutation[]> {
    return [...this.outbox.values()];
  }

  async putOutbox(_userId: string, mutation: OutboxMutation): Promise<void> {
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

function setup() {
  const store = new MemoryStore();
  const authStub = {
    status: signal('authenticated' as const),
    user: signal<AuthUser | null>(USER).asReadonly(),
    withAuth: vi.fn(async <T>(operation: (token: string) => Promise<T>) => operation('token-1')),
  };
  const api = {
    getVaultBootstrap: vi.fn(async () => ({
      configured: true,
      vaultKdfSalt: 'opaque-salt',
      vaultKdfParamsJson: '{"algorithm":"argon2id13","opslimit":2,"memlimit":67108864}',
      encryptedVaultKeyJson: '{"v":1,"suite":"xchacha20-poly1305-ietf","ciphertext":"wrapped"}',
    })),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: authStub },
      { provide: API_CLIENT, useValue: api as unknown as WorkDeskApiClient },
      { provide: LOCAL_STORE, useValue: store },
    ],
  });
  const backups = TestBed.inject(VaultBackupService);
  return { api, backups, store };
}

function validBackup(items: VaultBackupFile['items'] = []): VaultBackupFile {
  return {
    version: BACKUP_VERSION,
    exportedAt: '2026-12-17T06:00:00.000Z',
    vaultKdfSalt: 'opaque-salt',
    vaultKdfParamsJson: '{"algorithm":"argon2id13"}',
    encryptedVaultKeyJson: '{"v":1,"ciphertext":"wrapped"}',
    items,
  };
}

describe('VaultBackupService', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('exports only ciphertext envelopes and opaque bootstrap metadata', async () => {
    const { backups, store } = setup();
    const key = await generateKey();
    const envelope = await encryptEnvelope(
      new TextEncoder().encode('super-secret-plaintext-value'),
      key,
      'vault-record',
      { vaultId: USER.id, objectId: 'secret-1', keyId: 'vault-record-key', epoch: 1 },
    );
    const envelopeJson = JSON.stringify(envelope);
    expect(envelopeJson).not.toContain('super-secret-plaintext-value');
    await store.putItem(USER.id, {
      id: 'secret-1',
      itemType: 'secret',
      revision: 2,
      syncSeq: 4,
      envelopeJson,
      deletedAt: null,
      updatedAt: '2026-12-17T05:00:00Z',
      dirty: false,
    });

    const result = await backups.exportBackup();

    expect(result.backup.version).toBe(1);
    expect(result.backup.vaultKdfSalt).toBe('opaque-salt');
    expect(result.backup.items).toHaveLength(1);
    expect(Object.keys(result.backup).sort()).toEqual([
      'encryptedVaultKeyJson',
      'exportedAt',
      'items',
      'vaultKdfParamsJson',
      'vaultKdfSalt',
      'version',
    ]);
    expect(result.backup.items[0]).toEqual({
      id: 'secret-1',
      itemType: 'secret',
      revision: 2,
      envelopeJson,
      deletedAt: null,
      updatedAt: '2026-12-17T05:00:00Z',
    });
    expect(result.json).not.toContain('super-secret-plaintext-value');
    expect(result.json).not.toContain('plaintext');
  });

  it('rejects malformed or structurally invalid backup JSON', () => {
    expect(() => parseBackupJson('not-json')).toThrow(BackupValidationError);
    expect(() => parseBackupJson('null')).toThrow(BackupValidationError);
    expect(() => parseBackupJson(JSON.stringify({ ...validBackup(), version: 99 }))).toThrow(
      BackupValidationError,
    );
    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...validBackup(),
          items: [
            {
              id: 'x',
              itemType: 'unknown',
              revision: 0,
              envelopeJson: '{}',
              deletedAt: null,
              updatedAt: '2026-12-17T00:00:00Z',
            },
          ],
        }),
      ),
    ).toThrow(BackupValidationError);
    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...validBackup(),
          items: [
            {
              id: 'x',
              itemType: 'secret',
              revision: 0,
              envelopeJson: 'raw-text',
              deletedAt: null,
              updatedAt: '2026-12-17T00:00:00Z',
            },
          ],
        }),
      ),
    ).toThrow(BackupValidationError);
    expect(() =>
      parseBackupJson(JSON.stringify({ ...validBackup(), encryptedVaultKeyJson: '[]' })),
    ).toThrow(BackupValidationError);
    expect(() => parseBackupJson(JSON.stringify(validBackup()))).not.toThrow();
  });

  it('imports ciphertext items into the outbox without silently overwriting newer items', async () => {
    const { backups, store } = setup();
    await store.putItem(USER.id, {
      id: 'existing-newer',
      itemType: 'secret',
      revision: 5,
      syncSeq: 9,
      envelopeJson: '{"v":1,"ciphertext":"newer-ciphertext"}',
      deletedAt: null,
      updatedAt: '2026-12-17T07:00:00Z',
      dirty: false,
    });
    const backup = validBackup([
      {
        id: 'imported-item',
        itemType: 'secret',
        revision: 2,
        envelopeJson: '{"v":1,"ciphertext":"backup-ciphertext"}',
        deletedAt: null,
        updatedAt: '2026-12-17T05:00:00Z',
      },
      {
        id: 'existing-newer',
        itemType: 'secret',
        revision: 2,
        envelopeJson: '{"v":1,"ciphertext":"older-backup-ciphertext"}',
        deletedAt: null,
        updatedAt: '2026-12-17T05:00:00Z',
      },
    ]);

    const first = await backups.importBackupText(JSON.stringify(backup));

    expect(first).toEqual({ imported: 1, skipped: 1, total: 2 });
    expect(store.outbox.get('imported-item')).toMatchObject({
      expectedRevision: 0,
      envelopeJson: '{"v":1,"ciphertext":"backup-ciphertext"}',
      deleted: false,
    });
    expect(store.items.get('imported-item')?.envelopeJson).toBe(
      '{"v":1,"ciphertext":"backup-ciphertext"}',
    );
    expect(store.items.get('existing-newer')?.revision).toBe(5);
    expect(store.items.get('existing-newer')?.envelopeJson).toBe(
      '{"v":1,"ciphertext":"newer-ciphertext"}',
    );
    expect(store.outbox.has('existing-newer')).toBe(false);

    const second = await backups.importBackupText(JSON.stringify(backup));
    expect(second.imported).toBe(0);
    expect(second.skipped).toBe(2);
  });

  it('rejects importing malformed JSON without touching local state', async () => {
    const { backups, store } = setup();

    await expect(backups.importBackupText('{broken')).rejects.toBeInstanceOf(BackupValidationError);
    expect(store.items.size).toBe(0);
    expect(store.outbox.size).toBe(0);
  });
});

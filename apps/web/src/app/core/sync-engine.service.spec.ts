import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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
import { SyncEngineService } from './sync-engine.service';

const USER: AuthUser = {
  id: 'user-1',
  email: 'sync@example.com',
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
    user: signal<AuthUser | null>(USER).asReadonly(),
    withAuth: vi.fn(async <T>(operation: (token: string) => Promise<T>) => operation('token-1')),
  };
  const api = {
    pushSync: vi.fn(),
    getSyncChanges: vi.fn(),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: authStub },
      { provide: API_CLIENT, useValue: api as unknown as WorkDeskApiClient },
      { provide: LOCAL_STORE, useValue: store },
    ],
  });
  const engine = TestBed.inject(SyncEngineService);
  return { api, authStub, engine, store };
}

describe('SyncEngineService', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('queues ciphertext mutations locally while offline without calling the API', async () => {
    const { api, engine, store } = setup();

    const item = await engine.queueMutation({
      id: 'item-1',
      itemType: 'note',
      envelopeJson: '{"v":1,"ciphertext":"opaque"}',
    });

    expect(item.dirty).toBe(true);
    expect(item.revision).toBe(0);
    expect(store.items.get('item-1')).toEqual(item);
    expect(store.outbox.get('item-1')).toMatchObject({
      id: 'item-1',
      expectedRevision: 0,
      envelopeJson: '{"v":1,"ciphertext":"opaque"}',
      deleted: false,
    });
    expect(engine.pendingCount()).toBe(1);
    expect(engine.items()).toHaveLength(1);
    expect(api.pushSync).not.toHaveBeenCalled();
    expect(api.getSyncChanges).not.toHaveBeenCalled();
  });

  it('pushes the outbox, applies results and clears pending mutations', async () => {
    const { api, engine, store } = setup();
    await engine.queueMutation({
      id: 'item-1',
      itemType: 'note',
      envelopeJson: '{"v":1,"ciphertext":"opaque"}',
    });
    api.pushSync.mockResolvedValue({
      applied: [
        {
          id: 'item-1',
          itemType: 'note',
          revision: 1,
          syncSeq: 1,
          envelopeJson: '{"v":1,"ciphertext":"opaque"}',
          deletedAt: null,
          updatedAt: '2026-12-17T05:00:00Z',
        },
      ],
      conflicts: [],
      serverCursor: 1,
    });
    api.getSyncChanges.mockResolvedValue({ items: [], nextCursor: 1, hasMore: false });

    await engine.syncNow();

    expect(api.pushSync).toHaveBeenCalledTimes(1);
    expect(api.pushSync).toHaveBeenCalledWith('token-1', [
      {
        id: 'item-1',
        itemType: 'note',
        expectedRevision: 0,
        envelopeJson: '{"v":1,"ciphertext":"opaque"}',
        deleted: false,
      },
    ]);
    expect(store.outbox.size).toBe(0);
    expect(store.items.get('item-1')).toMatchObject({
      revision: 1,
      syncSeq: 1,
      dirty: false,
      deletedAt: null,
    });
    expect(engine.pendingCount()).toBe(0);
    expect(engine.lastSyncedAt()).not.toBeNull();
    expect(engine.error()).toBeNull();
  });

  it('pulls delta pages, merges items and advances the sync cursor', async () => {
    const { api, engine, store } = setup();
    store.meta.set('syncCursor', '2');
    api.getSyncChanges
      .mockResolvedValueOnce({
        items: [
          {
            id: 'remote-1',
            itemType: 'note',
            revision: 2,
            syncSeq: 3,
            envelopeJson: '{"v":1,"ciphertext":"remote-one"}',
            deletedAt: null,
            createdAt: '2026-12-17T05:00:00Z',
            updatedAt: '2026-12-17T05:00:00Z',
          },
        ],
        nextCursor: 3,
        hasMore: true,
      })
      .mockResolvedValueOnce({
        items: [
          {
            id: 'remote-2',
            itemType: 'secret',
            revision: 1,
            syncSeq: 5,
            envelopeJson: '{"v":1,"ciphertext":"remote-two"}',
            deletedAt: '2026-12-17T05:05:00Z',
            createdAt: '2026-12-17T05:00:00Z',
            updatedAt: '2026-12-17T05:05:00Z',
          },
        ],
        nextCursor: 5,
        hasMore: false,
      });

    await engine.syncNow();

    expect(api.pushSync).not.toHaveBeenCalled();
    expect(api.getSyncChanges).toHaveBeenNthCalledWith(1, 'token-1', { since: 2, limit: 200 });
    expect(api.getSyncChanges).toHaveBeenNthCalledWith(2, 'token-1', { since: 3, limit: 200 });
    expect(store.meta.get('syncCursor')).toBe('5');
    expect(store.items.get('remote-1')).toMatchObject({
      revision: 2,
      syncSeq: 3,
      dirty: false,
      envelopeJson: '{"v":1,"ciphertext":"remote-one"}',
    });
    expect(store.items.get('remote-2')).toMatchObject({
      itemType: 'secret',
      revision: 1,
      syncSeq: 5,
      deletedAt: '2026-12-17T05:05:00Z',
    });
    expect(engine.items()).toHaveLength(2);
    expect(engine.lastSyncedAt()).not.toBeNull();
  });

  it('preserves push conflicts without overwriting local or server data', async () => {
    const { api, engine, store } = setup();
    await engine.queueMutation({
      id: 'item-1',
      itemType: 'note',
      envelopeJson: '{"v":1,"ciphertext":"local"}',
    });
    api.pushSync.mockResolvedValue({
      applied: [],
      conflicts: [
        {
          id: 'item-1',
          revision: 4,
          envelopeJson: '{"v":1,"ciphertext":"server"}',
          deletedAt: null,
        },
      ],
      serverCursor: 4,
    });
    api.getSyncChanges.mockResolvedValue({ items: [], nextCursor: 4, hasMore: false });

    await engine.syncNow();

    expect(engine.conflicts()).toHaveLength(1);
    expect(engine.conflicts()[0]).toMatchObject({
      id: 'item-1',
      serverRevision: 4,
      serverEnvelopeJson: '{"v":1,"ciphertext":"server"}',
      localEnvelopeJson: '{"v":1,"ciphertext":"local"}',
      localDeleted: false,
    });
    expect(store.items.get('item-1')?.envelopeJson).toBe('{"v":1,"ciphertext":"local"}');
    expect(store.items.get('item-1')?.dirty).toBe(true);
    expect(store.outbox.has('item-1')).toBe(true);
    expect(engine.pendingCount()).toBe(1);

    await engine.resolveConflictKeepServer('item-1');

    expect(engine.conflicts()).toHaveLength(0);
    expect(store.outbox.has('item-1')).toBe(false);
    expect(store.items.get('item-1')).toMatchObject({
      revision: 4,
      envelopeJson: '{"v":1,"ciphertext":"server"}',
      dirty: false,
    });
  });

  it('resolves a conflict by rebasing the local mutation onto the server revision', async () => {
    const { api, engine, store } = setup();
    await engine.queueMutation({
      id: 'item-1',
      itemType: 'note',
      envelopeJson: '{"v":1,"ciphertext":"local"}',
    });
    api.pushSync
      .mockResolvedValueOnce({
        applied: [],
        conflicts: [
          {
            id: 'item-1',
            revision: 4,
            envelopeJson: '{"v":1,"ciphertext":"server"}',
            deletedAt: null,
          },
        ],
        serverCursor: 4,
      })
      .mockResolvedValueOnce({
        applied: [
          {
            id: 'item-1',
            itemType: 'note',
            revision: 5,
            syncSeq: 5,
            envelopeJson: '{"v":1,"ciphertext":"local"}',
            deletedAt: null,
            updatedAt: '2026-12-17T05:10:00Z',
          },
        ],
        conflicts: [],
        serverCursor: 5,
      });
    api.getSyncChanges.mockResolvedValue({ items: [], nextCursor: 5, hasMore: false });

    await engine.syncNow();
    await engine.resolveConflictOverwriteLocal('item-1');

    expect(api.pushSync).toHaveBeenCalledTimes(2);
    expect(api.pushSync.mock.calls[1]?.[1]).toEqual([
      {
        id: 'item-1',
        itemType: 'note',
        expectedRevision: 4,
        envelopeJson: '{"v":1,"ciphertext":"local"}',
        deleted: false,
      },
    ]);
    expect(engine.conflicts()).toHaveLength(0);
    expect(store.outbox.size).toBe(0);
    expect(store.items.get('item-1')).toMatchObject({ revision: 5, dirty: false });
  });
});

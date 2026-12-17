import { inject, Injectable, signal } from '@angular/core';
import { ApiError, type SyncMutationInput } from '@workdesk/api-client';
import { API_CLIENT } from './api-client';
import { AuthService } from './auth.service';
import {
  LOCAL_STORE,
  type LocalItemRecord,
  type LocalStore,
  type OutboxMutation,
} from './local-store.service';

const MAX_PUSH_BATCH = 100;
const PULL_PAGE_LIMIT = 200;
const SYNC_CURSOR_KEY = 'syncCursor';
const RETRYABLE_AUTH_MESSAGE = 'Authentication is required to sync.';

export interface QueueMutationInput {
  readonly id: string;
  readonly itemType: string;
  readonly envelopeJson: string;
  readonly deleted?: boolean;
}

export interface SyncConflictRecord {
  readonly id: string;
  readonly itemType: string;
  readonly serverRevision: number;
  readonly serverEnvelopeJson: string | null;
  readonly serverDeletedAt: string | null;
  readonly localEnvelopeJson: string;
  readonly localDeleted: boolean;
}

function mergeConflicts(
  existing: readonly SyncConflictRecord[],
  incoming: readonly SyncConflictRecord[],
): SyncConflictRecord[] {
  const merged = new Map<string, SyncConflictRecord>();
  for (const conflict of existing) merged.set(conflict.id, conflict);
  for (const conflict of incoming) merged.set(conflict.id, conflict);
  return [...merged.values()];
}

function describeSyncError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Your session expired. Sign in again to sync.';
    return 'The sync request failed. Please try again.';
  }
  if (error instanceof Error && error.message === RETRYABLE_AUTH_MESSAGE) return error.message;
  return 'Sync failed. Check your connection and try again.';
}

@Injectable({ providedIn: 'root' })
export class SyncEngineService {
  private readonly auth = inject(AuthService);
  private readonly api = inject(API_CLIENT);
  private readonly store: LocalStore = inject(LOCAL_STORE);
  private syncPromise: Promise<void> | null = null;

  readonly syncing = signal(false);
  readonly lastSyncedAt = signal<string | null>(null);
  readonly pendingCount = signal(0);
  readonly conflicts = signal<readonly SyncConflictRecord[]>([]);
  readonly error = signal<string | null>(null);
  readonly items = signal<readonly LocalItemRecord[]>([]);

  async loadLocalState(): Promise<void> {
    const user = this.auth.user();
    if (user === null) {
      this.items.set([]);
      this.pendingCount.set(0);
      return;
    }
    await this.refreshLocalState(user.id);
  }

  async queueMutation(input: QueueMutationInput): Promise<LocalItemRecord> {
    const userId = this.requireUserId();
    const [existing, outbox] = await Promise.all([
      this.store.getItem(userId, input.id),
      this.store.listOutbox(userId),
    ]);
    const existingOutbox = outbox.find((mutation) => mutation.id === input.id);
    const now = new Date().toISOString();
    const deleted = input.deleted ?? false;
    const baseRevision = existingOutbox?.expectedRevision ?? existing?.revision ?? 0;
    const item: LocalItemRecord = {
      id: input.id,
      itemType: input.itemType,
      revision: existing?.revision ?? 0,
      syncSeq: existing?.syncSeq ?? 0,
      envelopeJson: input.envelopeJson,
      deletedAt: deleted ? (existing?.deletedAt ?? now) : null,
      updatedAt: now,
      dirty: true,
    };
    const mutation: OutboxMutation = {
      id: input.id,
      itemType: input.itemType,
      expectedRevision: baseRevision,
      envelopeJson: input.envelopeJson,
      deleted,
      queuedAt: now,
    };
    await this.store.putItem(userId, item);
    await this.store.putOutbox(userId, mutation);
    await this.refreshLocalState(userId);
    return item;
  }

  syncNow(): Promise<void> {
    if (this.syncPromise === null) {
      this.syncPromise = this.performSync().finally(() => {
        this.syncPromise = null;
      });
    }
    return this.syncPromise;
  }

  async resolveConflictKeepServer(id: string): Promise<void> {
    const userId = this.requireUserId();
    const conflict = this.conflicts().find((candidate) => candidate.id === id);
    if (conflict === undefined) return;
    if (conflict.serverRevision === 0 && conflict.serverEnvelopeJson === null) {
      await this.store.deleteItem(userId, id);
    } else {
      const existing = await this.store.getItem(userId, id);
      const serverRecord: LocalItemRecord = {
        id: conflict.id,
        itemType: conflict.itemType,
        revision: conflict.serverRevision,
        syncSeq: existing?.syncSeq ?? 0,
        envelopeJson: conflict.serverEnvelopeJson ?? existing?.envelopeJson ?? '',
        deletedAt: conflict.serverDeletedAt,
        updatedAt: new Date().toISOString(),
        dirty: false,
      };
      await this.store.putItem(userId, serverRecord);
    }
    await this.store.removeOutbox(userId, id);
    this.removeConflict(id);
    await this.refreshLocalState(userId);
  }

  async resolveConflictOverwriteLocal(id: string): Promise<void> {
    const userId = this.requireUserId();
    const conflict = this.conflicts().find((candidate) => candidate.id === id);
    if (conflict === undefined) return;
    const outbox = await this.store.listOutbox(userId);
    const mutation = outbox.find((candidate) => candidate.id === id);
    if (mutation === undefined) {
      this.removeConflict(id);
      return;
    }
    await this.store.putOutbox(userId, {
      ...mutation,
      expectedRevision: conflict.serverRevision,
    });
    const existing = await this.store.getItem(userId, id);
    if (existing !== null) {
      await this.store.putItem(userId, {
        ...existing,
        revision: conflict.serverRevision,
        dirty: true,
      });
    }
    this.removeConflict(id);
    await this.syncNow();
  }

  private async performSync(): Promise<void> {
    const userId = this.requireUserId();
    if (this.syncing()) return;
    this.syncing.set(true);
    this.error.set(null);
    try {
      const outbox = (await this.store.listOutbox(userId)).sort((left, right) =>
        left.queuedAt.localeCompare(right.queuedAt),
      );
      for (let offset = 0; offset < outbox.length; offset += MAX_PUSH_BATCH) {
        const batch = outbox.slice(offset, offset + MAX_PUSH_BATCH);
        if (batch.length === 0) continue;
        const mutations: SyncMutationInput[] = batch.map((mutation) => ({
          id: mutation.id,
          itemType: mutation.itemType,
          expectedRevision: mutation.expectedRevision,
          envelopeJson: mutation.envelopeJson,
          deleted: mutation.deleted,
        }));
        const result = await this.auth.withAuth((token) => this.api.pushSync(token, mutations));
        for (const applied of result.applied) {
          const record: LocalItemRecord = {
            id: applied.id,
            itemType: applied.itemType,
            revision: applied.revision,
            syncSeq: applied.syncSeq,
            envelopeJson: applied.envelopeJson,
            deletedAt: applied.deletedAt,
            updatedAt: applied.updatedAt,
            dirty: false,
          };
          await this.store.putItem(userId, record);
          await this.store.removeOutbox(userId, applied.id);
          this.removeConflict(applied.id);
        }
        const newConflicts: SyncConflictRecord[] = [];
        for (const conflict of result.conflicts) {
          const localMutation = batch.find((mutation) => mutation.id === conflict.id);
          if (localMutation === undefined) continue;
          newConflicts.push({
            id: conflict.id,
            itemType: localMutation.itemType,
            serverRevision: conflict.revision,
            serverEnvelopeJson: conflict.envelopeJson,
            serverDeletedAt: conflict.deletedAt,
            localEnvelopeJson: localMutation.envelopeJson,
            localDeleted: localMutation.deleted,
          });
        }
        if (newConflicts.length > 0) {
          this.conflicts.update((existing) => mergeConflicts(existing, newConflicts));
        }
      }

      const pendingIds = new Set(
        (await this.store.listOutbox(userId)).map((mutation) => mutation.id),
      );
      let cursor = await this.readCursor(userId);
      for (;;) {
        const page = await this.auth.withAuth((token) =>
          this.api.getSyncChanges(token, { since: cursor, limit: PULL_PAGE_LIMIT }),
        );
        for (const remote of page.items) {
          if (pendingIds.has(remote.id)) continue;
          const existing = await this.store.getItem(userId, remote.id);
          const record: LocalItemRecord = {
            id: remote.id,
            itemType: remote.itemType,
            revision: remote.revision,
            syncSeq: remote.syncSeq,
            envelopeJson: remote.envelopeJson,
            deletedAt: remote.deletedAt,
            updatedAt: remote.updatedAt,
            dirty: false,
          };
          if (
            existing === null ||
            existing.dirty === false ||
            existing.revision !== record.revision ||
            existing.envelopeJson !== record.envelopeJson
          ) {
            await this.store.putItem(userId, record);
          }
        }
        const previousCursor = cursor;
        const nextCursor = Number(page.nextCursor);
        if (Number.isFinite(nextCursor) && nextCursor >= previousCursor) {
          cursor = nextCursor;
          await this.store.setMeta(userId, SYNC_CURSOR_KEY, String(cursor));
        }
        if (!page.hasMore) break;
        if (!Number.isFinite(nextCursor) || nextCursor <= previousCursor) break;
      }

      this.lastSyncedAt.set(new Date().toISOString());
      await this.refreshLocalState(userId);
    } catch (error) {
      this.error.set(describeSyncError(error));
    } finally {
      this.syncing.set(false);
    }
  }

  private async refreshLocalState(userId: string): Promise<void> {
    const [items, outbox] = await Promise.all([
      this.store.listItems(userId),
      this.store.listOutbox(userId),
    ]);
    this.items.set([...items].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)));
    this.pendingCount.set(outbox.length);
  }

  private async readCursor(userId: string): Promise<number> {
    const stored = await this.store.getMeta(userId, SYNC_CURSOR_KEY);
    const cursor = Number(stored ?? '0');
    return Number.isFinite(cursor) && cursor >= 0 ? cursor : 0;
  }

  private removeConflict(id: string): void {
    this.conflicts.update((existing) => existing.filter((conflict) => conflict.id !== id));
  }

  private requireUserId(): string {
    const user = this.auth.user();
    if (user === null) throw new Error(RETRYABLE_AUTH_MESSAGE);
    return user.id;
  }
}

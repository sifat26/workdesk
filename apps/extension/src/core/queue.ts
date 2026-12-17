import type { CaptureDraft } from './payloads.js';

export const PENDING_QUEUE_KEY = 'workdesk_pending_captures';

export interface StorageAreaLike {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCaptureDraft(value: unknown): value is CaptureDraft {
  if (!isRecord(value)) return false;
  if (typeof value['id'] !== 'string' || typeof value['createdAt'] !== 'string') return false;
  if (typeof value['kind'] !== 'string') return false;
  if (value['kind'] === 'note') return isRecord(value['note']);
  if (value['kind'] === 'link') return isRecord(value['link']);
  if (value['kind'] === 'task') return isRecord(value['task']);
  return false;
}

export function enqueueDraft(queue: readonly CaptureDraft[], draft: CaptureDraft): CaptureDraft[] {
  if (queue.some((entry) => entry.id === draft.id)) {
    return queue.map((entry) => (entry.id === draft.id ? draft : entry));
  }
  if (draft.dedupKey !== null) {
    const existing = queue.find((entry) => entry.dedupKey === draft.dedupKey);
    if (existing !== undefined) {
      return queue.map((entry) =>
        entry.dedupKey === draft.dedupKey ? { ...draft, id: existing.id } : entry,
      );
    }
  }
  return [...queue, draft];
}

export class PendingQueueStore {
  private readonly storage: StorageAreaLike;

  constructor(storage: StorageAreaLike) {
    this.storage = storage;
  }

  async list(): Promise<CaptureDraft[]> {
    const stored = await this.storage.get(PENDING_QUEUE_KEY);
    const raw = stored[PENDING_QUEUE_KEY];
    if (!Array.isArray(raw)) return [];
    return raw.filter((entry): entry is CaptureDraft => isCaptureDraft(entry));
  }

  async add(draft: CaptureDraft): Promise<CaptureDraft[]> {
    const queue = enqueueDraft(await this.list(), draft);
    await this.storage.set({ [PENDING_QUEUE_KEY]: queue });
    return queue;
  }

  async remove(ids: readonly string[]): Promise<CaptureDraft[]> {
    const idSet = new Set(ids);
    const remaining = (await this.list()).filter((entry) => !idSet.has(entry.id));
    await this.storage.set({ [PENDING_QUEUE_KEY]: remaining });
    return remaining;
  }

  async clear(): Promise<void> {
    await this.storage.set({ [PENDING_QUEUE_KEY]: [] });
  }
}

export interface FlushResult {
  readonly flushed: number;
  readonly remaining: readonly CaptureDraft[];
}

export async function flushQueue(
  store: PendingQueueStore,
  push: (draft: CaptureDraft) => Promise<void>,
): Promise<FlushResult> {
  const queue = await store.list();
  const flushedIds: string[] = [];
  for (const draft of queue) {
    try {
      await push(draft);
      flushedIds.push(draft.id);
    } catch {
      break;
    }
  }
  if (flushedIds.length > 0) await store.remove(flushedIds);
  return { flushed: flushedIds.length, remaining: await store.list() };
}

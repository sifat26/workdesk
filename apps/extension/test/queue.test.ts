import assert from 'node:assert/strict';
import test from 'node:test';
import { createLinkDraft, createNoteDraft, type CaptureDraft } from '../src/core/payloads.js';
import {
  enqueueDraft,
  flushQueue,
  PENDING_QUEUE_KEY,
  PendingQueueStore,
  type StorageAreaLike,
} from '../src/core/queue.js';

class MemoryStorage implements StorageAreaLike {
  readonly data = new Map<string, unknown>();

  async get(key: string): Promise<Record<string, unknown>> {
    return { [key]: this.data.get(key) };
  }

  async set(items: Record<string, unknown>): Promise<void> {
    for (const [key, value] of Object.entries(items)) this.data.set(key, value);
  }
}

const NOW = '2026-12-17T06:00:00Z';

test('queue persists captures through the storage area across store instances', async () => {
  const storage = new MemoryStorage();
  const firstStore = new PendingQueueStore(storage);
  const draft = createLinkDraft(
    { url: 'https://example.com', title: 'Example' },
    { id: 'cap-1', now: NOW, dedupKey: 'page:https://example.com/' },
  );

  const afterAdd = await firstStore.add(draft);
  assert.equal(afterAdd.length, 1);
  assert.ok(storage.data.has(PENDING_QUEUE_KEY));

  const secondStore = new PendingQueueStore(storage);
  const listed = await secondStore.list();
  assert.deepEqual(listed, [draft]);
});

test('queue deduplicates by id and by dedupKey while keeping distinct captures', async () => {
  const storage = new MemoryStorage();
  const store = new PendingQueueStore(storage);

  const first = createLinkDraft(
    { url: 'https://example.com/a', title: 'First title' },
    { id: 'link-a', now: NOW, dedupKey: 'link:https://example.com/a' },
  );
  const duplicateDedupKey = createLinkDraft(
    { url: 'https://example.com/a', title: 'Updated title' },
    { id: 'link-a2', now: NOW, dedupKey: 'link:https://example.com/a' },
  );
  const replacementById = createNoteDraft(
    { title: 'By id', markdown: 'body' },
    { id: 'link-a', now: NOW, dedupKey: null },
  );
  const distinct = createNoteDraft(
    { title: 'Distinct', markdown: 'other' },
    { id: 'note-2', now: NOW, dedupKey: null },
  );

  const afterFirst = await store.add(first);
  assert.equal(afterFirst.length, 1);

  const afterDedupKey = await store.add(duplicateDedupKey);
  assert.equal(afterDedupKey.length, 1);
  assert.equal(afterDedupKey[0]?.id, 'link-a');
  assert.equal(
    afterDedupKey[0]?.kind === 'link' ? afterDedupKey[0].link.title : null,
    'Updated title',
  );

  const afterId = enqueueDraft(afterDedupKey, replacementById);
  assert.equal(afterId.length, 1);
  assert.equal(afterId[0]?.kind, 'note');

  const afterDistinct = await store.add(distinct);
  assert.equal(afterDistinct.length, 2);
  assert.deepEqual(
    afterDistinct.map((entry) => entry.id),
    ['link-a', 'note-2'],
  );
});

test('queue ignores malformed entries from storage', async () => {
  const storage = new MemoryStorage();
  const valid = createNoteDraft({ title: 'Valid', markdown: 'ok' }, { id: 'valid-1', now: NOW });
  storage.data.set(PENDING_QUEUE_KEY, [{ broken: true }, 'nope', valid]);

  const listed = await new PendingQueueStore(storage).list();

  assert.deepEqual(listed, [valid]);
});

test('flushQueue pushes in order, removes successes and stops at the first failure', async () => {
  const storage = new MemoryStorage();
  const store = new PendingQueueStore(storage);
  const first = createNoteDraft({ title: 'One', markdown: '1' }, { id: 'one', now: NOW });
  const second = createNoteDraft({ title: 'Two', markdown: '2' }, { id: 'two', now: NOW });
  const third = createNoteDraft({ title: 'Three', markdown: '3' }, { id: 'three', now: NOW });
  await store.add(first);
  await store.add(second);
  await store.add(third);

  const pushed: string[] = [];
  const partial = await flushQueue(store, async (draft: CaptureDraft) => {
    pushed.push(draft.id);
    if (draft.id === 'two') throw new Error('offline');
  });

  assert.deepEqual(pushed, ['one', 'two']);
  assert.equal(partial.flushed, 1);
  assert.deepEqual(
    partial.remaining.map((entry) => entry.id),
    ['two', 'three'],
  );
  assert.deepEqual(
    (await store.list()).map((entry) => entry.id),
    ['two', 'three'],
  );

  const allPushed: string[] = [];
  const complete = await flushQueue(store, async (draft: CaptureDraft) => {
    allPushed.push(draft.id);
  });
  assert.deepEqual(allPushed, ['two', 'three']);
  assert.equal(complete.flushed, 2);
  assert.deepEqual(complete.remaining, []);
  assert.deepEqual(await store.list(), []);
});

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService, type AuthUser } from './auth.service';
import type { LocalItemRecord } from './local-store.service';
import { SyncEngineService } from './sync-engine.service';
import {
  buildNextRecurringTaskInput,
  calculateNextDueDate,
  InvalidUrlError,
  isSafeHttpUrl,
  MAX_NOTE_ATTACHMENTS,
  normalizeTags,
  parseTagsInput,
  validateHttpUrl,
  validateNoteAttachment,
  VaultItemsService,
  type NoteAttachment,
  type TaskPayload,
} from './vault-items.service';
import { VaultSessionService } from './vault-session.service';

const USER: AuthUser = {
  id: 'user-1',
  email: 'items@example.com',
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
  private readonly key = new TextEncoder().encode('unit-test-record-key');

  encryptRecord(plaintext: Uint8Array, objectId: string): Promise<string> {
    const envelope = {
      v: 1,
      objectId,
      payload: btoa(String.fromCharCode(...plaintext)),
    };
    return Promise.resolve(JSON.stringify(envelope));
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

  getKey(): Uint8Array {
    return this.key;
  }
}

function setup() {
  const store = new FakeStore();
  const vaultSession = new JsonVaultSession();
  const userSignal = signal<AuthUser | null>(USER);
  const authStub = { status: signal('authenticated' as const), user: userSignal.asReadonly() };

  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: authStub },
      { provide: VaultSessionService, useValue: vaultSession },
    ],
  });
  const engine = TestBed.inject(SyncEngineService);
  Object.defineProperty(engine, 'store', { value: store });
  const vaultItems = TestBed.inject(VaultItemsService);
  return { engine, store, userSignal, vaultItems, vaultSession };
}

describe('VaultItemsService', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('encrypts, saves, lists and soft-deletes typed note, link and task payloads', async () => {
    const { engine, vaultItems, store } = setup();

    const note = await vaultItems.createNote({
      title: '  Architecture notes  ',
      markdown: '# Hello',
      tags: ['Work', '#work', 'Ideas'],
      pinned: true,
    });
    const link = await vaultItems.createLink({
      title: 'WorkDesk docs',
      url: 'https://example.com/docs?x=1',
      description: 'Reference',
      tags: ['docs'],
      favorite: true,
    });
    const task = await vaultItems.createTask({
      title: 'Ship Phase 5A',
      notes: 'Encrypted modules',
      status: 'doing',
      priority: 'high',
      dueDate: '2026-12-20',
      tags: ['release'],
    });

    expect(note.payload.title).toBe('Architecture notes');
    expect(note.payload.tags).toEqual(['work', 'ideas']);
    expect(note.payload.pinned).toBe(true);
    expect(link.payload.url).toBe('https://example.com/docs?x=1');
    expect(task.payload.status).toBe('doing');
    expect(task.payload.priority).toBe('high');
    expect(vaultItems.notes()).toHaveLength(1);
    expect(vaultItems.links()).toHaveLength(1);
    expect(vaultItems.tasks()).toHaveLength(1);
    await expect(store.listItems()).resolves.toHaveLength(3);

    for (const raw of await store.listItems()) {
      expect(raw.envelopeJson).not.toContain('Architecture notes');
      expect(raw.envelopeJson).not.toContain('Example.com');
      expect(raw.envelopeJson).not.toContain('Ship Phase 5A');
    }

    const updated = await vaultItems.updateNote(note.id, {
      ...note.payload,
      title: 'Architecture notes v2',
      pinned: false,
    });
    expect(updated.payload.title).toBe('Architecture notes v2');
    expect(updated.payload.pinned).toBe(false);

    const queueSpy = vi.spyOn(engine, 'queueMutation');
    await vaultItems.deleteItem(link);
    expect(queueSpy).toHaveBeenCalledWith({
      id: link.id,
      itemType: 'link',
      envelopeJson: link.envelopeJson,
      deleted: true,
    });
    expect(link.envelopeJson.length).toBeGreaterThan(0);
    expect(vaultItems.links()).toHaveLength(0);
    const remaining = (await store.listItems()).filter((row) => row.deletedAt === null);
    expect(remaining).toHaveLength(2);
  });

  it('flags unreadable items without breaking the remaining list', async () => {
    const { vaultItems, store } = setup();
    await store.putItem('user-1', {
      id: 'broken',
      itemType: 'note',
      revision: 1,
      syncSeq: 1,
      envelopeJson: '{"objectId":"broken","payload":"%%%"}',
      deletedAt: null,
      updatedAt: '2026-12-17T00:00:00Z',
      dirty: false,
    });
    await vaultItems.createNote({
      title: 'Readable',
      markdown: 'ok',
      tags: [],
      pinned: false,
    });

    await vaultItems.refresh();

    expect(vaultItems.notes()).toHaveLength(1);
    expect(vaultItems.notes()[0]?.payload.title).toBe('Readable');
    expect(vaultItems.unreadable()).toHaveLength(1);
    expect(vaultItems.unreadable()[0]?.id).toBe('broken');
  });

  it('rejects non-http(s) URLs and validates safe URLs strictly', () => {
    const { vaultItems } = setup();

    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,hi')).toBe(false);
    expect(isSafeHttpUrl('ftp://example.com/file')).toBe(false);
    expect(isSafeHttpUrl('not a url')).toBe(false);
    expect(isSafeHttpUrl('https://example.com')).toBe(true);
    expect(validateHttpUrl('http://localhost:3000/path')?.toString()).toBe(
      'http://localhost:3000/path',
    );

    expect(() =>
      vaultItems.createLink({
        title: 'Bad',
        url: 'javascript:alert(1)',
        description: '',
        tags: [],
        favorite: false,
      }),
    ).toThrow(InvalidUrlError);

    expect(normalizeTags([' #Work ', 'work', 'ideas'])).toEqual(['work', 'ideas']);
    expect(parseTagsInput('a, #B\nc')).toEqual(['a', 'b', 'c']);
  });

  it('persists task subtasks, recurrence and project fields', async () => {
    const { vaultItems, store } = setup();
    const created = await vaultItems.createTask({
      title: 'Launch checklist',
      notes: 'Encrypted task',
      status: 'todo',
      priority: 'high',
      dueDate: '2026-12-20',
      tags: ['Work'],
      subtasks: [
        { id: 'sub-1', title: 'Write plan', done: false },
        { id: 'sub-2', title: 'Review', done: true },
      ],
      recurrence: 'weekly',
      project: 'Launch',
    });

    expect(created.payload.subtasks).toEqual([
      { id: 'sub-1', title: 'Write plan', done: false },
      { id: 'sub-2', title: 'Review', done: true },
    ]);
    expect(created.payload.recurrence).toBe('weekly');
    expect(created.payload.project).toBe('Launch');

    const updated = await vaultItems.updateTask(created.id, {
      ...created.payload,
      subtasks: created.payload.subtasks.map((subtask) =>
        subtask.id === 'sub-1' ? { ...subtask, done: true } : subtask,
      ),
    });
    expect(updated.payload.subtasks.map((subtask) => subtask.done)).toEqual([true, true]);
    await vaultItems.refresh();
    expect(vaultItems.tasks()[0]?.payload.subtasks[0]?.done).toBe(true);
    const rows = await store.listItems();
    expect(rows[0]?.envelopeJson).not.toContain('Write plan');
  });

  it('defaults missing subtask, recurrence and project fields on legacy task payloads', async () => {
    const { vaultItems, store, vaultSession } = setup();
    const legacyPayload = {
      title: 'Legacy task',
      notes: 'Old format',
      status: 'done',
      priority: 'low',
      dueDate: null,
      tags: ['old'],
      updatedAt: '2026-12-17T00:00:00Z',
    };
    const envelopeJson = await vaultSession.encryptRecord(
      new TextEncoder().encode(JSON.stringify(legacyPayload)),
      'legacy-task',
    );
    await store.putItem('user-1', {
      id: 'legacy-task',
      itemType: 'task',
      revision: 1,
      syncSeq: 1,
      envelopeJson,
      deletedAt: null,
      updatedAt: '2026-12-17T01:00:00Z',
      dirty: false,
    });

    await vaultItems.refresh();

    const task = vaultItems.tasks()[0];
    expect(task?.payload.title).toBe('Legacy task');
    expect(task?.payload.subtasks).toEqual([]);
    expect(task?.payload.recurrence).toBe('none');
    expect(task?.payload.project).toBe('');
  });

  it('validates and encrypts strict image attachments and defaults legacy notes to none', async () => {
    const { vaultItems, store, vaultSession } = setup();
    const valid: NoteAttachment = {
      id: 'attachment-1',
      name: ' diagram.png ',
      mimeType: 'image/png',
      dataUrl: 'data:image/png;base64,AAAA',
    };
    expect(validateNoteAttachment(valid)).toEqual({ ...valid, name: 'diagram.png' });
    expect(
      validateNoteAttachment({
        ...valid,
        mimeType: 'image/jpeg',
        dataUrl: 'data:image/jpeg;base64,AAAA',
      }),
    ).not.toBeNull();
    expect(
      validateNoteAttachment({
        ...valid,
        mimeType: 'image/webp',
        dataUrl: 'data:image/webp;base64,AAAA',
      }),
    ).not.toBeNull();

    for (const invalid of [
      { ...valid, dataUrl: 'data:text/html;base64,AAAA' },
      { ...valid, dataUrl: 'javascript:alert(1)' },
      { ...valid, dataUrl: 'data:image/svg+xml;base64,AAAA' },
      { ...valid, dataUrl: 'data:image/jpeg;base64,AAAA' },
      { ...valid, dataUrl: 'data:image/png;base64,AAA' },
      { ...valid, dataUrl: 'data:image/png;base64,AAAA=' },
      { ...valid, dataUrl: `data:image/png;base64,${'A'.repeat(262144)}` },
      { ...valid, name: 'bad\nname' },
      { ...valid, id: '  ' },
    ]) {
      expect(validateNoteAttachment(invalid)).toBeNull();
    }

    const five: NoteAttachment[] = Array.from({ length: MAX_NOTE_ATTACHMENTS + 1 }, (_, index) => ({
      id: `attachment-${index}`,
      name: `image-${index}.png`,
      mimeType: 'image/png',
      dataUrl: 'data:image/png;base64,AAAA',
    }));
    const note = await vaultItems.createNote({
      title: 'Diagram note',
      markdown: 'Embedded image',
      tags: ['design'],
      pinned: false,
      attachments: [
        valid,
        { ...valid, id: 'invalid', dataUrl: 'data:text/html;base64,AAAA' },
        { ...valid, id: valid.id },
        ...five,
      ],
    });
    expect(note.payload.attachments).toHaveLength(MAX_NOTE_ATTACHMENTS);
    expect(note.payload.attachments?.[0]?.name).toBe('diagram.png');
    expect(note.payload.attachments?.map((attachment) => attachment.id)).not.toContain('invalid');
    await vaultItems.refresh();
    expect(vaultItems.notes()[0]?.payload.attachments?.[0]).toEqual({
      ...valid,
      name: 'diagram.png',
    });
    for (const row of await store.listItems()) {
      expect(row.envelopeJson).not.toContain('data:image/png;base64');
      expect(row.envelopeJson).not.toContain('diagram.png');
    }

    const legacyEnvelope = await vaultSession.encryptRecord(
      new TextEncoder().encode(
        JSON.stringify({
          title: 'Legacy note',
          markdown: 'No attachments field',
          tags: [],
          pinned: false,
          updatedAt: '2026-12-17T00:00:00Z',
        }),
      ),
      'legacy-note',
    );
    await store.putItem('user-1', {
      id: 'legacy-note',
      itemType: 'note',
      revision: 1,
      syncSeq: 1,
      envelopeJson: legacyEnvelope,
      deletedAt: null,
      updatedAt: '2026-12-17T00:00:00Z',
      dirty: false,
    });
    await vaultItems.refresh();
    expect(
      vaultItems.notes().find((entry) => entry.id === 'legacy-note')?.payload.attachments,
    ).toEqual([]);
  });

  it('round-trips link collection/readLater and defaults missing legacy fields', async () => {
    const { vaultItems, store, vaultSession } = setup();
    const link = await vaultItems.createLink({
      title: 'Read later item',
      url: 'https://example.com/read',
      description: '',
      tags: [],
      favorite: false,
      collection: 'Research',
      readLater: true,
    });
    expect(link.payload.collection).toBe('Research');
    expect(link.payload.readLater).toBe(true);
    const updated = await vaultItems.updateLink(link.id, {
      ...link.payload,
      favorite: true,
    });
    expect(updated.payload.collection).toBe('Research');
    expect(updated.payload.readLater).toBe(true);

    const legacyEnvelope = await vaultSession.encryptRecord(
      new TextEncoder().encode(
        JSON.stringify({
          title: 'Legacy link',
          url: 'https://legacy.example/',
          description: 'Old format',
          tags: ['old'],
          favorite: false,
          updatedAt: '2026-12-17T00:00:00Z',
        }),
      ),
      'legacy-link',
    );
    await store.putItem('user-1', {
      id: 'legacy-link',
      itemType: 'link',
      revision: 1,
      syncSeq: 1,
      envelopeJson: legacyEnvelope,
      deletedAt: null,
      updatedAt: '2026-12-17T00:00:00Z',
      dirty: false,
    });
    await vaultItems.refresh();
    const legacy = vaultItems.links().find((entry) => entry.id === 'legacy-link');
    expect(legacy?.payload.collection).toBe('');
    expect(legacy?.payload.readLater).toBe(false);
  });

  it('calculates recurring next due dates and builds reset next occurrences', () => {
    expect(calculateNextDueDate('2026-12-20', 'daily')).toBe('2026-12-21');
    expect(calculateNextDueDate('2026-12-20', 'weekly')).toBe('2026-12-27');
    expect(calculateNextDueDate('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(calculateNextDueDate('2024-01-31', 'monthly')).toBe('2024-02-29');
    expect(calculateNextDueDate('2026-12-20', 'none')).toBeNull();
    expect(calculateNextDueDate(null, 'daily', new Date(2026, 11, 17))).toBe('2026-12-18');

    const payload: TaskPayload = {
      title: 'Recurring task',
      notes: 'Notes',
      status: 'done',
      priority: 'high',
      dueDate: '2026-12-20',
      tags: ['ops'],
      subtasks: [{ id: 'old-sub', title: 'Step', done: true }],
      recurrence: 'weekly',
      project: 'Ops',
      updatedAt: '2026-12-17T00:00:00Z',
    };

    const next = buildNextRecurringTaskInput(payload, new Date(2026, 11, 17));
    expect(next).not.toBeNull();
    expect(next?.status).toBe('todo');
    expect(next?.dueDate).toBe('2026-12-27');
    expect(next?.recurrence).toBe('weekly');
    expect(next?.project).toBe('Ops');
    expect(next?.tags).toEqual(['ops']);
    expect(next?.subtasks).toHaveLength(1);
    expect(next?.subtasks?.[0]?.title).toBe('Step');
    expect(next?.subtasks?.[0]?.done).toBe(false);
    expect(next?.subtasks?.[0]?.id).not.toBe('old-sub');

    expect(buildNextRecurringTaskInput({ ...payload, recurrence: 'none' })).toBeNull();
  });
});

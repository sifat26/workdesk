import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService, type AuthUser } from './auth.service';
import type { LocalItemRecord } from './local-store.service';
import { SyncEngineService } from './sync-engine.service';
import {
  InvalidUrlError,
  isSafeHttpUrl,
  normalizeTags,
  parseTagsInput,
  validateHttpUrl,
  VaultItemsService,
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
  return { engine, store, userSignal, vaultItems };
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
});

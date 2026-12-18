import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService, type AuthUser } from './auth.service';
import type { LocalItemRecord } from './local-store.service';
import { MailVaultService, type SmtpProfileInput } from './mail-vault.service';
import { SyncEngineService } from './sync-engine.service';
import { VaultSessionService } from './vault-session.service';

const USER: AuthUser = {
  id: 'user-1',
  email: 'mail@example.test',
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
  private readonly lockListeners = new Set<() => void>();

  onLock(listener: () => void): () => void {
    this.lockListeners.add(listener);
    return () => {
      this.lockListeners.delete(listener);
    };
  }

  lock(): void {
    this.unlocked.set(false);
    for (const listener of this.lockListeners) listener();
  }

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
    status: signal<'authenticated' | 'unauthenticated'>('authenticated'),
    user: signal<AuthUser | null>(USER),
    onSessionCleared: vi.fn(() => () => undefined),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: authStub },
      { provide: VaultSessionService, useValue: vaultSession },
    ],
  });
  const engine = TestBed.inject(SyncEngineService);
  Object.defineProperty(engine, 'store', { value: store });
  const mailVault = TestBed.inject(MailVaultService);
  return { engine, store, mailVault, vaultSession, authStub };
}

function profileInput(overrides: Partial<SmtpProfileInput> = {}): SmtpProfileInput {
  return {
    name: 'Personal SMTP',
    host: 'smtp.example.test',
    port: 587,
    useSsl: false,
    useStartTls: true,
    username: 'mailer@example.test',
    password: 'super-secret-smtp-password',
    fromAddress: 'mailer@example.test',
    fromName: 'WorkDesk Mailer',
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

const DRAFT_INPUT = {
  title: 'Private draft',
  to: 'recipient@example.test',
  cc: '',
  bcc: '',
  subject: 'Private subject',
  preheader: 'Private teaser',
  html: '<p>Private body</p>',
};

describe('MailVaultService', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('encrypts and separates drafts, profiles and history while hiding profile passwords', async () => {
    const { mailVault, store } = setup();

    const draft = await mailVault.saveDraft({
      title: 'Launch email',
      to: 'alice@example.test; bob@example.test',
      cc: 'carol@example.test',
      bcc: '',
      subject: 'We launched',
      preheader: 'A quick summary',
      html: '<p>Hello <strong>world</strong></p>',
    });
    const profile = await mailVault.saveProfile(profileInput());
    const history = await mailVault.recordHistory({
      to: ['alice@example.test'],
      cc: [],
      bcc: ['audit@example.test'],
      subject: 'We launched',
      senderLabel: profile.name,
      isTest: true,
      sentAt: '2026-12-18T01:00:00.000Z',
    });

    expect(draft.id.length).toBeGreaterThan(0);
    expect(profile).not.toHaveProperty('password');
    expect(history.to).toEqual(['alice@example.test']);
    expect(mailVault.drafts()).toHaveLength(1);
    expect(mailVault.drafts()[0]?.html).toBe('<p>Hello <strong>world</strong></p>');
    expect(mailVault.profiles()).toHaveLength(1);
    expect(mailVault.profiles()[0]).toMatchObject({
      id: profile.id,
      name: 'Personal SMTP',
      host: 'smtp.example.test',
      port: 587,
      useSsl: false,
      useStartTls: true,
      username: 'mailer@example.test',
      fromAddress: 'mailer@example.test',
      fromName: 'WorkDesk Mailer',
    });
    expect('password' in (mailVault.profiles()[0] ?? {})).toBe(false);
    expect(mailVault.history()).toHaveLength(1);
    expect(mailVault.history()[0]).toMatchObject({
      subject: 'We launched',
      senderLabel: 'Personal SMTP',
      isTest: true,
      sentAt: '2026-12-18T01:00:00.000Z',
    });

    const rows = await store.listItems();
    expect(rows).toHaveLength(3);
    expect(rows.every((row) => row.itemType === 'secret')).toBe(true);
    const serialized = rows.map((row) => row.envelopeJson).join('\n');
    expect(serialized).not.toContain('super-secret-smtp-password');
    expect(serialized).not.toContain('Hello <strong>world</strong>');

    const full = await mailVault.getProfileForSend(profile.id);
    expect(full?.password).toBe('super-secret-smtp-password');
    expect(full?.host).toBe('smtp.example.test');
  });

  it('preserves the stored password when updating a profile with a blank password', async () => {
    const { mailVault } = setup();
    const created = await mailVault.saveProfile(profileInput());

    await expect(mailVault.saveProfile(profileInput({ password: '' }), null)).rejects.toThrow(
      'Password is required',
    );

    const updated = await mailVault.saveProfile(
      profileInput({ name: 'Updated SMTP', password: '', fromName: 'Updated' }),
      created.id,
    );
    expect(updated.name).toBe('Updated SMTP');
    expect(mailVault.profiles()).toHaveLength(1);
    expect(mailVault.profiles()[0]?.name).toBe('Updated SMTP');
    const full = await mailVault.getProfileForSend(created.id);
    expect(full?.password).toBe('super-secret-smtp-password');
    expect(full?.fromName).toBe('Updated');

    const changed = await mailVault.saveProfile(
      profileInput({ password: 'rotated-password' }),
      created.id,
    );
    expect(changed.name).toBe('Personal SMTP');
    const rotated = await mailVault.getProfileForSend(created.id);
    expect(rotated?.password).toBe('rotated-password');
  });

  it('skips invalid, foreign and undecryptable records during refresh', async () => {
    const { mailVault, store, vaultSession } = setup();
    const encode = (value: unknown, id: string) =>
      vaultSession.encryptRecord(new TextEncoder().encode(JSON.stringify(value)), id);

    const validDraft = await encode(
      {
        kind: 'mail_draft',
        title: 'Valid draft',
        to: 'a@example.test',
        cc: '',
        bcc: '',
        subject: 'Hi',
        preheader: '',
        html: '<p>Hi</p>',
        updatedAt: '2026-12-18T00:00:00Z',
      },
      'draft-valid',
    );
    const invalidDraft = await encode(
      { kind: 'mail_draft', html: '<p>No title</p>' },
      'draft-invalid',
    );
    const foreignSecret = await encode(
      { kind: 'login', title: 'Login', password: 'x' },
      'secret-1',
    );
    const corruptEnvelope = JSON.stringify({ objectId: 'wrong-id', payload: 'AAAA' });
    const rows: LocalItemRecord[] = [
      {
        id: 'draft-valid',
        itemType: 'secret',
        revision: 1,
        syncSeq: 1,
        envelopeJson: validDraft,
        deletedAt: null,
        updatedAt: '2026-12-18T00:00:00Z',
        dirty: false,
      },
      {
        id: 'draft-invalid',
        itemType: 'secret',
        revision: 1,
        syncSeq: 1,
        envelopeJson: invalidDraft,
        deletedAt: null,
        updatedAt: '2026-12-18T00:00:00Z',
        dirty: false,
      },
      {
        id: 'secret-1',
        itemType: 'secret',
        revision: 1,
        syncSeq: 1,
        envelopeJson: foreignSecret,
        deletedAt: null,
        updatedAt: '2026-12-18T00:00:00Z',
        dirty: false,
      },
      {
        id: 'corrupt-1',
        itemType: 'secret',
        revision: 1,
        syncSeq: 1,
        envelopeJson: corruptEnvelope,
        deletedAt: null,
        updatedAt: '2026-12-18T00:00:00Z',
        dirty: false,
      },
    ];
    for (const row of rows) await store.putItem(USER.id, row);

    await mailVault.refresh();

    expect(mailVault.drafts()).toHaveLength(1);
    expect(mailVault.drafts()[0]?.title).toBe('Valid draft');
    expect(mailVault.profiles()).toHaveLength(0);
    expect(mailVault.history()).toHaveLength(0);
  });

  it('clears decrypted state on vault lock and queues tombstones on delete', async () => {
    const { mailVault, engine, vaultSession } = setup();
    const draft = await mailVault.saveDraft({
      title: 'Delete me',
      to: '',
      cc: '',
      bcc: '',
      subject: 'Delete me',
      preheader: '',
      html: '<p>Delete me</p>',
    });
    const queueSpy = vi.spyOn(engine, 'queueMutation');
    await mailVault.deleteDraft(draft);
    expect(queueSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: draft.id,
        itemType: 'secret',
        deleted: true,
      }),
    );
    expect(mailVault.drafts()).toHaveLength(0);

    const profile = await mailVault.saveProfile(profileInput());
    await mailVault.recordHistory({
      to: ['a@example.test'],
      subject: 'Hi',
      senderLabel: 'Server SMTP',
      isTest: false,
    });
    expect(mailVault.profiles()).toHaveLength(1);
    expect(mailVault.history()).toHaveLength(1);

    vaultSession.lock();

    expect(mailVault.canRead()).toBe(false);
    expect(mailVault.drafts()).toHaveLength(0);
    expect(mailVault.profiles()).toHaveLength(0);
    expect(mailVault.history()).toHaveLength(0);
    expect(profile.id.length).toBeGreaterThan(0);
  });

  it('discards a refresh decrypt completed after lock and unlock and wipes the returned bytes', async () => {
    const { mailVault, vaultSession } = setup();
    const draft = await mailVault.saveDraft(DRAFT_INPUT);
    const gate = deferred<Uint8Array>();
    const started = deferred<undefined>();
    vi.spyOn(vaultSession, 'decryptRecord').mockImplementationOnce(() => {
      started.resolve(undefined);
      return gate.promise;
    });
    const pending = mailVault.refresh();
    await started.promise;
    vaultSession.lock();
    vaultSession.unlocked.set(true);
    const bytes = new TextEncoder().encode(JSON.stringify({ ...draft, kind: 'mail_draft' }));
    gate.resolve(bytes);
    await pending;
    expect(mailVault.drafts()).toEqual([]);
    expect(mailVault.loading()).toBe(false);
    expect(mailVault.error()).toBeNull();
    expect(bytes.every((byte) => byte === 0)).toBe(true);
  });

  it.each(['lock', 'signout', 'account-switch', 'destroy'] as const)(
    'never returns a late SMTP password after %s',
    async (boundary) => {
      const { mailVault, vaultSession, authStub } = setup();
      const profile = await mailVault.saveProfile(profileInput());
      const gate = deferred<Uint8Array>();
      const started = deferred<undefined>();
      vi.spyOn(vaultSession, 'decryptRecord').mockImplementationOnce(() => {
        started.resolve(undefined);
        return gate.promise;
      });
      const pending = mailVault.getProfileForSend(profile.id);
      await started.promise;
      if (boundary === 'lock') {
        vaultSession.lock();
        vaultSession.unlocked.set(true);
      } else if (boundary === 'signout') {
        authStub.status.set('unauthenticated');
        authStub.user.set(null);
      } else if (boundary === 'account-switch') {
        authStub.user.set({ ...USER, id: 'user-2' });
      } else {
        TestBed.resetTestingModule();
      }
      const bytes = new TextEncoder().encode(
        JSON.stringify({ ...profileInput(), kind: 'smtp_profile' }),
      );
      gate.resolve(bytes);
      expect(await pending).toBeNull();
      expect(mailVault.profiles()).toEqual([]);
      expect(bytes.every((byte) => byte === 0)).toBe(true);
    },
  );

  it.each(['lock', 'signout', 'account-switch', 'destroy'] as const)(
    'stops a pending encrypted save before queueing after %s',
    async (boundary) => {
      const { mailVault, vaultSession, engine, authStub } = setup();
      const gate = deferred<string>();
      const queue = vi.spyOn(engine, 'queueMutation');
      const encrypt = vi
        .spyOn(vaultSession, 'encryptRecord')
        .mockImplementation(() => gate.promise);
      const pending = mailVault.saveDraft(DRAFT_INPUT);
      const rejected = expect(pending).rejects.toThrow('Vault session changed');
      const bytes = encrypt.mock.calls[0]?.[0];
      expect(bytes?.some((byte) => byte !== 0)).toBe(true);
      if (boundary === 'lock') {
        vaultSession.lock();
        vaultSession.unlocked.set(true);
      } else if (boundary === 'signout') {
        authStub.status.set('unauthenticated');
        authStub.user.set(null);
        TestBed.tick();
      } else if (boundary === 'account-switch') {
        authStub.user.set({ ...USER, id: 'user-2' });
        TestBed.tick();
      } else {
        TestBed.resetTestingModule();
      }
      expect(bytes?.every((byte) => byte === 0)).toBe(true);
      gate.resolve('encrypted-before-boundary');
      await rejected;
      expect(queue).not.toHaveBeenCalled();
      expect(mailVault.drafts()).toEqual([]);
    },
  );

  it('clears existing decrypted state on account switch and signout without a lock notification', async () => {
    const { mailVault, authStub } = setup();
    await mailVault.saveDraft(DRAFT_INPUT);
    authStub.user.set({ ...USER, id: 'user-2' });
    TestBed.tick();
    expect(mailVault.drafts()).toEqual([]);
    await mailVault.saveProfile(profileInput());
    authStub.status.set('unauthenticated');
    authStub.user.set(null);
    TestBed.tick();
    expect(mailVault.profiles()).toEqual([]);
    expect(mailVault.history()).toEqual([]);
  });

  it('does not return a plaintext save fallback when an already queued write completes after lock', async () => {
    const { mailVault, vaultSession, engine } = setup();
    const gate = deferred<undefined>();
    const started = deferred<undefined>();
    const queueMutation = engine.queueMutation.bind(engine);
    vi.spyOn(engine, 'queueMutation').mockImplementation(async (input) => {
      started.resolve(undefined);
      await gate.promise;
      return queueMutation(input);
    });
    const pending = mailVault.saveDraft(DRAFT_INPUT);
    const rejected = expect(pending).rejects.toThrow('Vault session changed');
    await started.promise;
    vaultSession.lock();
    vaultSession.unlocked.set(true);
    gate.resolve(undefined);
    await rejected;
    expect(mailVault.drafts()).toEqual([]);
  });

  it('keeps the newest refresh when an older decrypt completes later', async () => {
    const { mailVault, vaultSession } = setup();
    const profile = await mailVault.saveProfile(profileInput());
    const gate = deferred<Uint8Array>();
    const started = deferred<undefined>();
    vi.spyOn(vaultSession, 'decryptRecord').mockImplementationOnce(() => {
      started.resolve(undefined);
      return gate.promise;
    });
    const oldRefresh = mailVault.refresh();
    await started.promise;
    await mailVault.saveProfile(profileInput({ name: 'Latest profile' }), profile.id);
    const bytes = new TextEncoder().encode(
      JSON.stringify({ ...profileInput(), kind: 'smtp_profile' }),
    );
    gate.resolve(bytes);
    await oldRefresh;
    expect(mailVault.profiles()[0]?.name).toBe('Latest profile');
    expect(bytes.every((byte) => byte === 0)).toBe(true);
  });

  it('does not decrypt a deleted profile from the envelope cache', async () => {
    const { mailVault, engine } = setup();
    const profile = await mailVault.saveProfile(profileInput());
    const row = engine.items()[0];
    expect(row).toBeDefined();
    if (row === undefined) return;
    await engine.queueMutation({
      id: row.id,
      itemType: row.itemType,
      envelopeJson: row.envelopeJson,
      deleted: true,
    });
    expect(await mailVault.getProfileForSend(profile.id)).toBeNull();
  });
});

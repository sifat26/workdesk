import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AutofillProfilesService,
  filterAutofillProfiles,
  type AutofillProfile,
} from './autofill-profiles.service';
import { AuthService, type AuthUser } from './auth.service';
import type { LocalItemRecord } from './local-store.service';
import { SyncEngineService } from './sync-engine.service';
import { VaultSecretsService } from './vault-secrets.service';
import { VaultSessionService } from './vault-session.service';

const USER: AuthUser = {
  id: 'user-1',
  email: 'autofill@example.com',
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
  const autofill = TestBed.inject(AutofillProfilesService);
  const secrets = TestBed.inject(VaultSecretsService);
  return { autofill, engine, secrets, store };
}

describe('AutofillProfilesService', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('encrypts, persists and round-trips autofill profiles with zero plaintext in storage', async () => {
    const { autofill, store } = setup();

    const saved = await autofill.saveProfile({
      category: 'professional',
      label: 'Work profile',
      fullName: 'Avery Sample',
      email: 'avery.sample.10@example.test',
      phone: '+1-555-0142',
      addressLine: '100 Example Avenue',
      city: 'Testville',
      postalCode: 'TST-12345',
      country: 'Testland',
      dateOfBirth: '1990-01-01',
      company: 'Synthetic Labs',
      jobTitle: 'Sample Engineer',
      website: 'https://avery.example.test',
      skills: 'TypeScript, testing',
      notes: 'Synthetic profile',
      customFields: [{ label: 'Employee ID', value: 'FAKE-001' }],
    });

    expect(saved.category).toBe('professional');
    expect(saved.label).toBe('Work profile');
    expect(saved.fullName).toBe('Avery Sample');
    expect(saved.customFields).toEqual([{ label: 'Employee ID', value: 'FAKE-001' }]);
    expect(saved.envelopeJson.length).toBeGreaterThan(0);

    await autofill.refresh();
    expect(autofill.profiles()).toHaveLength(1);
    expect(autofill.profiles()[0]?.email).toBe('avery.sample.10@example.test');

    const rows = await store.listItems();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.itemType).toBe('secret');
    expect(rows[0]?.envelopeJson).not.toContain('Avery Sample');
    expect(rows[0]?.envelopeJson).not.toContain('Work profile');
  });

  it('filters profiles by category and search text', async () => {
    const { autofill } = setup();
    const first = await autofill.saveProfile({
      category: 'personal',
      label: 'Personal',
      fullName: 'Casey Example',
      skills: 'Gardening',
    });
    const second = await autofill.saveProfile({
      category: 'education',
      label: 'University',
      fullName: 'Jordan Testerson',
      company: 'Testbed Works',
    });

    const profiles: AutofillProfile[] = [first, second];
    expect(filterAutofillProfiles(profiles, 'education').map((profile) => profile.id)).toEqual([
      second.id,
    ]);
    expect(
      filterAutofillProfiles(profiles, 'all', 'gardening').map((profile) => profile.id),
    ).toEqual([first.id]);
    expect(filterAutofillProfiles(profiles, 'professional')).toEqual([]);
  });

  it('duplicates and soft-deletes profiles with tombstones', async () => {
    const { autofill } = setup();
    const original = await autofill.saveProfile({
      category: 'custom',
      label: 'Custom profile',
      email: 'custom@example.test',
    });

    const copy = await autofill.duplicateProfile(original);
    expect(copy.id).not.toBe(original.id);
    expect(copy.label).toBe('Custom profile (copy)');
    expect(autofill.profiles()).toHaveLength(2);

    await autofill.deleteProfile(original);
    expect(autofill.profiles()).toHaveLength(1);
    expect(autofill.profiles()[0]?.id).toBe(copy.id);
  });

  it('keeps VaultSecretsService secret kinds intact alongside autofill records', async () => {
    const { autofill, secrets } = setup();
    await autofill.saveProfile({
      category: 'personal',
      label: 'Profile only',
      fullName: 'Mockley Example',
    });
    await secrets.createSecret({
      kind: 'login',
      title: 'Existing login',
      notes: '',
      tags: [],
      customFields: [],
      favorite: false,
      passwordHistory: [],
      updatedAt: '',
      url: 'https://example.test/login',
      username: 'avery',
      password: 'existing-secret-password',
    });

    await autofill.refresh();
    await secrets.refresh();

    expect(autofill.profiles()).toHaveLength(1);
    expect(secrets.secrets()).toHaveLength(1);
    expect(secrets.secrets()[0]?.payload.kind).toBe('login');
    expect(secrets.unreadable()).toHaveLength(0);
  });
});

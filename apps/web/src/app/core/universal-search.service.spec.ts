import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AutofillProfilesService, type AutofillProfile } from './autofill-profiles.service';
import { AuthService, type AuthUser } from './auth.service';
import { NAV_ITEMS } from './navigation';
import {
  emptyUniversalSearchSources,
  groupSearchResults,
  searchWorkspace,
  UNIVERSAL_SEARCH_LIMIT_PER_GROUP,
  UniversalSearchService,
  type UniversalSearchSources,
} from './universal-search.service';
import { VaultItemsService, type VaultItem } from './vault-items.service';
import { VaultSecretsService, type LoginSecret, type VaultSecret } from './vault-secrets.service';
import { VaultSessionService } from './vault-session.service';

const USER: AuthUser = {
  id: 'user-1',
  email: 'search@example.test',
  deviceId: 'device-1',
  hasVaultBootstrap: true,
};

function note(
  id: string,
  title: string,
  markdown: string,
  tags: string[] = [],
  updatedAt = '2026-12-17T00:00:00Z',
): VaultItem<'note'> {
  return {
    id,
    itemType: 'note',
    revision: 1,
    updatedAt,
    envelopeJson: '{}',
    payload: {
      title,
      markdown,
      tags,
      pinned: false,
      attachments: [],
      updatedAt,
    },
  };
}

function link(
  id: string,
  title: string,
  url: string,
  collection: string,
  tags: string[] = [],
): VaultItem<'link'> {
  const updatedAt = '2026-12-17T00:00:00Z';
  return {
    id,
    itemType: 'link',
    revision: 1,
    updatedAt,
    envelopeJson: '{}',
    payload: {
      title,
      url,
      description: 'Description should not be searchable',
      tags,
      favorite: false,
      collection,
      readLater: true,
      updatedAt,
    },
  };
}

function task(
  id: string,
  title: string,
  project: string,
  tags: string[] = [],
  notes = 'Task notes are not indexed',
): VaultItem<'task'> {
  const updatedAt = '2026-12-17T00:00:00Z';
  return {
    id,
    itemType: 'task',
    revision: 1,
    updatedAt,
    envelopeJson: '{}',
    payload: {
      title,
      notes,
      status: 'todo',
      priority: 'medium',
      dueDate: null,
      tags,
      subtasks: [],
      recurrence: 'none',
      project,
      updatedAt,
    },
  };
}

function secret(id: string, payload: LoginSecret): VaultSecret {
  return {
    id,
    revision: 1,
    updatedAt: '2026-12-17T00:00:00Z',
    envelopeJson: '{}',
    payload,
  };
}

function loginSecret(
  title: string,
  username: string,
  password: string,
  tags: string[],
): LoginSecret {
  return {
    kind: 'login',
    title,
    notes: 'SECRET-NOTES-MUST-NOT-SEARCH',
    tags,
    customFields: [{ label: 'PIN', value: 'SECRET-CUSTOM-VALUE', sensitive: true }],
    favorite: false,
    passwordHistory: [{ value: 'SECRET-OLD-PASSWORD', changedAt: '2026-01-01T00:00:00Z' }],
    updatedAt: '2026-12-17T00:00:00Z',
    url: 'https://example.test/login',
    username,
    password,
  };
}

function profile(
  id: string,
  label: string,
  category: AutofillProfile['category'],
): AutofillProfile {
  return {
    id,
    updatedAt: '2026-12-17T00:00:00Z',
    envelopeJson: '{}',
    category,
    label,
    fullName: 'HIDDEN PROFILE FULL NAME',
    email: 'hidden-profile@example.test',
    phone: '+1-555-0100',
    addressLine: 'Hidden address',
    city: 'Hidden city',
    postalCode: '00000',
    country: 'Hidden country',
    dateOfBirth: '1990-01-01',
    company: 'Hidden company',
    jobTitle: 'Hidden title',
    website: 'https://hidden.example.test',
    skills: 'hidden skills',
    notes: 'hidden notes',
    customFields: [{ label: 'hidden', value: 'hidden-custom-value' }],
  };
}

function sources(overrides: Partial<UniversalSearchSources> = {}): UniversalSearchSources {
  return {
    canSearchContent: true,
    notes: [
      note(
        'note-alpha',
        'Alpha architecture',
        'Design notes about **cache invalidation** and queues.',
        ['architecture'],
      ),
    ],
    links: [
      link(
        'link-github',
        'Repository handbook',
        'https://docs.github.com/en/actions',
        'Engineering',
        ['ci'],
      ),
    ],
    tasks: [task('task-deploy', 'Deploy staging API', 'Release', ['ops', 'urgent'])],
    secrets: [
      secret(
        'vault-login',
        loginSecret('Production console', 'deploy-bot', 'ultra-secret-password', ['ops']),
      ),
      {
        id: 'vault-api',
        revision: 1,
        updatedAt: '2026-12-17T00:00:00Z',
        envelopeJson: '{}',
        payload: {
          kind: 'api_key',
          title: 'Billing provider',
          notes: 'SECRET-API-NOTES',
          tags: ['finance'],
          customFields: [],
          favorite: false,
          passwordHistory: [],
          updatedAt: '2026-12-17T00:00:00Z',
          provider: 'Stripe',
          key: 'pk_live_hidden',
          secret: 'sk-super-secret-api-key',
        },
      },
      {
        id: 'vault-ssh',
        revision: 1,
        updatedAt: '2026-12-17T00:00:00Z',
        envelopeJson: '{}',
        payload: {
          kind: 'ssh_key',
          title: 'Build host key',
          notes: 'SECRET-SSH-NOTES',
          tags: ['infra'],
          customFields: [],
          favorite: false,
          passwordHistory: [],
          updatedAt: '2026-12-17T00:00:00Z',
          host: 'build.example.test',
          username: 'builder',
          publicKey: 'ssh-ed25519 AAAA',
          privateKey: 'PRIVATE-KEY-MATERIAL',
          passphrase: 'SECRET-PASSPHRASE',
        },
      },
      {
        id: 'vault-recovery',
        revision: 1,
        updatedAt: '2026-12-17T00:00:00Z',
        envelopeJson: '{}',
        payload: {
          kind: 'recovery_codes',
          title: 'Account recovery',
          notes: '',
          tags: [],
          customFields: [],
          favorite: false,
          passwordHistory: [],
          updatedAt: '2026-12-17T00:00:00Z',
          service: 'Hidden recovery service',
          codes: ['RECOVERY-CODE-1234'],
        },
      },
      {
        id: 'vault-note',
        revision: 1,
        updatedAt: '2026-12-17T00:00:00Z',
        envelopeJson: '{}',
        payload: {
          kind: 'note',
          title: 'Secure note title',
          notes: '',
          tags: [],
          customFields: [],
          favorite: false,
          passwordHistory: [],
          updatedAt: '2026-12-17T00:00:00Z',
          content: 'VAULT-NOTE-SECRET-CONTENT',
        },
      },
    ],
    profiles: [profile('profile-work', 'Work identity', 'professional')],
    ...overrides,
  };
}

describe('universal search pure engine', () => {
  it('always returns navigation routes when locked and ignores decrypted content', () => {
    const lockedSources = sources({ canSearchContent: false });
    expect(searchWorkspace('', lockedSources).map((result) => result.path)).toEqual(
      NAV_ITEMS.map((item) => item.path),
    );
    expect(searchWorkspace('alpha', lockedSources).map((result) => result.group)).not.toContain(
      'Notes',
    );
    expect(searchWorkspace('deploy', lockedSources)).toEqual([]);
    expect(searchWorkspace('', emptyUniversalSearchSources())).toHaveLength(NAV_ITEMS.length);
    expect(searchWorkspace('tasks', sources({ canSearchContent: false }))[0]?.path).toBe('/tasks');
  });

  it('matches notes, links, tasks, safe vault metadata and autofill labels/categories with item routes', () => {
    const all = sources();
    const noteHits = searchWorkspace('cache invalidation', all).filter(
      (result) => result.group === 'Notes',
    );
    expect(noteHits).toHaveLength(1);
    expect(noteHits[0]).toMatchObject({
      title: 'Alpha architecture',
      path: '/knowledge?item=note-alpha',
    });
    expect(noteHits[0]?.subtitle).toContain('cache invalidation');

    expect(
      searchWorkspace('architecture', all).find((result) => result.group === 'Notes')?.path,
    ).toBe('/knowledge?item=note-alpha');
    expect(searchWorkspace('github', all).find((result) => result.group === 'Links')).toMatchObject(
      {
        title: 'Repository handbook',
        path: '/links?item=link-github',
      },
    );
    expect(
      searchWorkspace('engineering', all).find((result) => result.group === 'Links'),
    ).toBeDefined();
    expect(searchWorkspace('ci', all).find((result) => result.group === 'Links')).toBeDefined();

    expect(
      searchWorkspace('release', all).find((result) => result.group === 'Tasks'),
    ).toMatchObject({
      title: 'Deploy staging API',
      path: '/tasks?item=task-deploy',
    });
    expect(searchWorkspace('urgent', all).find((result) => result.group === 'Tasks')).toBeDefined();
    expect(
      searchWorkspace('Task notes', all).find((result) => result.group === 'Tasks'),
    ).toBeUndefined();

    expect(
      searchWorkspace('console', all).find((result) => result.group === 'Vault'),
    ).toMatchObject({
      title: 'Production console',
      path: '/vault?item=vault-login',
    });
    expect(
      searchWorkspace('deploy-bot', all).find((result) => result.group === 'Vault'),
    ).toBeDefined();
    expect(
      searchWorkspace('API Key', all).find((result) => result.group === 'Vault'),
    ).toBeDefined();
    expect(searchWorkspace('stripe', all).find((result) => result.group === 'Vault')).toBeDefined();
    expect(
      searchWorkspace('builder', all).find((result) => result.group === 'Vault'),
    ).toBeDefined();
    expect(searchWorkspace('ops', all).filter((result) => result.group === 'Vault')).toHaveLength(
      1,
    );

    expect(
      searchWorkspace('Work identity', all).find((result) => result.group === 'Autofill'),
    ).toMatchObject({
      title: 'Work identity',
      subtitle: 'Professional',
      path: '/autofill?item=profile-work',
    });
    expect(
      searchWorkspace('professional', all).find((result) => result.group === 'Autofill'),
    ).toBeDefined();
    expect(
      searchWorkspace('hidden-profile', all).find((result) => result.group === 'Autofill'),
    ).toBeUndefined();
    expect(
      searchWorkspace('Description should', all).find((result) => result.group === 'Links'),
    ).toBeUndefined();
  });

  it('never matches or exposes passwords, API keys, private keys, recovery codes or secret content', () => {
    const all = sources();
    const forbidden = [
      'ultra-secret-password',
      'sk-super-secret-api-key',
      'pk_live_hidden',
      'PRIVATE-KEY-MATERIAL',
      'SECRET-PASSPHRASE',
      'RECOVERY-CODE-1234',
      'VAULT-NOTE-SECRET-CONTENT',
      'SECRET-OLD-PASSWORD',
      'SECRET-CUSTOM-VALUE',
      'SECRET-NOTES-MUST-NOT-SEARCH',
      'SECRET-API-NOTES',
      'SECRET-SSH-NOTES',
      'Hidden recovery service',
    ];
    for (const value of forbidden) {
      const results = searchWorkspace(value, all);
      expect(results.filter((result) => result.group === 'Vault')).toEqual([]);
      expect(JSON.stringify(results)).not.toContain(value);
    }
    const allowed = searchWorkspace('deploy-bot', all);
    const serialized = JSON.stringify(allowed);
    for (const value of forbidden) expect(serialized).not.toContain(value);
    expect(allowed.find((result) => result.group === 'Vault')?.subtitle).toBe(
      'Login · deploy-bot · #ops',
    );
    expect(
      searchWorkspace('Secure note title', all).find((result) => result.group === 'Vault'),
    ).toBeDefined();
  });

  it('groups results in stable order and caps each content group', () => {
    const many = sources({
      notes: Array.from({ length: 9 }, (_, index) =>
        note(`n${index}`, `Shared topic ${index}`, 'Shared topic body', ['shared']),
      ),
    });
    const results = searchWorkspace('shared', many);
    expect(results.filter((result) => result.group === 'Notes')).toHaveLength(
      UNIVERSAL_SEARCH_LIMIT_PER_GROUP,
    );
    expect(results.filter((result) => result.group === 'Pages').length).toBeLessThanOrEqual(
      UNIVERSAL_SEARCH_LIMIT_PER_GROUP,
    );
    expect(
      searchWorkspace('alpha', sources(), 1).filter((result) => result.group === 'Notes'),
    ).toHaveLength(1);
    const groups = groupSearchResults([
      ...searchWorkspace('alpha', many),
      ...searchWorkspace('github', many),
    ]);
    expect(groups.map((entry) => entry.group)).toEqual([
      ...new Set(groups.map((entry) => entry.group)),
    ]);
    expect(groupSearchResults([])).toEqual([]);
  });
});

describe('UniversalSearchService gating and refresh', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('searches content only while authenticated and unlocked, returning routes while locked', async () => {
    const data = sources();
    const status = signal<'loading' | 'authenticated' | 'unauthenticated'>('authenticated');
    const unlocked = signal(true);
    const refreshItems = vi.fn(async () => undefined);
    const refreshSecrets = vi.fn(async () => undefined);
    const refreshProfiles = vi.fn(async () => undefined);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            status: status.asReadonly(),
            user: signal<AuthUser | null>(USER).asReadonly(),
            initialize: async () => undefined,
          },
        },
        { provide: VaultSessionService, useValue: { unlocked: unlocked.asReadonly() } },
        {
          provide: VaultItemsService,
          useValue: {
            notes: signal(data.notes).asReadonly(),
            links: signal(data.links).asReadonly(),
            tasks: signal(data.tasks).asReadonly(),
            refresh: refreshItems,
          },
        },
        {
          provide: VaultSecretsService,
          useValue: { secrets: signal(data.secrets).asReadonly(), refresh: refreshSecrets },
        },
        {
          provide: AutofillProfilesService,
          useValue: { profiles: signal(data.profiles).asReadonly(), refresh: refreshProfiles },
        },
      ],
    });
    const service = TestBed.inject(UniversalSearchService);
    expect(service.canSearchContent()).toBe(true);
    expect(service.search('alpha').some((result) => result.group === 'Notes')).toBe(true);
    await service.refresh();
    expect(refreshItems).toHaveBeenCalledTimes(1);
    expect(refreshSecrets).toHaveBeenCalledTimes(1);
    expect(refreshProfiles).toHaveBeenCalledTimes(1);

    unlocked.set(false);
    expect(service.canSearchContent()).toBe(false);
    expect(service.search('alpha').every((result) => result.group === 'Pages')).toBe(true);
    expect(
      service.search('alpha').some((result) => result.path === '/knowledge?item=note-alpha'),
    ).toBe(false);
    await service.refresh();
    expect(refreshItems).toHaveBeenCalledTimes(1);

    unlocked.set(true);
    status.set('unauthenticated');
    expect(service.canSearchContent()).toBe(false);
    expect(service.search('alpha').some((result) => result.group === 'Notes')).toBe(false);
  });

  it('waits for auth initialization before refreshing', async () => {
    let finish!: () => void;
    const initialized = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const status = signal<'loading' | 'authenticated' | 'unauthenticated'>('loading');
    const refreshItems = vi.fn(async () => undefined);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            status: status.asReadonly(),
            user: signal<AuthUser | null>(USER).asReadonly(),
            initialize: async () => {
              await initialized;
              status.set('authenticated');
            },
          },
        },
        { provide: VaultSessionService, useValue: { unlocked: signal(true).asReadonly() } },
        {
          provide: VaultItemsService,
          useValue: {
            notes: signal([]).asReadonly(),
            links: signal([]).asReadonly(),
            tasks: signal([]).asReadonly(),
            refresh: refreshItems,
          },
        },
        {
          provide: VaultSecretsService,
          useValue: { secrets: signal([]).asReadonly(), refresh: vi.fn() },
        },
        {
          provide: AutofillProfilesService,
          useValue: { profiles: signal([]).asReadonly(), refresh: vi.fn() },
        },
      ],
    });
    const service = TestBed.inject(UniversalSearchService);
    const pending = service.refresh();
    expect(refreshItems).not.toHaveBeenCalled();
    finish();
    await pending;
    expect(refreshItems).toHaveBeenCalledTimes(1);
  });
});

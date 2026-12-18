import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ACTIVITY_MAX_BYTES,
  ActivityInsightsService,
  activityGoal,
  activityHostname,
  activityWarnings,
  aggregateActivity,
  defaultActivityCategory,
  exportActivity,
  parseActivityImport,
  type ActivityDaily,
} from './activity-insights.service';
import { AuthService, type AuthStatus, type AuthUser } from './auth.service';
import { type LocalItemRecord } from './local-store.service';
import { SyncEngineService } from './sync-engine.service';
import { VaultSecretsService } from './vault-secrets.service';
import { VaultSessionService } from './vault-session.service';

const SOURCE = '11111111-1111-4111-8111-111111111111';
const OTHER_SOURCE = '22222222-2222-4222-8222-222222222222';
const USER: AuthUser = {
  id: 'synthetic-user',
  email: 'synthetic@example.test',
  deviceId: 'test-device',
  hasVaultBootstrap: true,
};

function day(
  date = '2026-12-17',
  milliseconds = 60000,
  domain = 'github.com',
  sourceId = SOURCE,
): ActivityDaily {
  return {
    kind: 'activity_daily',
    version: 1,
    date,
    sourceId,
    domains: [{ domain, milliseconds, category: 'Other' }],
  };
}

function json(days: readonly unknown[]): string {
  return JSON.stringify({ version: 1, kind: 'activity_export', days });
}

function row(id: string, snapshot: unknown, updatedAt = '2026-12-17T12:00:00Z'): LocalItemRecord {
  return {
    id,
    envelopeJson: JSON.stringify(snapshot),
    updatedAt,
    itemType: 'secret',
    deletedAt: null,
    revision: 1,
    syncSeq: 1,
    dirty: false,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((accept) => {
    resolve = accept;
  });
  return { resolve, promise };
}

function setup(signedIn = true) {
  const lockListeners = new Set<() => void>();
  const sessionListeners = new Set<() => void>();
  const auth = {
    status: signal<AuthStatus>(signedIn ? 'authenticated' : 'unauthenticated'),
    user: signal<AuthUser | null>(signedIn ? USER : null),
    onSessionCleared: (listener: () => void) => {
      sessionListeners.add(listener);
      return () => sessionListeners.delete(listener);
    },
  };
  const vault = {
    unlocked: signal(signedIn),
    onLock: (listener: () => void) => {
      lockListeners.add(listener);
      return () => lockListeners.delete(listener);
    },
    decryptRecord: vi.fn((text: string): Promise<Uint8Array> =>
      Promise.resolve(new TextEncoder().encode(text)),
    ),
  };
  const sync = {
    items: signal<readonly LocalItemRecord[]>([]),
    loadLocalState: vi.fn(async (): Promise<void> => undefined),
    syncNow: vi.fn(async (): Promise<void> => undefined),
    error: signal<string | null>(null),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: auth },
      { provide: VaultSessionService, useValue: vault },
      { provide: SyncEngineService, useValue: sync },
    ],
  });
  const service = TestBed.inject(ActivityInsightsService);
  TestBed.tick();
  return {
    service,
    auth,
    vault,
    sync,
    lock: () => {
      vault.unlocked.set(false);
      for (const listener of lockListeners) listener();
    },
    logout: () => {
      auth.user.set(null);
      auth.status.set('unauthenticated');
      for (const listener of sessionListeners) listener();
    },
  };
}

afterEach(() => {
  TestBed.resetTestingModule();
  vi.unstubAllGlobals();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('Activity aggregation and exchange', () => {
  it('aggregates selected calendar days, Monday weeks and complete months with sorted totals', () => {
    const days = [
      day('2026-11-30'),
      day('2026-12-13', 90000),
      day('2026-12-14', 120000),
      day('2026-12-17', 180000),
      day('2026-12-17', 240000, 'wikipedia.org', OTHER_SOURCE),
      day('2026-12-20', 300000),
      day('2026-12-21', 360000),
      day('2027-01-01', 420000),
    ];
    const daily = aggregateActivity(days, 'Daily', '2026-12-17');
    expect(daily.totalMilliseconds).toBe(420000);
    expect(daily.uniqueDomains).toBe(2);
    expect(daily.topCategory).toBe('Research');
    expect(daily.domains.map((entry) => entry.domain)).toEqual(['wikipedia.org', 'github.com']);
    const weekly = aggregateActivity(days, 'Weekly', '2026-12-17');
    expect([weekly.start, weekly.end, weekly.totalMilliseconds]).toEqual([
      '2026-12-14',
      '2026-12-20',
      840000,
    ]);
    const monthly = aggregateActivity(days, 'Monthly', '2026-12-17');
    expect([monthly.start, monthly.end, monthly.totalMilliseconds]).toEqual([
      '2026-12-01',
      '2026-12-31',
      1290000,
    ]);
    expect(monthly.categories.map((entry) => entry.category)).toEqual(['Development', 'Research']);
  });

  it('handles year-crossing weeks, leap months, zero durations and empty ranges', () => {
    expect(aggregateActivity([], 'Weekly', '2027-01-01')).toMatchObject({
      start: '2026-12-28',
      end: '2027-01-03',
    });
    expect(aggregateActivity([], 'Monthly', '2024-02-15').end).toBe('2024-02-29');
    expect(aggregateActivity([day('2026-12-17', 0)], 'Daily', '2026-12-17')).toMatchObject({
      totalMilliseconds: 0,
      uniqueDomains: 0,
      topCategory: null,
      domains: [],
      categories: [],
    });
    expect(() => aggregateActivity([], 'Daily', '2026-02-30')).toThrow();
  });

  it('applies hostname overrides without changing durations and supports explicit Other', () => {
    const days = [day()];
    const result = aggregateActivity(days, 'Daily', '2026-12-17', { 'github.com': 'Other' });
    expect(result.topCategory).toBe('Other');
    expect(result.totalMilliseconds).toBe(60000);
    expect(days[0]?.domains[0]?.category).toBe('Other');
    expect(defaultActivityCategory('docs.github.com')).toBe('Development');
    expect(defaultActivityCategory('github.com.example.test')).toBe('Other');
    expect(defaultActivityCategory('mail.google.com')).toBe('Communication');
    expect(defaultActivityCategory('youtube.com')).toBe('Entertainment');
  });

  it('calculates capped focus progress and inclusive per-domain daily warning thresholds', () => {
    const summary = aggregateActivity(
      [day('2026-12-17', 120000), day('2026-12-17', 60000, 'wikipedia.org', OTHER_SOURCE)],
      'Daily',
      '2026-12-17',
    );
    expect(activityGoal(summary, 2)).toEqual({ milliseconds: 180000, percent: 100, reached: true });
    expect(activityGoal(summary, 6).percent).toBe(50);
    expect(activityGoal(summary, 0)).toMatchObject({ percent: 0, reached: false });
    expect(
      activityWarnings(summary, { 'github.com': 2, 'wikipedia.org': 2 }).map(
        (entry) => entry.domain,
      ),
    ).toEqual(['github.com']);
    expect(activityWarnings(summary, { 'github.com': 0 })).toEqual([]);
  });

  it('round-trips JSON and quoted CRLF CSV with the shared extension schema and source UUIDs', () => {
    const days = [day(), day('2026-12-18', 120000, 'example.test')];
    for (const format of ['json', 'csv'] as const) {
      const text = exportActivity(days, format, { 'example.test': 'Research' });
      const parsed = parseActivityImport(`\uFEFF${text}`, format);
      expect(parsed).toHaveLength(2);
      expect(parsed[0]?.sourceId).toBe(SOURCE);
      expect(parsed[0]?.domains[0]?.category).toBe('Development');
      expect(parsed[1]?.domains[0]?.category).toBe('Research');
    }
    expect(JSON.parse(exportActivity(days, 'json'))).toMatchObject({
      version: 1,
      kind: 'activity_export',
    });
    expect(exportActivity(days, 'csv').split('\r\n')[0]).toBe(
      'date,sourceId,domain,milliseconds,category',
    );
  });

  it.each([
    'https://example.test',
    'example.test/path',
    'example.test?secret=1',
    'user@example.test',
    'example.test:443',
    '//example.test',
    ' example.test',
    'example.test#fragment',
    '-bad.test',
    'bad_.test',
    'example.test.',
    '256.1.1.1',
    '=formula.test',
  ])('rejects non-hostname input %s', (domain) => {
    expect(() => activityHostname(domain)).toThrow();
    expect(() => parseActivityImport(json([day('2026-12-17', 1, domain)]), 'json')).toThrow();
  });

  it('normalizes hostname case and rejects malformed JSON schemas, dates, UUIDs and categories', () => {
    expect(activityHostname('[::1]')).toBe('[::1]');
    expect(activityHostname('[2001:db8::1]')).toBe('[2001:db8::1]');
    expect(() => activityHostname('[::1]:80')).toThrow();
    expect(() => activityHostname('[::1]/path')).toThrow();
    expect(() => activityHostname('[invalid]')).toThrow();
    expect(
      parseActivityImport(json([day('2026-12-17', 1, 'EXAMPLE.test')]), 'json')[0]?.domains[0]
        ?.domain,
    ).toBe('example.test');
    const invalid = [
      '{',
      'null',
      '[]',
      '{}',
      JSON.stringify({ version: 2, kind: 'activity_export', days: [] }),
      json([{ ...day(), date: '2026-02-29' }]),
      json([{ ...day(), date: '0000-01-01' }]),
      json([{ ...day(), date: '2026-1-01' }]),
      json([{ ...day(), sourceId: '=unsafe' }]),
      json([{ ...day(), version: 2 }]),
      json([
        { ...day(), domains: [{ domain: 'example.test', milliseconds: 1, category: 'Unknown' }] },
      ]),
      json([day(), day()]),
    ];
    for (const text of invalid) expect(() => parseActivityImport(text, 'json')).toThrow();
  });

  it('rejects negative, nonfinite, oversized and cumulative source/day time and duplicate domains', () => {
    for (const value of [-1, NaN, Infinity, 86400001])
      expect(() => parseActivityImport(json([day('2026-12-17', value)]), 'json')).toThrow();
    expect(() =>
      parseActivityImport(
        json([
          {
            ...day(),
            domains: [
              { domain: 'one.test', milliseconds: 50000000, category: 'Other' },
              { domain: 'two.test', milliseconds: 50000000, category: 'Other' },
            ],
          },
        ]),
        'json',
      ),
    ).toThrow();
    expect(() =>
      parseActivityImport(
        json([{ ...day(), domains: [...day().domains, ...day().domains] }]),
        'json',
      ),
    ).toThrow();
    expect(parseActivityImport(json([day('2026-12-17', 86400000)]), 'json')).toHaveLength(1);
  });

  it('rejects malformed CSV quotes, headers, field counts, formulas and duplicate domain rows', () => {
    const header = 'date,sourceId,domain,milliseconds,category\n';
    for (const text of [
      'wrong header',
      header + '"unterminated',
      header + `2026-12-17,${SOURCE},example.test,NaN,Other`,
      header + `2026-12-17,${SOURCE},example.test,=10,Other`,
      header + `2026-12-17,${SOURCE},example.test,10,Other,extra`,
      header + `2026-12-17,${SOURCE},"example.test"bad,10,Other`,
      header + `2026-12-17,${SOURCE},example.test,10`,
      header +
        [
          `2026-12-17,${SOURCE},example.test,10,Other`,
          `2026-12-17,${SOURCE},example.test,20,Other`,
        ].join('\n'),
    ])
      expect(() => parseActivityImport(text, 'csv')).toThrow();
  });

  it('caps bytes, snapshot count and per-day domain count before accepting an import', () => {
    expect(() => parseActivityImport(' '.repeat(ACTIVITY_MAX_BYTES + 1), 'json')).toThrow();
    expect(() =>
      parseActivityImport(json(Array.from({ length: 3661 }, () => day())), 'json'),
    ).toThrow();
    expect(() =>
      parseActivityImport(
        json([
          {
            ...day(),
            domains: Array.from({ length: 1001 }, (_, index) => ({
              domain: `domain${index}.test`,
              milliseconds: 1,
              category: 'Other',
            })),
          },
        ]),
        'json',
      ),
    ).toThrow();
  });

  it('formula-protects every CSV cell even for an untrusted programmatic export caller', () => {
    const malicious = {
      ...day(),
      sourceId: '=SUM(1,1)',
      domains: [{ domain: '@unsafe', milliseconds: 1, category: 'Other' as const }],
    };
    const csv = exportActivity([malicious], 'csv', { '@unsafe': 'Other' });
    expect(csv).toContain('"\'=SUM(1,1)"');
    expect(csv).toContain('"\'@unsafe"');
  });
});

describe('ActivityInsightsService memory, preferences and encrypted reads', () => {
  it('only runs workspace sync when explicitly requested and keeps local snapshots after network failure', async () => {
    const { service, sync } = setup();
    sync.items.set([row('local', day())]);
    await service.refresh();
    expect(sync.syncNow).not.toHaveBeenCalled();
    sync.error.set('offline');
    await service.refresh(true);
    expect(sync.syncNow).toHaveBeenCalledTimes(1);
    expect(service.days()).toHaveLength(1);
    expect(service.error()).toContain('Sync was unavailable');
  });
  it('imports offline/signed out, replaces source/day snapshots and atomically rejects invalid imports', async () => {
    const { service, sync } = setup(false);
    service.importText(json([day()]), 'json');
    service.importText(json([day('2026-12-17', 120000)]), 'json');
    service.importText(exportActivity([day('2026-12-18')], 'csv'), 'csv');
    expect(service.days()).toHaveLength(2);
    expect(service.days()[0]?.domains[0]?.milliseconds).toBe(120000);
    const before = service.days();
    expect(() =>
      service.importText(json([day('2026-12-19'), { invalid: true }]), 'json'),
    ).toThrow();
    expect(service.days()).toEqual(before);
    await service.refresh();
    expect(sync.loadLocalState).not.toHaveBeenCalled();
    expect(service.days()).toEqual(before);
  });

  it('persists only bounded preferences and restores overrides, goals and limits', () => {
    const { service } = setup(false);
    service.importText(json([day()]), 'json');
    service.setCategory('GITHUB.com', 'Research');
    service.setGoal(45);
    service.setLimit('github.com', 30);
    expect(localStorage.getItem('workdesk.activityCategories')).toBe('{"github.com":"Research"}');
    expect(localStorage.getItem('workdesk.activityGoalMinutes')).toBe('45');
    expect(localStorage.getItem('workdesk.activityLimits')).toBe('{"github.com":30}');
    expect(Object.keys(localStorage)).toHaveLength(3);
    expect(JSON.stringify(localStorage)).not.toContain(SOURCE);
    expect(JSON.stringify(localStorage)).not.toContain('milliseconds');
    TestBed.resetTestingModule();
    const restored = setup(false).service;
    expect(restored.days()).toEqual([]);
    expect(restored.overrides()['github.com']).toBe('Research');
    expect(restored.goalMinutes()).toBe(45);
    expect(restored.limits()['github.com']).toBe(30);
    restored.setCategory('github.com', '');
    restored.setLimit('github.com', 0);
    expect(restored.overrides()).toEqual({});
    expect(restored.limits()).toEqual({});
  });

  it('rejects invalid preferences and handles corrupt or unavailable local storage', () => {
    localStorage.setItem(
      'workdesk.activityCategories',
      '{"https://bad.test":"Research","github.com":"Bad"}',
    );
    localStorage.setItem('workdesk.activityLimits', '{"example.test":-5}');
    localStorage.setItem('workdesk.activityGoalMinutes', 'null');
    const { service } = setup(false);
    expect(service.overrides()).toEqual({});
    expect(service.limits()).toEqual({});
    expect(service.goalMinutes()).toBe(120);
    expect(() => service.setCategory('https://bad.test', 'Other')).toThrow();
    expect(() => service.setCategory('example.test', 'Bad')).toThrow();
    for (const value of [-1, 1441, NaN, 1.5]) {
      expect(() => service.setGoal(value)).toThrow();
      expect(() => service.setLimit('example.test', value)).toThrow();
    }
    vi.stubGlobal('localStorage', {
      setItem: () => {
        throw new Error('Unavailable');
      },
    });
    service.setGoal(30);
    expect(service.goalMinutes()).toBe(30);
    expect(service.preferenceError()).toContain('unavailable');
  });

  it('uses the newest encrypted source/date snapshot and never adds its imported copy', async () => {
    const { service, sync, vault } = setup();
    service.importText(json([day('2026-12-17', 900000), day('2026-12-18')]), 'json');
    sync.items.set([
      row('old', day(), '2026-12-17T10:00:00Z'),
      row('new', day('2026-12-17', 180000)),
      row('other-source', day('2026-12-17', 60000, 'github.com', OTHER_SOURCE)),
      { ...row('deleted', day('2026-12-20')), deletedAt: '2026-12-20T00:00:00Z' },
      { ...row('note', { kind: 'note' }), itemType: 'note' },
    ]);
    await service.refresh();
    expect(service.days()).toHaveLength(3);
    expect(aggregateActivity(service.days(), 'Daily', '2026-12-17').totalMilliseconds).toBe(240000);
    expect(vault.decryptRecord).toHaveBeenCalledTimes(3);
    await service.refresh();
    service.importText(json([day('2026-12-17', 1000000)]), 'json');
    expect(aggregateActivity(service.days(), 'Daily', '2026-12-17').totalMilliseconds).toBe(240000);
  });

  it('reports invalid encrypted records without accepting their activity and wipes decrypted buffers', async () => {
    const { service, sync, vault } = setup();
    sync.items.set([
      row('valid', day()),
      row('invalid', day('2026-12-17', -1)),
      row('profile', { kind: 'autofill_profile' }),
    ]);
    const buffers: Uint8Array[] = [];
    vault.decryptRecord.mockImplementation(async (text) => {
      const bytes = new TextEncoder().encode(text);
      buffers.push(bytes);
      return bytes;
    });
    await service.refresh();
    expect(service.days()).toHaveLength(1);
    expect(service.error()).toContain('1 encrypted record');
    expect(buffers.every((bytes) => bytes.every((byte) => byte === 0))).toBe(true);
  });

  it('clears imports and summaries immediately on lock and prevents late decryption from restoring them', async () => {
    const { service, sync, vault, lock } = setup();
    service.importText(json([day('2026-12-18')]), 'json');
    service.setGoal(30);
    sync.items.set([row('late', day())]);
    const late = deferred<Uint8Array>();
    vault.decryptRecord.mockReturnValueOnce(late.promise);
    const refreshing = service.refresh();
    await Promise.resolve();
    lock();
    expect(service.days()).toEqual([]);
    const bytes = new TextEncoder().encode(json([day()]));
    late.resolve(bytes);
    await refreshing;
    expect(bytes.every((byte) => byte === 0)).toBe(true);
    expect(service.days()).toEqual([]);
    expect(service.loading()).toBe(false);
    expect(service.goalMinutes()).toBe(30);
  });

  it('guards lock/unlock cycles while local state is loading', async () => {
    const { service, sync, vault, lock } = setup();
    const late = deferred<undefined>();
    sync.loadLocalState.mockReturnValueOnce(late.promise);
    sync.items.set([row('late', day())]);
    const refreshing = service.refresh();
    lock();
    vault.unlocked.set(true);
    late.resolve(undefined);
    await refreshing;
    expect(vault.decryptRecord).not.toHaveBeenCalled();
    expect(service.days()).toEqual([]);
  });

  it('hides data synchronously on account switch and discards late reads even before effects run', async () => {
    const { service, sync, vault, auth } = setup();
    service.importText(json([day('2026-12-18')]), 'json');
    sync.items.set([row('late', day())]);
    const late = deferred<Uint8Array>();
    vault.decryptRecord.mockReturnValueOnce(late.promise);
    const refreshing = service.refresh();
    await Promise.resolve();
    auth.user.set({ ...USER, id: 'other-user' });
    expect(service.days()).toEqual([]);
    late.resolve(new TextEncoder().encode(JSON.stringify(day())));
    await refreshing;
    TestBed.tick();
    expect(service.days()).toEqual([]);
    expect(service.loading()).toBe(false);
  });

  it('clears on logout and guards delayed file imports across lock and authentication changes', async () => {
    const { service, lock, logout } = setup();
    for (const transition of [lock, logout]) {
      service.importText(json([day()]), 'json');
      const late = deferred<string>();
      const reading = service.importFile({ size: 100, text: () => late.promise }, 'json');
      transition();
      late.resolve(json([day()]));
      await reading;
      expect(service.days()).toEqual([]);
      expect(service.importing()).toBe(false);
      expect(service.notice()).toBeNull();
    }
  });

  it('rejects oversized files before reading and preserves imported state on malformed file imports', async () => {
    const { service } = setup(false);
    service.importText(json([day()]), 'json');
    const text = vi.fn(async () => json([day()]));
    await service.importFile({ size: ACTIVITY_MAX_BYTES + 1, text }, 'json');
    expect(text).not.toHaveBeenCalled();
    expect(service.error()).toContain('5 MiB');
    await service.importFile({ size: 1, text: async () => '{' }, 'json');
    expect(service.days()).toHaveLength(1);
    expect(service.error()).toContain('Invalid activity');
  });

  it('keeps a newer refresh when an earlier refresh finishes last', async () => {
    const { service, sync, vault } = setup();
    sync.items.set([row('old', day())]);
    const late = deferred<Uint8Array>();
    vault.decryptRecord.mockReturnValueOnce(late.promise);
    const oldRefresh = service.refresh();
    await Promise.resolve();
    sync.items.set([row('new', day('2026-12-17', 180000))]);
    await service.refresh();
    late.resolve(new TextEncoder().encode(JSON.stringify(day())));
    await oldRefresh;
    expect(service.days()[0]?.domains[0]?.milliseconds).toBe(180000);
  });

  it('excludes activity_daily from Secure Vault without marking it unreadable', async () => {
    const { sync } = setup();
    sync.items.set([
      row('activity', day()),
      row('legacy', { title: 'Synthetic note', body: 'Example content' }),
    ]);
    const secrets = TestBed.inject(VaultSecretsService);
    await secrets.refresh();
    expect(secrets.secrets()).toHaveLength(1);
    expect(secrets.secrets()[0]?.payload.kind).toBe('note');
    expect(secrets.unreadable()).toEqual([]);
  });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACTIVITY_CATEGORIES,
  activityCategory,
  activityDailySummaries,
  activityDomain,
  advanceActivity,
  createActivityState,
  exportActivityCsv,
  exportActivityJson,
  MAX_ACTIVITY_DELTA_MS,
  normalizeActivityDomain,
  pruneActivity,
  readActivityState,
  type ActivityDaily,
  type ActivityState,
} from '../src/activity-tracker.js';

const now = Date.parse('2026-12-17T12:00:00Z');
const initial = (): ActivityState => ({
  ...createActivityState('synthetic-source'),
  enabled: true,
});
const total = (state: ActivityState): number =>
  state.days.reduce(
    (sum, day) => sum + day.domains.reduce((duration, row) => duration + row.milliseconds, 0),
    0,
  );
const day = (date: string, milliseconds = 1000): ActivityDaily => ({
  kind: 'activity_daily',
  version: 1,
  sourceId: 'synthetic-source',
  date,
  domains: [{ domain: 'example.test', milliseconds, category: 'Other' }],
});

test('tracking defaults off with random local identity, and cannot account while disabled or paused', () => {
  const state = createActivityState();
  assert.equal(state.enabled, false);
  assert.equal(state.paused, false);
  assert.equal(state.retentionDays, 30);
  assert.match(state.sourceId, /^[\da-f-]{36}$/u);
  assert.notEqual(createActivityState().sourceId, state.sourceId);
  assert.equal(advanceActivity(state, 'example.test', now).active, null);
  const paused = {
    ...initial(),
    paused: true,
    active: { domain: 'example.test', since: now - 1000 },
  };
  assert.equal(total(advanceActivity(paused, 'example.test', now)), 0);
  assert.equal(advanceActivity(paused, 'example.test', now).active, null);
});

test('HTTP(S) observations return only canonical hostnames and reject non-web or malformed inputs', () => {
  assert.equal(
    activityDomain('https://EXAMPLE.test:443/private/path?q=secret#fragment'),
    'example.test',
  );
  assert.equal(activityDomain('http://127.0.0.1:3000/path'), '127.0.0.1');
  assert.equal(activityDomain('http://[::1]:3000/path'), '[::1]');
  assert.equal(activityDomain('https://example.test./path'), 'example.test');
  for (const url of [
    undefined,
    'chrome://settings',
    'about:blank',
    'file:///tmp/a',
    'ftp://a.test',
    'https:///a.test',
    'https:a.test',
    'https://a.test\\@b.test',
    'https://a.test/\nsecret',
    'https://user:password@a.test',
    'data:text/plain,secret',
  ]) {
    assert.equal(activityDomain(url), null, String(url));
  }
  for (const host of [
    'a.test/path',
    'a.test:80',
    'https://a.test',
    'a@b.test',
    ' a.test',
    '-a.test',
    '__proto__',
  ]) {
    assert.equal(normalizeActivityDomain(host), null, host);
  }
});

test('only one domain accounts at a time, same-domain tab changes do not double count', () => {
  let state = advanceActivity(initial(), 'a.test', now);
  state = advanceActivity(state, 'a.test', now + 1000);
  state = advanceActivity(state, 'b.test', now + 2500);
  state = advanceActivity(state, null, now + 3000);
  assert.equal(state.active, null);
  assert.deepEqual(state.days[0]?.domains, [
    { domain: 'a.test', milliseconds: 2500, category: 'Other' },
    { domain: 'b.test', milliseconds: 500, category: 'Other' },
  ]);
  assert.equal(total(advanceActivity(state, null, now + 10_000)), 3000);
});

test('manual pause boundary excludes all paused time and resume starts a fresh interval', () => {
  let state = advanceActivity(initial(), 'example.test', now);
  state = { ...advanceActivity(state, null, now + 1000), paused: true };
  state = advanceActivity(state, 'example.test', now + 60_000);
  assert.equal(total(state), 1000);
  state = advanceActivity({ ...state, paused: false }, 'example.test', now + 120_000);
  state = advanceActivity(state, null, now + 121_000);
  assert.equal(total(state), 2000);
});

test('clamps suspended deltas to five minutes, resets observation, rejects negative/invalid clocks', () => {
  let state = advanceActivity(initial(), 'example.test', now);
  state = advanceActivity(state, 'example.test', now + 86_400_000);
  assert.equal(total(state), MAX_ACTIVITY_DELTA_MS);
  assert.equal(state.active?.since, now + 86_400_000);
  state = advanceActivity(state, 'example.test', now + 86_401_000);
  assert.equal(total(state), MAX_ACTIVITY_DELTA_MS + 1000);
  assert.equal(total(advanceActivity(state, null, now)), total(state));
  assert.equal(advanceActivity(state, 'example.test', NaN).active, null);
});

test('splits a single interval at UTC midnight, including leap-day rollover', () => {
  const start = Date.parse('2028-02-29T23:59:30Z');
  let state = advanceActivity(initial(), 'example.test', start);
  state = advanceActivity(state, null, start + 90_000);
  assert.deepEqual(
    state.days.map((entry) => [entry.date, entry.domains[0]?.milliseconds]),
    [
      ['2028-02-29', 30_000],
      ['2028-03-01', 60_000],
    ],
  );
});

test('default categories use hostname boundaries and exact overrides apply retroactively', () => {
  assert.deepEqual(ACTIVITY_CATEGORIES, [
    'Development',
    'Research',
    'Communication',
    'Entertainment',
    'Other',
  ]);
  const state = initial();
  for (const [host, category] of [
    ['github.com', 'Development'],
    ['en.wikipedia.org', 'Research'],
    ['app.slack.com', 'Communication'],
    ['youtube.com', 'Entertainment'],
    ['notgithub.com', 'Other'],
    ['github.com.evil.test', 'Other'],
  ] as const)
    assert.equal(activityCategory(state, host), category);
  const tracked = advanceActivity(advanceActivity(state, 'github.com', now), null, now + 1000);
  assert.equal(
    activityDailySummaries({ ...tracked, categoryOverrides: { 'github.com': 'Research' } })[0]
      ?.domains[0]?.category,
    'Research',
  );
});

test('exclusions cover a host and its subdomains, with no lookalike exclusion or accidental flush', () => {
  const state = { ...initial(), excludedDomains: ['example.test'] };
  assert.equal(advanceActivity(state, 'sub.example.test', now).active, null);
  assert.equal(advanceActivity(state, 'example.test', now).active, null);
  assert.equal(advanceActivity(state, 'notexample.test', now).active?.domain, 'notexample.test');
  const active = { ...state, active: { domain: 'example.test', since: now - 1000 } };
  assert.equal(total(advanceActivity(active, null, now)), 0);
});

test('all retention options include today and boundary day and prune older/future days', () => {
  for (const retentionDays of [7, 30, 90] as const) {
    const boundary = new Date(now - (retentionDays - 1) * 86_400_000).toISOString().slice(0, 10);
    const older = new Date(now - retentionDays * 86_400_000).toISOString().slice(0, 10);
    const state = pruneActivity(
      {
        ...initial(),
        retentionDays,
        days: [day(older), day(boundary), day('2026-12-17'), day('2026-12-18')],
      },
      now,
    );
    assert.deepEqual(
      state.days.map((entry) => entry.date),
      [boundary, '2026-12-17'],
    );
  }
});

test('persisted state survives worker round trips with the same identity and active checkpoint', () => {
  let state = advanceActivity(initial(), 'example.test', now);
  state = advanceActivity(state, 'example.test', now + 1000);
  const restored = readActivityState(JSON.parse(JSON.stringify(state)) as unknown, now + 2000);
  assert.deepEqual(restored, state);
  assert.equal(total(advanceActivity(restored, null, now + 2000)), 2000);
  assert.equal(
    readActivityState({ ...state, active: { ...state.active, since: now + 10_000 } }, now).active,
    null,
  );
});

test('read shape strips URLs/titles and malformed history, replaces duplicate date/source snapshots', () => {
  const state = readActivityState(
    {
      ...initial(),
      url: 'https://example.test/private',
      title: 'secret title',
      excludedDomains: ['example.test/path', 'EXAMPLE.TEST', 'example.test'],
      categoryOverrides: {
        'example.test': 'Research',
        'a.test/path': 'Other',
        'invalid.test': 'Invalid',
      },
      days: [
        day('2026-12-17', 1000),
        day('2026-12-17', 2500),
        day('2026-02-31'),
        { ...day('2026-12-17'), sourceId: 'another-source' },
        {
          ...day('2026-12-16'),
          domains: [{ domain: 'https://a.test/private', milliseconds: 1, category: 'Other' }],
        },
      ],
      active: { domain: 'example.test/path', since: now - 1000, title: 'secret' },
    },
    now,
  );
  assert.equal(total(state), 0);
  assert.deepEqual(state.excludedDomains, ['example.test']);
  assert.deepEqual(state.categoryOverrides, { 'example.test': 'Research' });
  assert.equal(state.active, null);
  assert.doesNotMatch(JSON.stringify(state), /private|secret|title|url/u);
  assert.equal(readActivityState({ version: 1, enabled: true }, now).enabled, false);
});

test('rehydration replaces duplicate snapshots and caps each UTC day at 24 hours', () => {
  const state = readActivityState(
    {
      ...initial(),
      days: [day('2026-12-17', 1000), day('2026-12-17', 2500)],
    },
    now,
  );
  assert.equal(total(state), 2500);
  const capped = readActivityState(
    {
      ...initial(),
      days: [
        {
          ...day('2026-12-17'),
          domains: [
            { domain: 'a.test', milliseconds: 86_399_000, category: 'Other' },
            { domain: 'b.test', milliseconds: 5000, category: 'Other' },
          ],
        },
      ],
      active: { domain: 'b.test', since: now - 1000 },
    },
    now,
  );
  assert.equal(total(capped), 86_400_000);
  assert.equal(total(advanceActivity(capped, null, now)), 86_400_000);
});

test('exports follow the shared schema and CSV columns, never including settings or active checkpoint', () => {
  const state = { ...initial(), days: [day('2026-12-17', 1500), day('2026-12-17', 2000)] };
  const exported = JSON.parse(exportActivityJson(state)) as {
    version: number;
    kind: string;
    days: ActivityDaily[];
  };
  assert.deepEqual(exported, {
    version: 1,
    kind: 'activity_export',
    days: [day('2026-12-17', 2000)],
  });
  assert.equal(
    exportActivityCsv(state),
    'date,sourceId,domain,milliseconds,category\r\n"2026-12-17","synthetic-source","example.test","2000","Other"',
  );
  assert.doesNotMatch(exportActivityJson(state), /enabled|paused|excludedDomains|active|since/u);
  assert.equal(
    exportActivityCsv(createActivityState()),
    'date,sourceId,domain,milliseconds,category',
  );
});

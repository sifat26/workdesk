import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { ACTIVITY_ALARM, installActivityTracking } from '../src/activity-background.js';
import {
  ACTIVITY_STORAGE_KEY,
  createActivityState,
  type ActivityState,
} from '../src/activity-tracker.js';

class Signal<Args extends unknown[] = []> {
  readonly listeners: ((...args: Args) => unknown)[] = [];
  addListener(listener: (...args: Args) => unknown): void {
    this.listeners.push(listener);
  }
  emit(...args: Args): void {
    for (const listener of this.listeners) listener(...args);
  }
}

function harness(t: TestContext, initial?: ActivityState) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'chrome');
  const data: Record<string, unknown> = initial
    ? { [ACTIVITY_STORAGE_KEY]: structuredClone(initial) }
    : {};
  const session: Record<string, unknown> = {};
  const env = {
    now: Date.parse('2026-12-17T12:00:00Z'),
    allowed: false,
    idle: 'active',
    window: { id: 1, focused: true, incognito: false, state: 'normal' } as Record<string, unknown>,
    tabs: [
      {
        id: 1,
        active: true,
        incognito: false,
        windowId: 1,
        url: 'https://example.test/private?q=secret',
        title: 'Private title',
      },
    ] as Record<string, unknown>[],
    reads: { tabs: 0, idle: 0, windows: 0 },
    alarms: new Set<string>(),
    interval: 0,
    writes: 0,
    concurrentWrites: 0,
    maxConcurrentWrites: 0,
    failWrites: false,
    data,
    session,
  };
  const onMessage = new Signal<[unknown, { id: string }, (response: unknown) => void]>();
  const onStartup = new Signal();
  const onInstalled = new Signal();
  const onActivated = new Signal();
  const onUpdated = new Signal<[number, Record<string, unknown>]>();
  const onRemoved = new Signal();
  const onFocusChanged = new Signal<[number]>();
  const onStateChanged = new Signal<[string]>();
  const onAlarm = new Signal<[{ name: string }]>();
  const onPermissionsRemoved = new Signal();
  const api = {
    runtime: { id: 'test-extension', onMessage, onStartup, onInstalled },
    extension: { inIncognitoContext: false },
    permissions: {
      contains: async (request: { permissions: string[] }) => {
        assert.deepEqual(request.permissions, ['tabs', 'idle', 'alarms']);
        return env.allowed;
      },
      onRemoved: onPermissionsRemoved,
    },
    storage: {
      local: {
        get: async () => structuredClone(data),
        set: async (items: Record<string, unknown>) => {
          env.concurrentWrites++;
          env.maxConcurrentWrites = Math.max(env.maxConcurrentWrites, env.concurrentWrites);
          await Promise.resolve();
          env.concurrentWrites--;
          if (env.failWrites) throw new Error('sensitive browser detail');
          Object.assign(data, structuredClone(items));
          env.writes++;
        },
      },
      session: {
        get: async () => structuredClone(session),
        set: async (items: Record<string, unknown>) => {
          Object.assign(session, items);
        },
      },
    },
    tabs: {
      onActivated,
      onUpdated,
      onRemoved,
      query: async () => {
        env.reads.tabs++;
        return env.tabs;
      },
    },
    windows: {
      WINDOW_ID_NONE: -1,
      onFocusChanged,
      getLastFocused: async () => {
        env.reads.windows++;
        return env.window;
      },
    },
    idle: {
      onStateChanged,
      queryState: async (seconds: number) => {
        assert.equal(seconds, 60);
        env.reads.idle++;
        return env.idle;
      },
      setDetectionInterval: (seconds: number) => {
        env.interval = seconds;
      },
    },
    alarms: {
      onAlarm,
      create: async (name: string, config: { periodInMinutes: number }) => {
        assert.equal(config.periodInMinutes, 1);
        env.alarms.add(name);
      },
      clear: async (name: string) => env.alarms.delete(name),
    },
  };
  Object.defineProperty(globalThis, 'chrome', { configurable: true, value: api });
  t.mock.method(Date, 'now', () => env.now);
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'chrome', old);
    else Reflect.deleteProperty(globalThis, 'chrome');
  });
  const request = (
    action: string,
    extra: Record<string, unknown> = {},
    sender = 'test-extension',
  ): Promise<{ state?: ActivityState; error?: string }> =>
    new Promise((resolve) => {
      const listener = onMessage.listeners[0];
      assert.ok(listener, 'listener is installed synchronously');
      listener({ type: 'activity', action, ...extra }, { id: sender }, (response) => {
        resolve(response as { state?: ActivityState; error?: string });
      });
    });
  const state = async (): Promise<ActivityState> => {
    const result = await request('get');
    assert.ok(result.state, result.error);
    return result.state;
  };
  const command = async (
    action: string,
    extra: Record<string, unknown> = {},
  ): Promise<ActivityState> => {
    const result = await request(action, extra);
    assert.ok(result.state, result.error);
    return result.state;
  };
  const error = async (
    action: string,
    extra: Record<string, unknown> = {},
    sender?: string,
  ): Promise<string> => {
    const result = await request(action, extra, sender);
    assert.ok(result.error);
    return result.error;
  };
  const total = (value: ActivityState): number =>
    value.days.reduce(
      (sum, day) => sum + day.domains.reduce((duration, row) => duration + row.milliseconds, 0),
      0,
    );
  return { env, api, request, command, error, state, total, install: installActivityTracking };
}

test('listeners register synchronously; disabled default never reads tabs/idle or creates an alarm', async (t) => {
  const h = harness(t);
  h.install();
  assert.equal(h.api.runtime.onMessage.listeners.length, 1);
  assert.equal(h.api.tabs.onActivated.listeners.length, 1);
  assert.equal(h.api.idle.onStateChanged.listeners.length, 1);
  assert.equal((await h.state()).enabled, false);
  h.api.tabs.onActivated.emit();
  h.api.tabs.onUpdated.emit(1, { url: 'https://example.test/secret' });
  h.api.windows.onFocusChanged.emit(1);
  h.api.idle.onStateChanged.emit('active');
  h.api.alarms.onAlarm.emit({ name: ACTIVITY_ALARM });
  await h.state();
  assert.deepEqual(h.env.reads, { tabs: 0, idle: 0, windows: 0 });
  assert.equal(h.env.alarms.size, 0);
  assert.equal(h.env.writes, 0);
  assert.deepEqual(h.env.session, {});
});

test('enable requires existing permissions; revoked permissions fail closed without new tab/idle reads', async (t) => {
  const h = harness(t);
  h.install();
  assert.match(await h.error('enable'), /requires tabs, idle and alarms/u);
  assert.deepEqual(h.env.reads, { tabs: 0, idle: 0, windows: 0 });
  h.env.allowed = true;
  const enabled = await h.command('enable');
  assert.equal(enabled.enabled, true);
  assert.equal(enabled.active?.domain, 'example.test');
  assert.equal(h.env.interval, 60);
  assert.ok(h.env.alarms.has(ACTIVITY_ALARM));
  const reads = { ...h.env.reads };
  h.env.allowed = false;
  h.api.permissions.onRemoved.emit();
  assert.equal((await h.state()).enabled, false);
  assert.deepEqual(h.env.reads, reads);
  assert.equal(h.env.alarms.size, 0);
});

test('optional event APIs granted after installation register listeners exactly once on enable', async (t) => {
  const h = harness(t);
  const idle = h.api.idle;
  const alarms = h.api.alarms;
  Reflect.deleteProperty(h.api, 'idle');
  Reflect.deleteProperty(h.api, 'alarms');
  h.install();
  assert.equal((await h.state()).enabled, false);
  assert.equal(idle.onStateChanged.listeners.length, 0);
  assert.equal(alarms.onAlarm.listeners.length, 0);
  Object.assign(h.api, { idle, alarms });
  h.env.allowed = true;
  await h.command('enable');
  assert.equal(idle.onStateChanged.listeners.length, 1);
  assert.equal(alarms.onAlarm.listeners.length, 1);
  await h.command('disable');
  await h.command('enable');
  assert.equal(idle.onStateChanged.listeners.length, 1);
  assert.equal(alarms.onAlarm.listeners.length, 1);
});

test('blur, idle, manual pause, resume and disable enforce accounting boundaries', async (t) => {
  const h = harness(t);
  h.install();
  h.env.allowed = true;
  await h.request('enable');
  h.env.now += 1000;
  h.api.windows.onFocusChanged.emit(-1);
  h.env.window.focused = false;
  assert.equal(h.total(await h.state()), 1000);
  h.env.now += 10_000;
  h.env.window.focused = true;
  h.api.windows.onFocusChanged.emit(1);
  await h.state();
  h.env.now += 1000;
  h.api.idle.onStateChanged.emit('idle');
  h.env.idle = 'idle';
  assert.equal(h.total(await h.state()), 2000);
  h.env.now += 10_000;
  h.env.idle = 'active';
  h.api.idle.onStateChanged.emit('active');
  await h.state();
  h.env.now += 1000;
  assert.equal(h.total(await h.command('pause')), 3000);
  const reads = { ...h.env.reads };
  h.env.now += 10_000;
  await h.state();
  assert.deepEqual(h.env.reads, reads);
  await h.request('resume');
  h.env.now += 1000;
  const disabled = await h.command('disable');
  assert.equal(h.total(disabled), 4000);
  assert.equal(disabled.active, null);
  assert.equal(h.env.alarms.size, 0);
});

test('absent focus/incognito state, minimized windows, multiple tabs and nonweb tabs fail closed', async (t) => {
  const h = harness(t);
  h.install();
  h.env.allowed = true;
  await h.request('enable');
  for (const patch of [
    { focused: undefined },
    { incognito: undefined },
    { incognito: true },
    { state: 'minimized' },
  ]) {
    h.env.window = { id: 1, focused: true, incognito: false, state: 'normal', ...patch };
    assert.equal((await h.state()).active, null);
  }
  h.env.window = { id: 1, focused: true, incognito: false, state: 'normal' };
  for (const patch of [
    { incognito: undefined },
    { incognito: true },
    { active: false },
    { windowId: 2 },
    { url: 'chrome://settings' },
  ]) {
    h.env.tabs = [
      { id: 1, active: true, incognito: false, windowId: 1, url: 'https://example.test', ...patch },
    ];
    assert.equal((await h.state()).active, null);
  }
  h.env.tabs = [
    { active: true, incognito: false, windowId: 1, url: 'https://a.test' },
    { active: true, incognito: false, windowId: 1, url: 'https://b.test' },
  ];
  assert.equal((await h.state()).active, null);
});

test('browser startup discards offline gap even when same domain is still selected', async (t) => {
  const timestamp = Date.parse('2026-12-17T12:00:00Z');
  const h = harness(t, {
    ...createActivityState('synthetic-source'),
    enabled: true,
    active: { domain: 'example.test', since: timestamp - 86_400_000 },
  });
  h.env.allowed = true;
  h.install();
  const state = await h.state();
  assert.equal(h.total(state), 0);
  assert.equal(state.active?.since, timestamp);
  h.env.now += 1000;
  assert.equal(h.total(await h.state()), 1000);
  h.env.now += 86_400_000;
  h.api.runtime.onStartup.emit();
  assert.equal(h.total(await h.state()), 1000);
});

test('worker revival rehydrates local checkpoint and reconciles observation before bounded flush', async (t) => {
  const timestamp = Date.parse('2026-12-17T12:00:00Z');
  const h = harness(t, {
    ...createActivityState('synthetic-source'),
    enabled: true,
    active: { domain: 'example.test', since: timestamp - 900_000 },
  });
  h.env.session['workdesk_activity_browser_session'] = true;
  h.env.allowed = true;
  h.install();
  const state = await h.state();
  assert.equal(state.sourceId, 'synthetic-source');
  assert.equal(h.total(state), 300_000);
  assert.equal(state.active?.since, timestamp);
  assert.doesNotMatch(JSON.stringify(h.env.data), /private|secret|title|https:/iu);
});

test('worker revival drops unobserved interval if current domain changed', async (t) => {
  const timestamp = Date.parse('2026-12-17T12:00:00Z');
  const h = harness(t, {
    ...createActivityState('synthetic-source'),
    enabled: true,
    active: { domain: 'previous.test', since: timestamp - 60_000 },
  });
  h.env.session['workdesk_activity_browser_session'] = true;
  h.env.allowed = true;
  h.install();
  assert.equal(h.total(await h.state()), 0);
});

test('worker revival while unfocused discards the checkpoint without reading tabs', async (t) => {
  const timestamp = Date.parse('2026-12-17T12:00:00Z');
  const h = harness(t, {
    ...createActivityState('synthetic-source'),
    enabled: true,
    active: { domain: 'example.test', since: timestamp - 60_000 },
  });
  h.env.session['workdesk_activity_browser_session'] = true;
  h.env.allowed = true;
  h.env.window.focused = false;
  h.install();
  assert.equal(h.total(await h.state()), 0);
  assert.equal(h.env.reads.tabs, 0);
});

test('navigation and tab events account only the one currently observed hostname', async (t) => {
  const h = harness(t);
  h.install();
  h.env.allowed = true;
  await h.command('enable');
  h.env.now += 1000;
  h.api.tabs.onUpdated.emit(1, { url: 'https://example.test/other-private-path' });
  await h.state();
  h.env.now += 1000;
  h.env.tabs = [
    { id: 2, active: true, incognito: false, windowId: 1, url: 'https://second.test/path' },
  ];
  h.api.tabs.onActivated.emit();
  await h.state();
  h.env.now += 1000;
  const state = await h.state();
  assert.deepEqual(
    state.days[0]?.domains.map((row) => [row.domain, row.milliseconds]),
    [
      ['example.test', 2000],
      ['second.test', 1000],
    ],
  );
  assert.doesNotMatch(JSON.stringify(h.env.data), /private|secret|title|https:/iu);
});

test('incognito extension context and unknown idle state never inspect tabs', async (t) => {
  const h = harness(t);
  h.install();
  h.env.allowed = true;
  h.api.extension.inIncognitoContext = true;
  await h.command('enable');
  assert.deepEqual(h.env.reads, { tabs: 0, idle: 0, windows: 0 });
  h.api.extension.inIncognitoContext = false;
  h.env.idle = 'unknown';
  assert.equal((await h.state()).active, null);
  assert.equal(h.env.reads.tabs, 0);
});

test('serialized concurrent messages retain all settings; exclusions purge history; clear preserves identity', async (t) => {
  const h = harness(t);
  h.install();
  h.env.allowed = true;
  const enabled = await h.command('enable');
  h.env.now += 1000;
  const results = await Promise.all([
    h.request('retention', { value: 7 }),
    h.request('category', { domain: 'example.test', value: 'Research' }),
    h.request('exclude', { domain: 'example.test', value: true }),
  ]);
  assert.ok(results.every((result) => result.state));
  let state = await h.state();
  assert.equal(state.retentionDays, 7);
  assert.equal(state.categoryOverrides['example.test'], 'Research');
  assert.deepEqual(state.excludedDomains, ['example.test']);
  assert.equal(h.total(state), 0);
  assert.equal(state.active, null);
  await h.request('exclude', { domain: 'example.test', value: false });
  h.env.now += 1000;
  assert.equal(h.total(await h.state()), 1000);
  state = await h.command('clear');
  assert.equal(h.total(state), 0);
  assert.equal(state.sourceId, enabled.sourceId);
  assert.equal(state.enabled, true);
  assert.equal(h.env.maxConcurrentWrites, 1);
});

test('invalid messages reject safely and storage failures do not poison the queue', async (t) => {
  const h = harness(t);
  h.install();
  await h.state();
  assert.match(await h.error('get', {}, 'other-extension'), /must come from/u);
  assert.match(await h.error('retention', { value: 1 }), /Retention must/u);
  assert.match(
    await h.error('exclude', { domain: 'https://example.test', value: true }),
    /Invalid domain/u,
  );
  assert.match(
    await h.error('category', { domain: 'example.test', value: 'unknown' }),
    /Invalid domain/u,
  );
  assert.match(await h.error('unknown'), /Unknown activity/u);
  h.env.failWrites = true;
  assert.equal(
    (await h.request('clear')).error,
    'Activity storage or browser state is unavailable.',
  );
  h.env.failWrites = false;
  assert.equal((await h.state()).enabled, false);
});

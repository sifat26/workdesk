import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
  WorkDeskApiClient,
  type SyncMutationInput,
  type SyncPushResponse,
} from '@workdesk/api-client';
import { decryptEnvelope, generateKey, zeroBytes, type EncryptedEnvelope } from '@workdesk/crypto';
import { createActivityState, type ActivityState } from '../src/activity-tracker.js';
import { PopupActivity } from '../src/popup-activity.js';

class Control extends EventTarget {
  value = '';
  textContent = '';
  disabled = false;
  checked = false;
  className = '';
  href = '';
  download = '';
  children: Control[] = [];
  attributes: Record<string, string> = {};
  replaceChildren(...children: Control[]): void {
    this.children = children;
    this.textContent = '';
  }
  append(...children: Control[]): void {
    this.children.push(...children);
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  click(): void {
    if (!this.disabled) this.dispatchEvent(new Event('click'));
  }
}

class OptionDouble extends Control {
  constructor(text: string, value: string) {
    super();
    this.textContent = text;
    this.value = value;
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const today = new Date().toISOString().slice(0, 10);
const domain = 'synthetic-activity.example.test';

function activityState(): ActivityState {
  const state = createActivityState('synthetic-source');
  return {
    ...state,
    days: [
      {
        kind: 'activity_daily',
        version: 1,
        date: '2000-01-01',
        sourceId: state.sourceId,
        domains: [{ domain: 'old.example.test', milliseconds: 60000, category: 'Other' }],
      },
      {
        kind: 'activity_daily',
        version: 1,
        date: today,
        sourceId: state.sourceId,
        domains: [{ domain, milliseconds: 3900000, category: 'Other' }],
      },
    ],
    categoryOverrides: { [domain]: 'Research' },
    excludedDomains: ['ignored.example.test'],
  };
}

interface ActivityMessage {
  type: string;
  action: string;
  value?: unknown;
  domain?: string;
}

async function popup(t: TestContext) {
  const key = await generateKey();
  t.after(() => zeroBytes(key));
  const controls = new Map<string, Control>();
  for (const id of [
    'activity-enabled',
    'activity-pause',
    'activity-refresh',
    'activity-retention',
    'activity-clear',
    'activity-unignore',
    'activity-excluded',
    'activity-json',
    'activity-csv',
    'activity-sync',
    'activity-domains',
    'activity-status',
    'activity-total',
    'activity-panel',
  ])
    controls.set(id, new Control());
  const control = (id: string): Control => {
    const found = controls.get(id);
    assert.ok(found, `Missing test control: ${id}`);
    return found;
  };
  const windowDouble = new EventTarget();
  const messages: ActivityMessage[] = [];
  const permissions: chrome.permissions.Permissions[] = [];
  const confirms: string[] = [];
  const writes: unknown[] = [];
  const storageReads: unknown[] = [];
  const statuses: { message: string; tone: string }[] = [];
  const apiRequests: { url: string; init: RequestInit | undefined }[] = [];
  const network: string[] = [];
  const downloads: Control[] = [];
  const blobs: Blob[] = [];
  const revoked: string[] = [];
  const env = {
    state: activityState(),
    permissionReply: async (): Promise<boolean> => true,
    messageReply: async (message: ActivityMessage): Promise<unknown> => {
      assert.equal(message.type, 'activity');
      return { state: structuredClone(env.state) };
    },
    confirm: false,
    pushReply: async (mutations: SyncMutationInput[]): Promise<SyncPushResponse> => ({
      applied: mutations.map((mutation) => ({
        ...mutation,
        revision: 1,
        syncSeq: 1,
        deletedAt: null,
        updatedAt: new Date().toISOString(),
      })),
      conflicts: [],
      serverCursor: 1,
    }),
  };
  const api = new WorkDeskApiClient({
    baseUrl: 'https://api.example.test',
    fetch: async (input, init) => {
      apiRequests.push({ url: String(input), init });
      const body = JSON.parse(String(init?.body)) as { mutations: SyncMutationInput[] };
      return Response.json({ success: true, data: await env.pushReply(body.mutations) });
    },
  });
  const session = {
    api,
    token: 'synthetic-session-token' as string | null,
    userId: 'synthetic-user' as string | null,
    masterKey: key as Uint8Array | null,
  };
  const storageArea = (area: string) => ({
    get: async (name: unknown) => {
      storageReads.push({ area, name });
      return {};
    },
    set: async (items: unknown) => {
      writes.push({ area, items });
    },
    remove: async (name: unknown) => {
      writes.push({ area, name });
    },
  });
  const globals: Record<string, unknown> = {
    document: {
      getElementById: (id: string) => controls.get(id) ?? null,
      querySelector: (selector: string) => {
        assert.equal(selector, '[data-panel="activity"]');
        return control('activity-panel');
      },
      createElement: (tag: string) => {
        const created = new Control();
        if (tag === 'a')
          created.addEventListener('click', () => {
            downloads.push(created);
          });
        return created;
      },
    },
    window: Object.assign(windowDouble, {
      confirm: (message: string) => {
        confirms.push(message);
        return env.confirm;
      },
    }),
    Option: OptionDouble,
    chrome: {
      runtime: {
        sendMessage: (message: ActivityMessage) => {
          messages.push(structuredClone(message));
          return env.messageReply(message);
        },
      },
      permissions: {
        request: (permission: chrome.permissions.Permissions) => {
          permissions.push(permission);
          return env.permissionReply();
        },
      },
      storage: {
        local: storageArea('local'),
        session: storageArea('session'),
        sync: storageArea('sync'),
      },
    },
    localStorage: {
      setItem: (name: string, value: string) => {
        writes.push({ name, value });
      },
    },
    sessionStorage: {
      setItem: (name: string, value: string) => {
        writes.push({ name, value });
      },
    },
    indexedDB: {
      open: (name: string) => {
        writes.push({ indexedDB: name });
        throw new Error('Unexpected activity queue');
      },
    },
    fetch: async (input: RequestInfo | URL) => {
      network.push(String(input));
      throw new Error('Unexpected direct network request');
    },
  };
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  t.mock.method(URL, 'createObjectURL', (blob: Blob) => {
    blobs.push(blob);
    return `blob:synthetic-${blobs.length}`;
  });
  t.mock.method(URL, 'revokeObjectURL', (url: string) => {
    revoked.push(url);
  });
  const activity = new PopupActivity(
    () => ({ ...session }),
    (message, tone) => {
      statuses.push({ message, tone });
    },
  );
  return {
    activity,
    control,
    windowDouble,
    env,
    session,
    key,
    messages,
    permissions,
    confirms,
    writes,
    storageReads,
    statuses,
    apiRequests,
    network,
    downloads,
    blobs,
    revoked,
  };
}

type Popup = Awaited<ReturnType<typeof popup>>;

function assertLocalOnly(ui: Popup): void {
  assert.equal(ui.apiRequests.length, 0);
  assert.equal(ui.network.length, 0);
  assert.equal(ui.writes.length, 0);
  assert.equal(ui.storageReads.length, 0);
}

function assertMessage(ui: Popup, action: string, value?: unknown, domain?: string): void {
  assert.deepEqual(ui.messages.at(-1), { type: 'activity', action, value, domain });
}

function invalidate(ui: Popup, lifecycle: 'lock' | 'pagehide'): void {
  if (lifecycle === 'pagehide') ui.windowDouble.dispatchEvent(new Event('pagehide'));
  else {
    ui.activity.clearSensitive();
    if (ui.session.masterKey) zeroBytes(ui.session.masterKey);
    ui.session.masterKey = null;
    ui.activity.updateSession();
  }
}

test('initial load and opening or refreshing Activity only read local state and never enable or request permissions', async (t) => {
  for (const enabled of [false, true])
    await t.test(`stored enabled=${enabled}`, async (t) => {
      const ui = await popup(t);
      ui.env.state = { ...ui.env.state, enabled };
      ui.activity.bind();
      await flush();
      assert.equal(ui.control('activity-enabled').checked, enabled);
      assert.equal(ui.control('activity-pause').disabled, !enabled);
      assert.equal(ui.control('activity-total').textContent, '1h 5m active');
      assert.equal(
        ui.control('activity-domains').children[0]?.children[0]?.textContent,
        `${domain} - 1h 5m`,
      );
      ui.control('activity-panel').click();
      ui.control('activity-refresh').click();
      ui.activity.updateSession();
      await flush();
      assert.deepEqual(
        ui.messages.map((message) => message.action),
        ['get', 'get', 'get'],
      );
      assert.equal(ui.permissions.length, 0);
      assert.equal(ui.downloads.length, 0);
      assertLocalOnly(ui);
    });
});

test('only the explicit Enable gesture requests optional permissions synchronously, and enable waits for consent', async (t) => {
  const ui = await popup(t);
  ui.activity.bind();
  await flush();
  const pending = deferred<boolean>();
  ui.env.permissionReply = () => pending.promise;
  ui.control('activity-enabled').checked = true;
  ui.control('activity-enabled').dispatchEvent(new Event('change'));
  assert.deepEqual(ui.permissions, [{ permissions: ['tabs', 'idle', 'alarms'] }]);
  assert.deepEqual(
    ui.messages.map((message) => message.action),
    ['get'],
  );
  assert.equal(ui.control('activity-enabled').disabled, true);
  ui.env.state = { ...ui.env.state, enabled: true };
  pending.resolve(true);
  await flush();
  assertMessage(ui, 'enable');
  assert.equal(ui.control('activity-enabled').checked, true);
  assert.equal(ui.control('activity-enabled').disabled, false);
  ui.env.state = { ...ui.env.state, enabled: false };
  ui.control('activity-enabled').checked = false;
  ui.control('activity-enabled').dispatchEvent(new Event('change'));
  await flush();
  assertMessage(ui, 'disable');
  assert.equal(ui.permissions.length, 1);
  assert.equal(ui.control('activity-enabled').checked, false);
  assertLocalOnly(ui);
});

test('denied or failed permissions leave tracking disabled without sending enable', async (t) => {
  for (const result of ['denied', 'failed'])
    await t.test(result, async (t) => {
      const ui = await popup(t);
      ui.activity.bind();
      await flush();
      ui.env.permissionReply = async () => {
        if (result === 'failed') throw new Error('Synthetic permission failure');
        return false;
      };
      ui.control('activity-enabled').checked = true;
      ui.control('activity-enabled').dispatchEvent(new Event('change'));
      await flush();
      assert.deepEqual(
        ui.messages.map((message) => message.action),
        ['get'],
      );
      assert.equal(ui.control('activity-enabled').checked, false);
      assert.equal(ui.control('activity-enabled').disabled, false);
      assert.match(ui.control('activity-status').textContent, /Tracking is off/u);
      assert.match(
        ui.statuses.at(-1)?.message ?? '',
        result === 'denied' ? /declined/u : /Could not enable/u,
      );
      assertLocalOnly(ui);
    });
});

test('closing while optional permission is pending cannot enable tracking after a late grant', async (t) => {
  const ui = await popup(t);
  ui.activity.bind();
  await flush();
  const pending = deferred<boolean>();
  ui.env.permissionReply = () => pending.promise;
  ui.control('activity-enabled').checked = true;
  ui.control('activity-enabled').dispatchEvent(new Event('change'));
  ui.windowDouble.dispatchEvent(new Event('pagehide'));
  pending.resolve(true);
  await flush();
  assert.deepEqual(
    ui.messages.map((message) => message.action),
    ['get'],
  );
  assert.equal(ui.control('activity-domains').children.length, 0);
  assertLocalOnly(ui);
});

test('pause, resume, retention, category, exclusions and confirmed clear send the exact local command contract', async (t) => {
  const ui = await popup(t);
  ui.env.state = { ...ui.env.state, enabled: true };
  ui.activity.bind();
  await flush();
  ui.env.state = { ...ui.env.state, paused: true };
  ui.control('activity-pause').click();
  await flush();
  assertMessage(ui, 'pause');
  assert.equal(ui.control('activity-pause').textContent, 'Resume');
  assert.equal(ui.control('activity-status').textContent, 'Paused by you.');
  ui.env.state = { ...ui.env.state, paused: false };
  ui.control('activity-pause').click();
  await flush();
  assertMessage(ui, 'resume');
  assert.equal(ui.control('activity-pause').textContent, 'Pause');
  for (const days of [7, 30, 90] as const) {
    ui.env.state = { ...ui.env.state, retentionDays: days };
    ui.control('activity-retention').value = String(days);
    ui.control('activity-retention').dispatchEvent(new Event('change'));
    await flush();
    assertMessage(ui, 'retention', days);
    assert.equal(ui.control('activity-retention').value, String(days));
  }
  const category = ui.control('activity-domains').children[0]?.children[1];
  assert.ok(category);
  assert.equal(category.value, 'Research');
  assert.equal(category.attributes['aria-label'], `Category for ${domain}`);
  category.value = 'Development';
  category.dispatchEvent(new Event('change'));
  await flush();
  assertMessage(ui, 'category', 'Development', domain);
  const ignore = ui.control('activity-domains').children[0]?.children[2];
  assert.ok(ignore);
  ignore.click();
  await flush();
  assertMessage(ui, 'exclude', true, domain);
  ui.control('activity-unignore').click();
  await flush();
  assertMessage(ui, 'exclude', true, domain);
  ui.control('activity-excluded').value = 'ignored.example.test';
  ui.control('activity-unignore').click();
  await flush();
  assertMessage(ui, 'exclude', false, 'ignored.example.test');
  const count = ui.messages.length;
  ui.control('activity-clear').click();
  await flush();
  assert.equal(ui.messages.length, count);
  assert.match(
    ui.confirms.at(-1) ?? '',
    /Clear all local activity history\?.*Synced summaries and exports remain/u,
  );
  ui.env.confirm = true;
  ui.env.state = { ...ui.env.state, days: [] };
  ui.control('activity-clear').click();
  await flush();
  assertMessage(ui, 'clear');
  assert.equal(ui.control('activity-total').textContent, '0 min active');
  assert.equal(ui.control('activity-domains').textContent, 'No activity recorded today.');
  assert.equal(ui.permissions.length, 0);
  assertLocalOnly(ui);
});

test('JSON and CSV exports require clicks, download local summaries and never sync or use the network', async (t) => {
  const ui = await popup(t);
  ui.activity.bind();
  await flush();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  assert.equal(ui.downloads.length, 0);
  ui.control('activity-json').click();
  await flush();
  ui.control('activity-csv').click();
  await flush();
  assert.equal(ui.downloads.length, 2);
  assert.equal(ui.downloads[0]?.download, `workdesk-activity-${today}.json`);
  assert.equal(ui.downloads[1]?.download, `workdesk-activity-${today}.csv`);
  assert.deepEqual(
    ui.downloads.map((download) => download.href),
    ['blob:synthetic-1', 'blob:synthetic-2'],
  );
  const jsonBlob = ui.blobs[0];
  const csvBlob = ui.blobs[1];
  assert.ok(jsonBlob);
  assert.ok(csvBlob);
  assert.equal(jsonBlob.type, 'application/json');
  assert.equal(csvBlob.type, 'text/csv;charset=utf-8');
  const exported = JSON.parse(await jsonBlob.text()) as {
    kind: string;
    days: ActivityState['days'];
  };
  assert.equal(exported.kind, 'activity_export');
  assert.equal(exported.days.length, 2);
  assert.deepEqual(exported.days[1]?.domains, [
    { domain, milliseconds: 3900000, category: 'Research' },
  ]);
  assert.match(await csvBlob.text(), /date,sourceId,domain,milliseconds,category\r\n/u);
  assert.ok(
    (await csvBlob.text()).includes(
      `"${today}","synthetic-source","${domain}","3900000","Research"`,
    ),
  );
  assert.deepEqual(
    ui.messages.map((message) => message.action),
    ['get', 'get', 'get'],
  );
  t.mock.timers.tick(1000);
  assert.deepEqual(ui.revoked, ['blob:synthetic-1', 'blob:synthetic-2']);
  assert.equal(ui.permissions.length, 0);
  assertLocalOnly(ui);
});

test('sync requires a signed-in unlocked session even if a disabled control receives a synthetic event', async (t) => {
  for (const missing of ['token', 'userId', 'masterKey'] as const)
    await t.test(missing, async (t) => {
      const ui = await popup(t);
      ui.session[missing] = null;
      ui.activity.bind();
      await flush();
      assert.equal(ui.control('activity-sync').disabled, true);
      ui.control('activity-sync').dispatchEvent(new Event('click'));
      await flush();
      assert.deepEqual(
        ui.messages.map((message) => message.action),
        ['get'],
      );
      assertLocalOnly(ui);
    });
});

test('only explicit sync uploads a real encrypted summary for today with no plaintext queue or incidental upload', async (t) => {
  const ui = await popup(t);
  ui.activity.bind();
  await flush();
  assertLocalOnly(ui);
  assert.equal(ui.control('activity-sync').disabled, false);
  ui.control('activity-sync').click();
  assert.equal(ui.control('activity-sync').disabled, true);
  await flush();
  assert.equal(ui.apiRequests.length, 1);
  const request = ui.apiRequests[0];
  assert.ok(request);
  assert.equal(request.url, 'https://api.example.test/api/v1/sync/push');
  assert.equal(request.init?.method, 'POST');
  assert.equal(
    new Headers(request.init?.headers).get('Authorization'),
    'Bearer synthetic-session-token',
  );
  const body = String(request.init?.body);
  for (const plaintext of [
    domain,
    'activity_daily',
    'synthetic-source',
    '3900000',
    'Research',
    'old.example.test',
  ]) {
    assert.equal(body.includes(plaintext), false);
  }
  const { mutations } = JSON.parse(body) as { mutations: SyncMutationInput[] };
  assert.equal(mutations.length, 1);
  const mutation = mutations[0];
  assert.ok(mutation);
  assert.equal(mutation.itemType, 'secret');
  assert.equal(mutation.expectedRevision, 0);
  assert.equal(mutation.deleted, false);
  const plaintext = await decryptEnvelope(
    JSON.parse(mutation.envelopeJson) as EncryptedEnvelope,
    ui.key,
    'vault-record',
    { vaultId: 'synthetic-user', objectId: mutation.id, keyId: 'vault-record-key', epoch: 1 },
  );
  try {
    const decoded = JSON.parse(new TextDecoder().decode(plaintext)) as Record<string, unknown>;
    assert.equal(decoded['kind'], 'activity_daily');
    assert.equal(decoded['date'], today);
    assert.equal(decoded['sourceId'], 'synthetic-source');
    assert.deepEqual(decoded['domains'], [{ domain, milliseconds: 3900000, category: 'Research' }]);
    assert.equal(Number.isNaN(Date.parse(String(decoded['updatedAt']))), false);
  } finally {
    zeroBytes(plaintext);
  }
  assert.equal(ui.statuses.at(-1)?.tone, 'success');
  assert.equal(ui.control('activity-sync').disabled, false);
  ui.control('activity-panel').click();
  ui.control('activity-refresh').click();
  await flush();
  assert.equal(ui.apiRequests.length, 1);
  assert.equal(ui.network.length, 0);
  assert.equal(ui.writes.length, 0);
  assert.equal(ui.storageReads.length, 0);
  assert.equal(ui.permissions.length, 0);
});

test('empty today, offline failure and unapplied sync never persist or queue plaintext and never retry automatically', async (t) => {
  for (const result of ['empty', 'offline', 'unapplied'])
    await t.test(result, async (t) => {
      const ui = await popup(t);
      if (result === 'empty')
        ui.env.state = { ...ui.env.state, days: ui.env.state.days.slice(0, 1) };
      else
        ui.env.pushReply = async () => {
          if (result === 'offline') throw new Error(`Synthetic offline ${domain}`);
          return { applied: [], conflicts: [], serverCursor: 0 };
        };
      ui.activity.bind();
      await flush();
      ui.control('activity-sync').click();
      await flush();
      assert.equal(ui.apiRequests.length, result === 'empty' ? 0 : 1);
      assert.equal(ui.statuses.at(-1)?.tone, result === 'empty' ? 'info' : 'error');
      assert.equal(JSON.stringify(ui.statuses).includes(domain), false);
      assert.equal(ui.control('activity-sync').disabled, false);
      ui.control('activity-panel').click();
      ui.control('activity-refresh').click();
      await flush();
      assert.equal(ui.apiRequests.length, result === 'empty' ? 0 : 1);
      assert.equal(
        ui.messages.every((message) => message.action === 'get'),
        true,
      );
      assert.equal(ui.network.length, 0);
      assert.equal(ui.writes.length, 0);
      assert.equal(ui.storageReads.length, 0);
    });
});

test('lock or pagehide during delayed summary loading prevents upload when local data arrives late', async (t) => {
  for (const lifecycle of ['lock', 'pagehide'] as const)
    await t.test(lifecycle, async (t) => {
      const ui = await popup(t);
      ui.activity.bind();
      await flush();
      const pending = deferred<unknown>();
      ui.env.messageReply = () => pending.promise;
      ui.control('activity-sync').click();
      assertMessage(ui, 'get');
      assert.equal(ui.control('activity-sync').disabled, true);
      invalidate(ui, lifecycle);
      pending.resolve({ state: ui.env.state });
      await flush();
      if (lifecycle === 'pagehide') assert.equal(ui.control('activity-domains').children.length, 0);
      assert.equal(ui.statuses.length, 0);
      assertLocalOnly(ui);
    });
});

test('lock or pagehide while real encryption is pending discards the result before upload', async (t) => {
  for (const lifecycle of ['lock', 'pagehide'] as const)
    await t.test(lifecycle, async (t) => {
      const ui = await popup(t);
      ui.activity.bind();
      await flush();
      const started = deferred<undefined>();
      const randomUUID = crypto.randomUUID.bind(crypto);
      // Signal entry into encryptActivitySummary; its real crypto await yields to this test.
      const uuid = t.mock.method(crypto, 'randomUUID', () => {
        started.resolve(undefined);
        return randomUUID();
      });
      ui.control('activity-sync').click();
      await started.promise;
      assert.equal(uuid.mock.callCount(), 1);
      assert.equal(ui.control('activity-sync').disabled, true);
      assertLocalOnly(ui);
      invalidate(ui, lifecycle);
      await flush();
      assert.equal(ui.statuses.length, 0);
      assertLocalOnly(ui);
    });
});

test('changing session token, user or master key during a delayed read invalidates the pending sync', async (t) => {
  for (const changed of ['token', 'userId', 'masterKey'] as const)
    await t.test(changed, async (t) => {
      const ui = await popup(t);
      ui.activity.bind();
      await flush();
      const pending = deferred<unknown>();
      ui.env.messageReply = () => pending.promise;
      ui.control('activity-sync').click();
      if (changed === 'masterKey') {
        const replacement = await generateKey();
        t.after(() => zeroBytes(replacement));
        ui.session.masterKey = replacement;
      } else ui.session[changed] = 'synthetic-replacement';
      pending.resolve({ state: ui.env.state });
      await flush();
      assert.equal(ui.statuses.length, 0);
      assertLocalOnly(ui);
    });
});

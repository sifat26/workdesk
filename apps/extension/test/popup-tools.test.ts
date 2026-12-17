import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { WorkDeskApiClient, type SyncPullResponse } from '@workdesk/api-client';
import { encryptEnvelope, generateKey, zeroBytes } from '@workdesk/crypto';
import { PopupTools } from '../src/popup-tools.js';
import { scanPageFields, fillPageFields } from '../src/page-autofill.js';
import type { FieldDescriptor } from '../src/autofill-matcher.js';
import { TRANSLATE_SELECTION_KEY } from '../src/tabs-and-translate.js';

class Control extends EventTarget {
  value = '';
  textContent = '';
  disabled = false;
  hidden = false;
  checked = false;
  type = '';
  className = '';
  dataset: Record<string, string> = {};
  children: Control[] = [];
  attributes: Record<string, string> = {};
  get options(): Control[] {
    return this.children;
  }
  replaceChildren(...children: Control[]): void {
    this.children = children;
    this.textContent = '';
  }
  append(...children: Control[]): void {
    this.children.push(...children);
  }
  appendChild(child: Control): Control {
    this.append(child);
    return child;
  }
  add(child: Control): void {
    this.append(child);
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  querySelectorAll(selector: string): Control[] {
    assert.equal(selector, 'input:checked');
    return this.children.flatMap((row) =>
      row.children.filter((child) => child.type === 'checkbox' && child.checked),
    );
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
const url = 'https://example.test/login';
const password = 'synthetic-popup-password';
const username = 'synthetic@example.test';
const fields: FieldDescriptor[] = [
  {
    index: 0,
    tag: 'input',
    type: 'email',
    name: 'email',
    id: 'email',
    autocomplete: 'username',
    placeholder: '',
    label: 'Email',
  },
  {
    index: 1,
    tag: 'input',
    type: 'password',
    name: 'password',
    id: 'password',
    autocomplete: 'current-password',
    placeholder: '',
    label: 'Password',
  },
];

interface ScriptCall {
  target: { tabId: number; frameIds?: number[]; documentIds?: string[] };
  func: typeof scanPageFields | typeof fillPageFields;
  args?: unknown[];
}

async function popup(t: TestContext) {
  const key = await generateKey();
  t.after(() => zeroBytes(key));
  const plaintext = new TextEncoder().encode(
    JSON.stringify({ kind: 'login', title: 'Synthetic login', username, password, url }),
  );
  const envelope = await encryptEnvelope(plaintext, key, 'vault-record', {
    vaultId: 'user-1',
    objectId: 'login-1',
    keyId: 'vault-record-key',
    epoch: 1,
  });
  zeroBytes(plaintext);
  const data: SyncPullResponse = {
    items: [
      {
        id: 'login-1',
        itemType: 'secret',
        revision: 1,
        syncSeq: 1,
        envelopeJson: JSON.stringify(envelope),
        deletedAt: null,
        createdAt: '',
        updatedAt: '',
      },
    ],
    nextCursor: 1,
    hasMore: false,
  };
  const controls = new Map<string, Control>();
  const control = (id: string): Control => {
    const existing = controls.get(id);
    if (existing) return existing;
    const created = new Control();
    controls.set(id, created);
    return created;
  };
  for (const id of [
    'scan-page',
    'autofill-record',
    'fake-fill',
    'confirm-fill',
    'load-tabs',
    'save-tabs',
    'translate-run',
    'translate-clear',
    'translate-provider',
    'translate-base',
    'translate-model',
    'translate-key',
    'translate-input',
    'translate-language',
    'translate-preserve',
    'translate-output',
    'pending-count',
    'scan-summary',
    'fill-preview',
    'fake-warning',
    'downgrade-warning',
    'open-tabs',
    'tabs-tags',
    'tabs-collection',
  ])
    control(id);
  control('confirm-fill').disabled = true;
  control('save-tabs').disabled = true;
  control('autofill-record').add(new OptionDouble('Scan a page to find suggestions', ''));
  control('translate-provider').value = 'openai-compatible';
  control('translate-language').value = 'Bengali';
  control('translate-preserve').checked = true;
  const panels = ['capture', 'autofill', 'tabs', 'translate'].map((name) => {
    const button = control(`panel-${name}`);
    button.dataset['panel'] = name;
    const panel = control(`view-${name}`);
    panel.dataset['toolPanel'] = name;
    panel.hidden = name !== 'capture';
    return { button, panel };
  });
  const windowDouble = new EventTarget();
  const scripts: ScriptCall[] = [];
  const queries: object[] = [];
  const permissions: chrome.permissions.Permissions[] = [];
  const writes: unknown[] = [];
  const storageReads: string[] = [];
  const statuses: { message: string; tone: string }[] = [];
  const delivered: unknown[] = [];
  const apiRequests: { url: string; init: RequestInit | undefined }[] = [];
  const network: { url: string; init: RequestInit | undefined }[] = [];
  const env = {
    syncReply: async (): Promise<SyncPullResponse> => data,
    queryReply: async (): Promise<{ id: number; url: string; title?: string }[]> => [
      { id: 7, url },
    ],
    fillReply: async (): Promise<{ filled: number; error?: string }> => ({ filled: 2 }),
    fetchReply: async (): Promise<Response> =>
      Response.json({ choices: [{ message: { content: 'Synthetic translation' } }] }),
    granted: true,
    selection: undefined as unknown,
    sessionRead: null as Promise<Record<string, unknown>> | null,
  };
  const api = new WorkDeskApiClient({
    baseUrl: 'https://api.example.test',
    fetch: async (input, init) => {
      apiRequests.push({ url: String(input), init });
      return Response.json({ success: true, data: await env.syncReply() });
    },
  });
  const session = {
    api,
    token: 'synthetic-session-token' as string | null,
    masterKey: key as Uint8Array | null,
    userId: 'user-1' as string | null,
  };
  const storageArea = (name: string) => ({
    get: async (storageKey: string) => {
      storageReads.push(`${name}:${storageKey}`);
      if (name === 'session' && env.sessionRead !== null) {
        const pending = env.sessionRead;
        env.sessionRead = null;
        return pending;
      }
      return name === 'session' ? { [TRANSLATE_SELECTION_KEY]: env.selection } : {};
    },
    set: async (items: unknown) => {
      writes.push({ name, items });
    },
    remove: async (storageKey: string) => {
      assert.equal(storageKey, TRANSLATE_SELECTION_KEY);
      env.selection = undefined;
    },
  });
  const globals: Record<string, unknown> = {
    document: {
      getElementById: (id: string) => controls.get(id) ?? null,
      createElement: () => new Control(),
      querySelectorAll: (selector: string) => {
        if (selector === '[data-panel]') return panels.map((entry) => entry.button);
        assert.equal(selector, '[data-tool-panel]');
        return panels.map((entry) => entry.panel);
      },
    },
    window: windowDouble,
    Option: OptionDouble,
    chrome: {
      tabs: {
        query: async (query: object) => {
          queries.push(query);
          return env.queryReply();
        },
      },
      scripting: {
        executeScript: async (call: ScriptCall) => {
          // Chrome structured-clones arguments before clearPreview wipes its owned values.
          scripts.push({
            ...call,
            target: structuredClone(call.target),
            ...(call.args ? { args: structuredClone(call.args) } : {}),
          });
          if (call.func === scanPageFields)
            return [
              {
                documentId: 'document-7',
                frameId: 0,
                result: { url, fields: structuredClone(fields) },
              },
            ];
          assert.equal(call.func, fillPageFields);
          return [{ documentId: 'document-7', frameId: 0, result: await env.fillReply() }];
        },
      },
      permissions: {
        request: async (request: chrome.permissions.Permissions) => {
          permissions.push(request);
          return env.granted;
        },
      },
      storage: {
        session: storageArea('session'),
        local: storageArea('local'),
        sync: storageArea('sync'),
      },
      action: {
        setBadgeText: async () => undefined,
        setBadgeBackgroundColor: async () => undefined,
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
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      network.push({ url: String(input), init });
      return env.fetchReply();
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
  const tools = new PopupTools(
    () => session,
    async (draft) => {
      delivered.push(draft);
      return 'pushed';
    },
    (message, tone) => {
      statuses.push({ message, tone });
    },
  );
  return {
    tools,
    control,
    windowDouble,
    env,
    session,
    scripts,
    queries,
    permissions,
    writes,
    storageReads,
    statuses,
    delivered,
    apiRequests,
    network,
    data,
  };
}

async function scanAndPreview(ui: Awaited<ReturnType<typeof popup>>): Promise<void> {
  ui.control('scan-page').click();
  await flush();
  assert.equal(ui.control('scan-page').disabled, false);
  assert.equal(ui.control('autofill-record').options[1]?.value, 'login-1');
  ui.control('autofill-record').value = 'login-1';
  ui.control('autofill-record').dispatchEvent(new Event('change'));
  assert.equal(ui.control('confirm-fill').disabled, false);
}

test('bind and panel changes never scan; explicit scan previews a masked password and only confirmation fills the exact document', async (t) => {
  const ui = await popup(t);
  ui.tools.bind();
  ui.control('panel-autofill').click();
  await flush();
  assert.equal(ui.scripts.length, 0);
  assert.equal(ui.queries.length, 0);
  assert.equal(ui.apiRequests.length, 0);
  assert.equal(ui.permissions.length, 0);
  await scanAndPreview(ui);
  assert.equal(ui.scripts.length, 1);
  assert.equal(ui.scripts[0]?.func, scanPageFields);
  assert.deepEqual(ui.scripts[0]?.target, { tabId: 7, frameIds: [0] });
  assert.equal(ui.apiRequests.length, 1);
  assert.match(ui.apiRequests[0]?.url ?? '', /\/api\/v1\/sync\/changes\?since=0&limit=200$/u);
  const preview = ui.control('fill-preview').children.map((row) => row.textContent);
  assert.deepEqual(preview, [`Email: ${username}`, 'Password: [password hidden]']);
  assert.equal(JSON.stringify(preview).includes(password), false);
  assert.equal(JSON.stringify(ui.statuses).includes(password), false);
  ui.control('confirm-fill').click();
  await flush();
  assert.equal(ui.scripts.length, 2);
  assert.equal(ui.scripts[1]?.func, fillPageFields);
  assert.deepEqual(ui.scripts[1]?.target, { tabId: 7, documentIds: ['document-7'] });
  assert.deepEqual(ui.scripts[1]?.args, [
    url,
    fields.map((field, index) => ({ field, value: index === 0 ? username : password })),
  ]);
  assert.deepEqual(ui.statuses.at(-1), {
    message: 'Filled 2 field(s). Review the page before submitting.',
    tone: 'success',
  });
  assert.equal(ui.control('confirm-fill').disabled, true);
  assert.deepEqual(ui.control('fill-preview').children, []);
  assert.deepEqual(ui.writes, []);
});

test('failed vault loading invalidates a successful page scan so fake data cannot preview or fill', async (t) => {
  const ui = await popup(t);
  ui.env.syncReply = async () => {
    throw new Error('Synthetic vault load failure');
  };
  ui.tools.bind();
  await flush();
  ui.control('scan-page').click();
  await flush();
  assert.equal(ui.scripts.length, 1);
  assert.equal(ui.scripts[0]?.func, scanPageFields);
  assert.equal(ui.apiRequests.length, 1);
  assert.equal(ui.statuses.at(-1)?.tone, 'error');
  assert.equal(ui.control('scan-page').disabled, false);
  ui.control('fake-fill').click();
  assert.deepEqual(ui.statuses.at(-1), { message: 'Scan the active page first.', tone: 'info' });
  assert.deepEqual(ui.control('fill-preview').children, []);
  assert.equal(ui.control('fake-warning').hidden, true);
  assert.equal(ui.control('confirm-fill').disabled, true);
  ui.control('confirm-fill').click();
  await flush();
  assert.equal(ui.queries.length, 1);
  assert.equal(ui.scripts.length, 1);
});

test('lock or popup close during vault loading cannot restore records, preview or fill', async (t) => {
  for (const lifecycle of ['lock', 'pagehide'])
    await t.test(lifecycle, async (t) => {
      const ui = await popup(t);
      const pending = deferred<SyncPullResponse>();
      const started = deferred<undefined>();
      ui.env.syncReply = () => {
        started.resolve(undefined);
        return pending.promise;
      };
      ui.tools.bind();
      ui.control('scan-page').click();
      await started.promise;
      assert.equal(ui.control('scan-page').disabled, true);
      if (lifecycle === 'lock') {
        ui.tools.clearSensitive();
        ui.session.masterKey = null;
      } else ui.windowDouble.dispatchEvent(new Event('pagehide'));
      pending.resolve(ui.data);
      await flush();
      assert.deepEqual(
        ui.control('autofill-record').options.map((option) => option.value),
        [''],
      );
      assert.equal(ui.control('scan-summary').textContent.includes('saved suggestions'), false);
      ui.control('autofill-record').value = 'login-1';
      ui.control('autofill-record').dispatchEvent(new Event('change'));
      ui.control('fake-fill').click();
      ui.control('confirm-fill').click();
      await flush();
      assert.equal(ui.control('confirm-fill').disabled, true);
      assert.deepEqual(ui.control('fill-preview').children, []);
      assert.equal(ui.scripts.length, 1);
      assert.deepEqual(ui.writes, []);
    });
});

test('lock while confirming invalidates the pending active-tab check before injecting credentials', async (t) => {
  const ui = await popup(t);
  ui.tools.bind();
  await scanAndPreview(ui);
  const pending = deferred<{ id: number; url: string }[]>();
  ui.env.queryReply = () => pending.promise;
  ui.control('confirm-fill').click();
  assert.equal(ui.queries.length, 2);
  ui.tools.clearSensitive();
  ui.session.masterKey = null;
  pending.resolve([{ id: 7, url }]);
  await flush();
  assert.equal(ui.scripts.length, 1);
  assert.deepEqual(ui.control('fill-preview').children, []);
  assert.equal(ui.control('confirm-fill').disabled, true);
  assert.equal(
    ui.statuses.some((status) => status.tone === 'success'),
    false,
  );
});

test('navigation or a different active tab blocks fill before script injection', async (t) => {
  for (const active of [
    { id: 7, url: 'https://example.test/next' },
    { id: 7, url: `${url}#changed` },
    { id: 8, url },
  ])
    await t.test(JSON.stringify(active), async (t) => {
      const ui = await popup(t);
      ui.tools.bind();
      await scanAndPreview(ui);
      ui.env.queryReply = async () => [active];
      ui.control('confirm-fill').click();
      await flush();
      assert.equal(ui.scripts.length, 1);
      assert.deepEqual(ui.statuses.at(-1), {
        message: 'Fill cancelled or page changed. Scan and preview again.',
        tone: 'error',
      });
      assert.equal(ui.control('confirm-fill').disabled, true);
      assert.deepEqual(ui.control('fill-preview').children, []);
    });
});

test('an expired exact document cannot trigger a fallback injection into a replacement document', async (t) => {
  const ui = await popup(t);
  ui.tools.bind();
  await scanAndPreview(ui);
  ui.env.fillReply = async () => {
    throw new Error('No document with that ID');
  };
  ui.control('confirm-fill').click();
  await flush();
  assert.equal(ui.scripts.length, 2);
  assert.deepEqual(ui.scripts[1]?.target, { tabId: 7, documentIds: ['document-7'] });
  assert.equal(ui.statuses.at(-1)?.tone, 'error');
  assert.equal(ui.control('confirm-fill').disabled, true);
});

test('optional tabs permission and enumeration occur only on explicit Load, and denial never reads tabs', async (t) => {
  const ui = await popup(t);
  ui.tools.bind();
  ui.control('panel-tabs').click();
  ui.control('tabs-tags').dispatchEvent(new Event('input'));
  await flush();
  assert.deepEqual(ui.permissions, []);
  assert.deepEqual(ui.queries, []);
  ui.env.granted = false;
  ui.control('load-tabs').click();
  assert.deepEqual(ui.permissions, [{ permissions: ['tabs'] }]);
  await flush();
  assert.deepEqual(ui.queries, []);
  assert.deepEqual(ui.delivered, []);
  ui.env.granted = true;
  ui.env.queryReply = async () => [
    { id: 1, url: 'https://example.test/a#one', title: 'Synthetic tab' },
    { id: 2, url: 'https://example.test/a#two' },
    { id: 3, url: 'chrome://settings' },
  ];
  ui.control('load-tabs').click();
  await flush();
  assert.deepEqual(ui.queries, [{ currentWindow: true }]);
  assert.equal(ui.control('open-tabs').children.length, 1);
  assert.equal(ui.control('save-tabs').disabled, false);
  assert.deepEqual(ui.delivered, []);
  assert.deepEqual(ui.writes, []);
});

test('lock during the initial session read prevents late selection text or Translate panel restoration', async (t) => {
  const ui = await popup(t);
  const pending = deferred<Record<string, unknown>>();
  ui.env.sessionRead = pending.promise;
  ui.tools.bind();
  assert.deepEqual(ui.storageReads, [`session:${TRANSLATE_SELECTION_KEY}`]);
  ui.control('translate-input').value = 'Synthetic current input';
  ui.control('translate-key').value = 'synthetic-provider-key';
  ui.tools.clearSensitive();
  assert.equal(ui.control('translate-input').value, '');
  pending.resolve({
    [TRANSLATE_SELECTION_KEY]: { text: 'Late synthetic selection', capturedAt: Date.now() },
  });
  await flush();
  assert.equal(ui.control('translate-input').value, '');
  assert.equal(ui.control('translate-key').value, '');
  assert.equal(ui.control('view-translate').hidden, true);
  assert.equal(ui.control('view-capture').hidden, false);
  assert.equal(ui.control('panel-translate').attributes['aria-pressed'], undefined);
  assert.equal(ui.network.length, 0);
  assert.equal(ui.permissions.length, 0);
  assert.deepEqual(ui.writes, []);
});

test('restored selection and editing never translate; explicit click requests origin access and never stores the key', async (t) => {
  const ui = await popup(t);
  ui.env.selection = { text: 'Synthetic selected Controller text', capturedAt: Date.now() };
  ui.tools.bind();
  await flush();
  assert.equal(ui.control('translate-input').value, 'Synthetic selected Controller text');
  assert.equal(ui.control('view-translate').hidden, false);
  ui.control('translate-key').value = 'synthetic-provider-key';
  ui.control('translate-model').value = 'test-model';
  ui.control('translate-base').value = 'https://provider.example.test/v1';
  ui.control('translate-key').dispatchEvent(new Event('input'));
  ui.control('panel-translate').click();
  await flush();
  assert.equal(ui.network.length, 0);
  assert.equal(ui.permissions.length, 0);
  ui.control('translate-run').click();
  assert.deepEqual(ui.permissions, [{ origins: ['https://provider.example.test/*'] }]);
  assert.equal(ui.network.length, 0);
  await flush();
  assert.equal(ui.network.length, 1);
  assert.equal(ui.network[0]?.url, 'https://provider.example.test/v1/chat/completions');
  assert.equal(
    new Headers(ui.network[0]?.init?.headers).get('Authorization'),
    'Bearer synthetic-provider-key',
  );
  assert.match(String(ui.network[0]?.init?.body), /Synthetic selected Controller text/u);
  assert.equal(String(ui.network[0]?.init?.body).includes('synthetic-provider-key'), false);
  assert.equal(ui.control('translate-output').value, 'Synthetic translation');
  assert.deepEqual(ui.apiRequests, []);
  assert.deepEqual(ui.writes, []);
  assert.equal(
    ui.storageReads.every((read) => read === `session:${TRANSLATE_SELECTION_KEY}`),
    true,
  );
  assert.equal(JSON.stringify(ui.statuses).includes('synthetic-provider-key'), false);
  ui.windowDouble.dispatchEvent(new Event('pagehide'));
  for (const id of ['translate-key', 'translate-input', 'translate-output'])
    assert.equal(ui.control(id).value, '');
});

test('lock aborts pending translation and a late provider result cannot restore text or key', async (t) => {
  const ui = await popup(t);
  ui.tools.bind();
  await flush();
  const pending = deferred<Response>();
  ui.env.fetchReply = () => pending.promise;
  ui.control('translate-key').value = 'synthetic-provider-key';
  ui.control('translate-model').value = 'test-model';
  ui.control('translate-input').value = 'Synthetic text';
  ui.control('translate-run').click();
  await flush();
  assert.equal(ui.network.length, 1);
  const signal = ui.network[0]?.init?.signal;
  assert.ok(signal);
  assert.equal(signal.aborted, false);
  ui.tools.clearSensitive();
  ui.session.masterKey = null;
  assert.equal(signal.aborted, true);
  pending.resolve(
    Response.json({ choices: [{ message: { content: 'Late synthetic translation' } }] }),
  );
  await flush();
  for (const id of ['translate-key', 'translate-input', 'translate-output'])
    assert.equal(ui.control(id).value, '');
  assert.equal(
    ui.statuses.some((status) => status.tone === 'success'),
    false,
  );
  assert.deepEqual(ui.writes, []);
});

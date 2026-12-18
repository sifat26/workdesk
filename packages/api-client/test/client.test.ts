import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError, WorkDeskApiClient } from '../src/index.js';
import type {
  AuthResponse,
  CreateShareInput,
  SendMailInput,
  ShareMetadata,
  SyncMutationInput,
  UpdateShareInput,
} from '../src/index.js';

interface CapturedRequest {
  readonly url: string;
  readonly init: RequestInit;
}

interface FakeResponse {
  readonly status?: number;
  readonly body?: unknown;
  readonly text?: string;
}

function createFakeFetch(response: FakeResponse) {
  const calls: CapturedRequest[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url, init: init ?? {} });
    const status = response.status ?? 200;
    const text =
      response.text ?? (response.body === undefined ? '' : JSON.stringify(response.body));
    return new Response(text, {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  return { calls, fetchImpl };
}

function headersOf(init: RequestInit): Record<string, string> {
  return (init.headers ?? {}) as unknown as Record<string, string>;
}

const AUTH_RESPONSE: AuthResponse = {
  accessToken: 'access-token',
  expiresAt: '2026-12-17T04:00:00Z',
  userId: '11111111-1111-1111-1111-111111111111',
  email: 'user@example.com',
  deviceId: '22222222-2222-2222-2222-222222222222',
  deviceName: 'Laptop',
  refreshTokenExpiresAt: '2026-12-31T04:00:00Z',
};

test('register unwraps ApiResponse and sends credentials include', async () => {
  const { calls, fetchImpl } = createFakeFetch({
    body: { success: true, data: AUTH_RESPONSE, error: null },
  });
  const client = new WorkDeskApiClient({ fetch: fetchImpl });

  const result = await client.register({
    email: 'user@example.com',
    password: 'password',
    deviceName: 'Laptop',
  });

  assert.deepEqual(result, AUTH_RESPONSE);
  assert.equal(calls.length, 1);
  const call = calls[0];
  assert.ok(call);
  assert.equal(call.url, '/api/v1/auth/register');
  assert.equal(call.init.method, 'POST');
  assert.equal(call.init.credentials, 'include');
  assert.equal(headersOf(call.init)['Content-Type'], 'application/json');
  assert.equal(headersOf(call.init)['Authorization'], undefined);
  assert.deepEqual(JSON.parse(String(call.init.body)), {
    email: 'user@example.com',
    password: 'password',
    deviceName: 'Laptop',
  });
});

test('login sends optional device fields and refresh posts without a body', async () => {
  const { calls, fetchImpl } = createFakeFetch({
    body: { success: true, data: AUTH_RESPONSE, error: null },
  });
  const client = new WorkDeskApiClient({ fetch: fetchImpl });

  await client.login({
    email: 'user@example.com',
    password: 'password',
    deviceId: AUTH_RESPONSE.deviceId,
    deviceName: 'Laptop',
  });
  await client.refresh();

  assert.equal(calls.length, 2);
  const loginCall = calls[0];
  const refreshCall = calls[1];
  assert.ok(loginCall);
  assert.ok(refreshCall);
  assert.equal(loginCall.url, '/api/v1/auth/login');
  assert.deepEqual(JSON.parse(String(loginCall.init.body)), {
    email: 'user@example.com',
    password: 'password',
    deviceId: AUTH_RESPONSE.deviceId,
    deviceName: 'Laptop',
  });
  assert.equal(refreshCall.url, '/api/v1/auth/refresh');
  assert.equal(refreshCall.init.method, 'POST');
  assert.equal(refreshCall.init.credentials, 'include');
  assert.equal(refreshCall.init.body, undefined);
});

test('HTTP errors throw typed ApiError with envelope code and message', async () => {
  const { fetchImpl } = createFakeFetch({
    status: 409,
    body: {
      success: false,
      data: null,
      error: { code: 'conflict', message: 'Email is already registered.' },
    },
  });
  const client = new WorkDeskApiClient({ fetch: fetchImpl });

  await assert.rejects(
    () =>
      client.register({ email: 'user@example.com', password: 'password', deviceName: 'Laptop' }),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 409);
      assert.equal(error.code, 'conflict');
      assert.equal(error.message, 'Email is already registered.');
      return true;
    },
  );
});

test('non-JSON unauthorized responses map to typed unauthorized errors', async () => {
  const { fetchImpl } = createFakeFetch({ status: 401, text: '' });
  const client = new WorkDeskApiClient({ fetch: fetchImpl });

  await assert.rejects(
    () => client.me('token'),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 401);
      assert.equal(error.code, 'unauthorized');
      return true;
    },
  );
});

test('success false with HTTP 200 throws ApiError', async () => {
  const { fetchImpl } = createFakeFetch({
    status: 200,
    body: { success: false, data: null, error: { code: 'invalid_request', message: null } },
  });
  const client = new WorkDeskApiClient({ fetch: fetchImpl });

  await assert.rejects(
    () => client.refresh(),
    (error: unknown) => error instanceof ApiError && error.code === 'invalid_request',
  );
});

test('authenticated endpoints send bearer tokens and credentials include', async () => {
  const device = {
    id: AUTH_RESPONSE.deviceId,
    name: 'Laptop',
    createdAt: '2026-12-17T04:00:00Z',
    lastSeenAt: null,
    revokedAt: null,
  };
  const responses: FakeResponse[] = [
    {
      body: {
        success: true,
        data: {
          userId: AUTH_RESPONSE.userId,
          email: AUTH_RESPONSE.email,
          deviceId: AUTH_RESPONSE.deviceId,
          hasVaultBootstrap: false,
        },
        error: null,
      },
    },
    { body: { success: true, data: [device], error: null } },
    { status: 201, body: { success: true, data: device, error: null } },
    { body: { success: true, data: true, error: null } },
    {
      body: {
        success: true,
        data: {
          configured: false,
          vaultKdfSalt: null,
          vaultKdfParamsJson: null,
          encryptedVaultKeyJson: null,
        },
        error: null,
      },
    },
    {
      body: {
        success: true,
        data: {
          configured: true,
          vaultKdfSalt: 'salt',
          vaultKdfParamsJson: '{}',
          encryptedVaultKeyJson: '{"v":1}',
        },
        error: null,
      },
    },
  ];
  let index = 0;
  const calls: CapturedRequest[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    calls.push({ url, init: init ?? {} });
    const response = responses[index];
    index += 1;
    assert.ok(response);
    return new Response(JSON.stringify(response.body), {
      status: response.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const client = new WorkDeskApiClient({ fetch: fetchImpl });

  await client.me('token-1');
  await client.listDevices('token-1');
  await client.enrollDevice('token-1', { name: 'Phone' });
  await client.revokeDevice('token-1', device.id);
  await client.getVaultBootstrap('token-1');
  const bootstrap = await client.putVaultBootstrap('token-1', {
    vaultKdfSalt: 'salt',
    vaultKdfParamsJson: '{}',
    encryptedVaultKeyJson: '{"v":1}',
  });

  assert.equal(bootstrap.configured, true);
  assert.equal(calls.length, 6);
  assert.ok(calls.every((call) => call.init.credentials === 'include'));
  assert.ok(calls.every((call) => headersOf(call.init)['Authorization'] === 'Bearer token-1'));
  assert.equal(calls[0]?.url, '/api/v1/auth/me');
  assert.equal(calls[1]?.url, '/api/v1/devices');
  assert.equal(calls[2]?.url, '/api/v1/devices/enroll');
  assert.deepEqual(JSON.parse(String(calls[2]?.init.body)), { name: 'Phone' });
  assert.equal(calls[3]?.url, `/api/v1/devices/${device.id}`);
  assert.equal(calls[3]?.init.method, 'DELETE');
  assert.equal(calls[4]?.url, '/api/v1/vault/bootstrap');
  assert.equal(calls[5]?.init.method, 'PUT');
  assert.deepEqual(JSON.parse(String(calls[5]?.init.body)), {
    vaultKdfSalt: 'salt',
    vaultKdfParamsJson: '{}',
    encryptedVaultKeyJson: '{"v":1}',
  });
});

test('sync endpoints serialize query params and ciphertext mutation batches', async () => {
  const responses: FakeResponse[] = [
    {
      body: {
        success: true,
        data: {
          items: [
            {
              id: 'item-1',
              itemType: 'note',
              revision: 1,
              syncSeq: 1,
              envelopeJson: '{"v":1}',
              deletedAt: null,
              createdAt: '2026-12-17T04:00:00Z',
              updatedAt: '2026-12-17T04:00:00Z',
            },
          ],
          nextCursor: 1,
          hasMore: false,
        },
        error: null,
      },
    },
    {
      body: {
        success: true,
        data: { applied: [], conflicts: [], serverCursor: 1 },
        error: null,
      },
    },
  ];
  let index = 0;
  const calls: CapturedRequest[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({ url: typeof input === 'string' ? input : input.toString(), init: init ?? {} });
    const response = responses[index];
    index += 1;
    assert.ok(response);
    return new Response(JSON.stringify(response.body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const client = new WorkDeskApiClient({ fetch: fetchImpl });
  const mutations: SyncMutationInput[] = [
    {
      id: 'item-1',
      itemType: 'note',
      expectedRevision: 0,
      envelopeJson: '{"v":1,"ciphertext":"opaque"}',
      deleted: false,
    },
  ];

  const changes = await client.getSyncChanges('token-1', { since: 5, limit: 20 });
  await client.pushSync('token-1', mutations);

  assert.equal(changes.nextCursor, 1);
  assert.equal(calls[0]?.url, '/api/v1/sync/changes?since=5&limit=20');
  assert.equal(calls[1]?.url, '/api/v1/sync/push');
  assert.deepEqual(JSON.parse(String(calls[1]?.init.body)), { mutations });
  assert.equal(headersOf(calls[1]?.init)['Content-Type'], 'application/json');
});

test('mail endpoints call status and send with bearer auth and JSON body', async () => {
  const status = {
    serverSmtpConfigured: true,
    userAllowedForServerSmtp: true,
    allowCustomSmtp: false,
    maxHtmlBytes: 262144,
    maxRequestsPerMinute: 10,
  };
  const responses: FakeResponse[] = [
    { body: { success: true, data: status, error: null } },
    { body: { success: true, data: { sent: true }, error: null } },
  ];
  let index = 0;
  const calls: CapturedRequest[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({ url: typeof input === 'string' ? input : input.toString(), init: init ?? {} });
    const response = responses[index];
    index += 1;
    assert.ok(response);
    return new Response(JSON.stringify(response.body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const client = new WorkDeskApiClient({ fetch: fetchImpl });
  const mail: SendMailInput = {
    to: ['to@example.com'],
    cc: ['cc@example.com'],
    bcc: ['bcc@example.com'],
    subject: 'Hello',
    html: '<p>Hello</p>',
    text: 'Hello',
    replyTo: 'reply@example.com',
    customSmtp: {
      host: 'smtp.example.com',
      port: 587,
      useSsl: false,
      useStartTls: true,
      username: 'smtp-user',
      password: 'smtp-pass',
      fromAddress: 'from@example.com',
      fromName: 'WorkDesk',
    },
  };

  const mailStatus = await client.getMailStatus('token-1');
  const sent = await client.sendMail('token-1', mail);

  assert.deepEqual(mailStatus, status);
  assert.deepEqual(sent, { sent: true });
  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.url, '/api/v1/mail/status');
  assert.equal(calls[0]?.init.method, 'GET');
  assert.equal(calls[0]?.init.credentials, 'include');
  assert.equal(headersOf(calls[0]?.init)['Authorization'], 'Bearer token-1');
  assert.equal(calls[0]?.init.body, undefined);
  assert.equal(calls[1]?.url, '/api/v1/mail/send');
  assert.equal(calls[1]?.init.method, 'POST');
  assert.equal(calls[1]?.init.credentials, 'include');
  assert.equal(headersOf(calls[1]?.init)['Authorization'], 'Bearer token-1');
  assert.equal(headersOf(calls[1]?.init)['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(String(calls[1]?.init.body)), mail);
});

test('share endpoints handle auth, URL-encoded slugs and unauthenticated public share', async () => {
  const slug = 'share/slug with space';
  const encodedSlug = encodeURIComponent(slug);
  const metadata: ShareMetadata = {
    slug,
    hasPasscode: true,
    expiresAt: null,
    createdAt: '2026-12-18T00:00:00Z',
    updatedAt: '2026-12-18T00:00:00Z',
  };
  const publicShare = {
    slug,
    ciphertext: 'cipher',
    iv: 'iv',
    algorithm: 'AES-256-GCM',
    hasPasscode: true,
    expiresAt: null,
    updatedAt: '2026-12-18T00:00:00Z',
  };
  const responses: FakeResponse[] = [
    { status: 201, body: { success: true, data: metadata, error: null } },
    { body: { success: true, data: [metadata], error: null } },
    { body: { success: true, data: metadata, error: null } },
    { body: { success: true, data: true, error: null } },
    { body: { success: true, data: publicShare, error: null } },
  ];
  let index = 0;
  const calls: CapturedRequest[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({ url: typeof input === 'string' ? input : input.toString(), init: init ?? {} });
    const response = responses[index];
    index += 1;
    assert.ok(response);
    return new Response(JSON.stringify(response.body), {
      status: response.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const client = new WorkDeskApiClient({ fetch: fetchImpl });
  const create: CreateShareInput = {
    ciphertext: 'cipher',
    iv: 'iv',
    hasPasscode: true,
    expiresInHours: 24,
    algorithm: 'aes-256-gcm',
    label: 'Doc',
  };
  const update: UpdateShareInput = {
    ciphertext: 'new-cipher',
    iv: 'new-iv',
    hasPasscode: false,
    expiresAt: '2026-12-19T12:00:00Z',
    label: 'Updated',
  };

  await client.createShare('token-1', create);
  await client.listShares('token-1');
  await client.updateShare('token-1', slug, update);
  const deleted = await client.deleteShare('token-1', slug);
  const fetched = await client.getPublicShare(slug);

  assert.equal(deleted, true);
  assert.deepEqual(fetched, publicShare);
  assert.equal(calls.length, 5);
  assert.equal(calls[0]?.url, '/api/v1/shares');
  assert.equal(calls[0]?.init.method, 'POST');
  assert.equal(headersOf(calls[0]?.init)['Authorization'], 'Bearer token-1');
  assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), create);
  assert.equal(calls[1]?.url, '/api/v1/shares');
  assert.equal(calls[1]?.init.method, 'GET');
  assert.equal(headersOf(calls[1]?.init)['Authorization'], 'Bearer token-1');
  assert.equal(calls[1]?.init.body, undefined);
  assert.equal(calls[2]?.url, `/api/v1/shares/${encodedSlug}`);
  assert.equal(calls[2]?.init.method, 'PUT');
  assert.equal(headersOf(calls[2]?.init)['Authorization'], 'Bearer token-1');
  assert.deepEqual(JSON.parse(String(calls[2]?.init.body)), update);
  assert.equal(calls[3]?.url, `/api/v1/shares/${encodedSlug}`);
  assert.equal(calls[3]?.init.method, 'DELETE');
  assert.equal(headersOf(calls[3]?.init)['Authorization'], 'Bearer token-1');
  assert.equal(calls[4]?.url, `/api/v1/shares/${encodedSlug}`);
  assert.equal(calls[4]?.init.method, 'GET');
  assert.ok(calls.every((call) => call.init.credentials === 'include'));
  assert.equal(headersOf(calls[4]?.init)['Authorization'], undefined);
  assert.equal(calls[4]?.init.body, undefined);
  assert.equal(headersOf(calls[4]?.init)['Content-Type'], undefined);
});

test('share errors unwrap envelope code and message', async () => {
  const { fetchImpl } = createFakeFetch({
    status: 403,
    body: {
      success: false,
      data: null,
      error: { code: 'share_forbidden', message: 'Not allowed.' },
    },
  });
  const client = new WorkDeskApiClient({ fetch: fetchImpl });

  await assert.rejects(
    () => client.deleteShare('token-1', 'slug'),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 403);
      assert.equal(error.code, 'share_forbidden');
      assert.equal(error.message, 'Not allowed.');
      return true;
    },
  );
});

test('baseUrl is normalized when calling the client', async () => {
  const { calls, fetchImpl } = createFakeFetch({ status: 401, text: '' });
  const client = new WorkDeskApiClient({ baseUrl: 'http://127.0.0.1:3001/', fetch: fetchImpl });

  await assert.rejects(() => client.refresh());

  assert.equal(calls[0]?.url, 'http://127.0.0.1:3001/api/v1/auth/refresh');
});

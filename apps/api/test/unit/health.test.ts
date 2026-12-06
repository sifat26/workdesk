import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { livenessResponseSchema } from '@workdesk/shared-schemas';
import { startTestApplication, request } from '../helpers/application.js';

test('Nest DI application serves the exact shared liveness contract over real HTTP', async (context) => {
  const { url } = await startTestApplication(context, { NODE_ENV: 'test' });
  const response = await request(`${url}/api/v1/health/live`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /^application\/json(?:;|$)/);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  const body: unknown = await response.json();
  assert.deepEqual(body, { status: 'ok' });
  assert.deepEqual(Object.keys(body), livenessResponseSchema.required);
  assert.equal(body.status, livenessResponseSchema.properties.status.enum[0]);
});

for (const environment of [
  { NODE_ENV: 'production', DOCS_ENABLED: 'false' },
  { NODE_ENV: 'development', DOCS_ENABLED: 'true' },
]) {
  test(`unversioned, unknown, and product routes stay absent in ${environment.NODE_ENV}`, async (context) => {
    const { url } = await startTestApplication(context, environment);
    for (const path of [
      '/',
      '/health/live',
      '/api/health/live',
      '/api/v1/unknown',
      '/api/v1/docs-json',
      '/api/v1/docs-yaml',
      '/docs',
      '/docs-json',
      '/docs-yaml',
      '/api/v1/devices',
      '/api/v1/vault/items',
      '/api/v1/auth/login',
    ]) {
      const response = await request(`${url}${path}`);
      assert.equal(response.status, 404, path);
      await response.arrayBuffer();
    }
    const post = await fetch(`${url}/api/v1/health/live`, {
      method: 'POST',
      signal: AbortSignal.timeout(2000),
    });
    assert.equal(post.status, 404);
    await post.arrayBuffer();
  });
}

test('unavailable database returns sanitized readiness while liveness stays independent', async (context) => {
  const { url } = await startTestApplication(context, { NODE_ENV: 'test' });
  const start = performance.now();
  const ready = await request(`${url}/api/v1/health/ready`);
  assert.equal(ready.status, 503);
  assert.equal(await ready.text(), '{"status":"not_ready"}');
  assert.ok(performance.now() - start < 3000);
  const live = await request(`${url}/api/v1/health/live`);
  assert.equal(live.status, 200);
  assert.equal(await live.text(), '{"status":"ok"}');
});

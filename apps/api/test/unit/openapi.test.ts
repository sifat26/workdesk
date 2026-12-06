import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { SwaggerModule } from '@nestjs/swagger';
import { livenessResponseSchema, readinessResponseSchema } from '@workdesk/shared-schemas';
import pg from 'pg';
import { createApplication } from '../../src/create-app.js';
import { DatabaseService } from '../../src/database/database.service.js';
import { createOpenApiDocument } from '../../src/openapi.js';
import { request, startTestApplication } from '../helpers/application.js';
import { syntheticDatabaseUrl } from '../helpers/database.js';

const absentAliases = [
  '/docs',
  '/docs-json',
  '/docs-yaml',
  '/openapi.json',
  '/openapi.yaml',
  '/api/v1/docs-json',
  '/api/v1/docs-yaml',
  '/api/v1/docs.json',
  '/api/v1/docs.yaml',
  '/api/v1/openapi.yaml',
  '/api/v1/docs/swagger.json',
  '/api/v1/docs/swagger.yaml',
  '/api/v1/api/v1/docs',
  '/api/v1/api/v1/openapi.json',
];
const documentationPaths = [
  '/api/v1/docs',
  '/api/v1/docs/',
  '/api/v1/docs/index.html',
  '/api/v1/docs/swagger-ui-init.js',
  '/api/v1/docs/swagger-ui-bundle.js',
  '/api/v1/docs/swagger-ui-standalone-preset.js',
  '/api/v1/docs/swagger-ui.css',
  '/api/v1/docs/favicon-32x32.png',
  '/api/v1/docs/docs/swagger-ui-init.js',
  '/api/v1/docs/docs/swagger-ui.css',
  '/api/v1/openapi.json',
];

test('generated OpenAPI has only the exact prefixed health responses and shared schemas', async (context) => {
  const connect = context.mock.method(pg.Client.prototype, 'connect', () => {
    throw new Error('Document generation must not contact PostgreSQL');
  });
  const app = await createApplication({ NODE_ENV: 'test', DATABASE_URL: syntheticDatabaseUrl });
  context.after(() => app.close());
  const document = createOpenApiDocument(app);
  assert.equal(document.openapi, '3.0.0');
  assert.deepEqual(Object.keys(document.paths).sort(), [
    '/api/v1/health/live',
    '/api/v1/health/ready',
  ]);
  const live = document.paths['/api/v1/health/live'];
  const ready = document.paths['/api/v1/health/ready'];
  assert.ok(live && ready);
  assert.deepEqual(Object.keys(live), ['get']);
  assert.deepEqual(Object.keys(ready), ['get']);
  assert.deepEqual(live.get?.responses, {
    '200': { description: '', content: { 'application/json': { schema: livenessResponseSchema } } },
  });
  assert.deepEqual(ready.get?.responses, {
    '200': {
      description: '',
      content: {
        'application/json': {
          schema: {
            ...readinessResponseSchema,
            properties: { status: { type: 'string', enum: ['ready'] } },
          },
        },
      },
    },
    '503': {
      description: '',
      content: {
        'application/json': {
          schema: {
            ...readinessResponseSchema,
            properties: { status: { type: 'string', enum: ['not_ready'] } },
          },
        },
      },
    },
  });
  assert.deepEqual(document.servers, []);
  assert.equal(document.security, undefined);
  assert.doesNotMatch(JSON.stringify(document), /\$ref|https?:|postgres(?:ql)?:|synthetic/);
  assert.equal(app.get(DatabaseService).pool.totalCount, 0);
  assert.equal(connect.mock.callCount(), 0);
});

test('enabled development UI serves local assets and the explicit JSON URL without database contact', async (context) => {
  const connect = context.mock.method(pg.Client.prototype, 'connect', () => {
    throw new Error('Documentation requests must not contact PostgreSQL');
  });
  const { app, url } = await startTestApplication(context, {
    NODE_ENV: 'development',
    DOCS_ENABLED: 'true',
  });
  const ui = await request(`${url}/api/v1/docs`);
  assert.equal(ui.status, 200);
  assert.match(ui.headers.get('content-type') ?? '', /^text\/html/);
  assert.equal(ui.headers.get('access-control-allow-origin'), null);
  const html = await ui.text();
  const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(assets.some((asset) => asset?.endsWith('swagger-ui-bundle.js')));
  assert.ok(assets.some((asset) => asset?.endsWith('swagger-ui.css')));
  for (const asset of assets) {
    assert.ok(asset);
    const target = new URL(asset, `${url}/api/v1/docs`);
    assert.equal(target.origin, url);
    assert.ok(target.pathname.startsWith('/api/v1/docs/'));
    const response = await request(target.href);
    assert.equal(response.status, 200, target.pathname);
    assert.ok((await response.arrayBuffer()).byteLength > 0);
  }
  const init = await request(`${url}/api/v1/docs/swagger-ui-init.js`);
  const javascript = await init.text();
  assert.equal(init.status, 200);
  let options: Record<string, unknown> | undefined;
  const browserWindow: { location: { origin: string }; onload?: () => void } = {
    location: { origin: url },
  };
  runInNewContext(javascript, {
    window: browserWindow,
    SwaggerUIBundle: Object.assign(
      (input: Record<string, unknown>) => {
        options = input;
        return {};
      },
      { presets: { apis: {} }, plugins: { DownloadUrl: {} } },
    ),
    SwaggerUIStandalonePreset: {},
  });
  assert.ok(browserWindow.onload);
  browserWindow.onload();
  assert.ok(options);
  assert.equal(options.url, '/api/v1/openapi.json');
  assert.equal(options.spec, null);
  assert.equal(options.validatorUrl, null);
  assert.equal(options.persistAuthorization, false);
  assert.equal(options.queryConfigEnabled, false);
  assert.equal(options.initOAuth, undefined);
  assert.equal(options.authAction, undefined);
  const json = await request(`${url}/api/v1/openapi.json`);
  assert.equal(json.status, 200);
  assert.match(json.headers.get('content-type') ?? '', /^application\/json/);
  assert.deepEqual(await json.json(), createOpenApiDocument(app));
  for (const path of absentAliases) {
    const response = await request(`${url}${path}`);
    assert.equal(response.status, 404, path);
    await response.arrayBuffer();
  }
  assert.equal(app.get(DatabaseService).pool.totalCount, 0);
  assert.equal(connect.mock.callCount(), 0);
});

for (const environment of [
  { NODE_ENV: 'development' },
  { NODE_ENV: 'development', DOCS_ENABLED: 'false' },
  { NODE_ENV: 'test', DOCS_ENABLED: 'false' },
  { NODE_ENV: 'production', DOCS_ENABLED: 'false' },
]) {
  test(`documentation routes and assets are absent for ${JSON.stringify(environment)}`, async (context) => {
    const { url } = await startTestApplication(context, environment);
    for (const path of [...documentationPaths, ...absentAliases]) {
      const response = await request(`${url}${path}`);
      assert.equal(response.status, 404, path);
      await response.arrayBuffer();
    }
  });
}

test('documentation setup failure closes the newly created application and its pool', async (context) => {
  context.mock.method(SwaggerModule, 'createDocument', () => {
    throw new Error('synthetic_private_document_failure');
  });
  const end = context.mock.method(pg.Pool.prototype, 'end');
  await assert.rejects(
    createApplication({
      NODE_ENV: 'development',
      DOCS_ENABLED: 'true',
      DATABASE_URL: syntheticDatabaseUrl,
    }),
    /synthetic_private_document_failure/,
  );
  assert.equal(end.mock.callCount(), 1);
});

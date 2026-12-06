import 'reflect-metadata';
import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { configureApplication } from '../../src/create-app.js';
import { syntheticDatabaseUrl } from './database.js';

export async function startTestApplication(
  context: TestContext,
  input: Readonly<Record<string, unknown>>,
): Promise<{ app: NestExpressApplication; url: string }> {
  const module = await Test.createTestingModule({
    imports: [AppModule.register({ DATABASE_URL: syntheticDatabaseUrl, ...input })],
  }).compile();
  const app = module.createNestApplication<NestExpressApplication>(new ExpressAdapter(), {
    logger: false,
  });
  context.after(() => app.close());
  configureApplication(app);
  const environment = app.get(AppModule).environment;
  assert.equal(typeof environment.PORT, 'number', 'injected configuration must be normalized');
  await app.listen(0, environment.HOST);
  return { app, url: await app.getUrl() };
}

export function request(url: string): Promise<Response> {
  return fetch(url, { signal: AbortSignal.timeout(4000), redirect: 'error' });
}

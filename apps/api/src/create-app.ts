import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { registerOpenApi } from './openapi.js';

export function configureApplication(app: INestApplication): void {
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();
  registerOpenApi(app, app.get(AppModule).environment);
}

export async function createApplication(
  input: Readonly<Record<string, unknown>> = process.env,
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.register(input),
    new ExpressAdapter(),
    { logger: false, abortOnError: false },
  );
  try {
    configureApplication(app);
    return app;
  } catch (error: unknown) {
    await app.close();
    throw error;
  }
}

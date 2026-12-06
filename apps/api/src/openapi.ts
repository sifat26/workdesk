import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import type { Environment } from './config/environment.js';
import { HealthModule } from './health/health.module.js';

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const configuration = new DocumentBuilder()
    .setTitle('WorkDesk local health API')
    .setVersion('1')
    .setOpenAPIVersion('3.0.0')
    .build();
  return SwaggerModule.createDocument(app, configuration, {
    include: [HealthModule],
    ignoreGlobalPrefix: false,
  });
}

export function registerOpenApi(app: INestApplication, environment: Environment): void {
  if (environment.NODE_ENV === 'development' && environment.DOCS_ENABLED) {
    SwaggerModule.setup('docs', app, createOpenApiDocument(app), {
      useGlobalPrefix: true,
      ui: true,
      raw: ['json'],
      jsonDocumentUrl: 'openapi.json',
      swaggerUrl: '/api/v1/openapi.json',
      swaggerOptions: {
        spec: null,
        queryConfigEnabled: false,
        validatorUrl: null,
        persistAuthorization: false,
      },
    });
  }
}

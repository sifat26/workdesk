import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from './app.module.js';
import { EnvironmentValidationError } from './config/environment.js';
import { createApplication } from './create-app.js';

let application: INestApplication | undefined;

try {
  application = await createApplication();
  const { HOST, PORT } = application.get(AppModule).environment;
  await application.listen(PORT, HOST);
  process.stdout.write('WorkDesk API listening\n');
} catch (error: unknown) {
  process.exitCode = 1;
  process.stderr.write(
    error instanceof EnvironmentValidationError ? `${error.message}\n` : 'API startup failed\n',
  );
  if (application) {
    try {
      await application.close();
    } catch {
      process.stderr.write('API shutdown failed\n');
    }
  }
}

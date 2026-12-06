import 'reflect-metadata';
import { Module, type DynamicModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { validateEnvironment, type Environment } from './config/environment.js';
import { HealthModule } from './health/health.module.js';
import { DatabaseModule } from './database/database.module.js';

@Module({})
export class AppModule {
  readonly environment: Environment;

  constructor(configuration: ConfigService<{ environment: Environment }, true>) {
    this.environment = configuration.get('environment', { infer: true });
  }

  static register(input: Readonly<Record<string, unknown>>): DynamicModule {
    // Validate before Nest construction so failures cannot open a listening socket.
    const environment = validateEnvironment(input);
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [() => ({ environment })],
        }),
        DatabaseModule.register(environment.DATABASE_URL),
        HealthModule,
      ],
    };
  }
}

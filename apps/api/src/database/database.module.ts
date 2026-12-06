import { Module, type DynamicModule } from '@nestjs/common';
import { parseDatabaseTarget } from './database-target.js';
import { DATABASE_TARGET, DatabaseService } from './database.service.js';

@Module({})
export class DatabaseModule {
  static register(url: string): DynamicModule {
    return {
      module: DatabaseModule,
      global: true,
      providers: [
        { provide: DATABASE_TARGET, useValue: parseDatabaseTarget(url) },
        DatabaseService,
      ],
      exports: [DatabaseService],
    };
  }
}

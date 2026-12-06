import 'reflect-metadata';
import { DatabaseService } from '../../src/database/database.service.js';
import { parseDatabaseTarget } from '../../src/database/database-target.js';
import { testDatabaseUrl } from '../helpers/database.js';

const database = new DatabaseService(parseDatabaseTarget(testDatabaseUrl(process.env)));
try {
  await database.withClient((client) => client.query('SELECT 1'));
} finally {
  await database.onApplicationShutdown();
}
process.stdout.write('Synthetic database test failure after pool close\n');
process.exitCode = 23;

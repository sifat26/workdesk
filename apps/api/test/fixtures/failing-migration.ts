import 'reflect-metadata';
import assert from 'node:assert/strict';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseService } from '../../src/database/database.service.js';
import { MigrationError, migrationTarget, runMigrations } from '../../src/database/migrations.js';

const directory = await mkdtemp(join(tmpdir(), 'workdesk-failed-migration-'));
try {
  for (const name of [
    '1796500000000_probe.sql',
    '1796500000001_seed.sql',
    '1796500000002_fail.sql',
  ])
    await copyFile(
      fileURLToPath(new URL(`../../../../test/fixtures/migrations/${name}`, import.meta.url)),
      join(directory, name),
    );
  await assert.rejects(runMigrations(process.env, directory), new MigrationError('operation'));
  const database = new DatabaseService(migrationTarget(process.env));
  try {
    const result = await database.withClient((client) =>
      client.query<{ history: number; probe: string | null; sessions: number }>(
        "SELECT (SELECT count(*)::integer FROM public.workdesk_migrations) AS history, to_regclass('public.migration_probe')::text AS probe, (SELECT count(*)::integer FROM pg_stat_activity WHERE application_name='workdesk-migrate') AS sessions",
      ),
    );
    assert.deepEqual(result.rows, [{ history: 0, probe: null, sessions: 0 }]);
  } finally {
    await database.onApplicationShutdown();
  }
} finally {
  await rm(directory, { recursive: true });
}
process.stdout.write('Synthetic migration failure; sessions and clients closed\n');
process.exitCode = 24;

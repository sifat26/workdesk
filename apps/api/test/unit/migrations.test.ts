import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { MigrationError, migrationTarget, runMigrations } from '../../src/database/migrations.js';
import { startMigration } from '../helpers/process.js';

const run = 'a'.repeat(24);
const environment = {
  WORKDESK_TEST_RUN: run,
  WORKDESK_DISPOSABLE_TEST: 'true',
  WORKDESK_TEST_PORT: '1',
  MIGRATION_DATABASE_URL: `postgresql://wd_${run}:${'b'.repeat(64)}@127.0.0.1:1/wd_${run}`,
};

test('migration target independently requires disposable ownership and rejects PG configuration', () => {
  assert.equal(migrationTarget(environment).port, 1);
  for (const override of [
    { MIGRATION_DATABASE_URL: undefined, DATABASE_URL: environment.MIGRATION_DATABASE_URL },
    { MIGRATION_DATABASE_URL: undefined, TEST_DATABASE_URL: environment.MIGRATION_DATABASE_URL },
    { WORKDESK_DISPOSABLE_TEST: undefined },
    { WORKDESK_TEST_RUN: 'wrong' },
    { WORKDESK_TEST_PORT: '2' },
    { MIGRATION_DATABASE_URL: 'postgresql://u:p@192.0.2.1:5432/d' },
    { PGHOST: 'untrusted.example' },
    { PGOPTIONS: 'synthetic_private_diagnostic' },
  ])
    assert.throws(
      () => migrationTarget({ ...environment, ...override }),
      new MigrationError('configuration'),
    );
});

test('SQL preflight rejects executable, malformed, duplicate and linked entries before connecting', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'workdesk-migration-unit-'));
  context.after(() => rm(root, { recursive: true }));
  const connect = context.mock.method(pg.Client.prototype, 'connect', () => {
    throw new Error('Unexpected connection');
  });
  for (const names of [
    ['1796500000000_probe.ts'],
    ['invalid.sql'],
    ['1796500000000_probe.sql', '1796500000000_duplicate.sql'],
    ['.hidden.sql'],
  ]) {
    const directory = await mkdtemp(join(root, 'files-'));
    for (const name of names) await writeFile(join(directory, name), 'SELECT 1;');
    await assert.rejects(runMigrations(environment, directory), new MigrationError('files'));
  }
  const linked = join(root, 'linked');
  const target = join(root, 'target');
  await mkdir(target);
  await symlink(target, linked, 'junction');
  await assert.rejects(runMigrations(environment, linked), new MigrationError('files'));
  assert.equal(connect.mock.callCount(), 0);
});

test('migration cleanup failure is explicit and retains no socket after connection failure', async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'workdesk-migration-cleanup-'));
  context.after(() => rm(directory, { recursive: true }));
  context.mock.method(pg.Client.prototype, 'connect', async () => {
    throw new Error('synthetic_private_diagnostic');
  });
  context.mock.method(pg.Client.prototype, 'end', async () => {
    throw new Error('synthetic_private_diagnostic');
  });
  await assert.rejects(runMigrations(environment, directory), new MigrationError('cleanup'));
});

test('emitted up-only entry rejects arguments and missing migration URL with sanitized nonzero exits', async (context) => {
  for (const args of [
    [],
    ['down'],
    ['up', '--dir=untrusted'],
    ['up', '--database-url=synthetic_private_diagnostic'],
  ]) {
    const result = await startMigration(context, environment, args).closed;
    assert.deepEqual(result, {
      code: 1,
      stdout: '',
      stderr: 'Migration command requires exactly: up\n',
    });
  }
  const result = await startMigration(context, {
    DATABASE_URL: environment.MIGRATION_DATABASE_URL,
    TEST_DATABASE_URL: environment.MIGRATION_DATABASE_URL,
  }).closed;
  assert.deepEqual(result, { code: 1, stdout: '', stderr: 'Migration configuration failed\n' });
});

test('emitted module imports do not connect or execute the command', async (context) => {
  const connect = context.mock.method(pg.Client.prototype, 'connect', () => {
    throw new Error('Unexpected import connection');
  });
  await import('../../src/database/migrate.js');
  assert.equal(connect.mock.callCount(), 0);
});

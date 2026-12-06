import { lstat, readdir } from 'node:fs/promises';
import { Socket } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runner, type RunnerOption } from 'node-pg-migrate';
import pg, { type Client } from 'pg';
import {
  assertDisposableTarget,
  parseDatabaseTarget,
  type DatabaseTarget,
} from './database-target.js';

export class MigrationError extends Error {
  constructor(
    readonly category:
      'configuration' | 'files' | 'connection' | 'operation' | 'deadline' | 'cleanup',
  ) {
    super(`Migration ${category} failed`);
    this.name = 'MigrationError';
  }
}

export function migrationTarget(input: NodeJS.ProcessEnv): DatabaseTarget {
  try {
    if ([...Object.keys(input), ...Object.keys(process.env)].some((key) => /^PG/i.test(key)))
      throw new MigrationError('configuration');
    const target = parseDatabaseTarget(input.MIGRATION_DATABASE_URL);
    assertDisposableTarget(target, input);
    return target;
  } catch {
    throw new MigrationError('configuration');
  }
}

async function validateFiles(directory: string): Promise<void> {
  try {
    const root = await lstat(directory);
    if (!root.isDirectory() || root.isSymbolicLink()) throw new MigrationError('files');
    const versions = new Set<string>();
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (!entry.isFile() || entry.isSymbolicLink()) throw new MigrationError('files');
      if (entry.name === 'README.md') continue;
      const match = /^(\d{13})_[a-z][a-z0-9_]*\.sql$/.exec(entry.name);
      const version = match?.[1];
      if (!version || entry.name.length > 255 || versions.has(version))
        throw new MigrationError('files');
      versions.add(version);
      if (!(await lstat(join(directory, entry.name))).isFile()) throw new MigrationError('files');
    }
  } catch {
    throw new MigrationError('files');
  }
}

async function applyMigrations(client: Client, directory: string): Promise<number> {
  let diagnosticFailure = false;
  const discardDiagnostic = () => {
    diagnosticFailure = true;
  };
  const options: RunnerOption = {
    dbClient: client,
    dir: directory,
    direction: 'up',
    schema: 'public',
    migrationsSchema: 'public',
    migrationsTable: 'workdesk_migrations',
    singleTransaction: true,
    checkOrder: true,
    createSchema: false,
    createMigrationsSchema: false,
    noLock: false,
    advisoryLockMode: 'fail',
    verbose: false,
    ignorePattern: 'README\\.md',
    migrationLoaderStrategies: [{ extensions: ['.sql'], loader: 'legacySql' }],
    logger: {
      info: () => undefined,
      warn: discardDiagnostic,
      error: discardDiagnostic,
    },
  };
  const applied = await runner(options);
  if (diagnosticFailure) throw new MigrationError('operation');
  return applied.length;
}

// The directory argument is an internal fixture seam, never a command-line/environment override.
export async function runMigrations(
  input: NodeJS.ProcessEnv,
  directory = fileURLToPath(new URL('../../migrations/', import.meta.url)),
): Promise<number> {
  const target = migrationTarget(input);
  await validateFiles(directory);
  const socket = new Socket();
  const socketClosed = new Promise<void>((resolve) => socket.once('close', resolve));
  const client = new pg.Client({
    ...target,
    stream: () => socket,
    ssl: false,
    sslnegotiation: 'postgres',
    options: '-c client_min_messages=warning -c client_connection_check_interval=100ms',
    application_name: 'workdesk-migrate',
    fallback_application_name: 'workdesk-migrate',
    client_encoding: 'UTF8',
    connectionTimeoutMillis: 2000,
    query_timeout: 5000,
    statement_timeout: 5000,
    idle_in_transaction_session_timeout: 5000,
    lock_timeout: 2000,
    pipeline: false,
  });
  let asynchronousFailure = false;
  client.on('error', () => {
    asynchronousFailure = true;
  });
  let phase: 'connection' | 'operation' = 'connection';
  let timer: NodeJS.Timeout | undefined;
  let failure: MigrationError | undefined;
  let count = 0;
  const work = (async () => {
    await client.connect();
    phase = 'operation';
    const result = await applyMigrations(client, directory);
    if (asynchronousFailure) throw new MigrationError('operation');
    return result;
  })();
  try {
    count = await Promise.race([
      work,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          failure = new MigrationError('deadline');
          socket.destroy();
          reject(failure);
        }, 10000);
      }),
    ]);
  } catch {
    failure ??= new MigrationError(phase);
    socket.destroy();
  } finally {
    clearTimeout(timer);
    let closeTimer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        Promise.all([client.end(), socketClosed]),
        new Promise<never>((_resolve, reject) => {
          closeTimer = setTimeout(() => {
            socket.destroy();
            reject(new MigrationError('cleanup'));
          }, 3000);
        }),
      ]);
    } catch {
      socket.destroy();
      failure = new MigrationError('cleanup');
    } finally {
      clearTimeout(closeTimer);
      await socketClosed;
      await Promise.allSettled([work]);
    }
  }
  if (failure) throw failure;
  return count;
}

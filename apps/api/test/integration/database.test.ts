import 'reflect-metadata';
import assert from 'node:assert/strict';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Socket } from 'node:net';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import type { PoolClient } from 'pg';
import { DatabaseService, DatabaseOperationError } from '../../src/database/database.service.js';
import { parseDatabaseTarget, DatabaseTargetError } from '../../src/database/database-target.js';
import { MigrationError, runMigrations } from '../../src/database/migrations.js';
import { startTestApplication, request } from '../helpers/application.js';
import { testDatabaseUrl } from '../helpers/database.js';
import { reservePort, startEntry, startMigration } from '../helpers/process.js';

const databaseUrl = testDatabaseUrl(process.env);

function service(context: test.TestContext): DatabaseService {
  const database = new DatabaseService(parseDatabaseTarget(databaseUrl));
  context.after(() => database.onApplicationShutdown());
  return database;
}

test('real pg query reports PostgreSQL 18.7 and no product relations', async (context) => {
  const database = service(context);
  await database.withClient(async (client) => {
    const result = await client.query<{ version: string; number: string; relations: number }>(
      "SELECT current_setting('server_version') AS version, current_setting('server_version_num') AS number, (SELECT count(*)::integer FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f')) AS relations",
    );
    assert.equal(result.rows[0]?.number, '180007');
    assert.equal(result.rows[0]?.relations, 0);
    assert.match(result.rows[0]?.version ?? '', /^18\.7(?:\s|$)/);
    context.diagnostic(`PostgreSQL server ${result.rows[0]?.version}; server_version_num 180007`);
  });
});

test('Nest owns one pool and real HTTP readiness/liveness have exact contracts', async (context) => {
  const { app, url } = await startTestApplication(context, {
    NODE_ENV: 'test',
    DATABASE_URL: databaseUrl,
  });
  assert.equal(app.get(DatabaseService), app.get(DatabaseService));
  const start = performance.now();
  const ready = await request(`${url}/api/v1/health/ready`);
  assert.equal(ready.status, 200);
  assert.equal(await ready.text(), '{"status":"ready"}');
  assert.ok(performance.now() - start < 3000);
  const live = await request(`${url}/api/v1/health/live`);
  assert.equal(live.status, 200);
  assert.equal(await live.text(), '{"status":"ok"}');
});

test('emitted API process queries PostgreSQL and closes before harness cleanup', async (context) => {
  const port = await reservePort();
  const child = startEntry(context, {
    NODE_ENV: 'test',
    PORT: String(port),
    DATABASE_URL: databaseUrl,
  });
  await child.waitForListening();
  const ready = await request(`http://127.0.0.1:${String(port)}/api/v1/health/ready`);
  assert.equal(ready.status, 200);
  assert.equal(await ready.text(), '{"status":"ready"}');
  await child.stop();
  assert.equal(child.output().stderr, '');
});

test('unavailable real target preserves liveness and bounded sanitized readiness', async (context) => {
  const unavailable = new URL(databaseUrl);
  unavailable.port = String(await reservePort());
  const { url } = await startTestApplication(context, {
    NODE_ENV: 'test',
    DATABASE_URL: unavailable.href,
  });
  const start = performance.now();
  const ready = await request(`${url}/api/v1/health/ready`);
  assert.equal(ready.status, 503);
  assert.equal(await ready.text(), '{"status":"not_ready"}');
  assert.ok(performance.now() - start < 3000);
  const live = await request(`${url}/api/v1/health/live`);
  assert.equal(await live.text(), '{"status":"ok"}');
});

test('stalled PostgreSQL handshake is bounded and releases failed connections', async (context) => {
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const target = { ...parseDatabaseTarget(databaseUrl), port: address.port };
  const database = new DatabaseService(target);
  try {
    const start = performance.now();
    assert.equal(await database.ready(), false);
    assert.ok(performance.now() - start < 3000);
    assert.equal(database.pool.totalCount, 0);
  } finally {
    await database.onApplicationShutdown();
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
  context.diagnostic('Stalled handshake and owned TCP listener closed.');
});

test('real pool contention bounds acquisition while HTTP liveness remains available', async (context) => {
  const { app, url } = await startTestApplication(context, {
    NODE_ENV: 'test',
    DATABASE_URL: databaseUrl,
  });
  const database = app.get(DatabaseService);
  const held: PoolClient[] = [];
  try {
    for (let index = 0; index < 5; index++) held.push(await database.pool.connect());
    const start = performance.now();
    const pending = request(`${url}/api/v1/health/ready`);
    const live = await request(`${url}/api/v1/health/live`);
    assert.equal(live.status, 200);
    const ready = await pending;
    assert.equal(ready.status, 503);
    assert.equal(await ready.text(), '{"status":"not_ready"}');
    const elapsed = performance.now() - start;
    assert.ok(elapsed >= 1800 && elapsed < 3000);
    assert.equal(database.pool.waitingCount, 0);
  } finally {
    for (const client of held) client.release();
  }
  assert.equal(await database.ready(), true);
});

test('readiness shares one three-second budget across acquisition and queued real query', async (context) => {
  const database = service(context);
  const held: PoolClient[] = [];
  for (let index = 0; index < 5; index++) held.push(await database.pool.connect());
  let queued: Promise<unknown> = Promise.resolve();
  const queueSlowQuery = (client: PoolClient) => {
    queued = client.query('SELECT pg_sleep(1.9)').catch(() => undefined);
  };
  database.pool.once('acquire', queueSlowQuery);
  const timer = setTimeout(() => held.pop()?.release(), 1200);
  try {
    const start = performance.now();
    assert.equal(await database.ready(), false);
    const elapsed = performance.now() - start;
    assert.ok(elapsed >= 2500 && elapsed < 3000);
    context.diagnostic(`Combined readiness budget ${Math.round(elapsed)} ms`);
  } finally {
    clearTimeout(timer);
    database.pool.off('acquire', queueSlowQuery);
    for (const client of held) client.release();
    await queued;
  }
  assert.equal(await database.ready(), true);
});

test('real slow statement times out, sanitizes errors and releases its client', async (context) => {
  const database = service(context);
  const start = performance.now();
  await assert.rejects(
    database.withClient((client) => client.query('SELECT pg_sleep(10)')),
    new DatabaseOperationError('operation'),
  );
  const elapsed = performance.now() - start;
  assert.ok(elapsed >= 1800 && elapsed < 3000);
  assert.equal(database.pool.waitingCount, 0);
  assert.equal(await database.ready(), true);
});

test('failed real transaction rolls back session state and reuses the same backend', async (context) => {
  const database = service(context);
  let originalPid = 0;
  await assert.rejects(
    database.transaction(async (client) => {
      const result = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
      originalPid = result.rows[0]?.pid ?? 0;
      await client.query("SET LOCAL application_name = 'synthetic_rollback'");
      await client.query('SELECT 1 / 0');
    }),
    new DatabaseOperationError('operation'),
  );
  await database.withClient(async (client) => {
    const result = await client.query<{ pid: number; name: string }>(
      "SELECT pg_backend_pid() AS pid, current_setting('application_name') AS name",
    );
    assert.ok(originalPid > 0);
    assert.equal(result.rows[0]?.pid, originalPid);
    assert.equal(result.rows[0]?.name, 'workdesk-local');
  });
  assert.equal(database.pool.totalCount, database.pool.idleCount);
});

test('successful transaction releases its client and Nest shutdown drains the pool', async (context) => {
  const { app } = await startTestApplication(context, {
    NODE_ENV: 'test',
    DATABASE_URL: databaseUrl,
  });
  const database = app.get(DatabaseService);
  assert.equal(
    await database.transaction(
      async (client) =>
        (await client.query<{ answer: number }>('SELECT 42::integer AS answer')).rows[0]?.answer,
    ),
    42,
  );
  assert.equal(database.pool.totalCount, database.pool.idleCount);
  const start = performance.now();
  await app.close();
  assert.ok(performance.now() - start < 3000);
  assert.equal(database.pool.totalCount, 0);
  assert.equal(database.pool.waitingCount, 0);
  await assert.rejects(
    database.withClient((client) => client.query('SELECT 1')),
    new DatabaseOperationError('unavailable'),
  );
});

test('shutdown waits for a checked-out real client to return within its drain limit', async (context) => {
  const database = service(context);
  const client = await database.pool.connect();
  const timer = setTimeout(() => client.release(), 150);
  try {
    const start = performance.now();
    await database.onApplicationShutdown();
    assert.ok(performance.now() - start >= 100);
    assert.equal(database.pool.totalCount, 0);
  } finally {
    clearTimeout(timer);
  }
});

test('unsafe integration targets are rejected before any socket acquisition', async () => {
  for (const input of [
    { DATABASE_URL: databaseUrl },
    { TEST_DATABASE_URL: databaseUrl },
    { ...process.env, TEST_DATABASE_URL: 'postgresql://u:p@192.0.2.1:5432/d' },
  ]) {
    assert.throws(() => testDatabaseUrl(input), DatabaseTargetError);
  }
  await delay(0);
});

let fixtureDirectory: string | undefined;
after(async () => {
  if (fixtureDirectory) await rm(fixtureDirectory, { recursive: true });
});

function fixtures(): string {
  assert.ok(fixtureDirectory, 'Fresh migration acceptance must complete first');
  return fixtureDirectory;
}

async function history(database: DatabaseService) {
  return database.withClient(
    async (client) =>
      (
        await client.query<{ id: number; name: string; run_on: string }>(
          'SELECT id, name, run_on::text AS run_on FROM public.workdesk_migrations ORDER BY id',
        )
      ).rows,
  );
}

async function migrationSessions(database: DatabaseService, expected: number): Promise<void> {
  const deadline = Date.now() + 1000;
  while (Date.now() < deadline) {
    const result = await database.withClient((client) =>
      client.query<{ count: number }>(
        "SELECT count(*)::integer AS count FROM pg_stat_activity WHERE application_name='workdesk-migrate'",
      ),
    );
    if (result.rows[0]?.count === expected) return;
    await delay(20);
  }
  assert.fail('Migration session closure was not verified');
}

async function waitForMigrationLock(database: DatabaseService): Promise<void> {
  const deadline = Date.now() + 1500;
  while (Date.now() < deadline) {
    const result = await database.withClient((client) =>
      client.query<{ held: boolean }>(
        "SELECT EXISTS (SELECT FROM pg_locks l JOIN pg_stat_activity a ON a.pid=l.pid WHERE a.application_name='workdesk-migrate' AND l.locktype='advisory' AND l.granted) AS held",
      ),
    );
    if (result.rows[0]?.held) return;
    await delay(20);
  }
  assert.fail('First migration runner did not acquire its real advisory lock');
}

test('migration fixtures apply twice with unchanged data and history', async (context) => {
  const database = service(context);
  fixtureDirectory = await mkdtemp(join(tmpdir(), 'workdesk-migration-acceptance-'));
  for (const name of ['1796500000000_probe.sql', '1796500000001_seed.sql'])
    await copyFile(
      fileURLToPath(new URL(`../../../../test/fixtures/migrations/${name}`, import.meta.url)),
      join(fixtures(), name),
    );
  assert.equal(await runMigrations(process.env, fixtures()), 2);
  const before = await history(database);
  assert.deepEqual(
    before.map((row) => row.name),
    ['1796500000000_probe', '1796500000001_seed'],
  );
  const data = await database.withClient(
    async (client) =>
      (
        await client.query<{ id: number; value: string }>(
          'SELECT id, value FROM public.migration_probe ORDER BY id',
        )
      ).rows,
  );
  assert.deepEqual(data, [{ id: 1, value: 'synthetic_seed' }]);
  assert.equal(await runMigrations(process.env, fixtures()), 0);
  assert.deepEqual(await history(database), before);
  assert.deepEqual(
    await database.withClient(
      async (client) =>
        (await client.query('SELECT id, value FROM public.migration_probe ORDER BY id')).rows,
    ),
    data,
  );
  await migrationSessions(database, 0);
});

test('failed pending batch preserves applied state and corrected retry commits the whole batch', async (context) => {
  const database = service(context);
  const before = await history(database);
  await writeFile(
    join(fixtures(), '1796500000002_pending.sql'),
    "CREATE TABLE public.migration_pending (id integer PRIMARY KEY); UPDATE public.migration_probe SET value='synthetic_changed' WHERE id=1;",
  );
  const failing = join(fixtures(), '1796500000003_retry.sql');
  await copyFile(
    fileURLToPath(
      new URL('../../../../test/fixtures/migrations/1796500000002_fail.sql', import.meta.url),
    ),
    failing,
  );
  await assert.rejects(runMigrations(process.env, fixtures()), new MigrationError('operation'));
  assert.deepEqual(await history(database), before);
  await database.withClient(async (client) => {
    assert.deepEqual((await client.query('SELECT id, value FROM public.migration_probe')).rows, [
      { id: 1, value: 'synthetic_seed' },
    ]);
    assert.equal(
      (
        await client.query<{ relation: string | null }>(
          "SELECT to_regclass('public.migration_pending')::text AS relation",
        )
      ).rows[0]?.relation,
      null,
    );
  });
  await migrationSessions(database, 0);
  await writeFile(failing, "INSERT INTO public.migration_probe VALUES (3, 'synthetic_retry');");
  assert.equal(await runMigrations(process.env, fixtures()), 2);
  assert.equal((await history(database)).length, 4);
  assert.deepEqual((await history(database)).slice(0, 2), before);
  await database.withClient(async (client) => {
    assert.deepEqual(
      (await client.query('SELECT id, value FROM public.migration_probe ORDER BY id')).rows,
      [
        { id: 1, value: 'synthetic_changed' },
        { id: 3, value: 'synthetic_retry' },
      ],
    );
    assert.equal(
      (
        await client.query<{ relation: string }>(
          "SELECT to_regclass('public.migration_pending')::text AS relation",
        )
      ).rows[0]?.relation,
      'migration_pending',
    );
  });
});

test('concurrent migration lock fails promptly and retry succeeds after first success and failure', async (context) => {
  const database = service(context);
  const successful = join(fixtures(), '1796500000004_concurrent.sql');
  await writeFile(
    successful,
    "SELECT pg_sleep(1.5); INSERT INTO public.migration_probe VALUES (4, 'synthetic_concurrent');",
  );
  const first = runMigrations(process.env, fixtures());
  await waitForMigrationLock(database);
  let start = performance.now();
  await assert.rejects(runMigrations(process.env, fixtures()), new MigrationError('operation'));
  assert.ok(performance.now() - start < 1500);
  assert.equal(await first, 1);
  await migrationSessions(database, 0);
  assert.equal(await runMigrations(process.env, fixtures()), 0);
  const failing = join(fixtures(), '1796500000005_concurrent_retry.sql');
  await writeFile(
    failing,
    "SELECT pg_sleep(1.5); DO $$ BEGIN RAISE EXCEPTION 'synthetic_private_diagnostic'; END $$;",
  );
  const failedFirst = assert.rejects(
    runMigrations(process.env, fixtures()),
    new MigrationError('operation'),
  );
  await waitForMigrationLock(database);
  start = performance.now();
  await assert.rejects(runMigrations(process.env, fixtures()), new MigrationError('operation'));
  assert.ok(performance.now() - start < 1500);
  await failedFirst;
  await migrationSessions(database, 0);
  await writeFile(
    failing,
    "INSERT INTO public.migration_probe VALUES (5, 'synthetic_concurrent_retry');",
  );
  assert.equal(await runMigrations(process.env, fixtures()), 1);
  assert.equal((await history(database)).length, 6);
  const result = await database.withClient((client) =>
    client.query<{ count: number }>(
      'SELECT count(*)::integer AS count FROM public.migration_probe WHERE id IN (4,5)',
    ),
  );
  assert.equal(result.rows[0]?.count, 2);
  await migrationSessions(database, 0);
});

test('migration stalled connection observes two-second deadline and closes its actual TCP socket', async (context) => {
  const sockets = new Set<Socket>();
  const listener = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.resume();
  });
  await new Promise<void>((resolve, reject) => {
    listener.once('error', reject);
    listener.listen(0, '127.0.0.1', resolve);
  });
  try {
    const address = listener.address();
    assert.ok(address && typeof address !== 'string');
    const target = new URL(databaseUrl);
    target.port = String(address.port);
    const start = performance.now();
    await assert.rejects(
      runMigrations(
        { ...process.env, WORKDESK_TEST_PORT: target.port, MIGRATION_DATABASE_URL: target.href },
        fixtures(),
      ),
      new MigrationError('connection'),
    );
    const elapsed = performance.now() - start;
    context.diagnostic(`Migration connection deadline ${Math.round(elapsed)} ms`);
    assert.ok(elapsed >= 1800 && elapsed < 3000);
    const deadline = Date.now() + 1000;
    while (sockets.size !== 0 && Date.now() < deadline) await delay(20);
    assert.equal(sockets.size, 0);
    context.diagnostic(`Migration connection deadline ${Math.round(elapsed)} ms; socket closed`);
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve, reject) =>
      listener.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test('migration five-second statement/query limits roll back and close the real backend', async (context) => {
  const database = service(context);
  const before = await history(database);
  const pending = join(fixtures(), '1796500000006_query_timeout.sql');
  await writeFile(pending, 'SELECT pg_sleep(8);');
  const start = performance.now();
  await assert.rejects(runMigrations(process.env, fixtures()), new MigrationError('operation'));
  const elapsed = performance.now() - start;
  assert.ok(elapsed >= 4500 && elapsed < 6500);
  await migrationSessions(database, 0);
  assert.deepEqual(await history(database), before);
  await writeFile(pending, 'SELECT 1;');
  assert.equal(await runMigrations(process.env, fixtures()), 1);
  context.diagnostic(`Migration query deadline ${Math.round(elapsed)} ms; backend closed`);
});

test('migration two-second SQL lock limit rolls back without retaining a session', async (context) => {
  const database = service(context);
  const before = await history(database);
  const pending = join(fixtures(), '1796500000007_lock_timeout.sql');
  await writeFile(pending, "UPDATE public.migration_probe SET value='must_rollback' WHERE id=1;");
  await database.withClient(async (client) => {
    await client.query('BEGIN');
    try {
      await client.query("SET LOCAL idle_in_transaction_session_timeout='6s'");
      await client.query('LOCK TABLE public.migration_probe IN ACCESS EXCLUSIVE MODE');
      const start = performance.now();
      await assert.rejects(runMigrations(process.env, fixtures()), new MigrationError('operation'));
      const elapsed = performance.now() - start;
      assert.ok(elapsed >= 1800 && elapsed < 3500);
      context.diagnostic(`Migration lock deadline ${Math.round(elapsed)} ms`);
    } finally {
      await client.query('ROLLBACK');
    }
  });
  await migrationSessions(database, 0);
  assert.deepEqual(await history(database), before);
  await writeFile(pending, 'SELECT 1;');
  assert.equal(await runMigrations(process.env, fixtures()), 1);
});

test('migration ten-second total deadline terminates its backend and preserves earlier history', async (context) => {
  const database = service(context);
  const before = await history(database);
  for (let index = 8; index <= 11; index++)
    await writeFile(
      join(fixtures(), `${String(1796500000000 + index)}_total_timeout.sql`),
      'SELECT pg_sleep(3);',
    );
  const start = performance.now();
  await assert.rejects(runMigrations(process.env, fixtures()), new MigrationError('deadline'));
  const elapsed = performance.now() - start;
  assert.ok(elapsed >= 9500 && elapsed < 11500);
  await migrationSessions(database, 0);
  assert.deepEqual(await history(database), before);
  for (let index = 8; index <= 11; index++)
    await writeFile(
      join(fixtures(), `${String(1796500000000 + index)}_total_timeout.sql`),
      'SELECT 1;',
    );
  assert.equal(await runMigrations(process.env, fixtures()), 4);
  assert.equal((await history(database)).length, 12);
  context.diagnostic(
    `Migration total deadline ${Math.round(elapsed)} ms; backend closed; retry passed`,
  );
});

test('emitted migration failures withhold credentials and raw diagnostics and close their processes', async (context) => {
  const database = service(context);
  const unavailable = new URL(databaseUrl);
  unavailable.port = String(await reservePort());
  const refused = await startMigration(context, {
    ...process.env,
    WORKDESK_TEST_PORT: unavailable.port,
    MIGRATION_DATABASE_URL: unavailable.href,
  }).closed;
  assert.deepEqual(refused, { code: 1, stdout: '', stderr: 'Migration connection failed\n' });
  const wrongPassword = new URL(databaseUrl);
  wrongPassword.password =
    wrongPassword.password[0] === 'a'
      ? `b${wrongPassword.password.slice(1)}`
      : `a${wrongPassword.password.slice(1)}`;
  const rejected = await startMigration(context, {
    ...process.env,
    MIGRATION_DATABASE_URL: wrongPassword.href,
  }).closed;
  assert.deepEqual(rejected, { code: 1, stdout: '', stderr: 'Migration connection failed\n' });
  await migrationSessions(database, 0);
});

// Shared only by sessions in the harness-owned disposable regression database.
async function authorityFixture(context: test.TestContext) {
  const database = service(context);
  await database.transaction(async (client) => {
    await client.query(`
      CREATE TABLE IF NOT EXISTS authority_probe (
        approval text PRIMARY KEY, attempt text UNIQUE NOT NULL, request_id text UNIQUE NOT NULL,
        owner_id text NOT NULL, generation integer NOT NULL, revision integer NOT NULL,
        phase text NOT NULL DEFAULT 'issued'
      );
      DELETE FROM authority_probe`);
  });
  return database;
}

const issue = `INSERT INTO authority_probe (approval, attempt, request_id, owner_id, generation, revision)
  VALUES ('approval', $1, $2, 'original', 1, 1) ON CONFLICT DO NOTHING`;
const replace = `UPDATE authority_probe SET owner_id=$1, generation=generation+1,
  revision=revision+1, phase='hold' WHERE attempt='first' AND owner_id='original'
  AND generation=1 AND revision=1 AND phase='issued'`;

async function contend(database: DatabaseService, sql: string, first: string[], second: string[]) {
  await database.withClient(async (winner) => {
    await database.withClient(async (waiter) => {
      const pid = await waiter.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
      await winner.query('BEGIN');
      assert.equal((await winner.query(sql, first)).rowCount, 1);
      // Observe real contention before releasing the first transaction's locks.
      const pending = Promise.allSettled([waiter.query(sql, second)]);
      try {
        const deadline = performance.now() + 1200;
        for (;;) {
          const locks = await winner.query<{ blocked: boolean }>(
            'SELECT pg_backend_pid() = ANY(pg_blocking_pids($1)) AS blocked',
            [pid.rows[0]?.pid],
          );
          if (locks.rows[0]?.blocked) break;
          assert.ok(performance.now() < deadline, 'Expected a blocked second session');
          await delay(10);
        }
        await winner.query('COMMIT');
      } finally {
        const [result] = await pending;
        assert.equal(result.status, 'fulfilled');
        assert.equal(result.value.rowCount, 0);
      }
    });
  });
}

test('one approval admits only one concurrent issuance', async (context) => {
  const database = await authorityFixture(context);
  await contend(database, issue, ['first', 'r1'], ['second', 'r2']);
  await database.withClient(async (client) => {
    assert.deepEqual((await client.query('SELECT attempt FROM authority_probe')).rows, [
      { attempt: 'first' },
    ]);
  });
});

test('concurrent replacement fences the old owner and preserves the hold', async (context) => {
  const database = await authorityFixture(context);
  await database.withClient((client) => client.query(issue, ['first', 'r1']));
  await contend(database, replace, ['successor'], ['other']);
  await database.withClient(async (client) => {
    assert.equal((await client.query(replace, ['late'])).rowCount, 0);
    const state = await client.query(
      'SELECT owner_id, generation, revision, phase FROM authority_probe',
    );
    assert.deepEqual(state.rows, [
      { owner_id: 'successor', generation: 2, revision: 2, phase: 'hold' },
    ]);
  });
});

test('disconnect before commit releases the unspent approval', async (context) => {
  const database = await authorityFixture(context);
  const writer = await database.pool.connect();
  try {
    await writer.query('BEGIN');
    assert.equal((await writer.query(issue, ['first', 'r1'])).rowCount, 1);
  } finally {
    writer.release(true);
  }
  await database.withClient(async (client) => {
    assert.equal((await client.query(issue, ['second', 'r2'])).rowCount, 1);
  });
});

test('lost PostgreSQL commit acknowledgement resolves by request without a second issuance', async (context) => {
  const database = await authorityFixture(context);
  await database.withClient(async (observer) => {
    const writer = await database.pool.connect();
    try {
      await writer.query('BEGIN');
      assert.equal((await writer.query(issue, ['first', 'r1'])).rowCount, 1);
      // Keep writes flowing but prevent pg from reading the commit response.
      const socket = writer.connection.stream;
      let disconnected = false;
      writer.once('error', (error: Error) => {
        disconnected = /connection terminated/i.test(error.message);
      });
      socket.pause();
      const commit = Promise.allSettled([writer.query('COMMIT')]);
      try {
        const deadline = performance.now() + 1200;
        while (!(await observer.query('SELECT 1 FROM authority_probe')).rowCount) {
          assert.ok(performance.now() < deadline, 'Commit did not become visible');
          await delay(10);
        }
      } finally {
        socket.destroy();
      }
      const [outcome] = await commit;
      assert.equal(outcome.status, 'rejected');
      assert.match(String(outcome.reason), /connection terminated/i);
      assert.ok(disconnected);
    } finally {
      writer.release(true);
    }
    const result = await observer.query(
      'SELECT approval, attempt FROM authority_probe WHERE request_id=$1',
      ['r1'],
    );
    assert.deepEqual(result.rows, [{ approval: 'approval', attempt: 'first' }]);
    assert.equal((await observer.query(issue, ['first', 'r1'])).rowCount, 0);
    // Change both other unique fields to isolate the request ID constraint.
    const rebound = await observer.query(
      `INSERT INTO authority_probe (approval, attempt, request_id, owner_id, generation, revision)
       VALUES ('other', 'second', 'r1', 'original', 1, 1) ON CONFLICT (request_id) DO NOTHING`,
    );
    assert.equal(rebound.rowCount, 0);
    assert.deepEqual(
      (await observer.query('SELECT approval, attempt FROM authority_probe')).rows,
      result.rows,
    );
  });
});

function authorityWorkers(context: test.TestContext, client: PoolClient) {
  const fixture = fileURLToPath(new URL('../fixtures/authority-worker.js', import.meta.url));
  function start(mode: string, ...binding: string[]) {
    const child = spawn(process.execPath, [fixture, mode, ...binding], {
      env: {
        SystemRoot: process.env.SystemRoot,
        NODE_ENV: 'test',
        WORKDESK_TEST_RUN: process.env.WORKDESK_TEST_RUN,
        WORKDESK_TEST_PORT: process.env.WORKDESK_TEST_PORT,
        WORKDESK_DISPOSABLE_TEST: process.env.WORKDESK_DISPOSABLE_TEST,
        TEST_DATABASE_URL: databaseUrl,
      },
      stdio: 'ignore',
      timeout: 5000,
      killSignal: 'SIGKILL',
    });
    const closed = new Promise<number | null>((resolve) => {
      child.once('error', () => resolve(-1));
      child.once('close', (code) => resolve(code));
    });
    context.after(async () => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      await closed;
    });
    return { child, closed };
  }
  async function waitFor(sql: string) {
    const deadline = performance.now() + 1800;
    do {
      if ((await client.query(sql)).rowCount === 1) return;
      await delay(10);
    } while (performance.now() < deadline);
    assert.fail('Worker database state timed out');
  }
  async function interrupt(worker: ReturnType<typeof start>) {
    assert.equal(worker.child.killed, false);
    assert.ok(worker.child.kill('SIGKILL'));
    assert.equal(await worker.closed, null);
    assert.equal(worker.child.signalCode, 'SIGKILL');
  }
  const waitForClosure = () =>
    waitFor(
      `SELECT 1 WHERE NOT EXISTS (SELECT FROM pg_stat_activity WHERE application_name LIKE 'authority-%')`,
    );
  return { start, waitFor, interrupt, waitForClosure };
}

test('a restored stale authority re-admits a fenced owner, so restore alone cannot extend recovery', async (context) => {
  const database = await authorityFixture(context);
  const snapshot = await database.transaction(async (client) => {
    await client.query(issue, ['first', 'r1']);
    return (await client.query('SELECT * FROM authority_probe')).rows;
  });
  const acknowledged = await database.transaction(async (client) => {
    assert.equal((await client.query(replace, ['successor'])).rowCount, 1);
    return (await client.query('SELECT * FROM authority_probe')).rows;
  });
  assert.equal(acknowledged[0].owner_id, 'successor');
  // Restoring the snapshot rewinds the ledger; the pre-replacement owner is current again.
  await database.transaction(async (client) => {
    await client.query('DELETE FROM authority_probe');
    for (const row of snapshot) {
      await client.query(
        `INSERT INTO authority_probe (approval, attempt, request_id, owner_id, generation, revision, phase)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          row.approval,
          row.attempt,
          row.request_id,
          row.owner_id,
          row.generation,
          row.revision,
          row.phase,
        ],
      );
    }
    assert.equal(
      (await client.query(replace, ['second'])).rowCount,
      1,
      'Stale promotion succeeded: restored history cannot prove the latest commit',
    );
    const promoted = await client.query(
      'SELECT owner_id, generation, revision FROM authority_probe',
    );
    assert.deepEqual(promoted.rows, [{ owner_id: 'second', generation: 2, revision: 2 }]);
  });
  await database.withClient(async (client) => {
    const final = await client.query('SELECT owner_id, generation, revision FROM authority_probe');
    assert.deepEqual(final.rows, [{ owner_id: 'second', generation: 2, revision: 2 }]);
  });
});

test('independent controller processes serialize issuance and reject stale restart', async (context) => {
  const database = await authorityFixture(context);
  await database.withClient(async (client) => {
    const { start, waitFor, interrupt, waitForClosure } = authorityWorkers(context, client);
    const holder = start('hold');
    await waitFor(
      `SELECT 1 FROM pg_stat_activity WHERE application_name='authority-hold' AND state='idle in transaction' AND query LIKE 'INSERT INTO authority_probe%'`,
    );
    const issuer = start('issue');
    await waitFor(
      `SELECT 1 FROM pg_stat_activity h JOIN pg_stat_activity i ON h.pid=ANY(pg_blocking_pids(i.pid)) WHERE h.application_name='authority-hold' AND i.application_name='authority-issue'`,
    );
    await interrupt(holder);
    assert.equal(await issuer.closed, 0);
    const rows = async () => (await client.query('SELECT * FROM authority_probe')).rows;
    const issued = {
      approval: 'process-approval',
      attempt: 'issue',
      request_id: 'issue-request',
      owner_id: 'process-a',
      generation: 1,
      revision: 1,
      phase: 'issued',
    };
    assert.deepEqual(await rows(), [issued]);
    assert.equal(await start('replace').closed, 0);
    const replaced = [
      { ...issued, owner_id: 'process-b', generation: 2, revision: 2, phase: 'hold' },
    ];
    assert.deepEqual(await rows(), replaced);
    assert.equal(await start('stale').closed, 0);
    assert.deepEqual(await rows(), replaced);
    await waitForClosure();
  });
});

test('fresh processes recover status after lost commit acknowledgement without reissuing', async (context) => {
  const database = await authorityFixture(context);
  await database.withClient(async (client) => {
    const { start, waitFor, interrupt, waitForClosure } = authorityWorkers(context, client);
    const writer = start('lost');
    await waitFor(`SELECT 1 FROM authority_probe WHERE request_id='issue-request'`);
    await interrupt(writer);
    await waitForClosure();
    const rows = async () =>
      (await client.query('SELECT xmin::text AS version, * FROM authority_probe')).rows;
    const committed = await rows();
    assert.equal(committed.length, 1);
    const recover = (request: string, approval: string, attempt: string) =>
      start('recover', request, approval, attempt).closed;
    const recorded = 40,
      mismatch = 41,
      missing = 42,
      duplicate = 43;
    assert.equal(await recover('issue-request', 'process-approval', 'issue'), recorded);
    assert.equal(await recover('issue-request', 'other', 'issue'), mismatch);
    assert.equal(await recover('issue-request', 'process-approval', 'other'), mismatch);
    assert.equal(await recover('missing', 'process-approval', 'issue'), missing);
    assert.equal(await start('retry').closed, duplicate);
    assert.equal(await recover('issue-request', 'process-approval', 'issue'), recorded);
    await waitForClosure();
    assert.deepEqual(await rows(), committed);
  });
});

test('replacement preserves recovery hold after lost issuance acknowledgement', async (context) => {
  const database = await authorityFixture(context);
  await database.withClient(async (client) => {
    const { start, waitFor, interrupt, waitForClosure } = authorityWorkers(context, client);
    const writer = start('lost');
    await waitFor(`SELECT 1 FROM authority_probe WHERE request_id='issue-request'`);
    await interrupt(writer);
    await waitForClosure();
    assert.equal(await start('replace').closed, 0);
    const rows = async () =>
      (await client.query('SELECT xmin::text AS version, * FROM authority_probe')).rows;
    const held = await rows();
    assert.deepEqual(held, [
      {
        version: held[0]?.version,
        approval: 'process-approval',
        attempt: 'issue',
        request_id: 'issue-request',
        owner_id: 'process-b',
        generation: 2,
        revision: 2,
        phase: 'hold',
      },
    ]);
    const recover = (attempt: string) =>
      start('recover', 'issue-request', 'process-approval', attempt).closed;
    const mismatch = 41,
      duplicate = 43,
      recoveryHold = 44,
      denied = 45;
    assert.equal(await recover('issue'), recoveryHold);
    assert.equal(await recover('other'), mismatch);
    assert.equal(await start('reclaim').closed, denied);
    assert.equal(await start('release').closed, denied);
    assert.equal(await start('retry').closed, duplicate);
    assert.equal(await recover('issue'), recoveryHold);
    await waitForClosure();
    assert.deepEqual(await rows(), held);
  });
});

test('interrupted replacement rolls back before fresh recovery and retry', async (context) => {
  const database = await authorityFixture(context);
  await database.withClient(async (client) => {
    const { start, waitFor, interrupt, waitForClosure } = authorityWorkers(context, client);
    const rows = async () =>
      (await client.query('SELECT xmin::text AS version, * FROM authority_probe')).rows;
    const recover = () => start('recover', 'issue-request', 'process-approval', 'issue').closed;
    const recorded = 40,
      duplicate = 43,
      recoveryHold = 44;
    assert.equal(await start('issue').closed, 0);
    const original = await rows();
    assert.equal(original.length, 1);
    const replacement = start('pause-replace');
    await waitFor(`SELECT 1 FROM pg_stat_activity WHERE application_name='authority-replaced-uncommitted'
      AND state='idle in transaction' AND backend_xid IS NOT NULL`);
    assert.deepEqual(await rows(), original);
    await interrupt(replacement);
    await waitForClosure();
    assert.equal(await recover(), recorded);
    assert.equal(await start('retry').closed, duplicate);
    assert.deepEqual(await rows(), original);

    assert.equal(await start('replace').closed, 0);
    assert.equal(await recover(), recoveryHold);
    await waitForClosure();
    assert.equal((await rows()).length, 1);
  });
});

test('lost replacement acknowledgement preserves the committed successor across retries', async (context) => {
  const database = await authorityFixture(context);
  await database.withClient(async (client) => {
    const { start, waitFor, interrupt, waitForClosure } = authorityWorkers(context, client);
    const rows = async () =>
      (await client.query('SELECT xmin::text AS version, * FROM authority_probe')).rows;
    const recover = () => start('recover', 'issue-request', 'process-approval', 'issue').closed;
    const duplicate = 43,
      recoveryHold = 44,
      denied = 45;
    assert.equal(await start('issue').closed, 0);
    const replacement = start('lost-replace');
    await waitFor(`SELECT 1 FROM authority_probe WHERE request_id='issue-request'
      AND owner_id='process-b' AND generation=2 AND revision=2 AND phase='hold'`);
    const committed = await rows();
    assert.equal(committed.length, 1);
    await interrupt(replacement);
    await waitForClosure();

    assert.equal(await recover(), recoveryHold);
    assert.equal(await start('retry-replace').closed, duplicate);
    assert.equal(await start('reclaim').closed, denied);
    assert.equal(await start('release').closed, denied);
    assert.equal(await start('retry').closed, duplicate);
    assert.equal(await recover(), recoveryHold);
    await waitForClosure();
    assert.deepEqual(await rows(), committed);
  });
});

test('competing replacements serialize on one spend without reopening the attempt', async (context) => {
  const database = await authorityFixture(context);
  await database.withClient(async (client) => {
    const { start, waitFor, interrupt, waitForClosure } = authorityWorkers(context, client);
    const rows = async () =>
      (await client.query('SELECT xmin::text AS version, * FROM authority_probe')).rows;
    const recover = () => start('recover', 'issue-request', 'process-approval', 'issue').closed;
    const recoveryHold = 44,
      denied = 45;
    assert.equal(await start('issue').closed, 0);

    // First contender holds the row lock; a second replacement must block, not duplicate the spend.
    const contender = start('contend-replace');
    await waitFor(`SELECT 1 FROM pg_stat_activity WHERE application_name='authority-replaced-uncommitted'
      AND state='idle in transaction' AND backend_xid IS NOT NULL`);
    const second = start('replace');
    await waitFor(`SELECT 1 FROM pg_stat_activity s JOIN pg_stat_activity c ON c.pid=ANY(pg_blocking_pids(s.pid))
      WHERE c.application_name='authority-replaced-uncommitted' AND s.application_name='authority-replace'`);
    await interrupt(contender);
    assert.equal(await second.closed, 0);
    await waitForClosure();

    const committed = await rows();
    assert.equal(committed.length, 1);
    const { version: _version, ...survivor } = committed[0] as Record<string, unknown>;
    void _version;
    assert.deepEqual(
      survivor,
      {
        approval: 'process-approval',
        attempt: 'issue',
        request_id: 'issue-request',
        owner_id: 'process-b',
        generation: 2,
        revision: 2,
        phase: 'hold',
      },
      'Exactly one successor spend must survive two competing replacements',
    );
    assert.equal(await recover(), recoveryHold);
    assert.equal(await start('retry-replace').closed, 43);
    assert.equal(await start('reclaim').closed, denied);
    assert.equal(await start('release').closed, denied);
    assert.equal(await recover(), recoveryHold);
    await waitForClosure();
    assert.deepEqual(await rows(), committed);
  });
});

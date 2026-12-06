import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import test from 'node:test';
import pg, { type PoolClient } from 'pg';
import { parseDatabaseTarget } from '../../src/database/database-target.js';
import { DatabaseService } from '../../src/database/database.service.js';
import { testDatabaseUrl } from '../helpers/database.js';
import { startMigration } from '../helpers/process.js';

const databaseUrl = testDatabaseUrl(process.env);
const migrationName = '1796544000000_identity_metadata';
const userId = randomUUID();
const deviceId = randomUUID();
const equalTimeUserId = randomUUID();
const equalTimeDeviceId = randomUUID();

function service(context: test.TestContext): DatabaseService {
  const database = new DatabaseService(parseDatabaseTarget(databaseUrl));
  context.after(() => database.onApplicationShutdown());
  return database;
}

async function rejected(
  client: PoolClient,
  sql: string,
  values: unknown[],
  code: string,
  constraint?: string,
): Promise<void> {
  await assert.rejects(
    client.query(sql, values),
    (error: unknown) =>
      error instanceof pg.DatabaseError &&
      error.code === code &&
      (constraint === undefined || error.constraint === constraint),
  );
}

async function snapshot(database: DatabaseService) {
  return database.withClient(async (client) => ({
    history: (
      await client.query<{ id: number; name: string; run_on: string }>(
        'SELECT id, name, run_on::text AS run_on FROM public.workdesk_migrations ORDER BY id',
      )
    ).rows,
    users: (
      await client.query<{ value: string }>(
        'SELECT row_to_json(u)::text AS value FROM identity.users u ORDER BY id',
      )
    ).rows,
    devices: (
      await client.query<{ value: string }>(
        'SELECT row_to_json(d)::text AS value FROM identity.devices d ORDER BY id',
      )
    ).rows,
  }));
}

test('checked-in product SQL applies through the emitted up command in a fresh owned database', async (context) => {
  const database = service(context);
  await database.withClient(async (client) => {
    assert.deepEqual(
      (
        await client.query<{ schema: string | null; history: string | null }>(
          "SELECT to_regnamespace('identity')::text AS schema, to_regclass('public.workdesk_migrations')::text AS history",
        )
      ).rows,
      [{ schema: null, history: null }],
    );
  });
  const result = await startMigration(context, process.env, ['up'], { cwd: tmpdir() }).closed;
  assert.deepEqual(result, { code: 0, stdout: 'Migrations applied: 1\n', stderr: '' });
  const state = await snapshot(database);
  assert.deepEqual(
    state.history.map((row) => row.name),
    [migrationName],
  );
  assert.deepEqual(state.users, []);
  assert.deepEqual(state.devices, []);
  await database.withClient(async (client) => {
    assert.equal(
      (
        await client.query<{ count: number }>(
          "SELECT count(*)::integer AS count FROM pg_stat_activity WHERE application_name='workdesk-migrate'",
        )
      ).rows[0]?.count,
      0,
    );
  });
});

test('product catalogs contain only the approved relations and exact columns without UUID defaults', async (context) => {
  const database = service(context);
  await database.withClient(async (client) => {
    const relations = await client.query<{ name: string; kind: string; rls: boolean }>(
      "SELECT c.relname AS name, c.relkind::text AS kind, c.relrowsecurity AS rls FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='identity' ORDER BY c.relname",
    );
    assert.deepEqual(relations.rows, [
      { name: 'devices', kind: 'r', rls: false },
      { name: 'devices_pkey', kind: 'i', rls: false },
      { name: 'devices_user_id_idx', kind: 'i', rls: false },
      { name: 'users', kind: 'r', rls: false },
      { name: 'users_pkey', kind: 'i', rls: false },
    ]);
    const columns = await client.query<{
      table_name: string;
      name: string;
      type: string;
      required: boolean;
      default_expression: string | null;
      identity: string;
      generated: string;
    }>(
      "SELECT c.relname AS table_name, a.attname AS name, format_type(a.atttypid,a.atttypmod) AS type, a.attnotnull AS required, pg_get_expr(d.adbin,d.adrelid) AS default_expression, a.attidentity::text AS identity, a.attgenerated::text AS generated FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum WHERE n.nspname='identity' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped ORDER BY c.relname,a.attnum",
    );
    assert.deepEqual(
      columns.rows,
      [
        ['devices', 'id', 'uuid', true, null],
        ['devices', 'user_id', 'uuid', true, null],
        ['devices', 'created_at', 'timestamp with time zone', true, 'now()'],
        ['devices', 'deleted_at', 'timestamp with time zone', false, null],
        ['users', 'id', 'uuid', true, null],
        ['users', 'created_at', 'timestamp with time zone', true, 'now()'],
        ['users', 'deleted_at', 'timestamp with time zone', false, null],
      ].map(([table_name, name, type, required, default_expression]) => ({
        table_name,
        name,
        type,
        required,
        default_expression,
        identity: '',
        generated: '',
      })),
    );
    assert.deepEqual(
      (await client.query('SELECT extname FROM pg_extension ORDER BY extname')).rows,
      [{ extname: 'plpgsql' }],
    );
    assert.equal(
      (
        await client.query<{ count: number }>(
          "SELECT count(*)::integer AS count FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='identity' AND NOT t.tgisinternal",
        )
      ).rows[0]?.count,
      0,
    );
    assert.equal(
      (
        await client.query<{ count: number }>(
          "SELECT count(*)::integer AS count FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='identity'",
        )
      ).rows[0]?.count,
      0,
    );
  });
});

test('product catalogs enforce both primary keys, chronology checks, restrictive FK and nonunique user index', async (context) => {
  const database = service(context);
  await database.withClient(async (client) => {
    const constraints = await client.query<{
      name: string;
      definition: string;
      validated: boolean;
      deferrable: boolean;
      deferred: boolean;
    }>(
      "SELECT con.conname AS name, pg_get_constraintdef(con.oid) AS definition, con.convalidated AS validated, con.condeferrable AS deferrable, con.condeferred AS deferred FROM pg_constraint con JOIN pg_namespace n ON n.oid=con.connamespace WHERE n.nspname='identity' AND con.contype<>'n' ORDER BY con.conname",
    );
    assert.deepEqual(
      constraints.rows,
      [
        [
          'devices_deleted_at_check',
          'CHECK (((deleted_at IS NULL) OR (deleted_at >= created_at)))',
        ],
        ['devices_pkey', 'PRIMARY KEY (id)'],
        [
          'devices_user_id_fkey',
          'FOREIGN KEY (user_id) REFERENCES identity.users(id) ON UPDATE RESTRICT ON DELETE RESTRICT',
        ],
        ['users_deleted_at_check', 'CHECK (((deleted_at IS NULL) OR (deleted_at >= created_at)))'],
        ['users_pkey', 'PRIMARY KEY (id)'],
      ].map(([name, definition]) => ({
        name,
        definition,
        validated: true,
        deferrable: false,
        deferred: false,
      })),
    );
    const foreignKey = await client.query<{ on_delete: string; on_update: string }>(
      "SELECT confdeltype::text AS on_delete, confupdtype::text AS on_update FROM pg_constraint WHERE conrelid='identity.devices'::regclass AND contype='f'",
    );
    assert.deepEqual(foreignKey.rows, [{ on_delete: 'r', on_update: 'r' }]);
    const indexes = await client.query<{
      name: string;
      unique: boolean;
      primary: boolean;
      valid: boolean;
      ready: boolean;
      keys: number;
      attributes: number;
      column_name: string;
      method: string;
      predicate: string | null;
    }>(
      "SELECT idx.relname AS name, i.indisunique AS unique, i.indisprimary AS primary, i.indisvalid AS valid, i.indisready AS ready, i.indnkeyatts::integer AS keys, i.indnatts::integer AS attributes, pg_get_indexdef(i.indexrelid,1,true) AS column_name, am.amname AS method, pg_get_expr(i.indpred,i.indrelid) AS predicate FROM pg_index i JOIN pg_class idx ON idx.oid=i.indexrelid JOIN pg_class t ON t.oid=i.indrelid JOIN pg_namespace n ON n.oid=t.relnamespace JOIN pg_am am ON am.oid=idx.relam WHERE n.nspname='identity' ORDER BY idx.relname",
    );
    assert.deepEqual(
      indexes.rows,
      [
        ['devices_pkey', true, true, 'id'],
        ['devices_user_id_idx', false, false, 'user_id'],
        ['users_pkey', true, true, 'id'],
      ].map(([name, unique, primary, column_name]) => ({
        name,
        unique,
        primary,
        valid: true,
        ready: true,
        keys: 1,
        attributes: 1,
        column_name,
        method: 'btree',
        predicate: null,
      })),
    );
  });
});

test('synthetic randomUUID users and devices accept default timestamps, null markers and equality', async (context) => {
  const database = service(context);
  await database.transaction(async (client) => {
    const instant = (await client.query<{ instant: Date }>('SELECT now() AS instant')).rows[0]
      ?.instant;
    assert.ok(instant instanceof Date);
    const user = (
      await client.query<{ id: string; created_at: Date; deleted_at: Date | null }>(
        'INSERT INTO identity.users (id) VALUES ($1) RETURNING *',
        [userId],
      )
    ).rows[0];
    assert.deepEqual(user, { id: userId, created_at: instant, deleted_at: null });
    const device = (
      await client.query<{
        id: string;
        user_id: string;
        created_at: Date;
        deleted_at: Date | null;
      }>('INSERT INTO identity.devices (id, user_id) VALUES ($1,$2) RETURNING *', [
        deviceId,
        userId,
      ])
    ).rows[0];
    assert.deepEqual(device, {
      id: deviceId,
      user_id: userId,
      created_at: instant,
      deleted_at: null,
    });
    const timestamp = '2026-01-02T03:04:05.000Z';
    await client.query('INSERT INTO identity.users (id,created_at,deleted_at) VALUES ($1,$2,$2)', [
      equalTimeUserId,
      timestamp,
    ]);
    await client.query(
      'INSERT INTO identity.devices (id,user_id,created_at,deleted_at) VALUES ($1,$2,$3,$3)',
      [equalTimeDeviceId, equalTimeUserId, timestamp],
    );
  });
});

test('real constraints reject duplicate IDs, required nulls, orphan devices and invalid deletion times', async (context) => {
  const database = service(context);
  await database.withClient(async (client) => {
    await rejected(
      client,
      'INSERT INTO identity.users (id) VALUES ($1)',
      [userId],
      '23505',
      'users_pkey',
    );
    await rejected(
      client,
      'INSERT INTO identity.devices (id,user_id) VALUES ($1,$2)',
      [deviceId, userId],
      '23505',
      'devices_pkey',
    );
    await rejected(client, 'INSERT INTO identity.users (id) VALUES (NULL)', [], '23502');
    await rejected(
      client,
      'INSERT INTO identity.users (id,created_at) VALUES ($1,NULL)',
      [randomUUID()],
      '23502',
    );
    await rejected(
      client,
      'INSERT INTO identity.devices (id,user_id) VALUES (NULL,$1)',
      [userId],
      '23502',
    );
    await rejected(
      client,
      'INSERT INTO identity.devices (id,user_id) VALUES ($1,NULL)',
      [randomUUID()],
      '23502',
    );
    await rejected(
      client,
      'INSERT INTO identity.devices (id,user_id,created_at) VALUES ($1,$2,NULL)',
      [randomUUID(), userId],
      '23502',
    );
    await rejected(
      client,
      'INSERT INTO identity.devices (id,user_id) VALUES ($1,$2)',
      [randomUUID(), randomUUID()],
      '23503',
      'devices_user_id_fkey',
    );
    await rejected(
      client,
      "INSERT INTO identity.users (id,created_at,deleted_at) VALUES ($1,'2026-01-02','2026-01-01')",
      [randomUUID()],
      '23514',
      'users_deleted_at_check',
    );
    await rejected(
      client,
      "INSERT INTO identity.devices (id,user_id,created_at,deleted_at) VALUES ($1,$2,'2026-01-02','2026-01-01')",
      [randomUUID(), userId],
      '23514',
      'devices_deleted_at_check',
    );
    await rejected(
      client,
      "UPDATE identity.users SET deleted_at=created_at-interval '1 second' WHERE id=$1",
      [userId],
      '23514',
      'users_deleted_at_check',
    );
    await rejected(
      client,
      "UPDATE identity.devices SET deleted_at=created_at-interval '1 second' WHERE id=$1",
      [deviceId],
      '23514',
      'devices_deleted_at_check',
    );
  });
});

test('referenced users cannot be hard-deleted or have their referenced IDs changed', async (context) => {
  const database = service(context);
  const before = await snapshot(database);
  await database.withClient(async (client) => {
    await rejected(
      client,
      'DELETE FROM identity.users WHERE id=$1',
      [userId],
      '23001',
      'devices_user_id_fkey',
    );
    await rejected(
      client,
      'UPDATE identity.users SET id=$2 WHERE id=$1',
      [userId, randomUUID()],
      '23001',
      'devices_user_id_fkey',
    );
  });
  assert.deepEqual(await snapshot(database), before);
});

test('tombstone updates retain users and devices without automatic removal or cascading markers', async (context) => {
  const database = service(context);
  const before = await snapshot(database);
  await database.withClient(async (client) => {
    const result = await client.query(
      "UPDATE identity.users SET deleted_at=created_at+interval '1 minute' WHERE id=$1",
      [userId],
    );
    assert.equal(result.rowCount, 1);
  });
  const markedUser = await snapshot(database);
  assert.equal(markedUser.users.length, 2);
  assert.notDeepEqual(markedUser.users, before.users);
  assert.deepEqual(markedUser.devices, before.devices);
  await database.withClient(async (client) => {
    const result = await client.query(
      "UPDATE identity.devices SET deleted_at=created_at+interval '1 minute' WHERE id=$1",
      [deviceId],
    );
    assert.equal(result.rowCount, 1);
    await rejected(
      client,
      'DELETE FROM identity.users WHERE id=$1',
      [userId],
      '23001',
      'devices_user_id_fkey',
    );
    const markers = await client.query<{ users: number; devices: number }>(
      'SELECT (SELECT count(*)::integer FROM identity.users WHERE deleted_at IS NOT NULL) AS users, (SELECT count(*)::integer FROM identity.devices WHERE deleted_at IS NOT NULL) AS devices',
    );
    assert.deepEqual(markers.rows, [{ users: 2, devices: 2 }]);
  });
  const markedDevice = await snapshot(database);
  assert.deepEqual(markedDevice.users, markedUser.users);
  assert.notDeepEqual(markedDevice.devices, markedUser.devices);
  assert.equal(markedDevice.devices.length, 2);
  assert.deepEqual(markedDevice.history, before.history);
});

test('emitted product reapplication preserves exact history and all existing synthetic data', async (context) => {
  const database = service(context);
  const before = await snapshot(database);
  assert.equal(before.history.length, 1);
  assert.equal(before.users.length, 2);
  assert.equal(before.devices.length, 2);
  const result = await startMigration(context, process.env, ['up'], { cwd: tmpdir() }).closed;
  assert.deepEqual(result, { code: 0, stdout: 'Migrations applied: 0\n', stderr: '' });
  assert.deepEqual(await snapshot(database), before);
  await database.withClient(async (client) => {
    assert.equal(
      (
        await client.query<{ count: number }>(
          "SELECT count(*)::integer AS count FROM pg_stat_activity WHERE application_name='workdesk-migrate'",
        )
      ).rows[0]?.count,
      0,
    );
  });
});

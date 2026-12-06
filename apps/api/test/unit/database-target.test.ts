import assert from 'node:assert/strict';
import test from 'node:test';
import { parseDatabaseTarget, DatabaseTargetError } from '../../src/database/database-target.js';
import { syntheticDatabaseUrl, testDatabaseUrl } from '../helpers/database.js';

test('database target rejects malformed, inherited, DNS, remote and URL-option targets before connection', () => {
  for (const input of [
    undefined,
    '',
    {},
    'postgresql://u:p@localhost:5432/d',
    'postgresql://u:p@192.0.2.1:5432/d',
    'postgresql://u:p@0.0.0.0:5432/d',
    'postgresql://u:p@127.0.0.1/d',
    'postgresql://u@127.0.0.1:5432/d',
    'postgresql://u:p@127.0.0.1:5432/',
    'postgresql://u:p@127.0.0.1:5432/d?host=remote.example',
    'postgresql://u:p@127.0.0.1:5432/d?options=-c',
    'postgresql://u:p@127.0.0.1:5432/d#fragment',
    'postgresql://u:%ZZ@127.0.0.1:5432/d',
    'postgresql://u:p@2130706433:5432/d',
    'postgresql://u:p@[::ffff:192.0.2.1]:5432/d',
  ]) {
    assert.throws(() => parseDatabaseTarget(input), new DatabaseTargetError());
  }
  assert.deepEqual(parseDatabaseTarget(syntheticDatabaseUrl), {
    host: '127.0.0.1',
    port: 1,
    user: 'synthetic',
    password: 'synthetic_only',
    database: 'synthetic',
  });
  assert.equal(parseDatabaseTarget('postgresql://u:p@[::1]:5432/d').host, '::1');
});

test('database test target requires explicit disposable identity and never falls back to runtime URL', () => {
  const run = 'a'.repeat(24);
  const valid = {
    WORKDESK_TEST_RUN: run,
    WORKDESK_DISPOSABLE_TEST: 'true',
    WORKDESK_TEST_PORT: '54321',
    TEST_DATABASE_URL: `postgresql://wd_${run}:${'b'.repeat(64)}@127.0.0.1:54321/wd_${run}`,
  };
  assert.equal(testDatabaseUrl(valid), valid.TEST_DATABASE_URL);
  for (const override of [
    { TEST_DATABASE_URL: undefined, DATABASE_URL: valid.TEST_DATABASE_URL },
    { WORKDESK_DISPOSABLE_TEST: undefined },
    { WORKDESK_TEST_RUN: 'wrong' },
    { WORKDESK_TEST_PORT: '1' },
    { TEST_DATABASE_URL: syntheticDatabaseUrl },
  ]) {
    assert.throws(() => testDatabaseUrl({ ...valid, ...override }), DatabaseTargetError);
  }
});

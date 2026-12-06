import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EnvironmentValidationError,
  validateEnvironment as validate,
} from '../../src/config/environment.js';
import { syntheticDatabaseUrl } from '../helpers/database.js';

function validateEnvironment(input: Readonly<Record<string, unknown>>) {
  return validate({ DATABASE_URL: syntheticDatabaseUrl, ...input });
}

test('environment defaults and explicit values normalize only known configuration', () => {
  assert.deepEqual(validateEnvironment({ NODE_ENV: 'test', UNRELATED: 'synthetic-only' }), {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: 3001,
    DOCS_ENABLED: false,
    DATABASE_URL: syntheticDatabaseUrl,
  });
  assert.deepEqual(
    validateEnvironment({
      NODE_ENV: 'development',
      HOST: '::1',
      PORT: '65535',
      DOCS_ENABLED: 'true',
    }),
    {
      NODE_ENV: 'development',
      HOST: '::1',
      PORT: 65535,
      DOCS_ENABLED: true,
      DATABASE_URL: syntheticDatabaseUrl,
    },
  );
  assert.equal(validateEnvironment({ NODE_ENV: 'production', PORT: '1' }).PORT, 1);
  assert.equal(validateEnvironment({ NODE_ENV: 'test', HOST: '127.0.0.2' }).HOST, '127.0.0.2');
});

test('runtime database target is required, never inherited from test or migration configuration', () => {
  for (const DATABASE_URL of [
    undefined,
    '',
    'postgresql://secret:secret@remote.example:5432/private',
  ]) {
    assert.throws(
      () =>
        validate({
          NODE_ENV: 'test',
          DATABASE_URL,
          TEST_DATABASE_URL: syntheticDatabaseUrl,
          MIGRATION_DATABASE_URL: syntheticDatabaseUrl,
        }),
      new EnvironmentValidationError(['DATABASE_URL']),
    );
  }
});

test('missing, empty, non-string, and unsupported NODE_ENV are rejected', () => {
  for (const NODE_ENV of [undefined, '', 'Development', 'staging', 1]) {
    assert.throws(
      () => validateEnvironment({ NODE_ENV }),
      new EnvironmentValidationError(['NODE_ENV']),
    );
  }
});

test('ports require decimal integer strings in the runtime range, never ephemeral zero', () => {
  for (const PORT of ['', '0', '-1', '65536', '1.5', '1e3', '0x10', ' 3001', '3001x', 3001]) {
    assert.throws(
      () => validateEnvironment({ NODE_ENV: 'test', PORT }),
      new EnvironmentValidationError(['PORT']),
    );
  }
});

test('hosts must be numeric IPv4 loopback or ::1, without DNS resolution', () => {
  for (const HOST of ['', '0.0.0.0', '::', 'localhost', '192.0.2.1', '127.0.0.256', '[::1]', 1]) {
    assert.throws(
      () => validateEnvironment({ NODE_ENV: 'test', HOST }),
      new EnvironmentValidationError(['HOST']),
    );
  }
});

test('documentation booleans are strict and enabling is allowed only in development', () => {
  for (const DOCS_ENABLED of ['', 'TRUE', 'False', '1', '0', ' true ', true]) {
    assert.throws(
      () => validateEnvironment({ NODE_ENV: 'development', DOCS_ENABLED }),
      new EnvironmentValidationError(['DOCS_ENABLED']),
    );
  }
  for (const NODE_ENV of ['test', 'production']) {
    assert.throws(
      () => validateEnvironment({ NODE_ENV, DOCS_ENABLED: 'true' }),
      new EnvironmentValidationError(['DOCS_ENABLED']),
    );
  }
});

test('validation reports invalid key names without raw values', () => {
  assert.throws(
    () =>
      validateEnvironment({
        NODE_ENV: 'synthetic-mode',
        HOST: 'synthetic-host',
        PORT: 'synthetic-port',
        DOCS_ENABLED: 'synthetic-boolean',
      }),
    new EnvironmentValidationError(['NODE_ENV', 'HOST', 'PORT', 'DOCS_ENABLED']),
  );
});

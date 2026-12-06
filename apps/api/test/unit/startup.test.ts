import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { request } from '../helpers/application.js';
import { reservePort, startEntry } from '../helpers/process.js';

test('emitted dist/main.js boots and answers liveness on a bounded loopback process', async (context) => {
  const port = await reservePort();
  const child = startEntry(context, { NODE_ENV: 'test', PORT: String(port) });
  await child.waitForListening();
  const response = await request(`http://127.0.0.1:${String(port)}/api/v1/health/live`);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '{"status":"ok"}');
  assert.equal(child.output().stderr, '');
});

test('invalid configuration exits nonzero, sanitizes output, and never listens', async (context) => {
  const port = await reservePort();
  const child = startEntry(context, {
    NODE_ENV: 'synthetic-mode',
    HOST: 'synthetic-host',
    PORT: String(port),
    DOCS_ENABLED: 'synthetic-boolean',
  });
  const exit = await child.closed;
  assert.equal(exit.code, 1);
  assert.equal(exit.signal, null);
  assert.deepEqual(child.output(), {
    stdout: '',
    stderr: 'Invalid configuration keys: NODE_ENV, HOST, DOCS_ENABLED\n',
  });
  await assert.rejects(request(`http://127.0.0.1:${String(port)}/api/v1/health/live`), TypeError);
});

for (const nodeEnvironment of ['test', 'production']) {
  test(`documentation opt-in in ${nodeEnvironment} fails before listening with sanitized output`, async (context) => {
    const port = await reservePort();
    const child = startEntry(context, {
      NODE_ENV: nodeEnvironment,
      PORT: String(port),
      DOCS_ENABLED: 'true',
      DATABASE_URL: 'postgresql://synthetic:synthetic_private_password@127.0.0.1:1/synthetic',
    });
    assert.deepEqual(await child.closed, { code: 1, signal: null });
    assert.deepEqual(child.output(), {
      stdout: '',
      stderr: 'Invalid configuration keys: DOCS_ENABLED\n',
    });
    await assert.rejects(request(`http://127.0.0.1:${String(port)}/api/v1/docs`), TypeError);
  });
}

test('emitted documentation setup failure exits without raw diagnostics or a listener', async () => {
  const port = await reservePort();
  const entry = new URL('../../../../dist/main.js', import.meta.url);
  const result = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { SwaggerModule } from '@nestjs/swagger';
SwaggerModule.createDocument = () => { throw new Error('postgresql://synthetic:synthetic_private_password@127.0.0.1:1/synthetic'); };
await import(${JSON.stringify(entry.href)});`,
    ],
    {
      cwd: fileURLToPath(new URL('../../../../', import.meta.url)),
      env: {
        SystemRoot: process.env.SystemRoot,
        NODE_ENV: 'development',
        DOCS_ENABLED: 'true',
        DATABASE_URL: 'postgresql://synthetic:synthetic@127.0.0.1:1/synthetic',
        PORT: String(port),
      },
      encoding: 'utf8',
      timeout: 10000,
      maxBuffer: 16384,
      windowsHide: true,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.signal, null);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'API startup failed\n');
  await assert.rejects(request(`http://127.0.0.1:${String(port)}/api/v1/docs`), TypeError);
});

test('no implicit .env loading occurs when NODE_ENV is missing', async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'workdesk-api-env-'));
  try {
    await writeFile(join(directory, '.env'), 'NODE_ENV=development\n');
    const child = startEntry(context, {}, { cwd: directory });
    try {
      const exit = await child.closed;
      assert.equal(exit.code, 1);
      assert.deepEqual(child.output(), {
        stdout: '',
        stderr: 'Invalid configuration keys: NODE_ENV\n',
      });
    } finally {
      await child.stop();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('explicit Node env-file values load, with process environment taking precedence', async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'workdesk-api-env-'));
  try {
    const port = await reservePort();
    const envFile = join(directory, 'synthetic.env');
    await writeFile(envFile, 'NODE_ENV=test\nHOST=0.0.0.0\nPORT=0\nDOCS_ENABLED=true\n');
    const child = startEntry(
      context,
      { HOST: '127.0.0.1', PORT: String(port), DOCS_ENABLED: 'false' },
      { cwd: directory, envFile },
    );
    try {
      await child.waitForListening();
      const response = await request(`http://127.0.0.1:${String(port)}/api/v1/health/live`);
      assert.equal(response.status, 200);
      assert.equal(await response.text(), '{"status":"ok"}');
      assert.equal(child.output().stderr, '');
    } finally {
      await child.stop();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

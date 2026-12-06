import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { syntheticDatabaseUrl } from './database.js';

const entryPath = fileURLToPath(new URL('../../../../dist/main.js', import.meta.url));

export async function reservePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    return address.port;
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

export function startEntry(
  context: TestContext,
  environment: NodeJS.ProcessEnv,
  options: { cwd?: string; envFile?: string } = {},
) {
  const child = spawn(
    process.execPath,
    [...(options.envFile ? [`--env-file=${options.envFile}`] : []), entryPath],
    {
      cwd: options.cwd,
      // Do not pass developer secrets, NODE_OPTIONS, or implicit dotenv loaders to children.
      env: {
        SystemRoot: process.env.SystemRoot,
        DATABASE_URL: syntheticDatabaseUrl,
        ...environment,
      },
      stdio: 'pipe',
      timeout: 15000,
      killSignal: 'SIGKILL',
    },
  );
  child.stdin.end();
  let stdout = '';
  let stderr = '';
  let outputLimitExceeded = false;
  let exited = false;

  child.stdout.setEncoding('utf8').on('data', (data: string) => {
    stdout += data;
    if (stdout.length > 16384) {
      outputLimitExceeded = true;
      child.kill();
    }
  });
  child.stderr.setEncoding('utf8').on('data', (data: string) => {
    stderr += data;
    if (stderr.length > 16384) {
      outputLimitExceeded = true;
      child.kill();
    }
  });
  const closed = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
    (resolve, reject) => {
      child.once('error', reject);
      child.once('close', (code, signal) => {
        exited = true;
        resolve({ code, signal });
      });
    },
  );

  async function stop(): Promise<void> {
    if (!exited) child.kill();
    await closed;
  }

  context.after(async () => {
    await stop();
    assert.equal(outputLimitExceeded, false, 'child output exceeded the bounded capture');
    context.diagnostic(`Test-owned entry PID ${String(child.pid)} exited; pipes closed.`);
  });

  return {
    closed,
    stop,
    output: () => ({ stdout, stderr }),
    async waitForListening(): Promise<void> {
      const deadline = Date.now() + 10000;
      while (Date.now() < deadline) {
        assert.equal(exited, false, 'compiled entry exited before listening');
        if (stdout.includes('WorkDesk API listening\n')) return;
        await delay(25);
      }
      assert.fail('compiled entry did not signal listening within 10 seconds');
    },
  };
}

export function startMigration(
  context: TestContext,
  environment: NodeJS.ProcessEnv,
  args = ['up'],
  options: { cwd?: string; entry?: string } = {},
) {
  const child = spawn(
    process.execPath,
    [
      options.entry ??
        fileURLToPath(new URL('../../../../dist/database/migrate.js', import.meta.url)),
      ...args,
    ],
    {
      cwd: options.cwd,
      env: { SystemRoot: process.env.SystemRoot, ...environment },
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 14000,
      killSignal: 'SIGKILL',
      windowsHide: true,
    },
  );
  let stdout = '';
  let stderr = '';
  let overflow = false;
  let exited = false;
  const capture = (text: string) => {
    if (stdout.length + stderr.length + text.length > 16384) {
      overflow = true;
      child.kill();
    }
  };
  child.stdout.setEncoding('utf8').on('data', (text: string) => {
    capture(text);
    stdout += text;
  });
  child.stderr.setEncoding('utf8').on('data', (text: string) => {
    capture(text);
    stderr += text;
  });
  const closed = new Promise<{ code: number | null; stdout: string; stderr: string }>(
    (resolve, reject) => {
      child.once('error', () => reject(new Error('Migration test process could not start')));
      child.once('close', (code, signal) => {
        exited = true;
        if (signal || overflow) reject(new Error('Migration test process exceeded its bounds'));
        else resolve({ code, stdout, stderr });
      });
    },
  );
  context.after(async () => {
    if (!exited) child.kill();
    await closed;
    context.diagnostic(`Test-owned migration PID ${String(child.pid)} exited; pipes closed.`);
  });
  return { closed };
}

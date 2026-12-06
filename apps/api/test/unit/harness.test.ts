import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import {
  assertLocalContext,
  assertNoDockerOverrides,
  dockerOverrideKeys,
  platformContract,
  restrictedEnvironment,
} from '../../scripts/harness-platform.js';
import { OwnedProcessError, OwnedProcesses } from '../../scripts/owned-process.js';

const environment = restrictedEnvironment(
  platformContract(process.platform, process.arch),
  process.env,
  process.execPath,
);
const options = { cwd: tmpdir(), env: environment, timeout: 5000 };

test('platform selection and exact local endpoint contracts reject ambiguous or remote targets', () => {
  assert.throws(() => platformContract('darwin', 'x64'), /approved Linux x64/);
  assert.throws(() => platformContract('linux', 'arm64'), /approved Linux x64/);
  for (const contract of [platformContract('win32', 'x64'), platformContract('linux', 'x64')]) {
    const valid = { name: contract.context, endpoint: contract.endpoint, skipTlsVerify: false };
    assert.doesNotThrow(() => assertLocalContext(contract, contract.context, valid));
    for (const endpoint of [
      'tcp://127.0.0.1:2375',
      'ssh://synthetic@remote.invalid',
      'unix:///tmp/docker.sock',
      `${contract.endpoint}/`,
      `${contract.endpoint}?synthetic_private_value`,
      '',
    ])
      assert.throws(() => assertLocalContext(contract, contract.context, { ...valid, endpoint }), {
        message: 'Docker endpoint must match the exact approved local platform endpoint',
      });
    assert.throws(
      () => assertLocalContext(contract, 'unapproved', valid),
      /Selected Docker context/,
    );
    assert.throws(
      () => assertLocalContext(contract, contract.context, { ...valid, name: 'unapproved' }),
      /Selected Docker context/,
    );
    assert.throws(
      () => assertLocalContext(contract, contract.context, { ...valid, skipTlsVerify: true }),
      /exact approved local/,
    );
  }
});

test('offline override checks reject empty, conflicting and differently cased configuration safely', () => {
  assert.doesNotThrow(() => assertNoDockerOverrides({ HOME: '/synthetic' }));
  for (const key of dockerOverrideKeys) {
    for (const value of ['', 'synthetic_private_override']) {
      assert.throws(() => assertNoDockerOverrides({ [key]: value }), {
        message: `Docker override ${key} must be absent`,
      });
      assert.throws(() => assertNoDockerOverrides({ [key.toLowerCase()]: value }), {
        message: `Docker override ${key} must be absent`,
      });
    }
  }
});

test('restricted child environments exclude inherited credentials, loaders and arbitrary PATH entries', () => {
  const input = {
    ...process.env,
    HOME: '/home/synthetic',
    PATH: 'synthetic_untrusted_path',
    DATABASE_URL: 'synthetic_private_database',
    PGPASSWORD: 'synthetic_private_password',
    NODE_OPTIONS: '--synthetic-loader',
    DOCKER_HOST: 'tcp://synthetic.invalid:2375',
    GITHUB_TOKEN: 'synthetic_private_token',
  };
  for (const platform of ['win32', 'linux'] as const) {
    const result = restrictedEnvironment(
      platformContract(platform, 'x64'),
      input,
      process.execPath,
    );
    for (const key of ['DATABASE_URL', 'PGPASSWORD', 'NODE_OPTIONS', 'DOCKER_HOST', 'GITHUB_TOKEN'])
      assert.equal(result[key], undefined);
    assert.ok(!result.PATH?.includes(input.PATH));
    assert.ok(result.PATH?.includes(dirname(process.execPath)));
  }
});

test('owned command returns only after exit and pipe closure and blocks concurrent resource teardown', async () => {
  const processes = new OwnedProcesses();
  const pending = processes.run(
    process.execPath,
    [
      '-e',
      "setTimeout(() => { process.stdout.write('synthetic output'); process.exitCode=7; }, 100)",
    ],
    options,
  );
  assert.throws(() => processes.assertClosed(), /resource removal refused/);
  assert.deepEqual(await pending, { code: 7, stdout: 'synthetic output', stderr: '' });
  processes.assertClosed();
});

test('failed executable startup reports a fixed error after actual handle closure', async () => {
  const processes = new OwnedProcesses();
  await assert.rejects(
    processes.run(join(tmpdir(), 'workdesk-missing-executable'), [], options),
    (error: unknown) =>
      error instanceof OwnedProcessError && error.category === 'start' && error.closureVerified,
  );
  processes.assertClosed();
});

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), 'workdesk-owned-process-'));
  const pidFile = join(directory, 'pid');
  return {
    pidFile,
    prefix: `require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setTimeout(() => process.exit(0), 12000).unref();`,
    async assertGone() {
      const pid = Number(await readFile(pidFile, 'utf8'));
      assert.ok(Number.isSafeInteger(pid) && pid > 0);
      assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
    },
    async cleanup() {
      try {
        const pid = Number(await readFile(pidFile, 'utf8'));
        assert.ok(Number.isSafeInteger(pid) && pid > 0);
        const deadline = performance.now() + 15000;
        let gone = false;
        do {
          try {
            process.kill(pid, 0);
          } catch (error: unknown) {
            if (!(error instanceof Error && 'code' in error && error.code === 'ESRCH')) throw error;
            gone = true;
            break;
          }
          await delay(25);
        } while (performance.now() < deadline);
        assert.ok(gone, 'Synthetic fixture process did not close within its deadline');
      } catch (error: unknown) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
      }
      await rm(directory, { recursive: true });
    },
  };
}

test('command timeout closes the exact owned process before allowing cleanup', async () => {
  const owned = await fixture();
  try {
    const processes = new OwnedProcesses();
    const start = performance.now();
    await assert.rejects(
      processes.run(process.execPath, ['-e', `${owned.prefix}setInterval(() => {}, 100);`], {
        ...options,
        timeout: 1000,
      }),
      (error: unknown) =>
        error instanceof OwnedProcessError && error.category === 'timeout' && error.closureVerified,
    );
    assert.ok(performance.now() - start < 20000);
    await owned.assertGone();
    processes.assertClosed();
  } finally {
    await owned.cleanup();
  }
});

test('output overflow terminates and verifies closure without exposing raw child diagnostics', async () => {
  const processes = new OwnedProcesses();
  await assert.rejects(
    processes.run(
      process.execPath,
      [
        '-e',
        "setInterval(() => process.stderr.write('synthetic_private_password'.repeat(100)), 1)",
      ],
      { ...options, outputLimit: 128 },
    ),
    { message: 'Owned process output failed; closure verified' },
  );
  processes.assertClosed();
});

test(
  'Windows closes unexpected owned descendants and fails the command after closure verification',
  { skip: process.platform !== 'win32' },
  async () => {
    const owned = await fixture();
    try {
      const descendant = `${owned.prefix}setInterval(() => {}, 100);`;
      const code = `const child=require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(descendant)}], { stdio:'ignore', detached:true, env:process.env }); child.unref(); setTimeout(() => {}, 500);`;
      const processes = new OwnedProcesses();
      await assert.rejects(processes.run(process.execPath, ['-e', code], options), {
        message: 'Owned process descendants failed; closure verified',
      });
      await owned.assertGone();
      processes.assertClosed();
    } finally {
      await owned.cleanup();
    }
  },
);

test(
  'Windows verifier failure refuses resource teardown even after primary child exit',
  { skip: process.platform !== 'win32' },
  async () => {
    const processes = new OwnedProcesses();
    await assert.rejects(
      processes.run(process.execPath, ['-e', 'process.exitCode=0'], {
        ...options,
        env: { ...environment, SystemRoot: join(tmpdir(), 'workdesk-missing-system-root') },
      }),
      { message: 'Owned process closure failed; closure unverified' },
    );
    assert.throws(() => processes.assertClosed(), /resource removal refused/);
  },
);

test(
  'Linux escalates ignored graceful termination and verifies the created group has disappeared',
  { skip: process.platform !== 'linux' },
  async () => {
    const owned = await fixture();
    try {
      const processes = new OwnedProcesses();
      const start = performance.now();
      await assert.rejects(
        processes.run(
          process.execPath,
          ['-e', `${owned.prefix}process.on('SIGTERM', () => {}); setInterval(() => {}, 100);`],
          { ...options, timeout: 1000 },
        ),
        { message: 'Owned process timeout failed; closure verified' },
      );
      assert.ok(performance.now() - start < 7000);
      await owned.assertGone();
      processes.assertClosed();
    } finally {
      await owned.cleanup();
    }
  },
);

test(
  'Linux detects surviving group descendants after leader exit and requires actual closure',
  { skip: process.platform !== 'linux' },
  async () => {
    const owned = await fixture();
    try {
      const descendant = `${owned.prefix}setInterval(() => {}, 100);`;
      const code = `const child=require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(descendant)}], { stdio:'ignore', env:process.env }); child.unref(); setTimeout(() => {}, 500);`;
      const processes = new OwnedProcesses();
      await assert.rejects(processes.run(process.execPath, ['-e', code], options), {
        message: 'Owned process descendants failed; closure verified',
      });
      await owned.assertGone();
      processes.assertClosed();
    } finally {
      await owned.cleanup();
    }
  },
);

test(
  'Linux refuses cleanup when a separately detached descendant keeps pipes open outside the owned group',
  { skip: process.platform !== 'linux' },
  async () => {
    const owned = await fixture();
    try {
      const descendant = `${owned.prefix}setInterval(() => {}, 100);`;
      const code = `const child=require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(descendant)}], { stdio:['ignore',1,2], detached:true, env:process.env }); child.unref(); setTimeout(() => {}, 500);`;
      const processes = new OwnedProcesses();
      await assert.rejects(processes.run(process.execPath, ['-e', code], options), {
        message: 'Owned process closure failed; closure unverified',
      });
      assert.throws(() => processes.assertClosed(), /resource removal refused/);
    } finally {
      await owned.cleanup();
      await delay(25);
    }
  },
);

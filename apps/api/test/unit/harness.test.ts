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
  HarnessError,
  platformContract,
  restrictedEnvironment,
} from '../../scripts/harness-platform.js';
import { OwnedProcessError, OwnedProcesses } from '../../scripts/owned-process.js';
import { childDigest, digest, image, validateOwned } from '../../scripts/harness-metadata.js';
import {
  cleanupFailure,
  failureCategory,
  withProjectCleanup,
} from '../../scripts/harness-diagnostics.js';

test('Docker ownership requires matching names, labels, image, storage and network', () => {
  const run = 'synthetic';
  const project = `workdesk-m1-test-${run}`;
  const config = `sha256:${'a'.repeat(64)}`;
  const labels = { 'io.workdesk.test-run': run, 'com.docker.compose.project': project };
  const mount = { Type: 'volume', Name: `${project}_data`, Destination: '/var/lib/postgresql' };
  const networks = { [`${project}_default`]: {} };
  const ports = { '5432/tcp': [{ HostIp: '127.0.0.1', HostPort: '54321' }] };
  const names = {
    container: `${project}-postgres-1`,
    network: `${project}_default`,
    volume: mount.Name,
  };
  for (const kind of ['container', 'network', 'volume'] as const) {
    const name = names[kind];
    const lines = (
      kind === 'container'
        ? [`/${name}`, labels, [mount], networks, ports, config, image]
        : [name, labels]
    ).map((value) => JSON.stringify(value));
    const check = (input: string[]) => validateOwned(kind, input, run, project, name, config);
    assert.deepEqual(check(lines), kind === 'container' ? ports : undefined);
    const reject = (index: number, value: unknown) => {
      assert.throws(() => check(lines.with(index, JSON.stringify(value))), assert.AssertionError);
    };
    reject(0, `${name}-other`);
    reject(1, { ...labels, 'io.workdesk.test-run': 'other' });
    reject(1, { ...labels, 'com.docker.compose.project': 'other' });
    reject(1, {});
    reject(1, null);
    assert.throws(() => check(lines.with(1, '{')), SyntaxError);
    if (kind !== 'container') continue;
    for (const id of [childDigest, digest])
      assert.deepEqual(check(lines.with(5, JSON.stringify(id))), ports);
    assert.deepEqual(check(lines.with(4, 'null')), {});
    reject(5, `sha256:${'b'.repeat(64)}`);
    reject(6, 'postgres:18.7-bookworm');
    reject(2, []);
    reject(2, [mount, mount]);
    reject(2, [{ ...mount, Type: 'bind' }]);
    reject(2, [{ ...mount, Name: 'other' }]);
    reject(2, [{ ...mount, Destination: '/other' }]);
    reject(3, { other: {} });
    reject(3, { ...networks, other: {} });
    reject(4, []);
  }
});

test('cleanup refuses failed inspections and distinguishes missing verification from remaining resources', async () => {
  const resources = ['container', 'network', 'volume'];
  for (const target of resources) {
    for (const scenario of ['inspection', 'verification', 'remaining']) {
      const checked = new Set<string>();
      const rechecked: string[] = [];
      const changes: string[] = [];
      let stage = 'database';
      const attempt = withProjectCleanup(() => Promise.resolve(), {
        stage: () => stage,
        setStage: (value) => {
          stage = value;
        },
        settle: () => Promise.resolve(),
        assertClosed: () => undefined,
        discover: (kind) => {
          if (!checked.has(kind)) {
            checked.add(kind);
            return Promise.resolve([`synthetic-${kind}`]);
          }
          rechecked.push(kind);
          if (kind === target && scenario === 'verification')
            return Promise.reject(new HarnessError('private Docker output'));
          return Promise.resolve(
            kind === target && scenario === 'remaining' ? ['private identifier'] : [],
          );
        },
        inspect: (kind, id) => {
          if (scenario === 'inspection' && kind === target) assert.fail(`owner mismatch for ${id}`);
          return Promise.resolve();
        },
        stop: (id) => {
          changes.push(`stop ${id}`);
          return Promise.resolve();
        },
        remove: (kind, id) => {
          changes.push(`remove ${kind} ${id}`);
          return Promise.resolve();
        },
        removeEnv: () => Promise.resolve(),
        removeDirectory: () => Promise.resolve(),
        verified: () => assert.fail('Incomplete cleanup reported success'),
      });
      const issue =
        scenario === 'inspection'
          ? `${target} inspection: validation failed`
          : scenario === 'verification'
            ? `${target} verification: command failed`
            : `remaining ${target}`;
      await assert.rejects(attempt, { message: `Owned cleanup failed: ${issue}` });
      assert.equal(stage, 'project cleanup');
      assert.deepEqual(rechecked, resources);
      const allowed = resources.filter((kind) => scenario !== 'inspection' || kind !== target);
      assert.deepEqual(changes, [
        ...(allowed.includes('container') ? ['stop synthetic-container'] : []),
        ...allowed.map((kind) => `remove ${kind} synthetic-${kind}`),
      ]);
    }
  }
});

test('project cleanup preserves database failure across refused, failed and clean teardown', async () => {
  for (const scenario of ['refused', 'failed', 'clean']) {
    let stage = 'startup';
    const calls: string[] = [];
    const failure = new OwnedProcessError('timeout', scenario !== 'refused');
    failure.message = 'synthetic private output';
    const attempt = withProjectCleanup(
      () => {
        stage = 'bounded database test process';
        return Promise.reject(failure);
      },
      {
        stage: () => stage,
        setStage: (value) => {
          stage = value;
        },
        settle: () => Promise.resolve(),
        assertClosed: () => {
          if (scenario === 'refused') throw new Error('synthetic private path');
        },
        discover: (kind) => {
          stage = `${kind} ownership discovery`;
          calls.push(kind);
          return Promise.resolve(scenario === 'clean' ? [] : ['synthetic private id']);
        },
        inspect: (kind) => {
          calls.push(`inspect ${kind}`);
          return Promise.resolve();
        },
        stop: () => {
          calls.push('stop');
          return Promise.reject(new OwnedProcessError('timeout', true));
        },
        remove: (kind) => {
          calls.push(`remove ${kind}`);
          return Promise.reject(new Error('private'));
        },
        removeEnv: () => {
          calls.push('env');
          return Promise.resolve();
        },
        removeDirectory: () => {
          calls.push('directory');
          return scenario === 'failed' ? Promise.reject(new Error('private')) : Promise.resolve();
        },
        verified: () => {
          calls.push('verified');
        },
      },
    );
    const checks = ['container', 'network', 'volume'];
    if (scenario === 'clean') {
      await assert.rejects(attempt, (error: unknown) => error === failure);
      assert.equal(stage, 'bounded database test process');
      assert.deepEqual(calls, [...checks, ...checks, 'env', 'directory', 'verified']);
      continue;
    }
    const refused = scenario === 'refused';
    const issues = refused
      ? checks.map((kind) => `${kind} closure gate: details withheld`)
      : [
          'container stop: timeout closed',
          'network removal: details withheld',
          'volume removal: details withheld',
        ];
    issues.push(
      ...checks.map((kind) => `remaining ${kind}`),
      `temporary ${refused ? 'closure gate' : 'directory removal'}: details withheld`,
    );
    await assert.rejects(attempt, {
      message: `bounded database test process: timeout ${refused ? 'unverified' : 'closed'}. Owned cleanup failed: ${issues.join('; ')}`,
    });
    assert.equal(stage, 'project cleanup');
    assert.deepEqual(
      calls,
      refused
        ? checks
        : [
            'container',
            'inspect container',
            'stop',
            'network',
            'inspect network',
            'remove network',
            'volume',
            'inspect volume',
            'remove volume',
            ...checks,
            'env',
            'directory',
          ],
    );
  }
});

test('cleanup retains the primary stage and withholds arbitrary error text', () => {
  const error = new OwnedProcessError('closure', false, 'verifier-timeout');
  error.message = 'private child output';
  const primary = `database process: ${failureCategory(error)}`;
  const issue = `container inspection: ${failureCategory(new Error('private path'))}`;
  assert.equal(
    cleanupFailure(primary, [issue, 'remaining volume']).message,
    'database process: closure unverified verifier-timeout. Owned cleanup failed: container inspection: details withheld; remaining volume',
  );
  assert.equal(cleanupFailure(undefined, ['x'.repeat(2048)]).message.length, 1024);
});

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
      { message: 'Owned process closure failed; closure unverified', detail: 'verifier-start' },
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

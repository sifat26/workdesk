import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {
  assertLinuxSocket,
  assertLocalContext,
  assertNoDockerOverrides,
  discoverDocker,
  dockerOverrideKeys,
  HarnessError,
  platformContract,
  restrictedEnvironment,
} from './harness-platform.js';
import type { PlatformContract } from './harness-platform.js';
import { OwnedProcessError, OwnedProcesses } from './owned-process.js';

const digest = 'sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35';
const childDigest = 'sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763';
const image = `postgres:18.7-bookworm@${digest}`;
const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const composeFile = resolve(apiRoot, '../../infrastructure/docker/compose.postgres.yml');
const ownerLabel = 'io.workdesk.test-run';
const kinds = ['container', 'network', 'volume'] as const;
type Kind = (typeof kinds)[number];
type Mode = 'success' | 'failed-test' | 'failed-migration' | 'partial-start';

function record(input: unknown): Record<string, unknown> {
  assert.ok(
    typeof input === 'object' && input !== null && !Array.isArray(input),
    'Expected structured metadata',
  );
  return input as Record<string, unknown>;
}
function json(input: string): unknown {
  return JSON.parse(input);
}
function text(input: unknown): string {
  assert.equal(typeof input, 'string', 'Expected metadata string');
  return String(input);
}

const processes = new OwnedProcesses();
let platform: PlatformContract;
let dockerPath: string;
let childEnvironment: NodeJS.ProcessEnv;
let stage = 'platform requirements';

async function command(
  executable: string,
  args: string[],
  commandStage: string,
  timeout = 30000,
  env = childEnvironment,
): Promise<{ code: number; stdout: string; stderr: string; failureReason: string }> {
  stage = commandStage;
  const result = await processes.run(executable, args, {
    cwd: apiRoot,
    env,
    timeout,
  });
  const { code, stdout, stderr } = result;
  const failureReason =
    /error getting credentials[\s\S]*(?:executable file not found|not found in %PATH%|cannot find)/i.test(
      stderr,
    )
      ? 'Docker credential-helper executable was not found in the child PATH'
      : /no space left on device/i.test(stderr)
        ? 'Docker reported insufficient local storage'
        : /context deadline exceeded|i\/o timeout/i.test(stderr)
          ? 'Docker reported a network or engine timeout'
          : /failed to resolve|lookup .*no such host/i.test(stderr)
            ? 'Docker could not resolve the requested registry image'
            : 'bounded child diagnostics withheld to protect credentials';
  return { code, stdout: stdout.trim(), stderr: stderr.trim(), failureReason };
}

async function checked(
  executable: string,
  args: string[],
  stage: string,
  timeout = 30000,
  env = childEnvironment,
): Promise<string> {
  const result = await command(executable, args, stage, timeout, env);
  if (result.code !== 0)
    throw new HarnessError(
      `${stage}: command failed, exit ${result.code}; ${result.failureReason}`,
    );
  return result.stdout;
}

async function docker(
  args: string[],
  stage: string,
  timeout = 30000,
  env = childEnvironment,
): Promise<string> {
  return checked(dockerPath, ['--context', platform.context, ...args], stage, timeout, env);
}

async function locality(): Promise<void> {
  assertNoDockerOverrides(process.env);
  dockerPath = await discoverDocker(platform);
  childEnvironment = restrictedEnvironment(platform, process.env, dockerPath);
  if (platform.platform === 'win32') {
    const script = `$keys=@('${dockerOverrideKeys.join("','")}'); foreach($scope in @('Process','User','Machine')) { foreach($key in $keys) { if($null -ne [Environment]::GetEnvironmentVariable($key,$scope)) { Write-Output ($scope+'/'+$key); exit 1 } } }`;
    await checked(
      join(
        childEnvironment.SystemRoot ?? 'C:\\Windows',
        'System32/WindowsPowerShell/v1.0/powershell.exe',
      ),
      ['-NoProfile', '-NonInteractive', '-Command', script],
      'offline override gate',
    );
  }
  const selected = await checked(dockerPath, ['context', 'show'], 'offline selected context');
  const actual = await checked(
    dockerPath,
    [
      'context',
      'inspect',
      platform.context,
      '--format',
      '{{.Name}}\n{{.Endpoints.docker.Host}}\n{{.Endpoints.docker.SkipTLSVerify}}',
    ],
    'offline endpoint gate',
  );
  const metadata = actual.split(/\r?\n/);
  assertLocalContext(platform, selected, {
    name: metadata[0] ?? '',
    endpoint: metadata[1] ?? '',
    skipTlsVerify: metadata[2] !== 'false' || metadata.length !== 3,
  });
  if (platform.platform === 'linux') await assertLinuxSocket();
  const server = await docker(
    ['info', '--format', '{{.OSType}} {{.Architecture}} {{.ServerVersion}}'],
    'local Linux engine gate',
  );
  assert.match(server, /^linux (?:x86_64|amd64) \S+$/);
  console.log(
    `Local endpoint verified: ${platform.context}; ${platform.endpoint}; host ${process.platform}/${process.arch}; Node ${process.version}; server ${server}`,
  );
}

async function officialImage(): Promise<string> {
  stage = 'official registry image identity';
  const auth = await fetch(
    'https://auth.docker.io/token?service=registry.docker.io&scope=repository:library/postgres:pull',
    { signal: AbortSignal.timeout(20000) },
  );
  assert.ok(auth.ok, 'Official registry anonymous authorization failed');
  const token = text(record(await auth.json()).token);
  async function manifest(
    reference: string,
  ): Promise<{ body: Record<string, unknown>; digest: string }> {
    const response = await fetch(
      `https://registry-1.docker.io/v2/library/postgres/manifests/${reference}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept:
            'application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json',
        },
        signal: AbortSignal.timeout(20000),
      },
    );
    assert.ok(response.ok, 'Official registry manifest request failed');
    const raw = await response.text();
    const computed = `sha256:${createHash('sha256').update(raw).digest('hex')}`;
    assert.equal(
      response.headers.get('docker-content-digest'),
      computed,
      'Official manifest content digest mismatch',
    );
    return { body: record(json(raw)), digest: computed };
  }
  const index = await manifest('18.7-bookworm');
  assert.equal(index.digest, digest, 'Approved image identity changed; substitution refused');
  assert.ok(Array.isArray(index.body.manifests));
  const amd64 = index.body.manifests.filter((item: unknown) => {
    const platform = record(record(item).platform);
    return platform.os === 'linux' && platform.architecture === 'amd64';
  });
  assert.equal(amd64.length, 1);
  assert.equal(record(amd64[0]).digest, childDigest, 'Approved amd64 identity changed');
  const child = await manifest(childDigest);
  assert.equal(child.digest, childDigest);
  const configDigest = text(record(child.body.config).digest);
  console.log(`Official image verified: ${image}; linux/amd64 child ${childDigest}`);
  await docker(
    ['pull', '--platform', 'linux/amd64', image],
    'approved immutable image pull',
    240000,
  );
  const output = await docker(
    ['image', 'inspect', '--platform', 'linux/amd64', image, '--format', '{{json .}}'],
    'local pulled image verification',
  );
  const inspected = record(json(output));
  assert.equal(inspected.Os, 'linux');
  assert.equal(inspected.Architecture, 'amd64');
  assert.ok(
    inspected.Id === configDigest || inspected.Id === childDigest,
    'Pulled image ID must match the verified config or platform manifest',
  );
  if (inspected.Descriptor !== undefined && inspected.Descriptor !== null)
    assert.equal(record(inspected.Descriptor).digest, childDigest);
  else
    assert.equal(inspected.Id, configDigest, 'Classic image store must identify the exact config');
  const repoDigests = inspected.RepoDigests;
  assert.ok(
    Array.isArray(repoDigests) && repoDigests.includes(`postgres@${digest}`),
    'Pulled repository digest must match approval',
  );
  console.log(
    `Pulled image verified: manifest ${childDigest}; config ${configDigest}; repository digest ${digest}`,
  );
  return configDigest;
}

async function ids(kind: Kind, run: string, project: string, name: string): Promise<string[]> {
  const base =
    kind === 'container' ? ['container', 'ls', '--all', '--quiet'] : [kind, 'ls', '--quiet'];
  const filters = [
    `label=${ownerLabel}=${run}`,
    `label=com.docker.compose.project=${project}`,
    `name=^${kind === 'container' ? '/' : ''}${name}$`,
  ];
  const results = await Promise.allSettled(
    filters.map((filter) => docker([...base, '--filter', filter], `${kind} ownership discovery`)),
  );
  const output: string[] = [];
  for (const result of results) {
    if (result.status === 'rejected') throw result.reason;
    output.push(result.value);
  }
  return [...new Set(output.flatMap((value) => value.split(/\r?\n/).filter(Boolean)))];
}

async function inspectOwned(
  kind: Kind,
  id: string,
  run: string,
  project: string,
  name: string,
  configDigest: string,
): Promise<Record<string, unknown> | undefined> {
  const format =
    kind === 'container'
      ? '{{json .Name}}\n{{json .Config.Labels}}\n{{json .Mounts}}\n{{json .NetworkSettings.Networks}}\n{{json .NetworkSettings.Ports}}\n{{json .Image}}\n{{json .Config.Image}}'
      : '{{json .Name}}\n{{json .Labels}}';
  const lines = (
    await docker([kind, 'inspect', id, '--format', format], `${kind} ownership inspection`)
  ).split(/\r?\n/);
  assert.equal(
    text(json(lines[0] ?? '')).replace(/^\//, ''),
    name,
    `${kind} name collision; removal refused`,
  );
  const labels = record(json(lines[1] ?? ''));
  assert.equal(labels[ownerLabel], run, `${kind} ownership mismatch; removal refused`);
  assert.equal(
    labels['com.docker.compose.project'],
    project,
    `${kind} project mismatch; removal refused`,
  );
  if (kind !== 'container') return undefined;
  assert.ok(
    [configDigest, childDigest, digest].includes(text(json(lines[5] ?? ''))),
    'Container image mismatch; removal refused',
  );
  assert.equal(json(lines[6] ?? ''), image, 'Container image reference mismatch; removal refused');
  const mounts = json(lines[2] ?? '');
  assert.ok(
    Array.isArray(mounts) && mounts.length === 1,
    'Unexpected container storage; removal refused',
  );
  const mount = record(mounts[0]);
  assert.equal(mount.Type, 'volume');
  assert.equal(mount.Name, `${project}_data`);
  assert.equal(mount.Destination, '/var/lib/postgresql');
  const networks = record(json(lines[3] ?? ''));
  assert.deepEqual(
    Object.keys(networks),
    [`${project}_default`],
    'Unexpected external network; removal refused',
  );
  const ports = json(lines[4] ?? 'null');
  return ports === null ? {} : record(ports);
}

async function runProject(
  mode: Mode,
  configDigest: string,
  suite: 'database' | 'identity' = 'database',
): Promise<void> {
  const label = mode === 'success' ? `${mode}/${suite}` : mode;
  const run = randomBytes(12).toString('hex');
  const project = `workdesk-m1-test-${run}`;
  const names: Record<Kind, string> = {
    container: `${project}-postgres-1`,
    network: `${project}_default`,
    volume: `${project}_data`,
  };
  for (const kind of kinds)
    assert.deepEqual(
      await ids(kind, run, project, names[kind]),
      [],
      'Resource collision; startup refused',
    );
  const directory = await mkdtemp(join(tmpdir(), `workdesk-m12a-${run}-`));
  const emptyEnv = join(directory, 'empty.env');
  await writeFile(emptyEnv, '');
  const role = `wd_${run}`;
  const password = randomBytes(32).toString('hex');
  const env = {
    ...childEnvironment,
    WORKDESK_TEST_RUN: run,
    WORKDESK_PG_USER: role,
    WORKDESK_PG_DATABASE: role,
    WORKDESK_PG_PASSWORD: password,
    COMPOSE_DISABLE_ENV_FILE: '1',
  };
  const compose = [
    'compose',
    '--file',
    composeFile,
    '--env-file',
    emptyEnv,
    '--project-directory',
    directory,
    '--project-name',
    project,
  ];
  let failure: unknown;
  const cleanupErrors: string[] = [];
  try {
    console.log(`Owned run ${label}: ${project}`);
    if (mode === 'partial-start') {
      await docker(
        [...compose, 'create', '--no-build', '--pull', 'never', 'postgres'],
        'deliberate partial startup',
        45000,
        env,
      );
      failure = new Error('Expected partial-start failure');
    } else {
      await docker(
        [
          ...compose,
          'up',
          '--detach',
          '--wait',
          '--wait-timeout',
          '90',
          '--no-build',
          '--pull',
          'never',
          'postgres',
        ],
        'bounded PostgreSQL startup',
        110000,
        env,
      );
      const containers = await ids('container', run, project, names.container);
      assert.equal(containers.length, 1);
      const container = containers[0];
      assert.ok(container);
      const ports = await inspectOwned(
        'container',
        container,
        run,
        project,
        names.container,
        configDigest,
      );
      assert.ok(ports);
      assert.deepEqual(Object.keys(ports), ['5432/tcp']);
      const bindings = ports['5432/tcp'];
      assert.ok(
        Array.isArray(bindings) && bindings.length === 1,
        'Only one loopback publication is permitted',
      );
      const binding = record(bindings[0]);
      assert.equal(binding.HostIp, '127.0.0.1');
      const port = text(binding.HostPort);
      assert.ok(/^\d+$/.test(port) && Number(port) > 0 && Number(port) <= 65535);
      console.log(`Verified publication: 127.0.0.1:${port} -> 5432/tcp`);
      const testEnv = {
        ...childEnvironment,
        NODE_ENV: 'test',
        WORKDESK_TEST_RUN: run,
        WORKDESK_DISPOSABLE_TEST: 'true',
        WORKDESK_TEST_PORT: port,
        TEST_DATABASE_URL: `postgresql://${role}:${password}@127.0.0.1:${port}/${role}`,
        MIGRATION_DATABASE_URL: `postgresql://${role}:${password}@127.0.0.1:${port}/${role}`,
      };
      const args =
        mode === 'success'
          ? [
              '--test',
              '--test-reporter=tap',
              '--test-isolation=none',
              '--test-concurrency=1',
              '--test-timeout=15000',
              `build/test/test/integration/${suite}.test.js`,
            ]
          : [
              mode === 'failed-test'
                ? 'build/test/test/fixtures/failing-database.js'
                : 'build/test/test/fixtures/failing-migration.js',
            ];
      const result = await command(
        process.execPath,
        args,
        'bounded database test process',
        120000,
        testEnv,
      );
      if (mode === 'success') {
        for (const line of result.stdout.split(/\r?\n/))
          if (
            /^(?:# (?:tests|pass|fail|cancelled|skipped|duration_ms|PostgreSQL server|Combined readiness budget|Migration (?:connection|query|lock|total) deadline)|(?:not )?ok \d+ -)/.test(
              line,
            )
          )
            console.log(line);
        assert.equal(
          result.code,
          0,
          'Database acceptance failed; raw child diagnostics withheld to protect credentials',
        );
        assert.match(result.stdout, new RegExp(`# tests ${suite === 'identity' ? 8 : 20}\\r?\\n`));
        assert.match(result.stdout, /# fail 0\r?\n/);
        assert.equal(
          result.stderr,
          '',
          'Database acceptance emitted unexpected stderr; diagnostics withheld',
        );
        console.log(
          suite === 'identity'
            ? 'Product identity acceptance: 8/8; checked-in SQL and emitted command; uncached.'
            : 'Database acceptance: pg regressions 12/12; migration acceptance 8/8; uncached.',
        );
      } else {
        assert.equal(
          result.code,
          mode === 'failed-test' ? 23 : 24,
          'Failure fixture must reach its deliberate nonzero exit after real query/pool close',
        );
        assert.equal(
          result.stdout,
          mode === 'failed-test'
            ? 'Synthetic database test failure after pool close'
            : 'Synthetic migration failure; sessions and clients closed',
        );
        assert.equal(
          result.stderr,
          '',
          'Failure fixture emitted unexpected stderr; diagnostics withheld',
        );
        failure = new Error(
          mode === 'failed-test'
            ? 'Expected failed-test exit 23'
            : 'Expected failed-migration exit 24',
        );
      }
    }
  } catch (error: unknown) {
    failure = error;
  } finally {
    await delay(300);
    for (const kind of kinds) {
      try {
        processes.assertClosed();
        for (const id of await ids(kind, run, project, names[kind])) {
          await inspectOwned(kind, id, run, project, names[kind], configDigest);
          if (kind === 'container')
            await docker(['container', 'stop', '--time', '5', id], 'owned container stop', 15000);
          await docker([kind, 'rm', id], `owned ${kind} removal`, 20000);
        }
      } catch {
        cleanupErrors.push(`${kind}: ${names[kind]}`);
      }
    }
    for (const kind of kinds) {
      try {
        if ((await ids(kind, run, project, names[kind])).length !== 0)
          cleanupErrors.push(`remaining ${kind}: ${names[kind]}`);
      } catch {
        cleanupErrors.push(`unverified ${kind}: ${names[kind]}`);
      }
    }
    try {
      processes.assertClosed();
      await rm(emptyEnv);
      await rmdir(directory);
    } catch {
      cleanupErrors.push(`temporary directory: ${directory}`);
    }
    if (cleanupErrors.length === 0)
      console.log(
        `Cleanup verified ${label}: ${project}; containers/networks/volumes 0/0/0; test child closed`,
      );
  }
  if (cleanupErrors.length > 0)
    throw new HarnessError(`Owned cleanup failed: ${cleanupErrors.join('; ')}`);
  if (mode === 'success' && failure) throw failure;
  if (mode !== 'success') {
    assert.ok(
      failure instanceof Error &&
        failure.message ===
          (mode === 'failed-test'
            ? 'Expected failed-test exit 23'
            : mode === 'failed-migration'
              ? 'Expected failed-migration exit 24'
              : 'Expected partial-start failure'),
      'Failure-path acceptance did not reach the intended failure',
    );
  }
}

try {
  platform = platformContract(process.platform, process.arch);
  await locality();
  const configDigest = await officialImage();
  await runProject('success', configDigest);
  await runProject('success', configDigest, 'identity');
  await runProject('failed-test', configDigest);
  await runProject('failed-migration', configDigest);
  await runProject('partial-start', configDigest);
  console.log(
    'Harness cleanup acceptance: 4/4 modes (success, failed-test, failed-migration, partial-start); 5/5 projects; no owned resources remain.',
  );
} catch (error: unknown) {
  const message =
    error instanceof HarnessError || error instanceof OwnedProcessError
      ? error.message
      : 'Database harness validation failed; raw diagnostics withheld';
  process.stderr.write(`${stage}: ${message}\n`);
  process.exitCode = 1;
}

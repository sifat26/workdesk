import { constants } from 'node:fs';
import { access, lstat, realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';

export class HarnessError extends Error {}

export const dockerOverrideKeys = [
  'DOCKER_HOST',
  'DOCKER_CONTEXT',
  'DOCKER_CONFIG',
  'DOCKER_TLS',
  'DOCKER_TLS_VERIFY',
  'DOCKER_CERT_PATH',
  'DOCKER_API_VERSION',
  'DOCKER_CUSTOM_HEADERS',
  'DOCKER_AUTH_CONFIG',
  'DOCKER_DEFAULT_PLATFORM',
  'DOCKER_CONTENT_TRUST',
  'DOCKER_CONTENT_TRUST_SERVER',
  'DOCKER_CLI_PLUGIN_EXTRA_DIRS',
] as const;

export function platformContract(platform: NodeJS.Platform, architecture: string) {
  if (platform === 'win32')
    return {
      platform,
      context: 'desktop-linux',
      endpoint: 'npipe:////./pipe/dockerDesktopLinuxEngine',
    };
  if (platform === 'linux' && architecture === 'x64')
    return { platform, context: 'default', endpoint: 'unix:///var/run/docker.sock' };
  throw new HarnessError(
    'Database harness requires Windows Desktop or the approved Linux x64 target',
  );
}

export type PlatformContract = ReturnType<typeof platformContract>;

export function assertNoDockerOverrides(environment: NodeJS.ProcessEnv): void {
  for (const key of dockerOverrideKeys)
    if (Object.keys(environment).some((name) => name.toUpperCase() === key))
      throw new HarnessError(`Docker override ${key} must be absent`);
}

export function assertLocalContext(
  contract: PlatformContract,
  selected: string,
  inspected: { name: string; endpoint: string; skipTlsVerify: boolean },
): void {
  if (selected !== contract.context || inspected.name !== contract.context)
    throw new HarnessError(
      'Selected Docker context must match the approved local platform context',
    );
  if (inspected.endpoint !== contract.endpoint || inspected.skipTlsVerify)
    throw new HarnessError('Docker endpoint must match the exact approved local platform endpoint');
}

export function restrictedEnvironment(
  contract: PlatformContract,
  environment: NodeJS.ProcessEnv,
  dockerPath: string,
): NodeJS.ProcessEnv {
  const child: NodeJS.ProcessEnv = {};
  const keys =
    contract.platform === 'win32'
      ? [
          'SystemRoot',
          'TEMP',
          'TMP',
          'USERPROFILE',
          'LOCALAPPDATA',
          'APPDATA',
          'PROGRAMDATA',
          'ComSpec',
          'ProgramFiles',
          'ProgramFiles(x86)',
        ]
      : ['HOME', 'TMPDIR'];
  for (const key of keys) {
    const value = environment[key];
    if (value !== undefined) child[key] = value;
  }
  if (contract.platform === 'win32') {
    const system = environment.SystemRoot ?? 'C:\\Windows';
    child.PATH = [
      dirname(dockerPath),
      dirname(process.execPath),
      join(system, 'System32'),
      join(system, 'System32/WindowsPowerShell/v1.0'),
    ].join(';');
  } else {
    child.HOME ??= homedir();
    if (!isAbsolute(child.HOME))
      throw new HarnessError('An absolute Linux home directory is required');
    child.PATH = [
      ...new Set([dirname(dockerPath), dirname(process.execPath), '/usr/bin', '/bin']),
    ].join(':');
  }
  return child;
}

export async function discoverDocker(contract: PlatformContract): Promise<string> {
  if (contract.platform === 'win32') {
    const local = process.env.LOCALAPPDATA;
    if (!local) throw new HarnessError('Installed Docker Desktop CLI location is required');
    const executable = join(local, 'Programs/DockerDesktop/resources/bin/docker.exe');
    try {
      await access(executable, constants.X_OK);
      return executable;
    } catch {
      throw new HarnessError('Installed Docker Desktop CLI is unavailable');
    }
  }
  for (const candidate of ['/usr/bin/docker', '/bin/docker']) {
    try {
      const executable = await realpath(candidate);
      await access(executable, constants.X_OK);
      if (!(await lstat(executable)).isFile()) throw new Error('Not a regular executable');
      return executable;
    } catch (error: unknown) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT'))
        throw new HarnessError('Installed Linux Docker CLI is unavailable');
    }
  }
  throw new HarnessError('Installed Linux Docker CLI is required in /usr/bin or /bin');
}

export async function assertLinuxSocket(): Promise<void> {
  try {
    if (!(await lstat('/var/run/docker.sock')).isSocket()) throw new Error('Not a local socket');
    await access('/var/run/docker.sock', constants.R_OK | constants.W_OK);
  } catch {
    throw new HarnessError('Approved local Docker socket is missing, inaccessible or not a socket');
  }
}

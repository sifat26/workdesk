import { spawn, spawnSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export class OwnedProcessError extends Error {
  constructor(
    readonly category: 'start' | 'timeout' | 'output' | 'descendants' | 'closure',
    readonly closureVerified: boolean,
    readonly detail?:
      | 'verifier-start'
      | 'verifier-timeout'
      | 'verifier-exit'
      | 'verifier-output'
      | 'exit-wait'
      | 'pipe-wait',
  ) {
    super(
      `Owned process ${category} failed; closure ${closureVerified ? 'verified' : 'unverified'}`,
    );
  }
}

async function until(predicate: () => Promise<boolean>, milliseconds: number): Promise<boolean> {
  const end = performance.now() + milliseconds;
  do {
    if (await predicate()) return true;
    await delay(25);
  } while (performance.now() < end);
  return predicate();
}

async function linuxGroup(leader: number) {
  const members: { pid: number; started: string }[] = [];
  for (const entry of await readdir('/proc')) {
    if (!/^\d+$/.test(entry)) continue;
    let raw: string;
    try {
      raw = await readFile(`/proc/${entry}/stat`, 'utf8');
    } catch (error: unknown) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') continue;
      throw new Error('Owned process metadata could not be verified', { cause: error });
    }
    const fields = raw.slice(raw.lastIndexOf(')') + 2).split(' ');
    if (Number(fields[2]) !== leader) continue;
    const started = fields[19];
    if (Number(fields[3]) !== leader || !started || !/^\d+$/.test(started))
      throw new Error('Owned process group identity could not be verified');
    members.push({ pid: Number(entry), started });
  }
  return members;
}

function closeWindowsDescendants(parent: number, environment: NodeJS.ProcessEnv): boolean {
  const script = `
$ErrorActionPreference='Stop'
function Close-OwnedChildren([int]$parent) {
  $children=@(Get-CimInstance Win32_Process -Filter ('ParentProcessId='+$parent) -ErrorAction Stop)
  foreach($child in $children) {
    Close-OwnedChildren $child.ProcessId
    $current=Get-CimInstance Win32_Process -Filter ('ProcessId='+$child.ProcessId) -ErrorAction Stop
    if($null -ne $current) {
      if($current.CreationDate -ne $child.CreationDate -or $current.ParentProcessId -ne $parent) { throw 'Owned process identity changed' }
      Stop-Process -Id $child.ProcessId -Force -ErrorAction Stop
      $deadline=[DateTime]::UtcNow.AddSeconds(2)
      do {
        $remaining=Get-CimInstance Win32_Process -Filter ('ProcessId='+$child.ProcessId) -ErrorAction Stop
        if($null -eq $remaining -or $remaining.CreationDate -ne $child.CreationDate) { break }
        Start-Sleep -Milliseconds 25
      } while([DateTime]::UtcNow -lt $deadline)
      if($null -ne $remaining -and $remaining.CreationDate -eq $child.CreationDate) { throw 'Owned descendant did not close' }
    }
    Write-Output $child.ProcessId
  }
  if(@(Get-CimInstance Win32_Process -Filter ('ParentProcessId='+$parent) -ErrorAction Stop).Count -ne 0) { throw 'Owned descendants remain' }
}
Close-OwnedChildren ${parent}`;
  const result = spawnSync(
    join(environment.SystemRoot ?? 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { env: environment, encoding: 'utf8', timeout: 15000, maxBuffer: 16384, windowsHide: true },
  );
  if (result.error)
    throw new OwnedProcessError(
      'closure',
      false,
      'code' in result.error && result.error.code === 'ETIMEDOUT'
        ? 'verifier-timeout'
        : 'verifier-start',
    );
  if (result.status !== 0 || result.signal || result.stderr !== '')
    throw new OwnedProcessError('closure', false, 'verifier-exit');
  if (result.stdout !== '' && !/^\s*(?:\d+\s*)+$/.test(result.stdout))
    throw new OwnedProcessError('closure', false, 'verifier-output');
  return result.stdout.trim() !== '';
}

export class OwnedProcesses {
  private active = 0;
  private unverified = false;

  assertClosed(): void {
    if (this.active !== 0 || this.unverified)
      throw new Error('Owned process closure is unverified; resource removal refused');
  }

  async run(
    executable: string,
    args: string[],
    options: { cwd: string; env: NodeJS.ProcessEnv; timeout: number; outputLimit?: number },
  ): Promise<{ code: number; stdout: string; stderr: string }> {
    this.active++;
    try {
      return await this.execute(executable, args, options);
    } catch (error: unknown) {
      if (!(error instanceof OwnedProcessError && error.closureVerified)) this.unverified = true;
      throw error instanceof OwnedProcessError ? error : new OwnedProcessError('closure', false);
    } finally {
      this.active--;
    }
  }

  private async execute(
    executable: string,
    args: string[],
    options: { cwd: string; env: NodeJS.ProcessEnv; timeout: number; outputLimit?: number },
  ): Promise<{ code: number; stdout: string; stderr: string }> {
    const linux = process.platform === 'linux';
    const child = spawn(executable, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      detached: linux,
    });
    let exited = false;
    let closed = false;
    let failedStart = false;
    let code = -1;
    const exit = new Promise<'exit'>((resolve) => {
      child.once('error', () => {
        failedStart = true;
        exited = true;
        resolve('exit');
      });
      child.once('exit', (status) => {
        code = status ?? -1;
        exited = true;
        resolve('exit');
      });
      child.once('close', () => {
        closed = true;
      });
    });
    let requestStop: (reason: 'timeout' | 'output') => void = () => undefined;
    const stop = new Promise<'timeout' | 'output'>((resolve) => {
      requestStop = resolve;
    });
    let stdout = '';
    let stderr = '';
    let bytes = 0;
    let overflow = false;
    const capture = (data: Buffer, stream: 'stdout' | 'stderr') => {
      bytes += data.length;
      if (bytes > (options.outputLimit ?? 1048576)) {
        overflow = true;
        requestStop('output');
        return;
      }
      if (stream === 'stdout') stdout += data.toString('utf8');
      else stderr += data.toString('utf8');
    };
    child.stdout.on('data', (data: Buffer) => capture(data, 'stdout'));
    child.stderr.on('data', (data: Buffer) => capture(data, 'stderr'));
    const timer = setTimeout(() => requestStop('timeout'), options.timeout);
    let verified = false;
    let retired = false;
    let knownGroup = new Map<number, string>();
    let groupFailure = false;
    let observing = true;
    let observation = Promise.resolve();
    const members = async () => {
      if (retired || child.pid === undefined) return [];
      const group = await linuxGroup(child.pid);
      if (group.length === 0) {
        retired = true;
        return [];
      }
      if (
        !group.some((member) => knownGroup.get(member.pid) === member.started) &&
        (knownGroup.size !== 0 || exited || !group.some((member) => member.pid === child.pid))
      )
        throw new OwnedProcessError('closure', false);
      knownGroup = new Map(group.map((member) => [member.pid, member.started]));
      return group;
    };
    const observe = () => {
      observation = observation
        .then(async () => {
          if (observing) await members();
        })
        .catch(() => {
          groupFailure = true;
          requestStop('timeout');
        });
    };
    const observer = linux && child.pid !== undefined ? setInterval(observe, 50) : undefined;
    if (observer) observe();
    try {
      const reason = await Promise.race([exit, stop]);
      clearTimeout(timer);
      observing = false;
      clearInterval(observer);
      await observation;
      if (groupFailure) throw new OwnedProcessError('closure', false);
      let descendants = false;
      if (linux && child.pid !== undefined) {
        const leader = child.pid;
        const settled = async () => (await members()).length === 0 && closed;
        const signal = async (value: NodeJS.Signals) => {
          // detached:true creates this child's session/group; revalidate it before every signal.
          if ((await members()).length === 0) return;
          try {
            process.kill(-leader, value);
          } catch (error: unknown) {
            if (!(error instanceof Error && 'code' in error && error.code === 'ESRCH'))
              throw new OwnedProcessError('closure', false);
          }
        };
        if (reason !== 'exit') await signal('SIGTERM');
        verified = await until(settled, 1000);
        if (!verified) {
          descendants = reason === 'exit' && (await members()).length > 0;
          await signal('SIGTERM');
          verified = await until(settled, 1000);
        }
        if (!verified) {
          await signal('SIGKILL');
          verified = await until(settled, 2000);
        }
      } else {
        if (reason !== 'exit') child.kill('SIGTERM');
        if (!(await until(async () => exited, 1000))) {
          child.kill('SIGKILL');
          if (!(await until(async () => exited, 2000)))
            throw new OwnedProcessError('closure', false, 'exit-wait');
        }
        if (
          process.platform === 'win32' &&
          executable === process.execPath &&
          child.pid !== undefined
        )
          descendants = closeWindowsDescendants(child.pid, options.env);
        verified = await until(async () => closed, 2000);
      }
      if (!verified) throw new OwnedProcessError('closure', false, linux ? undefined : 'pipe-wait');
      if (failedStart) throw new OwnedProcessError('start', true);
      if (reason !== 'exit') throw new OwnedProcessError(reason, true);
      if (overflow) throw new OwnedProcessError('output', true);
      if (descendants) throw new OwnedProcessError('descendants', true);
      return { code, stdout, stderr };
    } finally {
      clearTimeout(timer);
      observing = false;
      clearInterval(observer);
      await observation;
      if (!verified) {
        if (!exited) {
          child.kill('SIGKILL');
          await until(async () => exited, 2000);
        }
        child.stdout.destroy();
        child.stderr.destroy();
        child.unref();
      }
    }
  }
}

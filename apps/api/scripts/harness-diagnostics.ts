import { AssertionError } from 'node:assert';
import { HarnessError } from './harness-platform.js';
import { OwnedProcessError } from './owned-process.js';

export const kinds = ['container', 'network', 'volume'] as const;
type Kind = (typeof kinds)[number];

export async function withProjectCleanup(
  run: () => Promise<void>,
  ops: {
    stage: () => string;
    setStage: (stage: string) => void;
    settle: () => Promise<void>;
    assertClosed: () => void;
    discover: (kind: Kind) => Promise<string[]>;
    inspect: (kind: Kind, id: string) => Promise<unknown>;
    stop: (id: string) => Promise<unknown>;
    remove: (kind: Kind, id: string) => Promise<unknown>;
    removeEnv: () => Promise<void>;
    removeDirectory: () => Promise<void>;
    verified: () => void;
  },
): Promise<void> {
  let primary: string | undefined;
  let failure: unknown;
  try {
    await run();
  } catch (error) {
    primary = `${ops.stage()}: ${failureCategory(error)}`;
    failure = error;
  }
  const originalStage = ops.stage();
  const issues: string[] = [];
  await ops.settle();
  for (const kind of kinds) {
    let operation = 'closure gate';
    try {
      ops.assertClosed();
      operation = 'discovery';
      for (const id of await ops.discover(kind)) {
        operation = 'inspection';
        await ops.inspect(kind, id);
        if (kind === 'container') {
          operation = 'stop';
          await ops.stop(id);
        }
        operation = 'removal';
        await ops.remove(kind, id);
      }
    } catch (error) {
      issues.push(`${kind} ${operation}: ${failureCategory(error)}`);
    }
  }
  for (const kind of kinds) {
    try {
      if ((await ops.discover(kind)).length) issues.push(`remaining ${kind}`);
    } catch (error) {
      issues.push(`${kind} verification: ${failureCategory(error)}`);
    }
  }
  let temporary = 'closure gate';
  try {
    ops.assertClosed();
    temporary = 'env removal';
    await ops.removeEnv();
    temporary = 'directory removal';
    await ops.removeDirectory();
  } catch (error) {
    issues.push(`temporary ${temporary}: ${failureCategory(error)}`);
  }
  ops.setStage(issues.length ? 'project cleanup' : originalStage);
  if (issues.length) throw cleanupFailure(primary, issues);
  ops.verified();
  if (primary !== undefined) throw failure;
}

export function failureCategory(error: unknown): string {
  if (error instanceof OwnedProcessError)
    return `${error.category} ${error.closureVerified ? 'closed' : 'unverified'}${error.detail ? ` ${error.detail}` : ''}`;
  if (error instanceof HarnessError) return 'command failed';
  if (error instanceof AssertionError) return 'validation failed';
  return 'details withheld';
}

// Only harness-defined stages and operations are passed here. Never render child errors.
export function cleanupFailure(primary: string | undefined, issues: string[]): HarnessError {
  return new HarnessError(
    `${primary ? `${primary}. ` : ''}Owned cleanup failed: ${issues.slice(0, 7).join('; ')}`.slice(
      0,
      1024,
    ),
  );
}

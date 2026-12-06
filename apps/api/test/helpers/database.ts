import { parseDatabaseTarget, assertDisposableTarget } from '../../src/database/database-target.js';

export const syntheticDatabaseUrl = 'postgresql://synthetic:synthetic_only@127.0.0.1:1/synthetic';

export function testDatabaseUrl(input: NodeJS.ProcessEnv): string {
  const url = input.TEST_DATABASE_URL;
  const target = parseDatabaseTarget(url);
  assertDisposableTarget(target, input);
  return String(url);
}

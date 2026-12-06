import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MigrationError, runMigrations } from './migrations.js';

export async function migrationCommand(args: string[], input: NodeJS.ProcessEnv): Promise<number> {
  if (args.length !== 1 || args[0] !== 'up') {
    process.stderr.write('Migration command requires exactly: up\n');
    return 1;
  }
  try {
    const count = await runMigrations(input);
    process.stdout.write(`Migrations applied: ${count}\n`);
    return 0;
  } catch (error: unknown) {
    process.stderr.write(
      `${error instanceof MigrationError ? error.message : 'Migration operation failed'}\n`,
    );
    return 1;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  process.exitCode = await migrationCommand(process.argv.slice(2), process.env);

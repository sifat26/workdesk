import { isIP } from 'node:net';
import { parseDatabaseTarget } from '../database/database-target.js';

type NodeEnvironment = 'development' | 'test' | 'production';
type EnvironmentKey = 'NODE_ENV' | 'HOST' | 'PORT' | 'DOCS_ENABLED' | 'DATABASE_URL';

export interface Environment {
  readonly NODE_ENV: NodeEnvironment;
  readonly HOST: string;
  readonly PORT: number;
  readonly DOCS_ENABLED: boolean;
  readonly DATABASE_URL: string;
}

export class EnvironmentValidationError extends Error {
  constructor(readonly keys: readonly EnvironmentKey[]) {
    super(`Invalid configuration keys: ${keys.join(', ')}`);
    this.name = 'EnvironmentValidationError';
  }
}

function isNodeEnvironment(value: unknown): value is NodeEnvironment {
  return value === 'development' || value === 'test' || value === 'production';
}

export function validateEnvironment(input: Readonly<Record<string, unknown>>): Environment {
  const invalid: EnvironmentKey[] = [];
  const nodeEnvironment = input.NODE_ENV;
  const host = input.HOST === undefined ? '127.0.0.1' : input.HOST;
  const rawPort = input.PORT === undefined ? '3001' : input.PORT;
  const rawDocsEnabled = input.DOCS_ENABLED === undefined ? 'false' : input.DOCS_ENABLED;
  const databaseUrl = input.DATABASE_URL;

  if (!isNodeEnvironment(nodeEnvironment)) invalid.push('NODE_ENV');
  if (
    typeof host !== 'string' ||
    !((isIP(host) === 4 && host.startsWith('127.')) || host === '::1')
  ) {
    invalid.push('HOST');
  }
  const port = typeof rawPort === 'string' && /^\d+$/.test(rawPort) ? Number(rawPort) : NaN;
  if (!Number.isInteger(port) || port < 1 || port > 65535) invalid.push('PORT');
  if (
    (rawDocsEnabled !== 'true' && rawDocsEnabled !== 'false') ||
    (rawDocsEnabled === 'true' && nodeEnvironment !== 'development')
  ) {
    invalid.push('DOCS_ENABLED');
  }
  try {
    parseDatabaseTarget(databaseUrl);
  } catch {
    invalid.push('DATABASE_URL');
  }

  if (
    invalid.length > 0 ||
    !isNodeEnvironment(nodeEnvironment) ||
    typeof host !== 'string' ||
    typeof databaseUrl !== 'string'
  ) {
    throw new EnvironmentValidationError(invalid);
  }

  return {
    NODE_ENV: nodeEnvironment,
    HOST: host,
    PORT: port,
    DOCS_ENABLED: rawDocsEnabled === 'true',
    DATABASE_URL: databaseUrl,
  };
}

import { isIP } from 'node:net';

export interface DatabaseTarget {
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly password: string;
  readonly database: string;
}

export class DatabaseTargetError extends Error {
  constructor() {
    super('Invalid local database target');
    this.name = 'DatabaseTargetError';
  }
}

export function parseDatabaseTarget(input: unknown): DatabaseTarget {
  if (typeof input !== 'string' || !/^postgres(?:ql)?:\/\/[^\s/?#]+\/[^\s/?#]+$/.test(input)) {
    throw new DatabaseTargetError();
  }

  try {
    const url = new URL(input);
    const host = url.hostname === '[::1]' ? '::1' : url.hostname;
    const port = /^\d+$/.test(url.port) ? Number(url.port) : NaN;
    const user = decodeURIComponent(url.username);
    const password = decodeURIComponent(url.password);
    const database = decodeURIComponent(url.pathname.slice(1));
    if (
      !((isIP(host) === 4 && host.startsWith('127.')) || host === '::1') ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535 ||
      !/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(user) ||
      !/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(database) ||
      password.length === 0 ||
      password.length > 1024 ||
      [...password].some(
        (character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127,
      ) ||
      url.search !== '' ||
      url.hash !== ''
    )
      throw new DatabaseTargetError();
    return Object.freeze({ host, port, user, password, database });
  } catch {
    throw new DatabaseTargetError();
  }
}

export function assertDisposableTarget(target: DatabaseTarget, input: NodeJS.ProcessEnv): void {
  const run = input.WORKDESK_TEST_RUN;
  if (
    input.WORKDESK_DISPOSABLE_TEST !== 'true' ||
    !run ||
    !/^[a-f0-9]{24}$/.test(run) ||
    target.host !== '127.0.0.1' ||
    target.user !== `wd_${run}` ||
    target.database !== `wd_${run}` ||
    !/^[a-f0-9]{64}$/.test(target.password) ||
    String(target.port) !== input.WORKDESK_TEST_PORT
  )
    throw new DatabaseTargetError();
}

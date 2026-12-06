import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import pg, { type PoolClient } from 'pg';
import type { DatabaseTarget } from './database-target.js';

export const DATABASE_TARGET = Symbol('DATABASE_TARGET');

export class DatabaseOperationError extends Error {
  constructor(readonly category: 'unavailable' | 'operation' | 'rollback' | 'shutdown') {
    super(`Database ${category} failed`);
    this.name = 'DatabaseOperationError';
  }
}

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  readonly pool: pg.Pool;
  private readonly checkedOut = new Set<PoolClient>();
  private closing = false;
  private shutdown: Promise<void> | undefined;

  constructor(@Inject(DATABASE_TARGET) target: DatabaseTarget) {
    this.pool = new pg.Pool({
      ...target,
      ssl: false,
      sslnegotiation: 'postgres',
      options: '-c client_min_messages=warning',
      application_name: 'workdesk-local',
      client_encoding: 'UTF8',
      max: 5,
      connectionTimeoutMillis: 2000,
      statement_timeout: 2000,
      query_timeout: 2000,
      idle_in_transaction_session_timeout: 2000,
      idleTimeoutMillis: 10000,
    });
    this.pool.on('acquire', (client) => this.checkedOut.add(client));
    this.pool.on('release', (_error, client) => this.checkedOut.delete(client));
    this.pool.on('remove', (client) => this.checkedOut.delete(client));
    this.pool.on('error', () => process.stderr.write('Database idle connection failed\n'));
  }

  private async acquire(): Promise<PoolClient> {
    if (this.closing) throw new DatabaseOperationError('unavailable');
    try {
      const client = await this.pool.connect();
      if (this.closing) {
        this.release(client, true);
        throw new DatabaseOperationError('unavailable');
      }
      return client;
    } catch {
      throw new DatabaseOperationError('unavailable');
    }
  }

  private release(client: PoolClient, destroy = false): void {
    if (this.checkedOut.has(client)) client.release(destroy);
  }

  async withClient<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.acquire();
    let failed = false;
    try {
      return await operation(client);
    } catch {
      failed = true;
      throw new DatabaseOperationError('operation');
    } finally {
      this.release(client, failed);
    }
  }

  async transaction<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.acquire();
    let destroy = false;
    try {
      await client.query('BEGIN');
      const result = await operation(client);
      await client.query('COMMIT');
      return result;
    } catch (error: unknown) {
      // A client-side timeout can leave protocol work pending; never reuse that connection.
      destroy = !(error instanceof pg.DatabaseError);
      try {
        await client.query('ROLLBACK');
      } catch {
        destroy = true;
        throw new DatabaseOperationError('rollback');
      }
      throw new DatabaseOperationError('operation');
    } finally {
      this.release(client, destroy);
    }
  }

  async ready(): Promise<boolean> {
    const deadline = performance.now() + 2800;
    let client: PoolClient | undefined;
    let healthy = false;
    let timer: NodeJS.Timeout | undefined;
    try {
      client = await this.acquire();
      const remaining = Math.floor(deadline - performance.now());
      if (remaining <= 0) return false;
      const result = await Promise.race([
        client.query<{ probe: number }>('SELECT 1::integer AS probe'),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new DatabaseOperationError('unavailable')), remaining);
        }),
      ]);
      healthy = result.rows[0]?.probe === 1 && performance.now() < deadline;
      return healthy;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
      if (client) this.release(client, !healthy);
    }
  }

  onApplicationShutdown(): Promise<void> {
    this.shutdown ??= this.drain();
    return this.shutdown;
  }

  private async drain(): Promise<void> {
    this.closing = true;
    const ending = this.pool.end();
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        ending,
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            for (const client of this.checkedOut) this.release(client, true);
            reject(new DatabaseOperationError('shutdown'));
          }, 3000);
        }),
      ]);
    } catch {
      throw new DatabaseOperationError('shutdown');
    } finally {
      clearTimeout(timer);
    }
  }
}

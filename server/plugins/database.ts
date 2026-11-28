import type { FastifyInstance } from 'fastify';
import type { ServerEnv } from '../config/env.js';
import {
  createDatabaseClient,
  type DatabaseClient,
  type DatabaseHealthResult,
  type MasterAdminDb,
  type MasterAdminTransaction,
} from '../db/client.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — FASTIFY DATABASE PLUGIN (PHASE A1.2)
 *
 * Registers ONE controlled PostgreSQL/Drizzle lifecycle on the Fastify instance:
 * - Exposes a typed `app.db` decoration for route/service access.
 * - Closes the connection pool cleanly during Fastify `onClose` shutdown.
 * - Supports dependency injection of `databaseClient` for deterministic tests.
 * - Never creates a new pool per request or per health check.
 */

export interface FastifyDatabaseHandle {
  readonly isConfigured: boolean;
  readonly orm: MasterAdminDb | null;
  checkHealth(): Promise<DatabaseHealthResult>;
  withTransaction<T>(fn: (tx: MasterAdminTransaction) => Promise<T>): Promise<T>;
}

export interface DatabasePluginOptions {
  readonly env: ServerEnv;
  /** Optional injected client for deterministic unit/integration tests. */
  readonly databaseClient?: DatabaseClient | null;
}

declare module 'fastify' {
  interface FastifyInstance {
    readonly db: FastifyDatabaseHandle;
  }
}

async function databasePluginImpl(
  app: FastifyInstance,
  options: DatabasePluginOptions
): Promise<void> {
  const { env } = options;

  let client: DatabaseClient | null = null;

  if (options.databaseClient !== undefined) {
    client = options.databaseClient;
  } else if (env.DATABASE_URL) {
    client = createDatabaseClient(env, {
      onPoolError(safeErrorCode) {
        app.log.error(
          { event: 'db.pool.idle_client_error', errorCode: safeErrorCode },
          'PostgreSQL idle client error'
        );
      },
    });
  }

  const handle: FastifyDatabaseHandle = Object.freeze({
    isConfigured: client !== null,
    orm: client ? client.db : null,
    async checkHealth(): Promise<DatabaseHealthResult> {
      if (!client) {
        return {
          ok: false,
          latencyMs: 0,
          errorCode: 'DB_NOT_CONFIGURED',
        };
      }
      return client.checkHealth();
    },
    async withTransaction<T>(
      fn: (tx: MasterAdminTransaction) => Promise<T>
    ): Promise<T> {
      if (!client) {
        throw new Error('Database is not configured.');
      }
      return client.withTransaction(fn);
    },
  });

  app.decorate('db', handle);

  app.addHook('onClose', async () => {
    if (client) {
      app.log.info({ event: 'db.pool.closing' }, 'Closing PostgreSQL connection pool');
      await client.close();
      app.log.info({ event: 'db.pool.closed' }, 'PostgreSQL connection pool closed');
    }
  });
}

(databasePluginImpl as unknown as Record<symbol, boolean>)[
  Symbol.for('skip-override')
] = true;

export const databasePlugin = databasePluginImpl;

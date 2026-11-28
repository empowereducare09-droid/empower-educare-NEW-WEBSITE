import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import type { DatabaseSslMode, ServerEnv } from '../config/env.js';
import { schema, type MasterAdminSchema } from './schema/index.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — POSTGRESQL CONNECTION LAYER (PHASE A1.2)
 *
 * Provider-neutral `pg` Pool + Drizzle ORM client for `empower_master_admin`.
 *
 * GUARANTEES:
 * - Creates ONE controlled connection pool per backend process (never per request).
 * - Enforces explicit pool max, idle timeout, connection timeout, and statement timeout.
 * - Supports explicit TLS modes (`disable` local-only, `require`, `verify-full`).
 * - Never logs or exposes `DATABASE_URL`, credentials, hostnames, or raw SQL errors.
 * - Never performs automatic schema sync, reset, or destructive recovery on startup.
 */

export type MasterAdminDb = NodePgDatabase<MasterAdminSchema>;
export type MasterAdminTransaction = Parameters<
  Parameters<MasterAdminDb['transaction']>[0]
>[0];

export interface DatabaseHealthResult {
  readonly ok: boolean;
  readonly latencyMs: number;
  readonly errorCode?: string;
}

export interface DatabaseClient {
  readonly pool: Pool;
  readonly db: MasterAdminDb;
  checkHealth(): Promise<DatabaseHealthResult>;
  withTransaction<T>(fn: (tx: MasterAdminTransaction) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export function resolvePgSslConfig(
  sslMode: DatabaseSslMode
): PoolConfig['ssl'] {
  switch (sslMode) {
    case 'disable':
      return false;
    case 'require':
      // Encrypted TLS transport; suitable when a managed provider uses self-signed/intermediate CAs.
      return { rejectUnauthorized: false };
    case 'verify-full':
      // Strict TLS certificate and hostname verification (recommended for production).
      return { rejectUnauthorized: true };
  }
}

export function buildPoolConfig(env: ServerEnv): PoolConfig {
  if (!env.DATABASE_URL) {
    throw new Error('Cannot build PostgreSQL pool configuration: DATABASE_URL is not configured.');
  }

  return {
    connectionString: env.DATABASE_URL,
    ssl: resolvePgSslConfig(env.DATABASE_SSL_MODE),
    max: env.DATABASE_POOL_MAX,
    idleTimeoutMillis: env.DATABASE_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: env.DATABASE_CONNECTION_TIMEOUT_MS,
    statement_timeout: env.DATABASE_STATEMENT_TIMEOUT_MS,
    query_timeout: env.DATABASE_STATEMENT_TIMEOUT_MS,
    application_name: 'empower-educare-master-admin-api',
    allowExitOnIdle: false,
  };
}

function extractSafeErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(code)) {
      return code;
    }
  }
  return 'DB_UNAVAILABLE';
}

export interface CreateDatabaseClientOptions {
  readonly onPoolError?: (safeErrorCode: string) => void;
}

/**
 * Instantiates a single managed `pg` Pool + Drizzle ORM client bound to the
 * validated Master Admin environment configuration.
 */
export function createDatabaseClient(
  env: ServerEnv,
  options: CreateDatabaseClientOptions = {}
): DatabaseClient {
  const poolConfig = buildPoolConfig(env);
  const pool = new Pool(poolConfig);

  // Prevent unhandled EventEmitter errors on idle clients without leaking credentials.
  pool.on('error', (err) => {
    const safeCode = extractSafeErrorCode(err);
    options.onPoolError?.(safeCode);
  });

  const db = drizzle(pool, { schema });
  let isClosed = false;

  const checkHealth = async (): Promise<DatabaseHealthResult> => {
    const startedAt = Date.now();
    if (isClosed) {
      return {
        ok: false,
        latencyMs: 0,
        errorCode: 'POOL_CLOSED',
      };
    }

    try {
      // Parameterized constant liveness probe on the existing shared pool.
      await db.execute(sql`SELECT 1 AS ok`);
      return {
        ok: true,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        errorCode: extractSafeErrorCode(err),
      };
    }
  };

  const withTransaction: DatabaseClient['withTransaction'] = async (fn) => {
    if (isClosed) {
      throw new Error('Database pool is closed.');
    }
    return db.transaction(fn);
  };

  const close = async (): Promise<void> => {
    if (isClosed) {
      return;
    }
    isClosed = true;
    await pool.end();
  };

  return Object.freeze({
    pool,
    db,
    checkHealth,
    withTransaction,
    close,
  });
}

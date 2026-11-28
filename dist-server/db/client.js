import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { schema } from './schema/index.js';
export function resolvePgSslConfig(sslMode) {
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
export function buildPoolConfig(env) {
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
function extractSafeErrorCode(error) {
    if (typeof error === 'object' && error !== null && 'code' in error) {
        const code = error.code;
        if (typeof code === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(code)) {
            return code;
        }
    }
    return 'DB_UNAVAILABLE';
}
/**
 * Instantiates a single managed `pg` Pool + Drizzle ORM client bound to the
 * validated Master Admin environment configuration.
 */
export function createDatabaseClient(env, options = {}) {
    const poolConfig = buildPoolConfig(env);
    const pool = new Pool(poolConfig);
    // Prevent unhandled EventEmitter errors on idle clients without leaking credentials.
    pool.on('error', (err) => {
        const safeCode = extractSafeErrorCode(err);
        options.onPoolError?.(safeCode);
    });
    const db = drizzle(pool, { schema });
    let isClosed = false;
    const checkHealth = async () => {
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
            await db.execute(sql `SELECT 1 AS ok`);
            return {
                ok: true,
                latencyMs: Date.now() - startedAt,
            };
        }
        catch (err) {
            return {
                ok: false,
                latencyMs: Date.now() - startedAt,
                errorCode: extractSafeErrorCode(err),
            };
        }
    };
    const withTransaction = async (fn) => {
        if (isClosed) {
            throw new Error('Database pool is closed.');
        }
        return db.transaction(fn);
    };
    const close = async () => {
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
//# sourceMappingURL=client.js.map
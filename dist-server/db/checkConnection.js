import 'dotenv/config';
import process from 'node:process';
import { EnvValidationError, loadEnv } from '../config/env.js';
import { createDatabaseClient } from './client.js';
/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — EXPLICIT DB CONNECTIVITY CHECK (PHASE A1.2)
 *
 * Run explicitly via `npm run db:check`.
 * - Fails closed when DATABASE_URL is missing or invalid.
 * - Executes a read-only `SELECT 1` check on the configured Master Admin database.
 * - Never prints credentials, connection strings, or raw SQL errors.
 */
async function runCheck() {
    let env;
    try {
        env = loadEnv();
    }
    catch (error) {
        process.stderr.write(`${JSON.stringify({
            level: 'fatal',
            event: 'db.check.env_validation_failed',
            issues: error instanceof EnvValidationError ? error.issues : ['Invalid environment configuration'],
            timestamp: new Date().toISOString(),
        })}\n`);
        process.exit(1);
    }
    if (!env.DATABASE_URL) {
        process.stderr.write(`${JSON.stringify({
            level: 'fatal',
            event: 'db.check.missing_database_url',
            message: 'DATABASE_URL must be configured before running db:check.',
            timestamp: new Date().toISOString(),
        })}\n`);
        process.exit(1);
    }
    const client = createDatabaseClient(env);
    try {
        const result = await client.checkHealth();
        if (!result.ok) {
            process.stderr.write(`${JSON.stringify({
                level: 'error',
                event: 'db.check.failed',
                errorCode: result.errorCode ?? 'DB_UNAVAILABLE',
                latencyMs: result.latencyMs,
                timestamp: new Date().toISOString(),
            })}\n`);
            process.exitCode = 1;
            return;
        }
        process.stdout.write(`${JSON.stringify({
            level: 'info',
            event: 'db.check.ok',
            appEnv: env.APP_ENV,
            sslMode: env.DATABASE_SSL_MODE,
            latencyMs: result.latencyMs,
            timestamp: new Date().toISOString(),
        })}\n`);
    }
    finally {
        await client.close().catch(() => undefined);
    }
}
void runCheck();
//# sourceMappingURL=checkConnection.js.map
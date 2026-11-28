import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { EnvValidationError, loadEnv } from '../config/env.js';
import { createDatabaseClient } from './client.js';
/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — EXPLICIT DRIZZLE MIGRATION RUNNER (PHASE A1.2)
 *
 * Run explicitly via `npm run db:migrate`.
 *
 * SAFETY GUARANTEES:
 * - Never executed automatically at Fastify server startup.
 * - Fails closed when DATABASE_URL or TLS configuration is missing/invalid.
 * - Validates migration directory and `_journal.json` metadata before executing.
 * - Never drops, truncates, or resets existing database data.
 * - Never connects to EMPOWER EDU-OS (blocked by `env.ts` URL guard).
 * - Never prints credentials or connection strings.
 */
const MIGRATIONS_FOLDER = path.resolve(process.cwd(), 'server/db/migrations');
const JOURNAL_FILE = path.join(MIGRATIONS_FOLDER, 'meta', '_journal.json');
function validateMigrationsDirectory() {
    if (!fs.existsSync(MIGRATIONS_FOLDER)) {
        throw new Error('Migrations directory `server/db/migrations` does not exist. Generate authorized SQL migrations with `npm run db:generate` before running `npm run db:migrate`.');
    }
    if (!fs.existsSync(JOURNAL_FILE)) {
        throw new Error('Migration metadata `server/db/migrations/meta/_journal.json` is missing. Refusing to run unverified migrations.');
    }
    let parsed;
    try {
        parsed = JSON.parse(fs.readFileSync(JOURNAL_FILE, 'utf8'));
    }
    catch {
        throw new Error('Migration metadata `_journal.json` is invalid JSON.');
    }
    if (!Array.isArray(parsed.entries)) {
        throw new Error('Migration metadata `_journal.json` is missing a valid `entries` array.');
    }
    return {
        hasEntries: parsed.entries.length > 0,
        entryCount: parsed.entries.length,
    };
}
async function runMigrations() {
    let env;
    try {
        env = loadEnv();
    }
    catch (error) {
        process.stderr.write(`${JSON.stringify({
            level: 'fatal',
            event: 'db.migrate.env_validation_failed',
            issues: error instanceof EnvValidationError ? error.issues : ['Invalid environment configuration'],
            timestamp: new Date().toISOString(),
        })}\n`);
        process.exit(1);
    }
    if (!env.DATABASE_URL) {
        process.stderr.write(`${JSON.stringify({
            level: 'fatal',
            event: 'db.migrate.missing_database_url',
            message: 'DATABASE_URL must be configured before running db:migrate.',
            timestamp: new Date().toISOString(),
        })}\n`);
        process.exit(1);
    }
    let journalSummary;
    try {
        journalSummary = validateMigrationsDirectory();
    }
    catch (error) {
        process.stderr.write(`${JSON.stringify({
            level: 'error',
            event: 'db.migrate.metadata_invalid',
            message: error instanceof Error ? error.message : 'Invalid migration metadata.',
            timestamp: new Date().toISOString(),
        })}\n`);
        process.exit(1);
    }
    if (!journalSummary.hasEntries) {
        process.stdout.write(`${JSON.stringify({
            level: 'info',
            event: 'db.migrate.noop',
            message: 'No migration entries present in journal. No database changes applied.',
            timestamp: new Date().toISOString(),
        })}\n`);
        return;
    }
    const client = createDatabaseClient(env);
    try {
        const health = await client.checkHealth();
        if (!health.ok) {
            process.stderr.write(`${JSON.stringify({
                level: 'fatal',
                event: 'db.migrate.connection_failed',
                errorCode: health.errorCode ?? 'DB_UNAVAILABLE',
                timestamp: new Date().toISOString(),
            })}\n`);
            process.exitCode = 1;
            return;
        }
        await migrate(client.db, {
            migrationsFolder: MIGRATIONS_FOLDER,
        });
        process.stdout.write(`${JSON.stringify({
            level: 'info',
            event: 'db.migrate.completed',
            appEnv: env.APP_ENV,
            journalEntries: journalSummary.entryCount,
            timestamp: new Date().toISOString(),
        })}\n`);
    }
    catch (err) {
        process.stderr.write(`${JSON.stringify({
            level: 'fatal',
            event: 'db.migrate.failed',
            errorName: err instanceof Error ? err.name : 'UnknownError',
            timestamp: new Date().toISOString(),
        })}\n`);
        process.exitCode = 1;
    }
    finally {
        await client.close().catch(() => undefined);
    }
}
void runMigrations();
//# sourceMappingURL=migrate.js.map
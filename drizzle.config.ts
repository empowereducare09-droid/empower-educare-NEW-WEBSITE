import 'dotenv/config';
import process from 'node:process';
import { defineConfig } from 'drizzle-kit';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — DRIZZLE KIT CONFIGURATION (PHASE A1.2)
 *
 * Provider-neutral PostgreSQL migration configuration for `empower_master_admin`.
 * - Schema path: `server/db/schema/index.ts` (zero business/auth tables in A1.2).
 * - Output migrations folder: `server/db/migrations`.
 * - Never hardcodes credentials, hostnames, or cloud-provider assumptions.
 * - Migration execution is strictly explicit via `npm run db:migrate` (never on app boot).
 */

const databaseUrl = process.env.DATABASE_URL?.trim();

if (!databaseUrl) {
  throw new Error(
    'DATABASE_URL environment variable is required to run Drizzle Kit commands.'
  );
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './server/db/schema/index.ts',
  out: './server/db/migrations',
  dbCredentials: {
    url: databaseUrl,
  },
  strict: true,
  verbose: false,
});

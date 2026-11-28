import 'dotenv/config';
import process from 'node:process';
import { createAuditService, createDrizzleAuditRepository, } from '../audit/auditService.js';
import { bootstrapInitialOwner, OwnerBootstrapError, REQUIRED_BOOTSTRAP_CONFIRMATION, } from '../auth/bootstrap.js';
import { createFirebaseIdentityVerifier } from '../auth/firebase.js';
import { EnvValidationError, loadEnv } from '../config/env.js';
import { createDatabaseClient } from './client.js';
/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — EXPLICIT OWNER BOOTSTRAP CLI (PHASE A1.3 / A1.4)
 *
 * Run explicitly by an authorized operator:
 *   npm run auth:bootstrap-owner -- \
 *     --firebase-uid "<EXISTING_VERIFIED_FIREBASE_UID>" \
 *     --email "<VERIFIED_OWNER_EMAIL>" \
 *     --confirm="BOOTSTRAP_INITIAL_OWNER"
 *
 * SAFETY GUARANTEES:
 * - Never executes automatically at server startup.
 * - Never creates a default Owner account or invents credentials.
 * - Verifies the pre-existing Firebase identity via Firebase Admin SDK.
 * - Records transactional `admin.account_created` and `rbac.role_assigned` audit entries.
 * - Fails closed if DATABASE_URL, FIREBASE_PROJECT_ID, or confirmation is missing.
 * - Never prints database credentials or private keys.
 */
function parseCliFlag(args, flagName) {
    const prefix = `--${flagName}=`;
    for (let i = 0; i < args.length; i += 1) {
        const token = args[i];
        if (!token)
            continue;
        if (token.startsWith(prefix)) {
            return token.slice(prefix.length).trim();
        }
        if (token === `--${flagName}`) {
            const next = args[i + 1];
            return typeof next === 'string' && !next.startsWith('--') ? next.trim() : '';
        }
    }
    return '';
}
async function runOwnerBootstrapCli() {
    const args = process.argv.slice(2);
    const firebaseUid = parseCliFlag(args, 'firebase-uid');
    const email = parseCliFlag(args, 'email');
    const displayName = parseCliFlag(args, 'display-name') || null;
    const confirmation = parseCliFlag(args, 'confirm');
    if (!firebaseUid || !email || confirmation !== REQUIRED_BOOTSTRAP_CONFIRMATION) {
        process.stderr.write(`${JSON.stringify({
            level: 'fatal',
            event: 'auth.bootstrap_owner.invalid_arguments',
            message: 'Required flags: --firebase-uid <UID> --email <VERIFIED_EMAIL> --confirm BOOTSTRAP_INITIAL_OWNER',
            timestamp: new Date().toISOString(),
        })}\n`);
        process.exit(1);
    }
    let env;
    try {
        env = loadEnv();
    }
    catch (error) {
        process.stderr.write(`${JSON.stringify({
            level: 'fatal',
            event: 'auth.bootstrap_owner.env_validation_failed',
            issues: error instanceof EnvValidationError
                ? error.issues
                : ['Invalid environment configuration'],
            timestamp: new Date().toISOString(),
        })}\n`);
        process.exit(1);
    }
    if (!env.DATABASE_URL) {
        process.stderr.write(`${JSON.stringify({
            level: 'fatal',
            event: 'auth.bootstrap_owner.missing_database_url',
            message: 'DATABASE_URL must be configured before running Owner bootstrap.',
            timestamp: new Date().toISOString(),
        })}\n`);
        process.exit(1);
    }
    if (!env.FIREBASE_PROJECT_ID) {
        process.stderr.write(`${JSON.stringify({
            level: 'fatal',
            event: 'auth.bootstrap_owner.missing_firebase_project',
            message: 'FIREBASE_PROJECT_ID and Firebase Admin credentials must be configured before running Owner bootstrap.',
            timestamp: new Date().toISOString(),
        })}\n`);
        process.exit(1);
    }
    const dbClient = createDatabaseClient(env);
    const firebaseVerifier = createFirebaseIdentityVerifier(env);
    const auditService = createAuditService({
        repo: createDrizzleAuditRepository(dbClient.db),
        captureIpAddress: false,
    });
    try {
        const health = await dbClient.checkHealth();
        if (!health.ok) {
            process.stderr.write(`${JSON.stringify({
                level: 'fatal',
                event: 'auth.bootstrap_owner.db_unavailable',
                errorCode: health.errorCode ?? 'DB_UNAVAILABLE',
                timestamp: new Date().toISOString(),
            })}\n`);
            process.exitCode = 1;
            return;
        }
        const result = await bootstrapInitialOwner({
            db: dbClient.db,
            firebaseVerifier,
            auditService,
            input: {
                firebaseUid,
                email,
                displayName,
                confirmation,
            },
        });
        process.stdout.write(`${JSON.stringify({
            level: 'info',
            event: 'auth.bootstrap_owner.completed',
            adminUserId: result.adminUserId,
            roleKey: result.roleKey,
            mfaEnrolled: result.mfaEnrolled,
            seededRoles: result.seededRoles,
            seededPermissions: result.seededPermissions,
            timestamp: new Date().toISOString(),
        })}\n`);
    }
    catch (err) {
        const code = err instanceof OwnerBootstrapError ? err.code : 'BOOTSTRAP_FAILED';
        const message = err instanceof OwnerBootstrapError
            ? err.message
            : 'Owner bootstrap failed unexpectedly.';
        process.stderr.write(`${JSON.stringify({
            level: 'fatal',
            event: 'auth.bootstrap_owner.failed',
            errorCode: code,
            message,
            timestamp: new Date().toISOString(),
        })}\n`);
        process.exitCode = 1;
    }
    finally {
        await Promise.allSettled([dbClient.close(), firebaseVerifier.close()]);
    }
}
void runOwnerBootstrapCli();
//# sourceMappingURL=bootstrapOwner.js.map
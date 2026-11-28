import 'dotenv/config';
import process from 'node:process';
import { buildApp } from './app.js';
import { EnvValidationError, loadEnv } from './config/env.js';
/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — A1.1 BACKEND ENTRYPOINT
 *
 * Validates environment configuration, boots the Fastify server on the
 * configured host/port, and handles SIGTERM/SIGINT cleanly without duplicate
 * shutdown execution.
 */
async function startServer() {
    let env;
    try {
        env = loadEnv();
    }
    catch (error) {
        if (error instanceof EnvValidationError) {
            // Safe structured startup failure without echoing raw env values or secrets.
            process.stderr.write(`${JSON.stringify({
                level: 'fatal',
                event: 'startup.env_validation_failed',
                issues: error.issues,
                timestamp: new Date().toISOString(),
            })}\n`);
        }
        else {
            process.stderr.write(`${JSON.stringify({
                level: 'fatal',
                event: 'startup.unexpected_env_error',
                timestamp: new Date().toISOString(),
            })}\n`);
        }
        process.exit(1);
    }
    const app = await buildApp({ env });
    // Validate PostgreSQL connectivity once at startup when database configuration is enabled.
    // Never performs automatic migrations, schema synchronization, or destructive recovery.
    if (app.db.isConfigured) {
        const startupDbHealth = await app.db.checkHealth();
        if (!startupDbHealth.ok) {
            app.log.fatal({
                event: 'server.startup.db_unavailable',
                errorCode: startupDbHealth.errorCode ?? 'DB_UNAVAILABLE',
            }, 'PostgreSQL connectivity check failed during startup');
            await app.close().catch(() => undefined);
            process.exit(1);
        }
        app.log.info({
            event: 'server.startup.db_connected',
            sslMode: env.DATABASE_SSL_MODE,
            latencyMs: startupDbHealth.latencyMs,
        }, 'PostgreSQL connectivity verified');
    }
    else {
        app.log.warn({ event: 'server.startup.db_not_configured', appEnv: env.APP_ENV }, 'Starting local server without DATABASE_URL; /health/ready will report database not_configured');
    }
    if (!app.auth.firebaseVerifier.isConfigured || !app.auth.mfaEncryptionKey) {
        app.log.warn({
            event: 'server.startup.auth_fail_closed',
            appEnv: env.APP_ENV,
            firebaseConfigured: app.auth.firebaseVerifier.isConfigured,
            mfaKeyConfigured: Boolean(app.auth.mfaEncryptionKey),
        }, 'Authentication/MFA configuration incomplete in local mode; auth endpoints will fail closed while health liveness remains active');
    }
    let isShuttingDown = false;
    const shutdown = async (signal) => {
        if (isShuttingDown) {
            return;
        }
        isShuttingDown = true;
        app.log.info({ event: 'server.shutdown.start', signal }, 'Graceful shutdown initiated');
        try {
            await app.close();
            app.log.info({ event: 'server.shutdown.complete', signal }, 'Server closed cleanly');
            process.exit(0);
        }
        catch (closeErr) {
            app.log.error({
                event: 'server.shutdown.error',
                signal,
                errorName: closeErr instanceof Error ? closeErr.name : 'UnknownError',
            }, 'Error during graceful server shutdown');
            process.exit(1);
        }
    };
    process.once('SIGTERM', () => {
        void shutdown('SIGTERM');
    });
    process.once('SIGINT', () => {
        void shutdown('SIGINT');
    });
    try {
        await app.listen({
            host: env.API_HOST,
            port: env.API_PORT,
        });
        app.log.info({
            event: 'server.startup.ready',
            appEnv: env.APP_ENV,
            host: env.API_HOST,
            port: env.API_PORT,
        }, 'Master Admin API listening');
    }
    catch (listenErr) {
        app.log.fatal({
            event: 'server.startup.failed',
            errorName: listenErr instanceof Error ? listenErr.name : 'UnknownError',
        }, 'Failed to start Master Admin API');
        await app.close().catch(() => undefined);
        process.exit(1);
    }
}
void startServer();
//# sourceMappingURL=index.js.map
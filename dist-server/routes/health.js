/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — A1.1 / A1.2 HEALTH ROUTES
 *
 * - GET /health/live: Process liveness probe (zero database dependency — always
 *   reports whether the Node.js process is alive).
 * - GET /health/ready: Readiness probe verifying application initialization AND
 *   PostgreSQL connectivity via the shared `app.db` pool (never creates a new
 *   pool per health check).
 *
 * SECURITY RULE:
 * Never return environment variables, database credentials, hostnames, SQL
 * error messages, internal file paths, or infrastructure configuration.
 */
const SERVICE_NAME = 'empower-educare-master-admin-api';
export async function healthRoutes(app) {
    app.get('/health/live', async (_request, reply) => {
        return reply.code(200).send({
            status: 'ok',
            check: 'live',
            service: SERVICE_NAME,
            timestamp: new Date().toISOString(),
        });
    });
    app.get('/health/ready', async (_request, reply) => {
        if (!app.db.isConfigured) {
            return reply.code(503).send({
                status: 'not_ready',
                check: 'ready',
                service: SERVICE_NAME,
                checks: {
                    application: 'ok',
                    database: 'not_configured',
                },
                timestamp: new Date().toISOString(),
            });
        }
        const dbHealth = await app.db.checkHealth();
        if (!dbHealth.ok) {
            return reply.code(503).send({
                status: 'not_ready',
                check: 'ready',
                service: SERVICE_NAME,
                checks: {
                    application: 'ok',
                    database: 'unavailable',
                },
                timestamp: new Date().toISOString(),
            });
        }
        return reply.code(200).send({
            status: 'ready',
            check: 'ready',
            service: SERVICE_NAME,
            checks: {
                application: 'ok',
                database: 'ok',
            },
            timestamp: new Date().toISOString(),
        });
    });
}
//# sourceMappingURL=health.js.map
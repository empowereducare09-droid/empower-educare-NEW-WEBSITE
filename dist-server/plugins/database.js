import { createDatabaseClient, } from '../db/client.js';
async function databasePluginImpl(app, options) {
    const { env } = options;
    let client = null;
    if (options.databaseClient !== undefined) {
        client = options.databaseClient;
    }
    else if (env.DATABASE_URL) {
        client = createDatabaseClient(env, {
            onPoolError(safeErrorCode) {
                app.log.error({ event: 'db.pool.idle_client_error', errorCode: safeErrorCode }, 'PostgreSQL idle client error');
            },
        });
    }
    const handle = Object.freeze({
        isConfigured: client !== null,
        orm: client ? client.db : null,
        async checkHealth() {
            if (!client) {
                return {
                    ok: false,
                    latencyMs: 0,
                    errorCode: 'DB_NOT_CONFIGURED',
                };
            }
            return client.checkHealth();
        },
        async withTransaction(fn) {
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
databasePluginImpl[Symbol.for('skip-override')] = true;
export const databasePlugin = databasePluginImpl;
//# sourceMappingURL=database.js.map
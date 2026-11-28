import { createAuditService, createDrizzleAuditRepository, } from '../audit/auditService.js';
function hasDrizzleInsert(orm) {
    return (typeof orm === 'object' &&
        orm !== null &&
        'insert' in orm &&
        typeof orm.insert === 'function');
}
async function auditPluginImpl(app, options) {
    const { env } = options;
    let repo = null;
    if (options.auditRepository !== undefined) {
        repo = options.auditRepository;
    }
    else if (app.db.orm && hasDrizzleInsert(app.db.orm)) {
        repo = createDrizzleAuditRepository(app.db.orm);
    }
    const service = createAuditService({
        repo,
        captureIpAddress: env.AUDIT_LOG_CAPTURE_IP,
        logger: {
            warn(obj, msg) {
                app.log.warn(obj, msg);
            },
            error(obj, msg) {
                app.log.error(obj, msg);
            },
        },
    });
    app.decorate('audit', service);
}
auditPluginImpl[Symbol.for('skip-override')] = true;
export const auditPlugin = auditPluginImpl;
//# sourceMappingURL=audit.js.map
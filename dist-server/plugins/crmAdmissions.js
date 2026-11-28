import { createDrizzleCrmRepository, } from '../crm/crmRepository.js';
async function crmAdmissionsPluginImpl(app, options) {
    const repo = options.crmRepository !== undefined
        ? options.crmRepository
        : app.db.orm
            ? createDrizzleCrmRepository(app.db.orm)
            : null;
    app.decorate('crm', Object.freeze({ repo }));
}
crmAdmissionsPluginImpl[Symbol.for('skip-override')] =
    true;
export const crmAdmissionsPlugin = crmAdmissionsPluginImpl;
//# sourceMappingURL=crmAdmissions.js.map
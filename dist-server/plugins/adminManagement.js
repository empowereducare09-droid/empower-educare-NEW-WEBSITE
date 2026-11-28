import { createDrizzleAdminRepository, } from '../admin/adminRepository.js';
async function adminManagementPluginImpl(app, options) {
    const repo = options.adminRepository !== undefined
        ? options.adminRepository
        : app.db.orm
            ? createDrizzleAdminRepository(app.db.orm)
            : null;
    app.decorate('adminManagement', Object.freeze({ repo }));
}
adminManagementPluginImpl[Symbol.for('skip-override')] = true;
export const adminManagementPlugin = adminManagementPluginImpl;
//# sourceMappingURL=adminManagement.js.map
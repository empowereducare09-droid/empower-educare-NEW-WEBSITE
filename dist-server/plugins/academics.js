import { createDrizzleAcademicsRepository, } from '../academics/academicsRepository.js';
async function academicsPluginImpl(app, options) {
    const repo = options.academicsRepository !== undefined
        ? options.academicsRepository
        : app.db.orm
            ? createDrizzleAcademicsRepository(app.db.orm)
            : null;
    app.decorate('academics', Object.freeze({ repo }));
}
academicsPluginImpl[Symbol.for('skip-override')] = true;
export const academicsPlugin = academicsPluginImpl;
//# sourceMappingURL=academics.js.map
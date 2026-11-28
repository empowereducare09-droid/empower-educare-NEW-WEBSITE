import { createDrizzleCourseRepository, } from '../courses/courseRepository.js';
import { createMediaStorageProvider, } from '../courses/storageProvider.js';
async function courseManagementPluginImpl(app, options) {
    const repo = options.courseRepository !== undefined
        ? options.courseRepository
        : app.db.orm
            ? createDrizzleCourseRepository(app.db.orm)
            : null;
    const storage = options.mediaStorageProvider ?? createMediaStorageProvider();
    app.decorate('courseManagement', Object.freeze({ repo, storage }));
}
courseManagementPluginImpl[Symbol.for('skip-override')] = true;
export const courseManagementPlugin = courseManagementPluginImpl;
//# sourceMappingURL=courseManagement.js.map
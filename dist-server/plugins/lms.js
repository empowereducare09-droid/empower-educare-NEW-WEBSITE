import { createDrizzleLmsRepository, } from '../lms/lmsRepository.js';
function extractBearerToken(request) {
    const raw = request.headers.authorization;
    const header = Array.isArray(raw) ? raw[0] : raw;
    if (!header)
        return null;
    const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
    return match?.[1] ?? null;
}
async function lmsPluginImpl(app, options) {
    const { env } = options;
    const repo = options.lmsRepository !== undefined
        ? options.lmsRepository
        : app.db.orm
            ? createDrizzleLmsRepository(app.db.orm)
            : null;
    app.decorateRequest('studentAuth', null);
    const resolveStudentContext = async (request) => {
        if (options.studentContextResolver) {
            const injected = await options.studentContextResolver(request);
            if (injected)
                return injected;
        }
        if (!repo)
            return null;
        // 1. Primary path (all environments): Verified Firebase ID Token via Bearer header
        const bearerToken = extractBearerToken(request);
        if (bearerToken) {
            try {
                const verified = await app.auth.firebaseVerifier.verifyIdToken(bearerToken);
                if (!verified.email || !verified.emailVerified) {
                    return null;
                }
                const student = await repo.findStudentByEmail(verified.email);
                if (!student)
                    return null;
                return {
                    studentId: student.studentId,
                    studentCode: student.studentCode,
                    fullName: student.fullName,
                    email: student.email,
                    firebaseUid: verified.uid,
                    authMethod: 'firebase',
                };
            }
            catch {
                return null;
            }
        }
        // 2. Local development preview ONLY (explicitly disabled in production, staging, and test)
        if (env.APP_ENV === 'local' && env.NODE_ENV === 'development') {
            const devHeader = request.headers['x-dev-student-code'];
            const rawCode = Array.isArray(devHeader) ? devHeader[0] : devHeader;
            if (rawCode && /^[A-Z0-9-]{3,32}$/i.test(rawCode.trim())) {
                const student = await repo.findStudentByCode(rawCode.trim());
                if (student) {
                    return {
                        studentId: student.studentId,
                        studentCode: student.studentCode,
                        fullName: student.fullName,
                        email: student.email,
                        firebaseUid: null,
                        authMethod: 'local_dev_preview',
                    };
                }
            }
        }
        return null;
    };
    app.decorate('lms', Object.freeze({
        repo,
        resolveStudentContext,
    }));
}
lmsPluginImpl[Symbol.for('skip-override')] = true;
export const lmsPlugin = lmsPluginImpl;
//# sourceMappingURL=lms.js.map
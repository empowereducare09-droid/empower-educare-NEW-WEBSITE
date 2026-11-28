import { LmsRepositoryError } from '../lms/lmsRepository.js';
import { lmsAssignmentIdParamSchema, lmsCourseIdParamSchema, lmsLessonIdParamSchema, submitStudentAssignmentSchema, updateStudentLessonProgressSchema, } from '../lms/lmsValidation.js';
function setNoStore(reply) {
    reply.header('Cache-Control', 'no-store');
    reply.header('Pragma', 'no-cache');
}
function sendError(request, reply, statusCode, code, message) {
    return reply.code(statusCode).send({
        error: { code, message, requestId: request.id },
    });
}
/**
 * EMPOWER EDUCARE STUDENT PORTAL — PHASE 6.0 LMS ROUTES
 * Registered under `/api/v1/student`.
 *
 * Security & Access Guarantees:
 * - Every route requires a verified `studentAuth` resolved via `app.lms.resolveStudentContext`.
 * - Course player, study materials, lesson progress, and assignment submissions all enforce
 *   active course enrollment & `digital_access_status = 'ACTIVE'` server-side.
 * - No production auth bypasses exist; test harnesses inject a `studentContextResolver`.
 */
export async function studentPortalRoutes(app) {
    const requireAuthenticatedStudent = async (request, reply) => {
        const ctx = await app.lms.resolveStudentContext(request);
        if (!ctx) {
            await sendError(request, reply, 401, 'STUDENT_UNAUTHENTICATED', 'Valid student authentication is required to access the Empower Educare Student Portal.');
            return;
        }
        request.studentAuth = ctx;
    };
    const studentMutationRateLimit = {
        max: 120,
        timeWindow: 60_000,
        keyGenerator(request) {
            const sid = request.studentAuth?.studentId ?? 'anon';
            return `student-mutation:${request.ip}:${sid}`;
        },
    };
    // GET /api/v1/student/dashboard
    app.get('/api/v1/student/dashboard', { preHandler: [requireAuthenticatedStudent] }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.lms.repo;
        const studentAuth = request.studentAuth;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Student LMS service is unavailable.');
        }
        try {
            const dashboard = await repo.getStudentDashboard({
                studentId: studentAuth.studentId,
                now: app.auth.now(),
            });
            return reply.code(200).send({ dashboard });
        }
        catch (err) {
            if (err instanceof LmsRepositoryError) {
                return sendError(request, reply, err.statusCode, err.code, err.message);
            }
            throw err;
        }
    });
    // GET /api/v1/student/courses/:courseId/player
    app.get('/api/v1/student/courses/:courseId/player', { preHandler: [requireAuthenticatedStudent] }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.lms.repo;
        const studentAuth = request.studentAuth;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Student LMS service is unavailable.');
        }
        const parsedParams = lmsCourseIdParamSchema.safeParse(request.params);
        if (!parsedParams.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
        }
        try {
            const player = await repo.getStudentCoursePlayer({
                studentId: studentAuth.studentId,
                courseId: parsedParams.data.courseId,
                now: app.auth.now(),
            });
            return reply.code(200).send({ player });
        }
        catch (err) {
            if (err instanceof LmsRepositoryError) {
                return sendError(request, reply, err.statusCode, err.code, err.message);
            }
            throw err;
        }
    });
    // GET /api/v1/student/courses/:courseId/materials
    app.get('/api/v1/student/courses/:courseId/materials', { preHandler: [requireAuthenticatedStudent] }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.lms.repo;
        const studentAuth = request.studentAuth;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Student LMS service is unavailable.');
        }
        const parsedParams = lmsCourseIdParamSchema.safeParse(request.params);
        if (!parsedParams.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
        }
        try {
            const materials = await repo.listStudentCourseMaterials({
                studentId: studentAuth.studentId,
                courseId: parsedParams.data.courseId,
                now: app.auth.now(),
            });
            return reply.code(200).send({ materials });
        }
        catch (err) {
            if (err instanceof LmsRepositoryError) {
                return sendError(request, reply, err.statusCode, err.code, err.message);
            }
            throw err;
        }
    });
    // PUT /api/v1/student/lessons/:lessonId/progress
    app.put('/api/v1/student/lessons/:lessonId/progress', {
        config: { rateLimit: studentMutationRateLimit },
        preHandler: [requireAuthenticatedStudent],
    }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.lms.repo;
        const studentAuth = request.studentAuth;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Student LMS service is unavailable.');
        }
        const parsedParams = lmsLessonIdParamSchema.safeParse(request.params);
        if (!parsedParams.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid lesson ID.');
        }
        const parsedBody = updateStudentLessonProgressSchema.safeParse(request.body);
        if (!parsedBody.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', parsedBody.error.issues[0]?.message ??
                'Invalid lesson progress payload.');
        }
        try {
            const progress = await repo.upsertStudentLessonProgress({
                studentId: studentAuth.studentId,
                lessonId: parsedParams.data.lessonId,
                status: parsedBody.data.status,
                watchSeconds: parsedBody.data.watchSeconds,
                now: app.auth.now(),
                onAudit: async (completed, tx) => {
                    if (!app.audit)
                        return;
                    await app.audit.record({
                        action: 'student.lesson_completed',
                        actor: {
                            userId: null,
                            firebaseUid: studentAuth.firebaseUid,
                            roles: ['STUDENT'],
                        },
                        resourceType: 'lms_lesson_progress',
                        resourceId: completed.id,
                        outcome: 'success',
                        requestId: request.id,
                        ipAddress: request.ip,
                        userAgent: request.headers['user-agent'],
                        metadata: {
                            studentCode: completed.studentCode,
                            enrollmentCode: completed.enrollmentCode,
                            courseId: completed.courseId,
                            lessonId: completed.lessonId,
                            watchSeconds: completed.watchSeconds,
                            courseProgressPercent: completed.courseCompletionPercent,
                        },
                    }, { critical: false, tx });
                },
            });
            return reply.code(200).send({ progress });
        }
        catch (err) {
            if (err instanceof LmsRepositoryError) {
                return sendError(request, reply, err.statusCode, err.code, err.message);
            }
            throw err;
        }
    });
    // POST /api/v1/student/assignments/:assignmentId/submit
    app.post('/api/v1/student/assignments/:assignmentId/submit', {
        config: { rateLimit: studentMutationRateLimit },
        preHandler: [requireAuthenticatedStudent],
    }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.lms.repo;
        const studentAuth = request.studentAuth;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Student LMS service is unavailable.');
        }
        const parsedParams = lmsAssignmentIdParamSchema.safeParse(request.params);
        if (!parsedParams.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid assignment ID.');
        }
        const parsedBody = submitStudentAssignmentSchema.safeParse(request.body);
        if (!parsedBody.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', parsedBody.error.issues[0]?.message ??
                'Invalid assignment submission payload.');
        }
        try {
            const submission = await repo.submitStudentAssignment({
                studentId: studentAuth.studentId,
                assignmentId: parsedParams.data.assignmentId,
                submissionText: parsedBody.data.submissionText,
                attachmentRef: parsedBody.data.attachmentRef ?? null,
                now: app.auth.now(),
            });
            return reply.code(201).send({ submission });
        }
        catch (err) {
            if (err instanceof LmsRepositoryError) {
                return sendError(request, reply, err.statusCode, err.code, err.message);
            }
            throw err;
        }
    });
}
//# sourceMappingURL=studentPortal.js.map
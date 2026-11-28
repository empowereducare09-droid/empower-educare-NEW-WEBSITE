import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { requirePermission } from '../auth/rbac.js';
import { LmsRepositoryError } from '../lms/lmsRepository.js';
import {
  adminResetDrmDevicesSchema,
  createLmsAssignmentSchema,
  createLmsLessonSchema,
  createLmsModuleSchema,
  createLmsStudyMaterialSchema,
  gradeLmsSubmissionSchema,
  listAdminLmsCoursesQuerySchema,
  listAdminSubmissionsQuerySchema,
  lmsCourseIdParamSchema,
  lmsStudentIdParamSchema,
  lmsUuidParamSchema,
  updateLmsAssignmentSchema,
  updateLmsLessonSchema,
  updateLmsModuleSchema,
  updateLmsStudyMaterialSchema,
} from '../lms/lmsValidation.js';

function setNoStore(reply: FastifyReply): void {
  reply.header('Cache-Control', 'no-store');
  reply.header('Pragma', 'no-cache');
}

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: 400 | 401 | 403 | 404 | 409 | 503,
  code: string,
  message: string
) {
  return reply.code(statusCode).send({
    error: { code, message, requestId: request.id },
  });
}

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 6.0 ADMIN LMS ROUTES
 * Registered under `/api/v1/admin/lms`.
 */
export async function adminLmsRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/v1/admin/lms/courses
  app.get(
    '/api/v1/admin/lms/courses',
    { preHandler: [requirePermission('lms.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsed = listAdminLmsCoursesQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ??
            'Invalid LMS course query parameters.'
        );
      }

      const result = await repo.listAdminLmsCourses(parsed.data);
      return reply.code(200).send(result);
    }
  );

  // GET /api/v1/admin/lms/courses/:courseId/curriculum
  app.get(
    '/api/v1/admin/lms/courses/:courseId/curriculum',
    { preHandler: [requirePermission('lms.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsedParams = lmsCourseIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid course ID.'
        );
      }

      const curriculum = await repo.getAdminCourseCurriculum(
        parsedParams.data.courseId
      );
      if (!curriculum) {
        return sendError(
          request,
          reply,
          404,
          'COURSE_NOT_FOUND',
          'Course not found.'
        );
      }

      return reply.code(200).send({ curriculum });
    }
  );

  // POST /api/v1/admin/lms/courses/:courseId/modules
  app.post(
    '/api/v1/admin/lms/courses/:courseId/modules',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('lms.content.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsedParams = lmsCourseIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid course ID.'
        );
      }

      const parsedBody = createLmsModuleSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid LMS module payload.'
        );
      }

      try {
        const module = await repo.createModule({
          courseId: parsedParams.data.courseId,
          ...parsedBody.data,
          now: app.auth.now(),
          onAudit: async ({ module: created, courseCode }, tx) => {
            await app.audit.record(
              {
                action: 'lms.module_created',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'lms_module',
                resourceId: created.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  courseId: created.courseId,
                  courseCode,
                  moduleNumber: created.moduleNumber,
                  isPublished: created.isPublished,
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(201).send({ module });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PATCH /api/v1/admin/lms/modules/:id
  app.patch(
    '/api/v1/admin/lms/modules/:id',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('lms.content.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsedParams = lmsUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid LMS module ID.'
        );
      }

      const parsedBody = updateLmsModuleSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid LMS module update payload.'
        );
      }

      try {
        const updatedFields = Object.keys(parsedBody.data).join(',');
        const module = await repo.updateModule({
          moduleId: parsedParams.data.id,
          ...parsedBody.data,
          now: app.auth.now(),
          onAudit: async (updated, tx) => {
            await app.audit.record(
              {
                action: 'lms.module_updated',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'lms_module',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  courseId: updated.courseId,
                  moduleNumber: updated.moduleNumber,
                  isPublished: updated.isPublished,
                  updatedFields,
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(200).send({ module });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/lms/modules/:id/lessons
  app.post(
    '/api/v1/admin/lms/modules/:id/lessons',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('lms.content.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsedParams = lmsUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid LMS module ID.'
        );
      }

      const parsedBody = createLmsLessonSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid LMS lesson payload.'
        );
      }

      try {
        const lesson = await repo.createLesson({
          moduleId: parsedParams.data.id,
          ...parsedBody.data,
          now: app.auth.now(),
          onAudit: async (created, tx) => {
            await app.audit.record(
              {
                action: 'lms.lesson_published',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'lms_lesson',
                resourceId: created.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  courseId: created.courseId,
                  moduleId: created.moduleId,
                  lessonNumber: created.lessonNumber,
                  contentType: created.contentType,
                  isPreview: created.isPreview,
                  isPublished: created.isPublished,
                  durationMinutes: created.durationMinutes,
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(201).send({ lesson });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PATCH /api/v1/admin/lms/lessons/:id
  app.patch(
    '/api/v1/admin/lms/lessons/:id',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('lms.content.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsedParams = lmsUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid LMS lesson ID.'
        );
      }

      const parsedBody = updateLmsLessonSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid LMS lesson update payload.'
        );
      }

      try {
        const updatedFields = Object.keys(parsedBody.data).join(',');
        const lesson = await repo.updateLesson({
          lessonId: parsedParams.data.id,
          ...parsedBody.data,
          now: app.auth.now(),
          onAudit: async (updated, tx) => {
            await app.audit.record(
              {
                action: 'lms.lesson_updated',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'lms_lesson',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  courseId: updated.courseId,
                  moduleId: updated.moduleId,
                  lessonNumber: updated.lessonNumber,
                  contentType: updated.contentType,
                  isPreview: updated.isPreview,
                  isPublished: updated.isPublished,
                  updatedFields,
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(200).send({ lesson });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/lms/courses/:courseId/materials
  app.post(
    '/api/v1/admin/lms/courses/:courseId/materials',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('materials.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsedParams = lmsCourseIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid course ID.'
        );
      }

      const parsedBody = createLmsStudyMaterialSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid view-only study material payload.'
        );
      }

      try {
        const material = await repo.createStudyMaterial({
          courseId: parsedParams.data.courseId,
          ...parsedBody.data,
          now: app.auth.now(),
          onAudit: async (published, tx) => {
            await app.audit.record(
              {
                action: 'lms.material_published',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'lms_study_material',
                resourceId: published.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  materialCode: published.materialCode,
                  courseId: published.courseId,
                  moduleId: published.moduleId ?? 'course_wide',
                  resourceType: published.resourceType,
                  versionLabel: published.versionLabel,
                  licenseTier: published.licenseTier,
                  allowOfflineVault: published.allowOfflineVault,
                  allowAuthorizedPrint: published.allowAuthorizedPrint,
                  maxDevices: published.maxDevices,
                  isActive: published.isActive,
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(201).send({ material });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PATCH /api/v1/admin/lms/materials/:id
  app.patch(
    '/api/v1/admin/lms/materials/:id',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('materials.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsedParams = lmsUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid study material ID.'
        );
      }

      const parsedBody = updateLmsStudyMaterialSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid study material update payload.'
        );
      }

      try {
        const updatedFields = Object.keys(parsedBody.data).join(',');
        const material = await repo.updateStudyMaterial({
          materialId: parsedParams.data.id,
          ...parsedBody.data,
          now: app.auth.now(),
          onAudit: async (updated, tx) => {
            await app.audit.record(
              {
                action: 'lms.material_updated',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'lms_study_material',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  materialCode: updated.materialCode,
                  courseId: updated.courseId,
                  moduleId: updated.moduleId ?? 'course_wide',
                  resourceType: updated.resourceType,
                  versionLabel: updated.versionLabel,
                  licenseTier: updated.licenseTier,
                  allowOfflineVault: updated.allowOfflineVault,
                  allowAuthorizedPrint: updated.allowAuthorizedPrint,
                  maxDevices: updated.maxDevices,
                  isActive: updated.isActive,
                  updatedFields,
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(200).send({ material });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/lms/courses/:courseId/assignments
  app.post(
    '/api/v1/admin/lms/courses/:courseId/assignments',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('lms.content.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsedParams = lmsCourseIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid course ID.'
        );
      }

      const parsedBody = createLmsAssignmentSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid LMS assignment payload.'
        );
      }

      try {
        const assignment = await repo.createAssignment({
          courseId: parsedParams.data.courseId,
          ...parsedBody.data,
          now: app.auth.now(),
        });
        return reply.code(201).send({ assignment });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PATCH /api/v1/admin/lms/assignments/:id
  app.patch(
    '/api/v1/admin/lms/assignments/:id',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('lms.content.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsedParams = lmsUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid LMS assignment ID.'
        );
      }

      const parsedBody = updateLmsAssignmentSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid LMS assignment update payload.'
        );
      }

      try {
        const assignment = await repo.updateAssignment({
          assignmentId: parsedParams.data.id,
          ...parsedBody.data,
          now: app.auth.now(),
        });
        return reply.code(200).send({ assignment });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/lms/submissions
  app.get(
    '/api/v1/admin/lms/submissions',
    { preHandler: [requirePermission('lms.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsed = listAdminSubmissionsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ??
            'Invalid assignment submissions query parameters.'
        );
      }

      const result = await repo.listAssignmentSubmissions(parsed.data);
      return reply.code(200).send(result);
    }
  );

  // PATCH /api/v1/admin/lms/submissions/:id/grade
  app.patch(
    '/api/v1/admin/lms/submissions/:id/grade',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('lms.assignments.grade'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsedParams = lmsUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid submission ID.'
        );
      }

      const parsedBody = gradeLmsSubmissionSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid assignment grading payload.'
        );
      }

      try {
        const submission = await repo.gradeAssignmentSubmission({
          submissionId: parsedParams.data.id,
          status: parsedBody.data.status,
          marksAwarded: parsedBody.data.marksAwarded ?? null,
          facultyFeedback: parsedBody.data.facultyFeedback,
          gradedByUserId: auth.userId,
          now: app.auth.now(),
          onAudit: async (graded, tx) => {
            await app.audit.record(
              {
                action: 'lms.assignment_graded',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'lms_assignment_submission',
                resourceId: graded.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  assignmentCode: graded.assignmentCode,
                  courseId: graded.courseId,
                  studentCode: graded.studentCode,
                  status: graded.status,
                  marksAwarded: graded.marksAwarded ?? 0,
                  maxMarks: graded.maxMarks,
                  passed: graded.passed ?? false,
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(200).send({ submission });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // ===========================================================================
  // PHASE 8.0 — ADMIN DRM DEVICE INSPECTION & RESET CONTROLS
  // ===========================================================================

  // GET /api/v1/admin/lms/students/:studentId/drm-devices
  app.get(
    '/api/v1/admin/lms/students/:studentId/drm-devices',
    { preHandler: [requirePermission('students.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsedParams = lmsStudentIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid student ID.'
        );
      }

      try {
        const summary = await repo.listStudentDrmDevices(
          parsedParams.data.studentId
        );
        return reply.code(200).send(summary);
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/lms/students/:studentId/drm-devices/reset
  app.post(
    '/api/v1/admin/lms/students/:studentId/drm-devices/reset',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('students.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'LMS database is unavailable.'
        );
      }

      const parsedParams = lmsStudentIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid student ID.'
        );
      }

      const parsedBody = adminResetDrmDevicesSchema.safeParse(
        request.body ?? {}
      );
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid DRM device reset payload.'
        );
      }

      try {
        const result = await repo.resetStudentDrmDevices({
          studentId: parsedParams.data.studentId,
          reason: parsedBody.data.reason ?? null,
          now: app.auth.now(),
          onAudit: async (resetOutcome, tx) => {
            await app.audit.record(
              {
                action: 'lms.drm_devices_reset',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'lms_drm_device',
                resourceId: resetOutcome.studentId,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  studentCode: resetOutcome.studentCode,
                  revokedCount: resetOutcome.revokedCount,
                  reasonProvided: Boolean(parsedBody.data.reason),
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(200).send(result);
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );
}

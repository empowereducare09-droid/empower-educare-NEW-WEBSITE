import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  buildDrmContentTokenResponse,
  deriveVaultWrappingMetadata,
  OFFLINE_VAULT_DEFAULT_TTL_DAYS,
} from '../lms/lmsDrmService.js';
import { LmsRepositoryError } from '../lms/lmsRepository.js';
import {
  drmContentTokenQuerySchema,
  drmMaterialIdParamSchema,
  drmOfflineVaultSyncSchema,
  lmsAssignmentIdParamSchema,
  lmsCourseIdParamSchema,
  lmsLessonIdParamSchema,
  registerDrmDeviceSchema,
  submitStudentAssignmentSchema,
  updateStudentLessonProgressSchema,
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
 * EMPOWER EDUCARE STUDENT PORTAL — PHASE 6.0 LMS ROUTES
 * Registered under `/api/v1/student`.
 *
 * Security & Access Guarantees:
 * - Every route requires a verified `studentAuth` resolved via `app.lms.resolveStudentContext`.
 * - Course player, study materials, lesson progress, and assignment submissions all enforce
 *   active course enrollment & `digital_access_status = 'ACTIVE'` server-side.
 * - No production auth bypasses exist; test harnesses inject a `studentContextResolver`.
 */
export async function studentPortalRoutes(app: FastifyInstance): Promise<void> {
  const requireAuthenticatedStudent = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> => {
    const ctx = await app.lms.resolveStudentContext(request);
    if (!ctx) {
      await sendError(
        request,
        reply,
        401,
        'STUDENT_UNAUTHENTICATED',
        'Valid student authentication is required to access the Empower Educare Student Portal.'
      );
      return;
    }
    request.studentAuth = ctx;
  };

  const studentMutationRateLimit = {
    max: 120,
    timeWindow: 60_000,
    keyGenerator(request: FastifyRequest): string {
      const sid = request.studentAuth?.studentId ?? 'anon';
      return `student-mutation:${request.ip}:${sid}`;
    },
  };

  const studentReadRateLimit = {
    max: 180,
    timeWindow: 60_000,
    keyGenerator(request: FastifyRequest): string {
      const sid = request.studentAuth?.studentId ?? 'anon';
      return `student-read:${request.ip}:${sid}`;
    },
  };

  // GET /api/v1/student/dashboard
  app.get(
    '/api/v1/student/dashboard',
    { preHandler: [requireAuthenticatedStudent] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student LMS service is unavailable.'
        );
      }

      try {
        const dashboard = await repo.getStudentDashboard({
          studentId: studentAuth.studentId,
          now: app.auth.now(),
        });
        return reply.code(200).send({ dashboard });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/student/courses/:courseId/player
  app.get(
    '/api/v1/student/courses/:courseId/player',
    { preHandler: [requireAuthenticatedStudent] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student LMS service is unavailable.'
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

      try {
        const player = await repo.getStudentCoursePlayer({
          studentId: studentAuth.studentId,
          courseId: parsedParams.data.courseId,
          now: app.auth.now(),
        });
        return reply.code(200).send({ player });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/student/courses/:courseId/materials
  app.get(
    '/api/v1/student/courses/:courseId/materials',
    { preHandler: [requireAuthenticatedStudent] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student LMS service is unavailable.'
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

      try {
        const materials = await repo.listStudentCourseMaterials({
          studentId: studentAuth.studentId,
          courseId: parsedParams.data.courseId,
          now: app.auth.now(),
        });
        return reply.code(200).send({ materials });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PUT /api/v1/student/lessons/:lessonId/progress
  app.put(
    '/api/v1/student/lessons/:lessonId/progress',
    {
      config: { rateLimit: studentMutationRateLimit },
      preHandler: [requireAuthenticatedStudent],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student LMS service is unavailable.'
        );
      }

      const parsedParams = lmsLessonIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid lesson ID.'
        );
      }

      const parsedBody = updateStudentLessonProgressSchema.safeParse(
        request.body
      );
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid lesson progress payload.'
        );
      }

      try {
        const progress = await repo.upsertStudentLessonProgress({
          studentId: studentAuth.studentId,
          lessonId: parsedParams.data.lessonId,
          status: parsedBody.data.status,
          watchSeconds: parsedBody.data.watchSeconds,
          now: app.auth.now(),
          onAudit: async (completed, tx) => {
            if (!app.audit) return;
            await app.audit.record(
              {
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
              },
              { critical: false, tx }
            );
          },
        });
        return reply.code(200).send({ progress });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/student/assignments/:assignmentId/submit
  app.post(
    '/api/v1/student/assignments/:assignmentId/submit',
    {
      config: { rateLimit: studentMutationRateLimit },
      preHandler: [requireAuthenticatedStudent],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student LMS service is unavailable.'
        );
      }

      const parsedParams = lmsAssignmentIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid assignment ID.'
        );
      }

      const parsedBody = submitStudentAssignmentSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid assignment submission payload.'
        );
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
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // ===========================================================================
  // PHASE 8.0 — DUAL-TIER DRM DEVICE BINDING, SIGNED CONTENT STREAM & VAULT
  // ===========================================================================

  // POST /api/v1/student/drm/register-device
  app.post(
    '/api/v1/student/drm/register-device',
    {
      config: { rateLimit: studentMutationRateLimit },
      preHandler: [requireAuthenticatedStudent],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student LMS service is unavailable.'
        );
      }

      const parsedBody = registerDrmDeviceSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid DRM device registration payload.'
        );
      }

      try {
        const uaHeader = request.headers['user-agent'];
        const userAgentSummary =
          parsedBody.data.userAgentSummary ??
          (typeof uaHeader === 'string' ? uaHeader.slice(0, 180) : null);

        const registration = await repo.registerDrmDevice({
          studentId: studentAuth.studentId,
          deviceFingerprint: parsedBody.data.deviceFingerprint,
          deviceLabel: parsedBody.data.deviceLabel,
          userAgentSummary,
          now: app.auth.now(),
        });
        return reply
          .code(registration.newlyRegistered ? 201 : 200)
          .send(registration);
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/student/drm/devices
  app.get(
    '/api/v1/student/drm/devices',
    {
      config: { rateLimit: studentReadRateLimit },
      preHandler: [requireAuthenticatedStudent],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student LMS service is unavailable.'
        );
      }

      try {
        const summary = await repo.listStudentDrmDevices(studentAuth.studentId);
        return reply.code(200).send(summary);
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/student/drm/content-token/:materialId
  app.get(
    '/api/v1/student/drm/content-token/:materialId',
    {
      config: { rateLimit: studentReadRateLimit },
      preHandler: [requireAuthenticatedStudent],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student LMS service is unavailable.'
        );
      }

      const parsedParams = drmMaterialIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid study material ID.'
        );
      }

      const parsedQuery = drmContentTokenQuerySchema.safeParse(request.query);
      if (!parsedQuery.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedQuery.error.issues[0]?.message ??
            'Invalid DRM content token query parameters.'
        );
      }

      const headerDeviceId = request.headers['x-drm-device-id'];
      const rawDeviceFingerprint =
        (typeof headerDeviceId === 'string' && headerDeviceId.trim()) ||
        parsedQuery.data.deviceFingerprint;
      if (!rawDeviceFingerprint || rawDeviceFingerprint.length < 8) {
        return sendError(
          request,
          reply,
          400,
          'DEVICE_FINGERPRINT_REQUIRED',
          'A valid device fingerprint (x-drm-device-id header or deviceFingerprint query) is required.'
        );
      }

      const now = app.auth.now();
      const uaHeader = request.headers['user-agent'];

      try {
        const authContext = await repo.getAuthorizedMaterialForDrm({
          studentId: studentAuth.studentId,
          materialId: parsedParams.data.materialId,
          deviceFingerprint: rawDeviceFingerprint,
          deviceLabel: parsedQuery.data.deviceLabel ?? 'Verified Browser Device',
          userAgentSummary:
            typeof uaHeader === 'string' ? uaHeader.slice(0, 180) : null,
          now,
        });

        const drmPayload = buildDrmContentTokenResponse({
          studentId: authContext.studentId,
          studentCode: authContext.studentCode,
          studentName: authContext.studentName,
          mobile: authContext.mobile,
          materialId: authContext.material.id,
          materialCode: authContext.material.materialCode,
          courseTitle: authContext.courseTitle,
          moduleTitle: authContext.material.moduleTitle,
          title: authContext.material.title,
          resourceType: authContext.material.resourceType,
          versionLabel: authContext.material.versionLabel,
          licenseTier: authContext.material.licenseTier,
          allowOfflineVault: authContext.material.allowOfflineVault,
          allowAuthorizedPrint: authContext.material.allowAuthorizedPrint,
          maxDevices: authContext.maxDevices,
          activeDeviceCount: authContext.activeDeviceCount,
          deviceFingerprint: rawDeviceFingerprint,
          accessValidUntil: authContext.accessValidUntil,
          partnerInstituteName: parsedQuery.data.partnerInstituteName ?? null,
          licensedTerritory: parsedQuery.data.licensedTerritory ?? null,
          now,
        });

        if (app.audit) {
          await app.audit.record(
            {
              action: 'lms.material_accessed',
              actor: {
                userId: null,
                firebaseUid: studentAuth.firebaseUid,
                roles: ['STUDENT'],
              },
              resourceType: 'lms_study_material',
              resourceId: authContext.material.id,
              outcome: 'success',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              metadata: {
                materialCode: authContext.material.materialCode,
                courseId: authContext.material.courseId,
                studentCode: authContext.studentCode,
                licenseTier: drmPayload.licensePolicy.licenseTier,
                allowOfflineVault: drmPayload.licensePolicy.allowOfflineVault,
                allowAuthorizedPrint:
                  drmPayload.licensePolicy.allowAuthorizedPrint,
                activeDeviceCount: authContext.activeDeviceCount,
                maxDevices: authContext.maxDevices,
              },
            },
            { critical: false }
          );
        }

        return reply.code(200).send({ drm: drmPayload });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/student/drm/offline-vault-sync/:materialId
  app.post(
    '/api/v1/student/drm/offline-vault-sync/:materialId',
    {
      config: { rateLimit: studentMutationRateLimit },
      preHandler: [requireAuthenticatedStudent],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.lms.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student LMS service is unavailable.'
        );
      }

      const parsedParams = drmMaterialIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid study material ID.'
        );
      }

      const parsedBody = drmOfflineVaultSyncSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid offline vault sync payload.'
        );
      }

      const now = app.auth.now();
      const uaHeader = request.headers['user-agent'];

      try {
        const authContext = await repo.getAuthorizedMaterialForDrm({
          studentId: studentAuth.studentId,
          materialId: parsedParams.data.materialId,
          deviceFingerprint: parsedBody.data.deviceFingerprint,
          deviceLabel: parsedBody.data.deviceLabel ?? 'Verified Browser Device',
          userAgentSummary:
            typeof uaHeader === 'string' ? uaHeader.slice(0, 180) : null,
          now,
        });

        if (!authContext.material.allowOfflineVault) {
          return sendError(
            request,
            reply,
            403,
            'OFFLINE_VAULT_DISABLED',
            'Encrypted offline vault sync is disabled by policy for this study material.'
          );
        }

        const vaultWrapping = deriveVaultWrappingMetadata({
          studentId: authContext.studentId,
          materialId: authContext.material.id,
          deviceFingerprint: parsedBody.data.deviceFingerprint,
          accessValidUntil: authContext.accessValidUntil,
          now,
        });

        if (app.audit) {
          await app.audit.record(
            {
              action: 'lms.offline_vault_synced',
              actor: {
                userId: null,
                firebaseUid: studentAuth.firebaseUid,
                roles: ['STUDENT'],
              },
              resourceType: 'lms_study_material',
              resourceId: authContext.material.id,
              outcome: 'success',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              metadata: {
                materialCode: authContext.material.materialCode,
                courseId: authContext.material.courseId,
                studentCode: authContext.studentCode,
                licenseTier: authContext.material.licenseTier,
                activeDeviceCount: authContext.activeDeviceCount,
                maxDevices: authContext.maxDevices,
                vaultExpiryDays: OFFLINE_VAULT_DEFAULT_TTL_DAYS,
              },
            },
            { critical: false }
          );
        }

        return reply.code(200).send({
          synced: true,
          materialCode: authContext.material.materialCode,
          vaultExpiresAt: vaultWrapping.vaultExpiresAt,
          activeDeviceCount: authContext.activeDeviceCount,
          maxDevices: authContext.maxDevices,
        });
      } catch (err) {
        if (err instanceof LmsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );
}

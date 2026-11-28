import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { AcademicsRepositoryError } from '../academics/academicsRepository.js';
import {
  academicsOverviewQuerySchema,
  academicsUuidParamSchema,
  assignBatchStudentSchema,
  createBatchSchema,
  createNoticeSchema,
  getBatchAttendanceQuerySchema,
  listBatchesQuerySchema,
  listNoticesQuerySchema,
  markBatchAttendanceSchema,
  updateBatchSchema,
  updateNoticeSchema,
} from '../academics/academicsValidation.js';
import { requirePermission } from '../auth/rbac.js';

function setNoStore(reply: FastifyReply): void {
  reply.header('Cache-Control', 'no-store');
  reply.header('Pragma', 'no-cache');
}

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: 400 | 403 | 404 | 409 | 503,
  code: string,
  message: string
) {
  return reply.code(statusCode).send({
    error: { code, message, requestId: request.id },
  });
}

function toIsoDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function adminAcademicsRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/v1/admin/academics/overview
  app.get(
    '/api/v1/admin/academics/overview',
    { preHandler: [requirePermission('academics.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.academics.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Academics database is unavailable.'
        );
      }

      const parsed = academicsOverviewQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ??
            'Invalid academics overview query parameters.'
        );
      }

      const now = app.auth.now();
      const date = parsed.data.date ?? toIsoDateOnly(now);
      const kpis = await repo.getOverviewKpis({ date, now });
      return reply.code(200).send({ kpis });
    }
  );

  // GET /api/v1/admin/academics/batches
  app.get(
    '/api/v1/admin/academics/batches',
    { preHandler: [requirePermission('academics.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.academics.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Academics database is unavailable.'
        );
      }

      const parsed = listBatchesQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid batches query parameters.'
        );
      }

      const result = await repo.listBatches(parsed.data);
      return reply.code(200).send(result);
    }
  );

  // GET /api/v1/admin/academics/batches/:id
  app.get(
    '/api/v1/admin/academics/batches/:id',
    { preHandler: [requirePermission('academics.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.academics.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Academics database is unavailable.'
        );
      }

      const parsedParams = academicsUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid academic batch ID.'
        );
      }

      const batch = await repo.getBatchDetail(parsedParams.data.id);
      if (!batch) {
        return sendError(
          request,
          reply,
          404,
          'BATCH_NOT_FOUND',
          'Academic batch not found.'
        );
      }

      return reply.code(200).send({ batch });
    }
  );

  // POST /api/v1/admin/academics/batches
  app.post(
    '/api/v1/admin/academics/batches',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('batches.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.academics.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Academics database is unavailable.'
        );
      }

      const parsed = createBatchSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid academic batch payload.'
        );
      }

      try {
        const batch = await repo.createBatch({
          ...parsed.data,
          now: app.auth.now(),
          onAudit: async (createdBatch, tx) => {
            await app.audit.record(
              {
                action: 'batch.created',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'academic_batch',
                resourceId: createdBatch.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  batchCode: createdBatch.batchCode,
                  courseId: createdBatch.courseId ?? 'none',
                  mode: createdBatch.mode,
                  maxCapacity: createdBatch.maxCapacity,
                  startDate: createdBatch.startDate,
                  status: createdBatch.status,
                  slotCount: createdBatch.slotCount,
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(201).send({ batch });
      } catch (err) {
        if (err instanceof AcademicsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PATCH /api/v1/admin/academics/batches/:id
  app.patch(
    '/api/v1/admin/academics/batches/:id',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('batches.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.academics.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Academics database is unavailable.'
        );
      }

      const parsedParams = academicsUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid academic batch ID.'
        );
      }

      const parsedBody = updateBatchSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid academic batch update payload.'
        );
      }

      try {
        const batch = await repo.updateBatch({
          batchId: parsedParams.data.id,
          ...parsedBody.data,
          now: app.auth.now(),
          onAudit: async ({ batch: updatedBatch, previousStatus, changedFields }, tx) => {
            await app.audit.record(
              {
                action: 'batch.updated',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'academic_batch',
                resourceId: updatedBatch.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  batchCode: updatedBatch.batchCode,
                  previousStatus,
                  nextStatus: updatedBatch.status,
                  changedFields: changedFields.join(','),
                  maxCapacity: updatedBatch.maxCapacity,
                  slotCount: updatedBatch.slotCount,
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(200).send({ batch });
      } catch (err) {
        if (err instanceof AcademicsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/academics/batches/:id/students
  app.post(
    '/api/v1/admin/academics/batches/:id/students',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('batches.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.academics.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Academics database is unavailable.'
        );
      }

      const parsedParams = academicsUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid academic batch ID.'
        );
      }

      const parsedBody = assignBatchStudentSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid student batch assignment payload.'
        );
      }

      const now = app.auth.now();
      const assignedDate = parsedBody.data.assignedDate ?? toIsoDateOnly(now);

      try {
        const result = await repo.assignOrTransferStudent({
          batchId: parsedParams.data.id,
          studentId: parsedBody.data.studentId,
          enrollmentId: parsedBody.data.enrollmentId,
          assignedDate,
          transferNote: parsedBody.data.transferNote ?? null,
          now,
          onAudit: async ({ batch, assignment, previousBatchCode }, tx) => {
            await app.audit.record(
              {
                action: 'batch.student_assigned',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'batch_student_assignment',
                resourceId: assignment.assignmentId,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  batchCode: batch.batchCode,
                  studentCode: assignment.studentCode,
                  enrollmentCode: assignment.enrollmentCode,
                  assignmentStatus: assignment.status,
                  previousBatchCode: previousBatchCode ?? 'none',
                  enrolledCount: batch.enrolledCount,
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(201).send(result);
      } catch (err) {
        if (err instanceof AcademicsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/academics/batches/:id/attendance
  app.get(
    '/api/v1/admin/academics/batches/:id/attendance',
    { preHandler: [requirePermission('attendance.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.academics.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Academics database is unavailable.'
        );
      }

      const parsedParams = academicsUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid academic batch ID.'
        );
      }

      const parsedQuery = getBatchAttendanceQuerySchema.safeParse(request.query);
      if (!parsedQuery.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedQuery.error.issues[0]?.message ??
            'Invalid attendance date parameter.'
        );
      }

      const attendanceDate =
        parsedQuery.data.date ?? toIsoDateOnly(app.auth.now());
      const sheet = await repo.getBatchAttendanceSheet({
        batchId: parsedParams.data.id,
        attendanceDate,
      });
      if (!sheet) {
        return sendError(
          request,
          reply,
          404,
          'BATCH_NOT_FOUND',
          'Academic batch not found.'
        );
      }

      return reply.code(200).send({ sheet });
    }
  );

  // POST /api/v1/admin/academics/batches/:id/attendance
  app.post(
    '/api/v1/admin/academics/batches/:id/attendance',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('attendance.mark'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.academics.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Academics database is unavailable.'
        );
      }

      const parsedParams = academicsUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid academic batch ID.'
        );
      }

      const parsedBody = markBatchAttendanceSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid batch attendance submission payload.'
        );
      }

      try {
        const sheet = await repo.markBatchAttendance({
          batchId: parsedParams.data.id,
          attendanceDate: parsedBody.data.attendanceDate,
          entries: parsedBody.data.entries,
          actorUserId: auth.userId,
          now: app.auth.now(),
          onAudit: async (markedSheet, tx) => {
            await app.audit.record(
              {
                action: 'attendance.batch_marked',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'student_attendance',
                resourceId: markedSheet.batchId,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  batchCode: markedSheet.batchCode,
                  attendanceDate: markedSheet.attendanceDate,
                  totalMarked: markedSheet.summary.markedCount,
                  presentCount: markedSheet.summary.presentCount,
                  absentCount: markedSheet.summary.absentCount,
                  lateCount: markedSheet.summary.lateCount,
                  excusedCount: markedSheet.summary.excusedCount,
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(200).send({ sheet });
      } catch (err) {
        if (err instanceof AcademicsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/academics/notices
  app.get(
    '/api/v1/admin/academics/notices',
    { preHandler: [requirePermission('academics.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.academics.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Academics database is unavailable.'
        );
      }

      const parsed = listNoticesQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid notices query parameters.'
        );
      }

      const result = await repo.listNotices({
        ...parsed.data,
        now: app.auth.now(),
      });
      return reply.code(200).send(result);
    }
  );

  // POST /api/v1/admin/academics/notices
  app.post(
    '/api/v1/admin/academics/notices',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('notices.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.academics.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Academics database is unavailable.'
        );
      }

      const parsed = createNoticeSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid academic notice payload.'
        );
      }

      const now = app.auth.now();
      const publishedAt = parsed.data.publishedAt
        ? new Date(parsed.data.publishedAt)
        : now;
      const expiresAt = parsed.data.expiresAt
        ? new Date(parsed.data.expiresAt)
        : null;

      try {
        const notice = await repo.createNotice({
          title: parsed.data.title,
          body: parsed.data.body,
          audience: parsed.data.audience,
          batchId: parsed.data.batchId ?? null,
          priority: parsed.data.priority,
          publishedAt,
          expiresAt,
          actorUserId: auth.userId,
          now,
          onAudit: async (publishedNotice, tx) => {
            await app.audit.record(
              {
                action: 'notice.published',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'academic_notice',
                resourceId: publishedNotice.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  noticeCode: publishedNotice.noticeCode,
                  audience: publishedNotice.audience,
                  priority: publishedNotice.priority,
                  batchCode: publishedNotice.batchCode ?? 'all',
                  hasExpiry: publishedNotice.expiresAt !== null,
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(201).send({ notice });
      } catch (err) {
        if (err instanceof AcademicsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PATCH /api/v1/admin/academics/notices/:id
  app.patch(
    '/api/v1/admin/academics/notices/:id',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('notices.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.academics.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Academics database is unavailable.'
        );
      }

      const parsedParams = academicsUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid academic notice ID.'
        );
      }

      const parsedBody = updateNoticeSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid academic notice update payload.'
        );
      }

      const now = app.auth.now();
      try {
        const notice = await repo.updateNotice({
          noticeId: parsedParams.data.id,
          title: parsedBody.data.title,
          body: parsedBody.data.body,
          audience: parsedBody.data.audience,
          batchId: parsedBody.data.batchId,
          priority: parsedBody.data.priority,
          publishedAt: parsedBody.data.publishedAt
            ? new Date(parsedBody.data.publishedAt)
            : undefined,
          expiresAt:
            parsedBody.data.expiresAt === undefined
              ? undefined
              : parsedBody.data.expiresAt
                ? new Date(parsedBody.data.expiresAt)
                : null,
          now,
          onAudit: async ({ notice: updatedNotice, updatedFields }, tx) => {
            await app.audit.record(
              {
                action: 'notice.updated',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'academic_notice',
                resourceId: updatedNotice.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                metadata: {
                  noticeCode: updatedNotice.noticeCode,
                  audience: updatedNotice.audience,
                  priority: updatedNotice.priority,
                  batchCode: updatedNotice.batchCode ?? 'all',
                  hasExpiry: updatedNotice.expiresAt !== null,
                  updatedFields: updatedFields.join(','),
                },
              },
              { critical: true, tx }
            );
          },
        });
        return reply.code(200).send({ notice });
      } catch (err) {
        if (err instanceof AcademicsRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );
}

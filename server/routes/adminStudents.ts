import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { requirePermission } from '../auth/rbac.js';
import { FinanceRepositoryError } from '../finance/financeRepository.js';
import {
  financeUuidParamSchema,
  listStudentsQuerySchema,
  updateStudentProfileSchema,
} from '../finance/financeValidation.js';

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

export async function adminStudentsRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/v1/admin/students
  app.get(
    '/api/v1/admin/students',
    { preHandler: [requirePermission('students.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student finance database is unavailable.'
        );
      }

      const parsed = listStudentsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid student directory query parameters.'
        );
      }

      const result = await repo.listStudents(parsed.data);
      return reply.code(200).send(result);
    }
  );

  // GET /api/v1/admin/students/:id
  app.get(
    '/api/v1/admin/students/:id',
    { preHandler: [requirePermission('students.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student finance database is unavailable.'
        );
      }

      const parsedParams = financeUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid student ID.');
      }

      const student360 = await repo.getStudent360(parsedParams.data.id);
      if (!student360) {
        return sendError(request, reply, 404, 'STUDENT_NOT_FOUND', 'Student record not found.');
      }

      return reply.code(200).send(student360);
    }
  );

  const handleUpdateStudentProfile = async (
    request: FastifyRequest,
    reply: FastifyReply
  ) => {
    setNoStore(reply);
    const repo = app.finance.repo;
    const auth = request.adminAuth!;
    if (!repo) {
      return sendError(
        request,
        reply,
        503,
        'SERVICE_UNAVAILABLE',
        'Student finance database is unavailable.'
      );
    }

    const parsedParams = financeUuidParamSchema.safeParse(request.params);
    if (!parsedParams.success) {
      return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid student ID.');
    }

    const parsedBody = updateStudentProfileSchema.safeParse(request.body);
    if (!parsedBody.success) {
      return sendError(
        request,
        reply,
        400,
        'VALIDATION_ERROR',
        parsedBody.error.issues[0]?.message ?? 'Invalid student profile payload.'
      );
    }

    const now = app.auth.now();
    const changedFields = Object.keys(parsedBody.data).sort().join(',');

    try {
      const updated = await repo.updateStudentProfile({
        studentId: parsedParams.data.id,
        patch: parsedBody.data,
        actorUserId: auth.userId,
        now,
        onAudit: async (studentCode, previousStatus, nextStatus, tx) => {
          await app.audit.record(
            {
              action: 'student.profile_updated',
              actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
              resourceType: 'student_profile',
              resourceId: parsedParams.data.id,
              outcome: 'success',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              occurredAt: now,
              metadata: {
                studentCode,
                previousStatus,
                nextStatus,
                changedFields,
              },
            },
            { tx, critical: true }
          );
        },
      });
      return reply.code(200).send(updated);
    } catch (err) {
      if (err instanceof FinanceRepositoryError) {
        return sendError(request, reply, err.statusCode, err.code, err.message);
      }
      throw err;
    }
  };

  // PATCH /api/v1/admin/students/:id/profile
  app.patch(
    '/api/v1/admin/students/:id/profile',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('students.manage'),
      ],
    },
    handleUpdateStudentProfile
  );

  // PATCH /api/v1/admin/students/:id (alias for ergonomic client integration)
  app.patch(
    '/api/v1/admin/students/:id',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('students.manage'),
      ],
    },
    handleUpdateStudentProfile
  );
}

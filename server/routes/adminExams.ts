import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { requireAnyPermission, requirePermission } from '../auth/rbac.js';
import { ExamsDomainError } from '../exams/examsRepository.js';
import {
  bulkGenerateWorkshopCertificatesSchema,
  bulkImportQuestionsSchema,
  createAssessmentSchema,
  createExamQuestionSchema,
  examUuidParamSchema,
  listAssessmentsQuerySchema,
  listExamResultsQuerySchema,
  listQuestionsQuerySchema,
  listWorkshopCertificatesQuerySchema,
  revokeCertificateSchema,
  updateAssessmentSchema,
  updateExamQuestionSchema,
  workshopCertificateIdParamSchema,
} from '../exams/examsValidation.js';
import { workshopCertificatesStore } from '../certificates/workshopCertificatesStore.js';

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
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 7.0 ADMIN EXAMINATION ROUTES
 * Registered under `/api/v1/admin/exams`.
 */
export async function adminExamsRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/v1/admin/exams/questions
  app.get(
    '/api/v1/admin/exams/questions',
    { preHandler: [requireAnyPermission(['assessments.view', 'assessments.manage'])] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.exams.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Examination database is unavailable.'
        );
      }

      const parsed = listQuestionsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid question query parameters.'
        );
      }

      const questions = await repo.listQuestions(parsed.data);
      return reply.code(200).send({ questions, total: questions.length });
    }
  );

  // POST /api/v1/admin/exams/questions
  app.post(
    '/api/v1/admin/exams/questions',
    { preHandler: [requirePermission('assessments.manage')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.exams.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Examination database is unavailable.'
        );
      }

      const parsed = createExamQuestionSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid question payload.'
        );
      }

      try {
        const question = await repo.createQuestion(parsed.data);
        return reply.code(201).send({ question });
      } catch (err) {
        if (err instanceof ExamsDomainError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/exams/questions/bulk-import
  app.post(
    '/api/v1/admin/exams/questions/bulk-import',
    { preHandler: [requirePermission('assessments.manage')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.exams.repo;
      const actor = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Examination database is unavailable.'
        );
      }

      const parsed = bulkImportQuestionsSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid bulk question import payload.'
        );
      }

      try {
        const result = await repo.bulkImportQuestions(parsed.data.rows);
        const courseCount = new Set(result.questions.map((q) => q.courseId)).size;

        await app.audit.record(
          {
            action: 'exam.questions_bulk_imported',
            actor: {
              userId: actor.userId,
              firebaseUid: actor.firebaseUid,
              roles: actor.roles,
            },
            resourceType: 'exam_question',
            resourceId: null,
            outcome: 'success',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            metadata: {
              importedCount: result.importedCount,
              skippedCount: result.skippedCount,
              courseCount,
              sourceFileType: parsed.data.sourceFileType,
            },
          },
          { critical: false }
        );

        return reply.code(201).send(result);
      } catch (err) {
        if (err instanceof ExamsDomainError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PATCH /api/v1/admin/exams/questions/:id
  app.patch(
    '/api/v1/admin/exams/questions/:id',
    { preHandler: [requirePermission('assessments.manage')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.exams.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Examination database is unavailable.'
        );
      }

      const parsedParams = examUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid question ID.'
        );
      }

      const parsedBody = updateExamQuestionSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid question update payload.'
        );
      }

      try {
        const question = await repo.updateQuestion(
          parsedParams.data.id,
          parsedBody.data
        );
        return reply.code(200).send({ question });
      } catch (err) {
        if (err instanceof ExamsDomainError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/exams/assessments
  app.get(
    '/api/v1/admin/exams/assessments',
    { preHandler: [requireAnyPermission(['assessments.view', 'assessments.manage'])] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.exams.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Examination database is unavailable.'
        );
      }

      const parsed = listAssessmentsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid assessment query parameters.'
        );
      }

      const assessments = await repo.listAssessments(parsed.data);
      return reply.code(200).send({ assessments, total: assessments.length });
    }
  );

  // POST /api/v1/admin/exams/assessments
  app.post(
    '/api/v1/admin/exams/assessments',
    { preHandler: [requirePermission('assessments.manage')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.exams.repo;
      const actor = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Examination database is unavailable.'
        );
      }

      const parsed = createAssessmentSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid assessment payload.'
        );
      }

      try {
        const assessment = await repo.createAssessment({
          ...parsed.data,
          createdBy: actor.userId,
        });

        await app.audit.record(
          {
            action: 'exam.assessment_created',
            actor: {
              userId: actor.userId,
              firebaseUid: actor.firebaseUid,
              roles: actor.roles,
            },
            resourceType: 'exam_assessment',
            resourceId: assessment.id,
            outcome: 'success',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            metadata: {
              courseId: assessment.courseId,
              assessmentType: assessment.assessmentType,
              durationMinutes: assessment.durationMinutes,
              passingPercentage: assessment.passingPercentage,
              maxAttempts: assessment.maxAttempts,
              questionCount: assessment.questionCount,
              isPublished: assessment.isPublished,
            },
          },
          { critical: true }
        );

        return reply.code(201).send({ assessment });
      } catch (err) {
        if (err instanceof ExamsDomainError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PATCH /api/v1/admin/exams/assessments/:id
  app.patch(
    '/api/v1/admin/exams/assessments/:id',
    { preHandler: [requirePermission('assessments.manage')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.exams.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Examination database is unavailable.'
        );
      }

      const parsedParams = examUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid assessment ID.'
        );
      }

      const parsedBody = updateAssessmentSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Invalid assessment update payload.'
        );
      }

      try {
        const assessment = await repo.updateAssessment(
          parsedParams.data.id,
          parsedBody.data
        );
        return reply.code(200).send({ assessment });
      } catch (err) {
        if (err instanceof ExamsDomainError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/exams/results
  app.get(
    '/api/v1/admin/exams/results',
    { preHandler: [requireAnyPermission(['assessments.view', 'assessments.manage'])] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.exams.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Examination database is unavailable.'
        );
      }

      const parsed = listExamResultsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ??
            'Invalid exam results query parameters.'
        );
      }

      const results = await repo.listExamResults(parsed.data);
      return reply.code(200).send({ results, total: results.length });
    }
  );

  // GET /api/v1/admin/exams/workshop-certificates
  app.get(
    '/api/v1/admin/exams/workshop-certificates',
    {
      preHandler: [
        requireAnyPermission([
          'certificates.view',
          'certificates.manage',
          'assessments.view',
          'assessments.manage',
        ]),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const parsed = listWorkshopCertificatesQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ??
            'Invalid workshop certificates query parameters.'
        );
      }
      const result = workshopCertificatesStore.list(parsed.data);
      return reply.code(200).send(result);
    }
  );

  // POST /api/v1/admin/exams/workshop-certificates/bulk
  app.post(
    '/api/v1/admin/exams/workshop-certificates/bulk',
    {
      preHandler: [
        requireAnyPermission(['certificates.manage', 'assessments.manage']),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const actor = request.adminAuth!;
      const parsed = bulkGenerateWorkshopCertificatesSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ??
            'Invalid bulk workshop certificate payload.'
        );
      }

      const result = workshopCertificatesStore.bulkGenerate({
        batchLabel: parsed.data.batchLabel,
        rows: parsed.data.rows,
        issuedBy: actor.userId,
        issuedByLabel: actor.email || actor.roles[0] || 'Admin',
      });

      await app.audit.record(
        {
          action: 'certificate.issued',
          actor: {
            userId: actor.userId,
            firebaseUid: actor.firebaseUid,
            roles: actor.roles,
          },
          resourceType: 'certificate',
          resourceId: result.batchId,
          outcome: 'success',
          requestId: request.id,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
          metadata: {
            certificateKind: 'WORKSHOP',
            batchId: result.batchId,
            generatedCount: result.generatedCount,
            skippedCount: result.skippedRows.length,
          },
        },
        { critical: true }
      );

      return reply.code(201).send(result);
    }
  );

  // POST /api/v1/admin/exams/workshop-certificates/:id/revoke
  app.post(
    '/api/v1/admin/exams/workshop-certificates/:id/revoke',
    {
      preHandler: [
        requireAnyPermission(['certificates.manage', 'assessments.manage']),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const actor = request.adminAuth!;
      const parsedParams = workshopCertificateIdParamSchema.safeParse(
        request.params
      );
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid workshop certificate ID.'
        );
      }

      const parsedBody = revokeCertificateSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ??
            'Provide a valid revocation reason (minimum 8 characters).'
        );
      }

      const updated = workshopCertificatesStore.revoke(
        parsedParams.data.id,
        parsedBody.data.revocationReason
      );
      if (!updated) {
        return sendError(
          request,
          reply,
          404,
          'NOT_FOUND',
          'Workshop certificate not found.'
        );
      }

      await app.audit.record(
        {
          action: 'certificate.revoked',
          actor: {
            userId: actor.userId,
            firebaseUid: actor.firebaseUid,
            roles: actor.roles,
          },
          resourceType: 'certificate',
          resourceId: updated.id,
          outcome: 'success',
          requestId: request.id,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
          metadata: {
            certificateKind: 'WORKSHOP',
            certificateNumber: updated.certificateNumber,
            revocationReason: parsedBody.data.revocationReason,
          },
        },
        { critical: true }
      );

      return reply.code(200).send({ certificate: updated });
    }
  );
}

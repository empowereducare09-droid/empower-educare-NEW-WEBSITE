import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { CertificatesDomainError } from '../certificates/certificatesRepository.js';
import { ExamsDomainError } from '../exams/examsRepository.js';
import {
  assessmentIdParamSchema,
  startStudentExamSchema,
  submitStudentExamSchema,
} from '../exams/examsValidation.js';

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
 * EMPOWER EDUCARE STUDENT PORTAL — PHASE 7.0 ONLINE EXAMS & CERTIFICATES ROUTES
 * Registered under `/api/v1/student`.
 *
 * Security Guarantees:
 * - Requires verified student authentication via `app.lms.resolveStudentContext`.
 * - Starting an exam NEVER leaks `correctOptionIndex` or `explanation`.
 * - Submitting an exam performs strict server-side auto-grading and duration enforcement.
 */
export async function studentExamsRoutes(app: FastifyInstance): Promise<void> {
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
        'Valid student authentication is required to access Empower Educare online examinations.'
      );
      return;
    }
    request.studentAuth = ctx;
  };

  const studentExamRateLimit = {
    max: 60,
    timeWindow: 60_000,
    keyGenerator(request: FastifyRequest): string {
      const sid = request.studentAuth?.studentId ?? 'anon';
      return `student-exam:${request.ip}:${sid}`;
    },
  };

  // GET /api/v1/student/exams
  app.get(
    '/api/v1/student/exams',
    { preHandler: [requireAuthenticatedStudent] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.exams.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student examination service is unavailable.'
        );
      }

      try {
        const exams = await repo.listStudentExams({
          studentId: studentAuth.studentId,
          now: app.auth.now(),
        });
        return reply.code(200).send({ exams, total: exams.length });
      } catch (err) {
        if (err instanceof ExamsDomainError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/student/exams/:assessmentId/start
  app.post(
    '/api/v1/student/exams/:assessmentId/start',
    {
      preHandler: [requireAuthenticatedStudent],
      config: { rateLimit: studentExamRateLimit },
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.exams.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student examination service is unavailable.'
        );
      }

      const parsedParams = assessmentIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid assessment ID.'
        );
      }

      const parsedBody = startStudentExamSchema.safeParse(request.body ?? {});
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid exam start payload.'
        );
      }

      try {
        const attempt = await repo.startStudentExamAttempt({
          studentId: studentAuth.studentId,
          assessmentId: parsedParams.data.assessmentId,
          enrollmentId: parsedBody.data.enrollmentId,
          now: app.auth.now(),
        });
        return reply.code(201).send({ attempt });
      } catch (err) {
        if (err instanceof ExamsDomainError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/student/exams/:assessmentId/submit
  app.post(
    '/api/v1/student/exams/:assessmentId/submit',
    {
      preHandler: [requireAuthenticatedStudent],
      config: { rateLimit: studentExamRateLimit },
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.exams.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student examination service is unavailable.'
        );
      }

      const parsedParams = assessmentIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid assessment ID.'
        );
      }

      const parsedBody = submitStudentExamSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid exam submission payload.'
        );
      }

      try {
        const result = await repo.submitStudentExamAttempt({
          studentId: studentAuth.studentId,
          assessmentId: parsedParams.data.assessmentId,
          attemptId: parsedBody.data.attemptId,
          answers: parsedBody.data.answers,
          now: app.auth.now(),
        });

        await app.audit.record(
          {
            action: 'exam.attempt_submitted',
            actor: {
              userId: null,
              firebaseUid: studentAuth.firebaseUid,
              roles: ['STUDENT'],
            },
            resourceType: 'exam_attempt',
            resourceId: result.attemptId,
            outcome: 'success',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            metadata: {
              studentCode: result.studentCode,
              enrollmentCode: result.enrollmentCode,
              assessmentId: result.assessmentId,
              assessmentType: result.assessmentType,
              attemptNumber: result.attemptNumber,
              scoreObtained: result.scoreObtained,
              maxScore: result.maxScore,
              percentage: result.percentage,
              passed: result.passed,
            },
          },
          { critical: false }
        );

        return reply.code(200).send({ result });
      } catch (err) {
        if (err instanceof ExamsDomainError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/student/certificates
  app.get(
    '/api/v1/student/certificates',
    { preHandler: [requireAuthenticatedStudent] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.certificates.repo;
      const studentAuth = request.studentAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Student certificate service is unavailable.'
        );
      }

      try {
        const certificates = await repo.listStudentCertificates(
          studentAuth.studentId
        );
        return reply.code(200).send({
          certificates,
          total: certificates.length,
        });
      } catch (err) {
        if (err instanceof CertificatesDomainError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );
}

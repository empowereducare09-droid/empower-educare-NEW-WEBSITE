import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { requireAnyPermission } from '../auth/rbac.js';
import { CertificatesDomainError } from '../certificates/certificatesRepository.js';
import {
  examUuidParamSchema,
  issueCertificateSchema,
  listCertificatesQuerySchema,
  revokeCertificateSchema,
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
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 7.0 ADMIN CERTIFICATE ROUTES
 * Registered under `/api/v1/admin/certificates`.
 *
 * Master Blueprint v3.0 Rules:
 * - Issuance enforces mandatory assessment pass (>=33% each stage & aggregate)
 *   AND zero unpaid fee dues unless explicitly overridden by OWNER with reason.
 * - Revocation records controlled audit reason and immediately reflects on `/verify`.
 */
export async function adminCertificatesRoutes(
  app: FastifyInstance
): Promise<void> {
  // GET /api/v1/admin/certificates
  app.get(
    '/api/v1/admin/certificates',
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
      const repo = app.certificates.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Certificate service is unavailable.'
        );
      }

      const parsed = listCertificatesQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ??
            'Invalid certificate query parameters.'
        );
      }

      const [certificates, eligibilityCandidates] = await Promise.all([
        repo.listCertificates(parsed.data),
        repo.listEligibilityCandidates({ courseId: parsed.data.courseId }),
      ]);

      return reply.code(200).send({
        certificates,
        eligibilityCandidates,
        total: certificates.length,
      });
    }
  );

  // POST /api/v1/admin/certificates/issue
  app.post(
    '/api/v1/admin/certificates/issue',
    {
      preHandler: [
        requireAnyPermission(['certificates.manage', 'assessments.manage']),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.certificates.repo;
      const actor = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Certificate service is unavailable.'
        );
      }

      const parsed = issueCertificateSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ??
            'Invalid certificate issuance payload.'
        );
      }

      const isOwner = actor.roles.includes('OWNER');

      try {
        const certificate = await repo.issueCertificate({
          studentId: parsed.data.studentId,
          enrollmentId: parsed.data.enrollmentId,
          courseId: parsed.data.courseId,
          issuedByUserId: actor.userId,
          isOwner,
          ownerFeeOverride: parsed.data.ownerFeeOverride,
          ownerFeeOverrideReason: parsed.data.ownerFeeOverrideReason,
          now: app.auth.now(),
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
            resourceId: certificate.id,
            outcome: 'success',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            metadata: {
              certificateNumber: certificate.certificateNumber,
              studentCode: certificate.studentCode,
              enrollmentCode: certificate.enrollmentCode,
              courseId: certificate.courseId,
              grade: certificate.grade,
              percentage: certificate.percentage,
              feeOverrideByOwner: certificate.feeOverrideByOwner,
              overrideReasonLength: certificate.feeOverrideReason?.length ?? 0,
            },
          },
          { critical: true }
        );

        return reply.code(201).send({ certificate });
      } catch (err) {
        if (err instanceof CertificatesDomainError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/certificates/:id/revoke
  app.post(
    '/api/v1/admin/certificates/:id/revoke',
    {
      preHandler: [
        requireAnyPermission(['certificates.manage', 'assessments.manage']),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.certificates.repo;
      const actor = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Certificate service is unavailable.'
        );
      }

      const parsedParams = examUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid certificate ID.'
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
            'A valid revocation reason (minimum 8 characters) is required.'
        );
      }

      try {
        const certificate = await repo.revokeCertificate({
          certificateId: parsedParams.data.id,
          revocationReason: parsedBody.data.revocationReason,
          revokedByUserId: actor.userId,
          now: app.auth.now(),
        });

        await app.audit.record(
          {
            action: 'certificate.revoked',
            actor: {
              userId: actor.userId,
              firebaseUid: actor.firebaseUid,
              roles: actor.roles,
            },
            resourceType: 'certificate',
            resourceId: certificate.id,
            outcome: 'success',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            metadata: {
              certificateNumber: certificate.certificateNumber,
              studentCode: certificate.studentCode,
              previousStatus: 'VALID',
              nextStatus: 'REVOKED',
              revocationReasonLength: parsedBody.data.revocationReason.length,
            },
          },
          { critical: true }
        );

        return reply.code(200).send({ certificate });
      } catch (err) {
        if (err instanceof CertificatesDomainError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );
}

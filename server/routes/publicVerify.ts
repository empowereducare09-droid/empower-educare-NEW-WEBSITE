import type { FastifyInstance, FastifyRequest } from 'fastify';
import { publicCertificateNumberParamSchema } from '../exams/examsValidation.js';
import { workshopCertificatesStore } from '../certificates/workshopCertificatesStore.js';

/**
 * EMPOWER EDUCARE — PHASE 7.0 PUBLIC QR CERTIFICATE VERIFICATION API
 *
 * Strictly read-only public endpoint:
 * - GET /api/v1/public/verify/:certificateNumber
 *
 * SECURITY & PRIVACY GUARANTEES (Master Blueprint v3.0):
 * - Exposes ONLY: Certificate Number, Student/Participant Name, Course/Workshop Name,
 *   Issue Date, Grade/Result, Institution/Workshop Date (for workshop credentials),
 *   Status (VALID | REVOKED | NOT_FOUND), and revocation note if revoked.
 * - NEVER exposes student mobile, email, address, studentId, enrollmentId,
 *   fee balances, receipts, government IDs, or internal admin metadata.
 * - Protected by per-IP rate limiting against scraping/enumeration.
 */
export async function publicVerifyRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/v1/public/verify/:certificateNumber',
    {
      config: {
        rateLimit: {
          max: 60,
          timeWindow: 60_000,
          keyGenerator(request: FastifyRequest): string {
            return `public-verify:${request.ip}`;
          },
        },
      },
    },
    async (request, reply) => {
      const parsed = publicCertificateNumberParamSchema.safeParse(request.params);
      if (!parsed.success) {
        reply.header('Cache-Control', 'no-store');
        return reply.code(400).send({
          error: {
            code: 'VALIDATION_ERROR',
            message:
              parsed.error.issues[0]?.message ??
              'Invalid certificate number format.',
            requestId: request.id,
          },
        });
      }

      const repo = app.certificates.repo;
      let verification = repo
        ? await repo.verifyPublicCertificate(parsed.data.certificateNumber)
        : null;

      if (!verification || !verification.found) {
        const wsVerification = workshopCertificatesStore.verifyPublic(
          parsed.data.certificateNumber
        );
        if (wsVerification.found && wsVerification.certificate) {
          const ws = wsVerification.certificate;
          reply.header('Cache-Control', 'no-store');
          return reply.code(200).send({
            found: true,
            status: wsVerification.status,
            certificate: {
              certificateNumber: ws.certificateNumber,
              studentName: ws.studentName,
              courseName: ws.courseName,
              issuedAt: ws.issuedAt,
              grade: ws.grade,
              result: ws.result,
              status: ws.status,
              certificateKind: 'WORKSHOP',
              institutionName: ws.institutionName,
              workshopDate: ws.workshopDate,
              durationOrCredits: ws.durationOrCredits,
              remarks: ws.remarks,
              ...(ws.status === 'REVOKED'
                ? {
                    revokedAt: ws.revokedAt,
                    revocationReason: ws.revocationReason,
                  }
                : {}),
            },
          });
        }
      }

      if (!repo) {
        reply.header('Cache-Control', 'no-store');
        return reply.code(503).send({
          error: {
            code: 'SERVICE_UNAVAILABLE',
            message: 'Public certificate verification service is currently unavailable.',
            requestId: request.id,
          },
        });
      }

      const resolved = verification!;

      // Re-project strictly to guarantee zero accidental PII fields ever leak
      const sanitizedCertificate = resolved.certificate
        ? {
            certificateNumber: resolved.certificate.certificateNumber,
            studentName: resolved.certificate.studentName,
            courseName: resolved.certificate.courseName,
            issuedAt: resolved.certificate.issuedAt,
            grade: resolved.certificate.grade,
            result: resolved.certificate.result,
            status: resolved.certificate.status,
            certificateKind: 'COURSE' as const,
            ...(resolved.certificate.status === 'REVOKED'
              ? {
                  revokedAt: resolved.certificate.revokedAt,
                  revocationReason: resolved.certificate.revocationReason,
                }
              : {}),
          }
        : null;

      reply.header('Cache-Control', 'no-store');
      return reply.code(200).send({
        found: resolved.found,
        status: resolved.status,
        certificate: sanitizedCertificate,
      });
    }
  );
}

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';
import { CourseRepositoryError } from '../courses/courseRepository.js';
import { createMediaMetadataSchema } from '../courses/sanitization.js';

/**
 * EMPOWER EDUCARE — PHASE 2 COURSE MEDIA LIBRARY ROUTES
 *
 * Manages provider-independent media metadata in PostgreSQL while strictly
 * enforcing:
 * - Honest reporting of unconfigured binary object storage (`storageStatus`)
 * - Read-only enrolled-student access policy for study materials (never public URLs)
 * - Restricted B2B white-label classification (never public URLs)
 */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const listMediaQuerySchema = z.object({
  courseId: z.string().trim().regex(UUID_REGEX).optional(),
  accessClassification: z
    .enum([
      'public_marketing',
      'enrolled_student_readonly',
      'restricted_b2b_whitelabel',
    ])
    .optional(),
});

const mediaIdParamsSchema = z.object({
  mediaId: z.string().trim().regex(UUID_REGEX, 'Invalid media asset ID.'),
});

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
  setNoStore(reply);
  return reply.code(statusCode).send({
    error: {
      code,
      message,
      requestId: request.id,
    },
  });
}

export async function adminMediaRoutes(app: FastifyInstance): Promise<void> {
  const requireCriticalAudit = (): boolean =>
    app.audit.isConfigured || app.auth.env.APP_ENV !== 'local';

  // GET /api/v1/admin/media
  app.get(
    '/api/v1/admin/media',
    { preHandler: [requirePermission('courses.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Media library database is not configured.'
        );
      }

      const parsed = listMediaQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid media filter parameters.'
        );
      }

      const items = await repo.listMediaAssets(parsed.data);
      return reply.code(200).send({
        items,
        storageStatus: app.courseManagement.storage.getStatus(),
      });
    }
  );

  // GET /api/v1/admin/media/:mediaId
  app.get(
    '/api/v1/admin/media/:mediaId',
    { preHandler: [requirePermission('courses.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Media library database is not configured.'
        );
      }

      const parsedParams = mediaIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid media asset ID.'
        );
      }

      const asset = await repo.getMediaAssetById(parsedParams.data.mediaId);
      if (!asset) {
        return sendError(
          request,
          reply,
          404,
          'MEDIA_NOT_FOUND',
          'Media asset metadata not found.'
        );
      }

      return reply.code(200).send({
        asset,
        storageStatus: app.courseManagement.storage.getStatus(),
      });
    }
  );

  // POST /api/v1/admin/media/metadata
  app.post(
    '/api/v1/admin/media/metadata',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('courses.media.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Media library database is not configured.'
        );
      }

      const parsed = createMediaMetadataSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid media metadata payload.'
        );
      }

      const body = parsed.data;
      const now = app.auth.now();
      const storageProvider = app.courseManagement.storage.getProviderKey();

      try {
        const asset = await repo.createMediaAssetMetadata({
          courseId: body.courseId,
          moduleNumber: body.moduleNumber,
          assetRole: body.assetRole,
          fileName: body.fileName,
          mimeType: body.mimeType,
          fileSizeBytes: body.fileSizeBytes,
          storageProvider,
          storageObjectKey: body.storageObjectKey,
          publicUrl:
            body.accessClassification === 'public_marketing'
              ? body.publicUrl
              : null,
          accessClassification: body.accessClassification,
          altText: body.altText,
          actorUserId: auth.userId,
          now,
          onAudit: async (created, tx) => {
            await app.audit.record(
              {
                action: 'media.metadata_created',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'course_media',
                resourceId: created.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  assetRole: created.assetRole,
                  mimeType: created.mimeType,
                  storageProvider: created.storageProvider,
                  accessClassification: created.accessClassification,
                  courseId: created.courseId,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          },
        });
        return reply.code(201).send({
          asset,
          storageStatus: app.courseManagement.storage.getStatus(),
        });
      } catch (err) {
        if (err instanceof CourseRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );
}

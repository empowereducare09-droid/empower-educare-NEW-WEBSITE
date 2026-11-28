import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — ACTIVE SESSION MANAGEMENT ROUTES (PHASE A1.5)
 *
 * Endpoints:
 * - GET  /api/v1/admin/sessions
 * - POST /api/v1/admin/sessions/:sessionId/revoke
 *
 * SECURITY GUARANTEES:
 * - Never returns raw session tokens or SHA-256 token hashes.
 * - Current session revocation is routed through POST /api/v1/auth/logout so the
 *   host-only cookie is cleared cleanly.
 * - Non-Owners cannot revoke sessions belonging to an OWNER account.
 * - Revocation takes effect immediately in PostgreSQL and is critically audited.
 */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const listSessionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  userId: z.string().trim().regex(UUID_REGEX, 'Invalid user ID.').optional(),
  status: z.enum(['active', 'expired', 'revoked', 'all']).default('active'),
});

const sessionIdParamsSchema = z.object({
  sessionId: z.string().trim().regex(UUID_REGEX, 'Invalid session ID.'),
});

function setNoStoreHeaders(reply: FastifyReply): void {
  reply.header('Cache-Control', 'no-store');
  reply.header('Pragma', 'no-cache');
}

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: 400 | 403 | 404 | 503,
  code: string,
  message: string
) {
  setNoStoreHeaders(reply);
  return reply.code(statusCode).send({
    error: {
      code,
      message,
      requestId: request.id,
    },
  });
}

export async function adminSessionsRoutes(app: FastifyInstance): Promise<void> {
  const requireCriticalAudit = (): boolean =>
    app.audit.isConfigured || app.auth.env.APP_ENV !== 'local';

  /**
   * GET /api/v1/admin/sessions
   */
  app.get(
    '/api/v1/admin/sessions',
    {
      preHandler: [requirePermission('admins.view')],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const repo = app.adminManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Session management service is currently unavailable.'
        );
      }

      const parsed = listSessionsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid query parameters.'
        );
      }

      const result = await repo.listSessions({
        page: parsed.data.page,
        pageSize: parsed.data.pageSize,
        userId: parsed.data.userId,
        status: parsed.data.status,
        now: app.auth.now(),
      });

      return reply.code(200).send({
        ...result,
        items: result.items.map((item) => ({
          ...item,
          isCurrentSession: item.id === auth.sessionId,
        })),
      });
    }
  );

  /**
   * POST /api/v1/admin/sessions/:sessionId/revoke
   */
  app.post(
    '/api/v1/admin/sessions/:sessionId/revoke',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('admins.manage'),
      ],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const repo = app.adminManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Session management service is currently unavailable.'
        );
      }

      const parsedParams = sessionIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid session ID.'
        );
      }

      // Direct callers to use the logout flow for their own active session so cookies clear cleanly.
      if (parsedParams.data.sessionId === auth.sessionId) {
        return sendError(
          request,
          reply,
          400,
          'USE_LOGOUT_FOR_CURRENT_SESSION',
          'Use the Logout action to revoke your own active session.'
        );
      }

      const currentTime = app.auth.now();
      const targetSession = await repo.getSessionById(
        parsedParams.data.sessionId,
        currentTime
      );
      if (!targetSession) {
        return sendError(
          request,
          reply,
          404,
          'SESSION_NOT_FOUND',
          'Session was not found.'
        );
      }

      if (
        targetSession.adminRoles.includes('OWNER') &&
        !auth.roles.includes('OWNER')
      ) {
        return sendError(
          request,
          reply,
          403,
          'OWNER_PROTECTED',
          'Only an active Owner may revoke an Owner session.'
        );
      }

      const revoked = await repo.revokeSessionById({
        sessionId: targetSession.id,
        reason: 'admin_revoked_session',
        now: currentTime,
        onAudit: async (revokedSession, tx) => {
          await app.audit.record(
            {
              action: 'auth.session_revoked',
              actor: {
                userId: auth.userId,
                firebaseUid: auth.firebaseUid,
                roles: auth.roles,
              },
              resourceType: 'auth_session',
              resourceId: revokedSession.id,
              outcome: 'success',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              occurredAt: currentTime,
              metadata: {
                revocationReason: 'admin_revoked_session',
                sessionState: revokedSession.state,
                scope: 'single',
              },
            },
            { tx, critical: requireCriticalAudit() }
          );
        },
      });

      if (!revoked) {
        return sendError(
          request,
          reply,
          404,
          'SESSION_NOT_FOUND',
          'Session was not found.'
        );
      }

      return reply.code(200).send({
        session: {
          ...revoked,
          isCurrentSession: false,
        },
      });
    }
  );
}

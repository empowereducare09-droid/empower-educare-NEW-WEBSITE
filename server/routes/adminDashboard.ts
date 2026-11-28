import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { requirePermission } from '../auth/rbac.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — DASHBOARD OVERVIEW ROUTE (PHASE A1.5)
 *
 * GET /api/v1/admin/overview
 * Returns real PostgreSQL-derived administrative counts and recent audit streams
 * scoped to the caller's server-side RBAC permissions (zero dummy metrics).
 */

function setNoStoreHeaders(reply: FastifyReply): void {
  reply.header('Cache-Control', 'no-store');
  reply.header('Pragma', 'no-cache');
}

function sendSafeError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: 503,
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

export async function adminDashboardRoutes(
  app: FastifyInstance
): Promise<void> {
  app.get(
    '/api/v1/admin/overview',
    {
      preHandler: [requirePermission('dashboard.view')],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const repo = app.adminManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendSafeError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Administrative data service is currently unavailable.'
        );
      }

      const canViewAdmins = auth.permissions.has('admins.view');
      const canViewRoles = auth.permissions.has('roles.view');
      const canViewAudit =
        auth.permissions.has('admins.view') ||
        auth.permissions.has('settings.view');

      const overview = await repo.getOverview({
        now: app.auth.now(),
        includeAuditStreams: canViewAudit,
      });

      return reply.code(200).send({
        counts: {
          totalAdmins: canViewAdmins ? overview.counts.totalAdmins : null,
          activeAdmins: canViewAdmins ? overview.counts.activeAdmins : null,
          pendingAdmins: canViewAdmins ? overview.counts.pendingAdmins : null,
          suspendedAdmins: canViewAdmins
            ? overview.counts.suspendedAdmins
            : null,
          disabledAdmins: canViewAdmins ? overview.counts.disabledAdmins : null,
          availableRoles: canViewRoles ? overview.counts.availableRoles : null,
          activeSessions: canViewAdmins ? overview.counts.activeSessions : null,
        },
        access: {
          canViewAdmins,
          canManageAdmins: auth.permissions.has('admins.manage'),
          canViewRoles,
          canManageRoles: auth.permissions.has('roles.manage'),
          canViewAudit,
        },
        recentSecurityEvents: canViewAudit ? overview.recentSecurityEvents : [],
        recentAdminActivities: canViewAudit
          ? overview.recentAdminActivities
          : [],
      });
    }
  );
}

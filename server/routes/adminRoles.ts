import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AdminRepositoryConflictError } from '../admin/adminRepository.js';
import {
  assertCanModifyRoleDefinition,
  RbacGovernanceError,
  requirePermission,
} from '../auth/rbac.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — ROLE & PERMISSION MANAGEMENT ROUTES (PHASE A1.5)
 *
 * Endpoints:
 * - GET /api/v1/admin/roles
 * - GET /api/v1/admin/roles/:roleId
 * - GET /api/v1/admin/permissions
 * - PUT /api/v1/admin/roles/:roleId/permissions
 *
 * GOVERNANCE GUARANTEES:
 * - Preserves all 7 system-managed roles and 15 canonical permission identifiers.
 * - Custom role creation and system role deletion are intentionally NOT exposed.
 * - System-managed role permission updates require active OWNER authority and
 *   cannot strip core governance permissions from the OWNER role.
 * - All permission changes are validated, transactional, and critically audited.
 */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PROTECTED_OWNER_PERMISSIONS = [
  'dashboard.view',
  'admins.view',
  'admins.manage',
  'roles.view',
  'roles.manage',
] as const;

const roleIdParamsSchema = z.object({
  roleId: z.string().trim().regex(UUID_REGEX, 'Invalid role ID.'),
});

const updateRolePermissionsBodySchema = z
  .object({
    permissions: z
      .array(
        z
          .string()
          .trim()
          .regex(
            /^[a-z0-9_]+(\.[a-z0-9_]+){1,2}$/,
            'Invalid permission identifier.'
          )
      )
      .max(100),
  })
  .strict();

function setNoStoreHeaders(reply: FastifyReply): void {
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
  setNoStoreHeaders(reply);
  return reply.code(statusCode).send({
    error: {
      code,
      message,
      requestId: request.id,
    },
  });
}

export async function adminRolesRoutes(app: FastifyInstance): Promise<void> {
  const requireCriticalAudit = (): boolean =>
    app.audit.isConfigured || app.auth.env.APP_ENV !== 'local';

  /**
   * GET /api/v1/admin/roles
   */
  app.get(
    '/api/v1/admin/roles',
    {
      preHandler: [requirePermission('roles.view')],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const repo = app.adminManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Role management service is currently unavailable.'
        );
      }

      const roles = await repo.listRoles();
      return reply.code(200).send({
        roles,
        customRolesSupported: false,
      });
    }
  );

  /**
   * GET /api/v1/admin/roles/:roleId
   */
  app.get(
    '/api/v1/admin/roles/:roleId',
    {
      preHandler: [requirePermission('roles.view')],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const repo = app.adminManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Role management service is currently unavailable.'
        );
      }

      const parsed = roleIdParamsSchema.safeParse(request.params);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid role ID.'
        );
      }

      const role = await repo.getRoleById(parsed.data.roleId);
      if (!role) {
        return sendError(
          request,
          reply,
          404,
          'ROLE_NOT_FOUND',
          'Role was not found.'
        );
      }

      return reply.code(200).send({ role });
    }
  );

  /**
   * GET /api/v1/admin/permissions
   */
  app.get(
    '/api/v1/admin/permissions',
    {
      preHandler: [requirePermission('roles.view')],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const repo = app.adminManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Permission catalogue service is currently unavailable.'
        );
      }

      const permissions = await repo.listPermissions();
      return reply.code(200).send({ permissions });
    }
  );

  /**
   * PUT /api/v1/admin/roles/:roleId/permissions
   * Updates role-to-permission assignments with strict OWNER/system-role governance.
   */
  app.put(
    '/api/v1/admin/roles/:roleId/permissions',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('roles.manage'),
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
          'Role management service is currently unavailable.'
        );
      }

      const parsedParams = roleIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid role ID.'
        );
      }

      const parsedBody = updateRolePermissionsBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid permissions payload.'
        );
      }

      const existingRole = await repo.getRoleById(parsedParams.data.roleId);
      if (!existingRole) {
        return sendError(
          request,
          reply,
          404,
          'ROLE_NOT_FOUND',
          'Role was not found.'
        );
      }

      // Enforce system-role governance (only active OWNER may update system-managed roles).
      try {
        assertCanModifyRoleDefinition({
          actor: {
            userId: auth.userId,
            roles: auth.roles,
            permissions: auth.permissions,
          },
          roleKey: existingRole.roleKey,
          isSystemManaged: existingRole.isSystemManaged,
          operation: 'update_permissions',
        });
      } catch (err) {
        if (err instanceof RbacGovernanceError) {
          return sendError(request, reply, 403, err.code, err.message);
        }
        throw err;
      }

      const allPermissions = await repo.listPermissions();
      const validPermKeys = new Set(allPermissions.map((p) => p.permissionKey));
      const nextPermissions = [...new Set(parsedBody.data.permissions)];

      for (const permKey of nextPermissions) {
        if (!validPermKeys.has(permKey)) {
          return sendError(
            request,
            reply,
            400,
            'INVALID_PERMISSION',
            `Unknown permission identifier: ${permKey}.`
          );
        }
      }

      // Prevent removing core governance permissions from the OWNER role.
      if (existingRole.roleKey === 'OWNER') {
        const nextSet = new Set(nextPermissions);
        const missingProtected = PROTECTED_OWNER_PERMISSIONS.filter(
          (key) => !nextSet.has(key)
        );
        if (missingProtected.length > 0) {
          return sendError(
            request,
            reply,
            409,
            'SYSTEM_ROLE_PROTECTED',
            `Core governance permissions cannot be removed from OWNER: ${missingProtected.join(', ')}.`
          );
        }
      }

      const prevSet = new Set(existingRole.permissions);
      const nextSet = new Set(nextPermissions);
      const added = nextPermissions.filter((p) => !prevSet.has(p));
      const removed = existingRole.permissions.filter((p) => !nextSet.has(p));

      const currentTime = app.auth.now();
      try {
        const updatedRole = await repo.replaceRolePermissions({
          roleId: existingRole.id,
          permissionKeys: nextPermissions,
          now: currentTime,
          onAudit: async (savedRole, tx) => {
            for (const permissionKey of added) {
              await app.audit.record(
                {
                  action: 'rbac.permission_changed',
                  actor: {
                    userId: auth.userId,
                    firebaseUid: auth.firebaseUid,
                    roles: auth.roles,
                  },
                  resourceType: 'admin_role',
                  resourceId: savedRole.id,
                  outcome: 'success',
                  requestId: request.id,
                  ipAddress: request.ip,
                  userAgent: request.headers['user-agent'],
                  occurredAt: currentTime,
                  metadata: {
                    roleKey: savedRole.roleKey,
                    permissionKey,
                    changeType: 'added',
                  },
                },
                { tx, critical: requireCriticalAudit() }
              );
            }
            for (const permissionKey of removed) {
              await app.audit.record(
                {
                  action: 'rbac.permission_changed',
                  actor: {
                    userId: auth.userId,
                    firebaseUid: auth.firebaseUid,
                    roles: auth.roles,
                  },
                  resourceType: 'admin_role',
                  resourceId: savedRole.id,
                  outcome: 'success',
                  requestId: request.id,
                  ipAddress: request.ip,
                  userAgent: request.headers['user-agent'],
                  occurredAt: currentTime,
                  metadata: {
                    roleKey: savedRole.roleKey,
                    permissionKey,
                    changeType: 'removed',
                  },
                },
                { tx, critical: requireCriticalAudit() }
              );
            }
          },
        });

        return reply.code(200).send({ role: updatedRole });
      } catch (err) {
        if (err instanceof AdminRepositoryConflictError) {
          return sendError(request, reply, 400, err.code, err.message);
        }
        throw err;
      }
    }
  );
}

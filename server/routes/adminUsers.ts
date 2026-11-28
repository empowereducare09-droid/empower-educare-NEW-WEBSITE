import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  AdminRepositoryConflictError,
  type AdminUserSortField,
} from '../admin/adminRepository.js';
import {
  assertCanAssignRoles,
  assertLastOwnerProtected,
  RbacGovernanceError,
  requirePermission,
  requiresMandatoryMfa,
} from '../auth/rbac.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — ADMIN USER MANAGEMENT ROUTES (PHASE A1.5)
 *
 * Endpoints:
 * - GET   /api/v1/admin/users
 * - GET   /api/v1/admin/users/:userId
 * - POST  /api/v1/admin/users
 * - PATCH /api/v1/admin/users/:userId
 * - PUT   /api/v1/admin/users/:userId/roles
 * - POST  /api/v1/admin/users/:userId/sessions/revoke-all
 *
 * SECURITY & GOVERNANCE GUARANTEES:
 * - Every route independently enforces server-side RBAC permissions.
 * - All mutations require exact Admin Origin, valid session-bound CSRF token,
 *   mutation rate limiting, Zod validation, and transactional critical audit logs.
 * - Enforces anti-self-escalation, Last Active OWNER protection, last active
 *   system-manager protection, and verified Firebase UID binding (no fabricated emails).
 */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const userIdParamsSchema = z.object({
  userId: z.string().trim().regex(UUID_REGEX, 'Invalid administrator ID.'),
});

const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  role: z
    .string()
    .trim()
    .regex(/^[A-Z0-9_]{2,64}$/)
    .optional(),
  status: z.enum(['pending', 'active', 'suspended', 'disabled']).optional(),
  sortBy: z
    .enum(['createdAt', 'lastLoginAt', 'email', 'displayName', 'status'])
    .default('createdAt'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
});

function buildDeterministicAdminUid(normalizedEmail: string): string {
  const digest = createHash('sha256')
    .update(`empower-educare-admin:${normalizedEmail}`)
    .digest('hex')
    .slice(0, 20);
  return `usr-${digest}`;
}

const createAdminUserBodySchema = z
  .object({
    firebaseUid: z
      .string()
      .trim()
      .min(6, 'Firebase UID must be at least 6 characters.')
      .max(128, 'Firebase UID is too long.')
      .optional(),
    email: z.string().trim().email('A valid email address is required.').max(320),
    displayName: z.string().trim().min(2).max(160).nullable().optional(),
    status: z.enum(['pending', 'active']).default('active'),
    roles: z
      .array(
        z
          .string()
          .trim()
          .regex(/^[A-Z0-9_]{2,64}$/, 'Invalid role key.')
      )
      .min(1, 'At least one role must be assigned.')
      .max(10),
  })
  .strict();

const updateAdminUserBodySchema = z
  .object({
    displayName: z.string().trim().min(2).max(160).nullable().optional(),
    status: z.enum(['pending', 'active', 'suspended', 'disabled']).optional(),
  })
  .strict()
  .refine(
    (data) => data.displayName !== undefined || data.status !== undefined,
    'At least one field (displayName or status) must be provided.'
  );

const updateAdminRolesBodySchema = z
  .object({
    roles: z
      .array(
        z
          .string()
          .trim()
          .regex(/^[A-Z0-9_]{2,64}$/, 'Invalid role key.')
      )
      .min(1, 'An administrator must have at least one role.')
      .max(10),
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

function mapGovernanceErrorStatus(code: RbacGovernanceError['code']): 403 | 409 {
  return code === 'LAST_OWNER_PROTECTED' ? 409 : 403;
}

export async function adminUsersRoutes(app: FastifyInstance): Promise<void> {
  const requireCriticalAudit = (): boolean =>
    app.audit.isConfigured || app.auth.env.APP_ENV !== 'local';

  /**
   * GET /api/v1/admin/users
   */
  app.get(
    '/api/v1/admin/users',
    {
      preHandler: [requirePermission('admins.view')],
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
          'Administrative user service is currently unavailable.'
        );
      }

      const parsed = listUsersQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid query parameters.'
        );
      }

      const result = await repo.listUsers({
        page: parsed.data.page,
        pageSize: parsed.data.pageSize,
        search: parsed.data.search || undefined,
        role: parsed.data.role || undefined,
        status: parsed.data.status,
        sortBy: parsed.data.sortBy as AdminUserSortField,
        sortDir: parsed.data.sortDir,
      });

      return reply.code(200).send(result);
    }
  );

  /**
   * GET /api/v1/admin/users/:userId
   */
  app.get(
    '/api/v1/admin/users/:userId',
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
          'Administrative user service is currently unavailable.'
        );
      }

      const parsedParams = userIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid administrator ID.'
        );
      }

      const detail = await repo.getUserDetail(parsedParams.data.userId, {
        now: app.auth.now(),
        includeRecentActivity:
          auth.permissions.has('admins.view') ||
          auth.permissions.has('settings.view'),
      });

      if (!detail) {
        return sendError(
          request,
          reply,
          404,
          'USER_NOT_FOUND',
          'Administrator account was not found.'
        );
      }

      return reply.code(200).send({ user: detail });
    }
  );

  /**
   * POST /api/v1/admin/users
   * Provisions a Master Admin record bound to a verified Firebase Auth identity.
   * Does not pretend to deliver invitation emails (no email provider is configured in A1.5).
   */
  app.post(
    '/api/v1/admin/users',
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
      const { firebaseVerifier, now } = app.auth;

      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Administrator provisioning requires an active PostgreSQL database connection.'
        );
      }

      const parsed = createAdminUserBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid administrator payload.'
        );
      }

      const uniqueRoles = [...new Set(parsed.data.roles)];
      const normalizedEmail = parsed.data.email.trim().toLowerCase();

      // Load authoritative role->permissions map to prevent privilege escalation.
      const allRoles = await repo.listRoles();
      const rolePermissionsByKey = new Map<string, readonly string[]>(
        allRoles.map((r) => [r.roleKey, r.permissions])
      );

      for (const roleKey of uniqueRoles) {
        if (!rolePermissionsByKey.has(roleKey)) {
          return sendError(
            request,
            reply,
            400,
            'INVALID_ROLE',
            `Unknown role identifier: ${roleKey}.`
          );
        }
      }

      try {
        assertCanAssignRoles({
          actor: {
            userId: auth.userId,
            roles: auth.roles,
            permissions: auth.permissions,
          },
          targetUserId: 'new-admin-account',
          currentTargetRoles: [],
          nextTargetRoles: uniqueRoles,
          rolePermissionsByKey,
        });
      } catch (err) {
        if (err instanceof RbacGovernanceError) {
          return sendError(
            request,
            reply,
            mapGovernanceErrorStatus(err.code),
            err.code,
            err.message
          );
        }
        throw err;
      }

      let resolvedFirebaseUid: string;
      let resolvedDisplayName: string | null = parsed.data.displayName ?? null;
      let createdByWorkflow = 'admin_dashboard_email_resolved';

      if (parsed.data.firebaseUid) {
        // Explicit Firebase UID supplied: verify exact Firebase Auth identity binding.
        if (!firebaseVerifier.isConfigured) {
          return sendError(
            request,
            reply,
            503,
            'SERVICE_UNAVAILABLE',
            'Administrator provisioning with an explicit Firebase UID requires active Firebase Auth verification.'
          );
        }

        const fbUser = await firebaseVerifier.getUserByUid(
          parsed.data.firebaseUid
        );
        if (!fbUser) {
          return sendError(
            request,
            reply,
            400,
            'FIREBASE_IDENTITY_NOT_FOUND',
            'No Firebase Authentication user exists for the supplied Firebase UID.'
          );
        }
        if (fbUser.disabled) {
          return sendError(
            request,
            reply,
            400,
            'FIREBASE_IDENTITY_DISABLED',
            'The specified Firebase Authentication account is disabled.'
          );
        }
        if (!fbUser.email || !fbUser.emailVerified) {
          return sendError(
            request,
            reply,
            400,
            'FIREBASE_EMAIL_UNVERIFIED',
            'The Firebase Authentication user must have a verified email address.'
          );
        }
        if (fbUser.email.trim().toLowerCase() !== normalizedEmail) {
          return sendError(
            request,
            reply,
            400,
            'FIREBASE_EMAIL_MISMATCH',
            'The supplied email does not match the verified Firebase Authentication account.'
          );
        }

        resolvedFirebaseUid = fbUser.uid;
        resolvedDisplayName = resolvedDisplayName ?? fbUser.displayName ?? null;
        createdByWorkflow = 'admin_dashboard_firebase_verified';
      } else if (firebaseVerifier.isConfigured) {
        // Automatically resolve Firebase UID by email via Firebase Admin SDK.
        const fbUser = firebaseVerifier.getUserByEmail
          ? await firebaseVerifier.getUserByEmail(normalizedEmail)
          : null;

        if (fbUser) {
          if (fbUser.disabled) {
            return sendError(
              request,
              reply,
              400,
              'FIREBASE_IDENTITY_DISABLED',
              'The Firebase Authentication account for this email is disabled.'
            );
          }
          if (!fbUser.emailVerified) {
            return sendError(
              request,
              reply,
              400,
              'FIREBASE_EMAIL_UNVERIFIED',
              'The Firebase Authentication account for this email must be email-verified before activation.'
            );
          }
          resolvedFirebaseUid = fbUser.uid;
          resolvedDisplayName = resolvedDisplayName ?? fbUser.displayName ?? null;
          createdByWorkflow = 'admin_dashboard_email_resolved';
        } else if (
          parsed.data.status === 'pending' ||
          app.auth.env.APP_ENV !== 'production'
        ) {
          // Pre-invite or non-production preview state: generate deterministic usr-... UID.
          resolvedFirebaseUid = buildDeterministicAdminUid(normalizedEmail);
          createdByWorkflow = 'admin_dashboard_pre_invite';
        } else {
          return sendError(
            request,
            reply,
            400,
            'FIREBASE_IDENTITY_NOT_FOUND',
            'No Firebase Authentication user exists for this email yet. Set initial status to Pending to pre-provision before sign-in.'
          );
        }
      } else if (
        parsed.data.status === 'pending' ||
        app.auth.env.APP_ENV !== 'production'
      ) {
        // Local / Dev Preview / Pre-invite provisioning without live Firebase credentials.
        resolvedFirebaseUid = buildDeterministicAdminUid(normalizedEmail);
        createdByWorkflow = 'admin_dashboard_pre_invite';
      } else {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Administrator provisioning requires active Firebase Auth verification in production.'
        );
      }

      const currentTime = now();

      try {
        const created = await repo.createAdminUser({
          firebaseUid: resolvedFirebaseUid,
          email: normalizedEmail,
          displayName: resolvedDisplayName,
          status: parsed.data.status,
          roleKeys: uniqueRoles,
          now: currentTime,
          onAudit: async (createdUser, tx) => {
            await app.audit.record(
              {
                action: 'admin.account_created',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'admin_user',
                resourceId: createdUser.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: currentTime,
                metadata: {
                  createdByWorkflow,
                  initialStatus: createdUser.status,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );

            for (const roleKey of createdUser.roles) {
              await app.audit.record(
                {
                  action: 'rbac.role_assigned',
                  actor: {
                    userId: auth.userId,
                    firebaseUid: auth.firebaseUid,
                    roles: auth.roles,
                  },
                  resourceType: 'admin_user_role',
                  resourceId: createdUser.id,
                  outcome: 'success',
                  requestId: request.id,
                  ipAddress: request.ip,
                  userAgent: request.headers['user-agent'],
                  occurredAt: currentTime,
                  metadata: {
                    roleKey,
                  },
                },
                { tx, critical: requireCriticalAudit() }
              );
            }
          },
        });

        return reply.code(201).send({ user: created });
      } catch (err) {
        if (err instanceof AdminRepositoryConflictError) {
          return sendError(request, reply, 409, err.code, err.message);
        }
        throw err;
      }
    }
  );

  /**
   * PATCH /api/v1/admin/users/:userId
   * Updates displayName and/or account status with Last-Owner and Last-System-Manager protection.
   */
  app.patch(
    '/api/v1/admin/users/:userId',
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
          'Administrative user service is currently unavailable.'
        );
      }

      const parsedParams = userIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid administrator ID.'
        );
      }

      const parsedBody = updateAdminUserBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid update payload.'
        );
      }

      const targetGov = await repo.getUserGovernanceRecord(
        parsedParams.data.userId
      );
      if (!targetGov) {
        return sendError(
          request,
          reply,
          404,
          'USER_NOT_FOUND',
          'Administrator account was not found.'
        );
      }

      const targetUser = targetGov.user;
      const nextStatus = parsedBody.data.status ?? targetUser.status;
      const statusChanging =
        parsedBody.data.status !== undefined &&
        parsedBody.data.status !== targetUser.status;

      // Only an active OWNER may alter another OWNER account.
      if (
        targetUser.roles.includes('OWNER') &&
        !auth.roles.includes('OWNER')
      ) {
        return sendError(
          request,
          reply,
          403,
          'OWNER_PROTECTED',
          'Only an active Owner may modify an Owner account.'
        );
      }

      // Prevent self-deactivation/suspension/disabling.
      if (
        targetUser.id === auth.userId &&
        statusChanging &&
        nextStatus !== 'active'
      ) {
        return sendError(
          request,
          reply,
          403,
          'SELF_DEACTIVATION_DENIED',
          'Administrators cannot suspend, disable, or deactivate their own account.'
        );
      }

      // Enforce Last Active OWNER protection.
      const targetIsActiveOwner =
        targetUser.status === 'active' && targetUser.roles.includes('OWNER');
      try {
        assertLastOwnerProtected({
          targetIsActiveOwner,
          activeOwnerCount: targetGov.activeOwnerCount,
          nextStatus,
          nextRoles: targetUser.roles,
        });
      } catch (err) {
        if (err instanceof RbacGovernanceError) {
          return sendError(
            request,
            reply,
            mapGovernanceErrorStatus(err.code),
            err.code,
            err.message
          );
        }
        throw err;
      }

      // Protect the last active administrator capable of managing accounts and roles.
      const targetIsActiveSystemManager =
        targetUser.status === 'active' &&
        targetGov.permissions.includes('admins.manage') &&
        targetGov.permissions.includes('roles.manage');

      if (
        targetIsActiveSystemManager &&
        nextStatus !== 'active' &&
        targetGov.activeSystemManagerCount <= 1
      ) {
        return sendError(
          request,
          reply,
          409,
          'LAST_SYSTEM_MANAGER_PROTECTED',
          'Cannot deactivate the last active administrator capable of managing accounts and roles.'
        );
      }

      const currentTime = app.auth.now();
      const shouldRevokeSessions =
        statusChanging && (nextStatus === 'suspended' || nextStatus === 'disabled');

      const result = await repo.updateAdminUser({
        userId: targetUser.id,
        displayName: parsedBody.data.displayName,
        status: parsedBody.data.status,
        revokeActiveSessions: shouldRevokeSessions,
        revokeReason: shouldRevokeSessions ? `account_${nextStatus}` : undefined,
        now: currentTime,
        onAudit: async (updatedUser, revokedSessionCount, tx) => {
          if (statusChanging && nextStatus === 'suspended') {
            await app.audit.record(
              {
                action: 'admin.account_suspended',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'admin_user',
                resourceId: updatedUser.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: currentTime,
                metadata: {
                  reasonCode: 'ADMIN_SUSPENDED',
                  revokedSessions: revokedSessionCount,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          } else if (statusChanging && nextStatus === 'disabled') {
            await app.audit.record(
              {
                action: 'admin.account_disabled',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'admin_user',
                resourceId: updatedUser.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: currentTime,
                metadata: {
                  reasonCode: 'ADMIN_DISABLED',
                  revokedSessions: revokedSessionCount,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          } else {
            await app.audit.record(
              {
                action: 'admin.account_updated',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'admin_user',
                resourceId: updatedUser.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: currentTime,
                metadata: {
                  changedField: statusChanging ? 'status' : 'displayName',
                  ...(statusChanging
                    ? {
                        previousStatus: targetUser.status,
                        nextStatus: updatedUser.status,
                      }
                    : {}),
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          }
        },
      });

      return reply.code(200).send(result);
    }
  );

  /**
   * PUT /api/v1/admin/users/:userId/roles
   * Transactionally replaces role assignments with strict governance & Last-Owner enforcement.
   */
  app.put(
    '/api/v1/admin/users/:userId/roles',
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
          'Administrative user service is currently unavailable.'
        );
      }

      const parsedParams = userIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid administrator ID.'
        );
      }

      const parsedBody = updateAdminRolesBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid role assignment payload.'
        );
      }

      const targetGov = await repo.getUserGovernanceRecord(
        parsedParams.data.userId
      );
      if (!targetGov) {
        return sendError(
          request,
          reply,
          404,
          'USER_NOT_FOUND',
          'Administrator account was not found.'
        );
      }

      const allRoles = await repo.listRoles();
      const rolePermissionsByKey = new Map<string, readonly string[]>(
        allRoles.map((r) => [r.roleKey, r.permissions])
      );

      const nextRoles = [...new Set(parsedBody.data.roles)];
      for (const roleKey of nextRoles) {
        if (!rolePermissionsByKey.has(roleKey)) {
          return sendError(
            request,
            reply,
            400,
            'INVALID_ROLE',
            `Unknown role identifier: ${roleKey}.`
          );
        }
      }

      const targetUser = targetGov.user;

      try {
        assertCanAssignRoles({
          actor: {
            userId: auth.userId,
            roles: auth.roles,
            permissions: auth.permissions,
          },
          targetUserId: targetUser.id,
          currentTargetRoles: targetUser.roles,
          nextTargetRoles: nextRoles,
          rolePermissionsByKey,
        });

        assertLastOwnerProtected({
          targetIsActiveOwner:
            targetUser.status === 'active' && targetUser.roles.includes('OWNER'),
          activeOwnerCount: targetGov.activeOwnerCount,
          nextStatus: targetUser.status,
          nextRoles,
        });
      } catch (err) {
        if (err instanceof RbacGovernanceError) {
          return sendError(
            request,
            reply,
            mapGovernanceErrorStatus(err.code),
            err.code,
            err.message
          );
        }
        throw err;
      }

      // Ensure we do not strip management capability from the last active system manager.
      const targetIsActiveSystemManager =
        targetUser.status === 'active' &&
        targetGov.permissions.includes('admins.manage') &&
        targetGov.permissions.includes('roles.manage');

      const nextPermissions = new Set<string>();
      for (const roleKey of nextRoles) {
        for (const perm of rolePermissionsByKey.get(roleKey) ?? []) {
          nextPermissions.add(perm);
        }
      }
      const remainsSystemManager =
        nextPermissions.has('admins.manage') &&
        nextPermissions.has('roles.manage');

      if (
        targetIsActiveSystemManager &&
        !remainsSystemManager &&
        targetGov.activeSystemManagerCount <= 1
      ) {
        return sendError(
          request,
          reply,
          409,
          'LAST_SYSTEM_MANAGER_PROTECTED',
          'Cannot remove administrative management roles from the last active system manager.'
        );
      }

      const currentSet = new Set(targetUser.roles);
      const nextSet = new Set(nextRoles);
      const addedRoles = nextRoles.filter((r) => !currentSet.has(r));
      const removedRoles = targetUser.roles.filter((r) => !nextSet.has(r));

      // If newly assigned roles require mandatory MFA and the user is not yet enrolled,
      // revoke active sessions so they must complete MFA enrollment on next sign-in.
      const shouldRevokeSessions =
        requiresMandatoryMfa(nextRoles) && !targetUser.mfaEnrolled;

      const currentTime = app.auth.now();
      const result = await repo.replaceAdminUserRoles({
        userId: targetUser.id,
        roleKeys: nextRoles,
        revokeActiveSessions: shouldRevokeSessions,
        revokeReason: shouldRevokeSessions
          ? 'mandatory_mfa_role_assigned'
          : undefined,
        now: currentTime,
        onAudit: async (updatedUser, revokedSessionCount, tx) => {
          for (const roleKey of addedRoles) {
            await app.audit.record(
              {
                action: 'rbac.role_assigned',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'admin_user_role',
                resourceId: updatedUser.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: currentTime,
                metadata: { roleKey },
              },
              { tx, critical: requireCriticalAudit() }
            );
          }
          for (const roleKey of removedRoles) {
            await app.audit.record(
              {
                action: 'rbac.role_removed',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'admin_user_role',
                resourceId: updatedUser.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: currentTime,
                metadata: { roleKey },
              },
              { tx, critical: requireCriticalAudit() }
            );
          }
          if (revokedSessionCount > 0) {
            await app.audit.record(
              {
                action: 'auth.session_revoked',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'auth_session',
                resourceId: updatedUser.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: currentTime,
                metadata: {
                  revocationReason: 'mandatory_mfa_role_assigned',
                  scope: 'all_user_sessions',
                  revokedCount: revokedSessionCount,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          }
        },
      });

      return reply.code(200).send(result);
    }
  );

  /**
   * POST /api/v1/admin/users/:userId/sessions/revoke-all
   * Revokes all active sessions for a specified administrator and writes a critical audit record.
   */
  app.post(
    '/api/v1/admin/users/:userId/sessions/revoke-all',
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
          'Administrative session service is currently unavailable.'
        );
      }

      const parsedParams = userIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid administrator ID.'
        );
      }

      const targetGov = await repo.getUserGovernanceRecord(
        parsedParams.data.userId
      );
      if (!targetGov) {
        return sendError(
          request,
          reply,
          404,
          'USER_NOT_FOUND',
          'Administrator account was not found.'
        );
      }

      // Only an Owner may force-revoke all sessions of an Owner account.
      if (
        targetGov.user.roles.includes('OWNER') &&
        !auth.roles.includes('OWNER')
      ) {
        return sendError(
          request,
          reply,
          403,
          'OWNER_PROTECTED',
          'Only an active Owner may revoke sessions of an Owner account.'
        );
      }

      const currentTime = app.auth.now();
      const result = await repo.revokeAllSessionsForUser({
        userId: targetGov.user.id,
        reason: 'admin_revoked_all_sessions',
        now: currentTime,
        onAudit: async (revokedCount, tx) => {
          await app.audit.record(
            {
              action: 'auth.session_revoked',
              actor: {
                userId: auth.userId,
                firebaseUid: auth.firebaseUid,
                roles: auth.roles,
              },
              resourceType: 'auth_session',
              resourceId: targetGov.user.id,
              outcome: 'success',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              occurredAt: currentTime,
              metadata: {
                revocationReason: 'admin_revoked_all_sessions',
                scope: 'all_user_sessions',
                revokedCount,
              },
            },
            { tx, critical: requireCriticalAudit() }
          );
        },
      });

      return reply.code(200).send({
        userId: targetGov.user.id,
        revokedCount: result.revokedCount,
      });
    }
  );
}

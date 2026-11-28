import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import {
  bootstrapInitialOwner,
  OwnerBootstrapError,
  REQUIRED_BOOTSTRAP_CONFIRMATION,
} from '../auth/bootstrap.js';
import type { FirebaseIdentityVerifier } from '../auth/firebase.js';
import {
  assertCanAssignRoles,
  assertCanModifyRoleDefinition,
  assertLastOwnerProtected,
  MANDATORY_MFA_ROLES,
  RbacGovernanceError,
  requireAnyPermission,
  requireAuthenticatedAdmin,
  requirePermission,
  requireRole,
  SYSTEM_PERMISSIONS,
  SYSTEM_ROLES,
} from '../auth/rbac.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  generateSessionToken,
  hashSessionToken,
  type AdminUserWithAuthorization,
  type AuthRepository,
  type CreateSessionInput,
  type SessionLookupResult,
} from '../auth/session.js';
import { parseEnv, type ServerEnv } from '../config/env.js';
import type { DatabaseClient } from '../db/client.js';
import type {
  AdminSessionRecord,
  AdminUserRecord,
} from '../db/schema/admin.js';

const TEST_ENV: ServerEnv = parseEnv({
  NODE_ENV: 'test',
  APP_ENV: 'local',
  API_PORT: '4000',
  API_HOST: '127.0.0.1',
  LOG_LEVEL: 'silent',
  CORS_ADMIN_ORIGIN: 'https://admin-test.example',
  CORS_PUBLIC_ORIGIN: 'https://public-test.example',
  FIREBASE_PROJECT_ID: 'empower-educare-test',
  MFA_ENCRYPTION_KEY:
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
});

function createHealthyDbStub(): DatabaseClient {
  return {
    pool: {} as DatabaseClient['pool'],
    db: {} as DatabaseClient['db'],
    async checkHealth() {
      return { ok: true, latencyMs: 1 };
    },
    async withTransaction(fn) {
      return fn({} as Parameters<Parameters<DatabaseClient['withTransaction']>[0]>[0]);
    },
    async close() {
      return undefined;
    },
  };
}

class MockRbacRepository implements AuthRepository {
  readonly users = new Map<
    string,
    { user: AdminUserRecord; roles: string[]; permissions: string[] }
  >();
  readonly sessions = new Map<string, AdminSessionRecord>();

  seedActiveSession(options: {
    readonly roles: string[];
    readonly permissions: string[];
    readonly status?: AdminUserRecord['status'];
    readonly mfaEnrolled?: boolean;
    readonly mfaVerifiedAt?: Date | null;
    readonly sessionState?: AdminSessionRecord['state'];
  }): { userId: string; rawToken: string; sessionId: string } {
    const now = new Date('2026-11-23T12:00:00.000Z');
    const userId = randomUUID();
    const user: AdminUserRecord = {
      id: userId,
      firebaseUid: `fb-${userId.slice(0, 8)}`,
      email: `user-${userId.slice(0, 6)}@empowereducare.example`,
      displayName: 'RBAC User',
      status: options.status ?? 'active',
      mfaEnrolled: options.mfaEnrolled ?? true,
      mfaSecretEncrypted: 'v1:encrypted',
      mfaPendingSecretEncrypted: null,
      mfaEnrolledAt: now,
      mfaRecoveryCodeHashes: [],
      mfaLastTotpStep: null,
      isInitialOwnerBootstrap: false,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    this.users.set(userId, {
      user,
      roles: [...options.roles],
      permissions: [...options.permissions],
    });

    const rawToken = generateSessionToken();
    const sessionId = randomUUID();
    this.sessions.set(sessionId, {
      id: sessionId,
      adminUserId: userId,
      tokenHash: hashSessionToken(rawToken),
      state: options.sessionState ?? 'active',
      mfaVerifiedAt:
        options.mfaVerifiedAt !== undefined ? options.mfaVerifiedAt : now,
      createdAt: now,
      lastActivityAt: now,
      idleExpiresAt: new Date(now.getTime() + 30 * 60 * 1000),
      absoluteExpiresAt: new Date(now.getTime() + 8 * 60 * 60 * 1000),
      revokedAt: null,
      revokedReason: null,
      userAgentSummary: 'vitest',
    });

    return { userId, rawToken, sessionId };
  }

  async findAdminByFirebaseUid(
    firebaseUid: string
  ): Promise<AdminUserWithAuthorization | null> {
    for (const entry of this.users.values()) {
      if (entry.user.firebaseUid === firebaseUid) return entry;
    }
    return null;
  }

  async findAdminById(
    adminUserId: string
  ): Promise<AdminUserWithAuthorization | null> {
    return this.users.get(adminUserId) ?? null;
  }

  async findSessionByTokenHash(
    tokenHash: string
  ): Promise<SessionLookupResult | null> {
    for (const session of this.sessions.values()) {
      if (session.tokenHash === tokenHash) {
        const userWithAuth = this.users.get(session.adminUserId);
        if (!userWithAuth) return null;
        return { session: { ...session }, userWithAuth };
      }
    }
    return null;
  }

  async createSession(input: CreateSessionInput): Promise<AdminSessionRecord> {
    const record: AdminSessionRecord = {
      id: randomUUID(),
      adminUserId: input.adminUserId,
      tokenHash: input.tokenHash,
      state: input.state,
      mfaVerifiedAt: input.mfaVerifiedAt,
      createdAt: input.now,
      lastActivityAt: input.now,
      idleExpiresAt: input.idleExpiresAt,
      absoluteExpiresAt: input.absoluteExpiresAt,
      revokedAt: null,
      revokedReason: null,
      userAgentSummary: input.userAgentSummary,
    };
    this.sessions.set(record.id, record);
    return record;
  }

  async touchSession(
    sessionId: string,
    now: Date,
    nextIdleExpiresAt: Date
  ): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (s) {
      s.lastActivityAt = now;
      s.idleExpiresAt = nextIdleExpiresAt;
    }
  }

  async revokeSession(
    sessionId: string,
    now: Date,
    reason: string
  ): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (s && s.revokedAt === null) {
      s.revokedAt = now;
      s.revokedReason = reason;
    }
  }

  async revokeAllUserSessions(
    adminUserId: string,
    now: Date,
    reason: string
  ): Promise<void> {
    for (const s of this.sessions.values()) {
      if (s.adminUserId === adminUserId && s.revokedAt === null) {
        s.revokedAt = now;
        s.revokedReason = reason;
      }
    }
  }

  async rotateSession(options: {
    readonly oldSessionId: string;
    readonly revokeReason: string;
    readonly nextSession: CreateSessionInput;
  }): Promise<AdminSessionRecord> {
    await this.revokeSession(
      options.oldSessionId,
      options.nextSession.now,
      options.revokeReason
    );
    return this.createSession(options.nextSession);
  }

  async recordSuccessfulLogin(): Promise<void> {
    return undefined;
  }

  async savePendingMfaSecret(): Promise<void> {
    return undefined;
  }

  async activateMfaEnrollment(): Promise<void> {
    return undefined;
  }

  async updateRecoveryCodeHashes(): Promise<void> {
    return undefined;
  }
}

describe('Admin A1.3 RBAC Authorization, Governance Guards & Controlled Owner Bootstrap', () => {
  const appsToClose: FastifyInstance[] = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) {
        await app.close();
      }
    }
  });

  describe('System Role & Permission Catalogue', () => {
    it('defines all 7 system roles, 55 granular permissions (including Phase 2, Phase 3, Phase 4 Students/Finance, Phase 5 Academics, Phase 6 LMS & Phase 7 Exams/Certificates), and mandatory MFA roles', () => {
      expect(SYSTEM_ROLES.map((r) => r.roleKey)).toEqual([
        'OWNER',
        'SUPER_ADMIN',
        'ADMIN',
        'CONTENT_MANAGER',
        'COURSE_MANAGER',
        'ENQUIRY_MANAGER',
        'VIEWER',
      ]);
      expect(SYSTEM_PERMISSIONS.length).toBe(55);
      for (const perm of SYSTEM_PERMISSIONS) {
        expect(perm.permissionKey).toBe(`${perm.resource}.${perm.action}`);
        expect(perm.isSystemManaged).toBe(true);
      }
      const permKeys = new Set<string>(
        SYSTEM_PERMISSIONS.map((p) => p.permissionKey)
      );
      for (const expectedKey of [
        'courses.archive',
        'courses.pricing.view',
        'courses.pricing.manage',
        'courses.syllabus.manage',
        'courses.media.manage',
        'courses.history.view',
        'cms.view',
        'cms.update',
        'cms.publish',
        'cms.history.view',
        'crm.leads.view',
        'crm.leads.create',
        'crm.leads.update',
        'crm.leads.assign',
        'crm.followups.manage',
        'crm.leads.convert',
        'admissions.view',
        'admissions.create',
        'admissions.update',
        'students.view',
        'students.manage',
        'fees.view',
        'fees.collect',
        'fees.refund',
        'finance.view',
        'expenses.manage',
        'expenses.approve',
        'academics.view',
        'batches.manage',
        'attendance.mark',
        'attendance.view',
        'notices.manage',
        'lms.view',
        'lms.content.manage',
        'lms.assignments.grade',
        'materials.manage',
      ]) {
        expect(permKeys.has(expectedKey)).toBe(true);
      }
      expect([...MANDATORY_MFA_ROLES].sort()).toEqual([
        'ADMIN',
        'OWNER',
        'SUPER_ADMIN',
      ]);
    });
  });

  describe('Server-Side Fastify Authorization Hooks (Tests 23–26 & 35)', () => {
    it('denies authenticated user without permission, accepts correct permission, denies wrong role, denies suspended user, and blocks unauthenticated requests', async () => {
      const repo = new MockRbacRepository();
      const now = new Date('2026-11-23T12:05:00.000Z');

      const courseManager = repo.seedActiveSession({
        roles: ['COURSE_MANAGER'],
        permissions: ['dashboard.view', 'courses.view', 'courses.publish'],
        mfaEnrolled: false,
        mfaVerifiedAt: null,
      });

      const viewer = repo.seedActiveSession({
        roles: ['VIEWER'],
        permissions: ['dashboard.view', 'courses.view'],
        mfaEnrolled: false,
        mfaVerifiedAt: null,
      });

      const adminToSuspend = repo.seedActiveSession({
        roles: ['ADMIN'],
        permissions: ['dashboard.view', 'courses.publish'],
        mfaEnrolled: true,
        mfaVerifiedAt: now,
      });

      const app = await buildApp({
        env: TEST_ENV,
        databaseClient: createHealthyDbStub(),
        authRepository: repo,
        now: () => now,
      });
      appsToClose.push(app);

      app.get(
        '/__test/publish-course',
        { preHandler: [requirePermission('courses.publish')] },
        async () => ({ allowed: true })
      );
      app.get(
        '/__test/manage-any',
        {
          preHandler: [
            requireAnyPermission(['website.update', 'courses.publish']),
          ],
        },
        async () => ({ allowed: true })
      );
      app.get(
        '/__test/owner-only',
        { preHandler: [requireRole('OWNER')] },
        async () => ({ allowed: true })
      );
      app.get(
        '/__test/authenticated-only',
        { preHandler: [requireAuthenticatedAdmin] },
        async () => ({ allowed: true })
      );

      // 35. Unauthenticated request blocked with 401.
      const unauthRes = await app.inject({
        method: 'GET',
        url: '/__test/publish-course',
      });
      expect(unauthRes.statusCode).toBe(401);

      // 23. Authenticated user without permission denied (403 FORBIDDEN).
      const viewerDenied = await app.inject({
        method: 'GET',
        url: '/__test/publish-course',
        headers: {
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${viewer.rawToken}`,
        },
      });
      expect(viewerDenied.statusCode).toBe(403);
      expect(viewerDenied.json().error.code).toBe('FORBIDDEN');

      // 24. Correct permission accepted (both requirePermission and requireAnyPermission).
      const managerAllowed = await app.inject({
        method: 'GET',
        url: '/__test/publish-course',
        headers: {
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${courseManager.rawToken}`,
        },
      });
      expect(managerAllowed.statusCode).toBe(200);
      expect(managerAllowed.json().allowed).toBe(true);

      const managerAnyAllowed = await app.inject({
        method: 'GET',
        url: '/__test/manage-any',
        headers: {
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${courseManager.rawToken}`,
        },
      });
      expect(managerAnyAllowed.statusCode).toBe(200);

      // 25. Wrong role denied (COURSE_MANAGER cannot access OWNER-only route).
      const wrongRole = await app.inject({
        method: 'GET',
        url: '/__test/owner-only',
        headers: {
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${courseManager.rawToken}`,
        },
      });
      expect(wrongRole.statusCode).toBe(403);
      expect(wrongRole.json().error.code).toBe('FORBIDDEN');

      // 26. Suspended user denied immediately even with an existing active session cookie!
      const beforeSuspend = await app.inject({
        method: 'GET',
        url: '/__test/authenticated-only',
        headers: {
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${adminToSuspend.rawToken}`,
        },
      });
      expect(beforeSuspend.statusCode).toBe(200);

      // Suspend user in PostgreSQL store.
      repo.users.get(adminToSuspend.userId)!.user.status = 'suspended';

      const afterSuspend = await app.inject({
        method: 'GET',
        url: '/__test/authenticated-only',
        headers: {
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${adminToSuspend.rawToken}`,
        },
      });
      expect(afterSuspend.statusCode).toBe(401);
      // Session must also be revoked in DB upon suspended-user detection.
      expect(repo.sessions.get(adminToSuspend.sessionId)!.revokedAt).not.toBeNull();
    });
  });

  describe('Privilege Governance Guards (Tests 27–29)', () => {
    const rolePermsMap = new Map(
      SYSTEM_ROLES.map((r) => [r.roleKey, r.permissions])
    );

    it('27. enforces Last Owner protection against deletion, suspension, disabling, and role demotion', () => {
      // Last active Owner cannot be suspended, disabled, deleted, or demoted.
      for (const nextStatus of ['suspended', 'disabled', 'deleted'] as const) {
        expect(() =>
          assertLastOwnerProtected({
            targetIsActiveOwner: true,
            activeOwnerCount: 1,
            nextStatus,
            nextRoles: ['OWNER'],
          })
        ).toThrowError(RbacGovernanceError);
      }

      expect(() =>
        assertLastOwnerProtected({
          targetIsActiveOwner: true,
          activeOwnerCount: 1,
          nextStatus: 'active',
          nextRoles: ['SUPER_ADMIN'],
        })
      ).toThrowError(RbacGovernanceError);

      // Allowed cleanly when at least 2 active Owners exist.
      expect(() =>
        assertLastOwnerProtected({
          targetIsActiveOwner: true,
          activeOwnerCount: 2,
          nextStatus: 'suspended',
          nextRoles: ['OWNER'],
        })
      ).not.toThrow();
    });

    it('28. denies self-escalation, unauthorized Owner role assignment, and out-of-scope privilege escalation', () => {
      const superAdminActor = {
        userId: 'super-admin-1',
        roles: ['SUPER_ADMIN'],
        permissions: new Set(
          SYSTEM_ROLES.find((r) => r.roleKey === 'SUPER_ADMIN')!.permissions
        ),
      };

      const regularAdminActor = {
        userId: 'admin-1',
        roles: ['ADMIN'],
        permissions: new Set(
          SYSTEM_ROLES.find((r) => r.roleKey === 'ADMIN')!.permissions
        ),
      };

      // Self-escalation blocked even for SUPER_ADMIN.
      expect(() =>
        assertCanAssignRoles({
          actor: superAdminActor,
          targetUserId: 'super-admin-1',
          currentTargetRoles: ['SUPER_ADMIN'],
          nextTargetRoles: ['OWNER'],
          rolePermissionsByKey: rolePermsMap,
        })
      ).toThrowError(RbacGovernanceError);

      // Non-Owner (SUPER_ADMIN) cannot assign OWNER to another user.
      expect(() =>
        assertCanAssignRoles({
          actor: superAdminActor,
          targetUserId: 'other-user-2',
          currentTargetRoles: ['ADMIN'],
          nextTargetRoles: ['OWNER'],
          rolePermissionsByKey: rolePermsMap,
        })
      ).toThrowError(RbacGovernanceError);

      // Ordinary ADMIN cannot assign roles or escalate to SUPER_ADMIN.
      expect(() =>
        assertCanAssignRoles({
          actor: regularAdminActor,
          targetUserId: 'other-user-2',
          currentTargetRoles: ['VIEWER'],
          nextTargetRoles: ['SUPER_ADMIN'],
          rolePermissionsByKey: rolePermsMap,
        })
      ).toThrowError(RbacGovernanceError);

      // Active OWNER can legitimately assign SUPER_ADMIN to another user.
      const ownerActor = {
        userId: 'owner-1',
        roles: ['OWNER'],
        permissions: new Set(
          SYSTEM_ROLES.find((r) => r.roleKey === 'OWNER')!.permissions
        ),
      };
      expect(() =>
        assertCanAssignRoles({
          actor: ownerActor,
          targetUserId: 'other-user-2',
          currentTargetRoles: ['ADMIN'],
          nextTargetRoles: ['SUPER_ADMIN'],
          rolePermissionsByKey: rolePermsMap,
        })
      ).not.toThrow();
    });

    it('29. protects system-managed roles and system-managed permissions from tampering or deletion', () => {
      const superAdminActor = {
        userId: 'super-admin-1',
        roles: ['SUPER_ADMIN'],
        permissions: new Set(['roles.manage', 'roles.view']),
      };
      const ownerActor = {
        userId: 'owner-1',
        roles: ['OWNER'],
        permissions: new Set(['roles.manage', 'roles.view']),
      };

      // Non-Owner cannot modify system-managed role permissions.
      expect(() =>
        assertCanModifyRoleDefinition({
          actor: superAdminActor,
          roleKey: 'ADMIN',
          isSystemManaged: true,
          operation: 'update_permissions',
        })
      ).toThrowError(RbacGovernanceError);

      // Nobody (even Owner) may delete a system-managed role.
      expect(() =>
        assertCanModifyRoleDefinition({
          actor: ownerActor,
          roleKey: 'OWNER',
          isSystemManaged: true,
          operation: 'delete',
        })
      ).toThrowError(RbacGovernanceError);
    });
  });

  describe('Controlled Initial Owner Bootstrap Guards', () => {
    const unconfiguredFirebase: FirebaseIdentityVerifier = {
      isConfigured: false,
      projectId: null,
      async verifyIdToken() {
        throw new Error('unconfigured');
      },
      async getUserByUid() {
        return null;
      },
      async close() {
        return undefined;
      },
    };

    it('rejects missing confirmation, unconfigured Firebase, missing Firebase user, or unverified email before touching DB', async () => {
      const dummyDb = {} as DatabaseClient['db'];

      await expect(
        bootstrapInitialOwner({
          db: dummyDb,
          firebaseVerifier: unconfiguredFirebase,
          input: {
            firebaseUid: 'uid-1',
            email: 'owner@empowereducare.example',
            confirmation: 'WRONG_CONFIRMATION',
          },
        })
      ).rejects.toMatchObject({
        name: 'OwnerBootstrapError',
        code: 'INVALID_CONFIRMATION',
      });

      await expect(
        bootstrapInitialOwner({
          db: dummyDb,
          firebaseVerifier: unconfiguredFirebase,
          input: {
            firebaseUid: 'uid-1',
            email: 'owner@empowereducare.example',
            confirmation: REQUIRED_BOOTSTRAP_CONFIRMATION,
          },
        })
      ).rejects.toMatchObject({
        name: 'OwnerBootstrapError',
        code: 'FIREBASE_VERIFICATION_REQUIRED',
      });

      const missingUserVerifier: FirebaseIdentityVerifier = {
        ...unconfiguredFirebase,
        isConfigured: true,
        projectId: 'empower-educare-test',
        async getUserByUid() {
          return null;
        },
      };

      await expect(
        bootstrapInitialOwner({
          db: dummyDb,
          firebaseVerifier: missingUserVerifier,
          input: {
            firebaseUid: 'does-not-exist',
            email: 'owner@empowereducare.example',
            confirmation: REQUIRED_BOOTSTRAP_CONFIRMATION,
          },
        })
      ).rejects.toMatchObject({
        name: 'OwnerBootstrapError',
        code: 'FIREBASE_IDENTITY_NOT_FOUND',
      });

      const unverifiedEmailVerifier: FirebaseIdentityVerifier = {
        ...unconfiguredFirebase,
        isConfigured: true,
        projectId: 'empower-educare-test',
        async getUserByUid() {
          return {
            uid: 'uid-unverified',
            email: 'owner@empowereducare.example',
            emailVerified: false,
            disabled: false,
            displayName: 'Owner',
          };
        },
      };

      await expect(
        bootstrapInitialOwner({
          db: dummyDb,
          firebaseVerifier: unverifiedEmailVerifier,
          input: {
            firebaseUid: 'uid-unverified',
            email: 'owner@empowereducare.example',
            confirmation: REQUIRED_BOOTSTRAP_CONFIRMATION,
          },
        })
      ).rejects.toBeInstanceOf(OwnerBootstrapError);
    });
  });
});

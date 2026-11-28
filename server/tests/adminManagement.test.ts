import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AdminRepositoryConflictError,
  deriveSessionStatus,
  type AdminManagementRepository,
  type SafeAdminPermissionSummary,
  type SafeAdminRoleSummary,
  type SafeAdminSessionSummary,
  type SafeAdminUserSummary,
  type SafeAuditLogSummary,
} from '../admin/adminRepository.js';
import { buildApp } from '../app.js';
import type {
  AuditRepository,
  SanitizedAuditEntry,
} from '../audit/auditService.js';
import {
  FirebaseVerificationError,
  type FirebaseIdentityVerifier,
  type FirebaseUserRecordSummary,
  type VerifiedFirebaseIdentity,
} from '../auth/firebase.js';
import {
  encryptTotpSecret,
  generateTotpTokenForSecret,
  hashRecoveryCode,
} from '../auth/mfa.js';
import { SYSTEM_PERMISSIONS, SYSTEM_ROLES } from '../auth/rbac.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  generateSessionToken,
  hashSessionToken,
  MfaStateConflictError,
  RecoveryCodeConsumptionError,
  TotpReplayError,
  type AdminUserWithAuthorization,
  type AuthRepository,
  type CompleteFirebaseLoginOptions,
  type CompleteMfaEnrollmentOptions,
  type CompleteMfaVerificationOptions,
  type CreateSessionInput,
  type SessionLookupResult,
} from '../auth/session.js';
import { decodeSymmetricKey32, parseEnv, type ServerEnv } from '../config/env.js';
import type { DatabaseClient } from '../db/client.js';
import type {
  AdminSessionRecord,
  AdminUserRecord,
  StoredRecoveryCodeHash,
} from '../db/schema/admin.js';

const TEST_MFA_KEY_HEX =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const TEST_MFA_KEY_BUF = decodeSymmetricKey32(TEST_MFA_KEY_HEX)!;
const ADMIN_ORIGIN = 'https://admin-test.example';

function makeTestEnv(
  overrides: Partial<Record<string, string>> = {}
): ServerEnv {
  return parseEnv({
    NODE_ENV: 'test',
    APP_ENV: 'local',
    API_PORT: '4000',
    API_HOST: '127.0.0.1',
    LOG_LEVEL: 'silent',
    CORS_ADMIN_ORIGIN: ADMIN_ORIGIN,
    CORS_PUBLIC_ORIGIN: 'https://public-test.example',
    FIREBASE_PROJECT_ID: 'empower-educare-test',
    MFA_ENCRYPTION_KEY: TEST_MFA_KEY_HEX,
    SESSION_IDLE_TIMEOUT_MINUTES: '30',
    SESSION_ABSOLUTE_TIMEOUT_HOURS: '8',
    AUTH_RATE_LIMIT_MAX: '100',
    MFA_RATE_LIMIT_MAX: '25',
    RECOVERY_RATE_LIMIT_MAX: '10',
    ADMIN_MUTATION_RATE_LIMIT_MAX: '100',
    ADMIN_MUTATION_RATE_LIMIT_WINDOW_MS: '60000',
    ...overrides,
  });
}

function createHealthyDbStub(): DatabaseClient {
  return {
    pool: {} as DatabaseClient['pool'],
    db: {} as DatabaseClient['db'],
    async checkHealth() {
      return { ok: true, latencyMs: 1 };
    },
    async withTransaction(fn) {
      return fn(
        {} as Parameters<Parameters<DatabaseClient['withTransaction']>[0]>[0]
      );
    },
    async close() {
      return undefined;
    },
  };
}

function extractCookieValue(headers: Record<string, unknown>): string {
  const raw = Array.isArray(headers['set-cookie'])
    ? String(headers['set-cookie'][0] ?? '')
    : typeof headers['set-cookie'] === 'string'
      ? headers['set-cookie']
      : '';
  const match = raw.match(new RegExp(`${ADMIN_SESSION_COOKIE_NAME}=([^;]+)`));
  return match?.[1] ?? '';
}

/**
 * Shared in-memory transactional store implementing AuthRepository,
 * AdminManagementRepository, and AuditRepository simultaneously so all
 * cross-module side effects (revoking sessions invalidating cookies,
 * updating roles updating auth, critical audit rollback reverting DB state,
 * and per-user row locks serializing concurrent MFA requests) behave identically
 * to PostgreSQL transactions.
 */
class UnifiedMasterAdminTestStore
  implements AuthRepository, AdminManagementRepository, AuditRepository
{
  readonly users = new Map<string, AdminUserRecord>();
  readonly roles = new Map<string, SafeAdminRoleSummary>();
  readonly permissions = new Map<string, SafeAdminPermissionSummary>();
  readonly userRoles = new Map<string, Set<string>>();
  readonly sessions = new Map<string, AdminSessionRecord>();
  readonly auditLogs: Array<SafeAuditLogSummary> = [];

  shouldFailNextAudit = false;
  private readonly userLocks = new Map<string, Promise<void>>();

  constructor(now = new Date('2026-11-23T12:00:00.000Z')) {
    for (const perm of SYSTEM_PERMISSIONS) {
      this.permissions.set(perm.permissionKey, {
        id: randomUUID(),
        permissionKey: perm.permissionKey,
        resource: perm.resource,
        action: perm.action,
        description: perm.description,
        isSystemManaged: perm.isSystemManaged,
      });
    }

    for (const role of SYSTEM_ROLES) {
      const id = randomUUID();
      this.roles.set(id, {
        id,
        roleKey: role.roleKey,
        name: role.name,
        description: role.description,
        isSystemManaged: role.isSystemManaged,
        assignedUserCount: 0,
        permissions: [...role.permissions].sort(),
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      });
    }
  }

  /**
   * Simulates PostgreSQL `SELECT ... FOR UPDATE` row-level serialization per admin user.
   */
  private async withUserRowLock<T>(
    userId: string,
    fn: () => Promise<T>
  ): Promise<T> {
    const prev = this.userLocks.get(userId) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chain = prev.then(() => next);
    this.userLocks.set(userId, chain);
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private getRoleByKey(roleKey: string): SafeAdminRoleSummary | undefined {
    for (const role of this.roles.values()) {
      if (role.roleKey === roleKey) return role;
    }
    return undefined;
  }

  private getRolesForUser(userId: string): string[] {
    return [...(this.userRoles.get(userId) ?? [])].sort();
  }

  private getPermissionsForUser(userId: string): string[] {
    const perms = new Set<string>();
    for (const roleKey of this.getRolesForUser(userId)) {
      const role = this.getRoleByKey(roleKey);
      if (role) {
        for (const p of role.permissions) perms.add(p);
      }
    }
    return [...perms].sort();
  }

  private toUserSummary(user: AdminUserRecord): SafeAdminUserSummary {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      status: user.status,
      mfaEnrolled: user.mfaEnrolled,
      mfaEnrolledAt: user.mfaEnrolledAt
        ? user.mfaEnrolledAt.toISOString()
        : null,
      roles: this.getRolesForUser(user.id),
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  private toSessionSummary(
    session: AdminSessionRecord,
    now: Date
  ): SafeAdminSessionSummary {
    const user = this.users.get(session.adminUserId)!;
    return {
      id: session.id,
      adminUserId: session.adminUserId,
      adminEmail: user.email,
      adminDisplayName: user.displayName,
      adminRoles: this.getRolesForUser(session.adminUserId),
      state: session.state,
      status: deriveSessionStatus(session, now),
      createdAt: session.createdAt.toISOString(),
      lastActivityAt: session.lastActivityAt.toISOString(),
      idleExpiresAt: session.idleExpiresAt.toISOString(),
      absoluteExpiresAt: session.absoluteExpiresAt.toISOString(),
      mfaVerifiedAt: session.mfaVerifiedAt
        ? session.mfaVerifiedAt.toISOString()
        : null,
      revokedAt: session.revokedAt ? session.revokedAt.toISOString() : null,
      revokedReason: session.revokedReason,
      userAgentSummary: session.userAgentSummary,
    };
  }

  seedUser(options: {
    id?: string;
    firebaseUid?: string;
    email: string;
    displayName?: string | null;
    status?: AdminUserRecord['status'];
    roles: string[];
    mfaEnrolled?: boolean;
    mfaSecretEncrypted?: string | null;
    mfaPendingSecretEncrypted?: string | null;
    mfaRecoveryCodeHashes?: StoredRecoveryCodeHash[];
    mfaLastTotpStep?: number | null;
    now?: Date;
  }): AdminUserRecord {
    const now = options.now ?? new Date('2026-11-23T12:00:00.000Z');
    const id = options.id ?? randomUUID();
    const record: AdminUserRecord = {
      id,
      firebaseUid: options.firebaseUid ?? `fb-${id.slice(0, 10)}`,
      email: options.email.toLowerCase(),
      displayName: options.displayName ?? null,
      status: options.status ?? 'active',
      mfaEnrolled: options.mfaEnrolled ?? true,
      mfaSecretEncrypted:
        options.mfaSecretEncrypted !== undefined
          ? options.mfaSecretEncrypted
          : options.mfaEnrolled === false
            ? null
            : encryptTotpSecret('JBSWY3DPEHPK3PXP', TEST_MFA_KEY_BUF),
      mfaPendingSecretEncrypted: options.mfaPendingSecretEncrypted ?? null,
      mfaEnrolledAt: options.mfaEnrolled === false ? null : now,
      mfaRecoveryCodeHashes: options.mfaRecoveryCodeHashes ?? [],
      mfaLastTotpStep: options.mfaLastTotpStep ?? null,
      isInitialOwnerBootstrap: false,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    this.users.set(id, record);
    this.userRoles.set(id, new Set(options.roles));
    return record;
  }

  seedSession(
    userId: string,
    options: {
      now?: Date;
      state?: AdminSessionRecord['state'];
      revokedAt?: Date | null;
      idleExpiresAt?: Date;
    } = {}
  ): { rawToken: string; session: AdminSessionRecord } {
    const now = options.now ?? new Date('2026-11-23T12:00:00.000Z');
    const rawToken = generateSessionToken();
    const session: AdminSessionRecord = {
      id: randomUUID(),
      adminUserId: userId,
      tokenHash: hashSessionToken(rawToken),
      state: options.state ?? 'active',
      mfaVerifiedAt: (options.state ?? 'active') === 'active' ? now : null,
      createdAt: now,
      lastActivityAt: now,
      idleExpiresAt:
        options.idleExpiresAt ?? new Date(now.getTime() + 30 * 60 * 1000),
      absoluteExpiresAt: new Date(now.getTime() + 8 * 60 * 60 * 1000),
      revokedAt: options.revokedAt ?? null,
      revokedReason: options.revokedAt ? 'revoked' : null,
      userAgentSummary: 'VitestBrowser/1.0',
    };
    this.sessions.set(session.id, session);
    return { rawToken, session };
  }

  // ---- AuditRepository ----
  async insert(entry: SanitizedAuditEntry): Promise<{ readonly id: string }> {
    if (this.shouldFailNextAudit) {
      this.shouldFailNextAudit = false;
      throw new Error('simulated audit write failure');
    }
    const id = randomUUID();
    const actor = entry.actorUserId
      ? this.users.get(entry.actorUserId)
      : undefined;
    this.auditLogs.push({
      id,
      occurredAt: entry.occurredAt.toISOString(),
      actorUserId: entry.actorUserId,
      actorEmail: actor?.email ?? null,
      actorDisplayName: actor?.displayName ?? null,
      actorRoleSnapshot: [...entry.actorRoleSnapshot],
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      outcome: entry.outcome,
      requestId: entry.requestId,
      userAgent: entry.userAgent,
      metadata: { ...entry.metadata },
    });
    return { id };
  }

  // ---- AuthRepository ----
  async findAdminByFirebaseUid(
    firebaseUid: string
  ): Promise<AdminUserWithAuthorization | null> {
    for (const user of this.users.values()) {
      if (user.firebaseUid === firebaseUid) {
        return {
          user: { ...user, mfaRecoveryCodeHashes: [...user.mfaRecoveryCodeHashes] },
          roles: this.getRolesForUser(user.id),
          permissions: this.getPermissionsForUser(user.id),
        };
      }
    }
    return null;
  }

  async findAdminById(
    adminUserId: string
  ): Promise<AdminUserWithAuthorization | null> {
    const user = this.users.get(adminUserId);
    if (!user) return null;
    return {
      user: { ...user, mfaRecoveryCodeHashes: [...user.mfaRecoveryCodeHashes] },
      roles: this.getRolesForUser(user.id),
      permissions: this.getPermissionsForUser(user.id),
    };
  }

  async findSessionByTokenHash(
    tokenHash: string
  ): Promise<SessionLookupResult | null> {
    for (const session of this.sessions.values()) {
      if (session.tokenHash === tokenHash) {
        const userWithAuth = await this.findAdminById(session.adminUserId);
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
    return { ...record };
  }

  async touchSession(
    sessionId: string,
    now: Date,
    nextIdleExpiresAt: Date
  ): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (s && s.revokedAt === null) {
      s.lastActivityAt = now;
      s.idleExpiresAt = nextIdleExpiresAt;
    }
  }

  async revokeSession(
    sessionId: string,
    now: Date,
    reason: string,
    onAudit?: () => Promise<void>
  ): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (!s || s.revokedAt !== null) return;
    const prev = { revokedAt: s.revokedAt, revokedReason: s.revokedReason };
    s.revokedAt = now;
    s.revokedReason = reason;
    if (onAudit) {
      try {
        await onAudit();
      } catch (err) {
        s.revokedAt = prev.revokedAt;
        s.revokedReason = prev.revokedReason;
        throw err;
      }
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
    readonly onAudit?: () => Promise<void>;
  }): Promise<AdminSessionRecord> {
    const oldSession = this.sessions.get(options.oldSessionId);
    const prev = oldSession
      ? { revokedAt: oldSession.revokedAt, revokedReason: oldSession.revokedReason }
      : null;
    if (oldSession && oldSession.revokedAt === null) {
      oldSession.revokedAt = options.nextSession.now;
      oldSession.revokedReason = options.revokeReason;
    }
    const created = await this.createSession(options.nextSession);
    if (options.onAudit) {
      try {
        await options.onAudit();
      } catch (err) {
        this.sessions.delete(created.id);
        if (oldSession && prev) {
          oldSession.revokedAt = prev.revokedAt;
          oldSession.revokedReason = prev.revokedReason;
        }
        throw err;
      }
    }
    return created;
  }

  async recordSuccessfulLogin(adminUserId: string, now: Date): Promise<void> {
    const u = this.users.get(adminUserId);
    if (u) {
      u.lastLoginAt = now;
      u.updatedAt = now;
    }
  }

  async savePendingMfaSecret(
    adminUserId: string,
    encryptedPendingSecret: string,
    now: Date
  ): Promise<void> {
    const u = this.users.get(adminUserId);
    if (u) {
      u.mfaPendingSecretEncrypted = encryptedPendingSecret;
      u.updatedAt = now;
    }
  }

  async activateMfaEnrollment(options: {
    readonly adminUserId: string;
    readonly encryptedActiveSecret: string;
    readonly recoveryCodeHashes: StoredRecoveryCodeHash[];
    readonly now: Date;
  }): Promise<void> {
    const u = this.users.get(options.adminUserId);
    if (u) {
      u.mfaEnrolled = true;
      u.mfaSecretEncrypted = options.encryptedActiveSecret;
      u.mfaPendingSecretEncrypted = null;
      u.mfaEnrolledAt = options.now;
      u.mfaRecoveryCodeHashes = options.recoveryCodeHashes;
      u.updatedAt = options.now;
    }
  }

  async updateRecoveryCodeHashes(
    adminUserId: string,
    recoveryCodeHashes: StoredRecoveryCodeHash[],
    now: Date
  ): Promise<void> {
    const u = this.users.get(adminUserId);
    if (u) {
      u.mfaRecoveryCodeHashes = recoveryCodeHashes;
      u.updatedAt = now;
    }
  }

  // ---- Atomic Security Consistency Methods (Section 10) ----

  async completeFirebaseLogin(
    options: CompleteFirebaseLoginOptions
  ): Promise<AdminSessionRecord> {
    return this.withUserRowLock(options.nextSession.adminUserId, async () => {
      const user = this.users.get(options.nextSession.adminUserId);
      const userSnapshot = user ? { ...user } : null;
      const priorSession = options.priorSessionId
        ? this.sessions.get(options.priorSessionId)
        : undefined;
      const priorSnapshot = priorSession ? { ...priorSession } : null;

      if (priorSession && priorSession.revokedAt === null) {
        priorSession.revokedAt = options.nextSession.now;
        priorSession.revokedReason = 'reauthenticated';
      }

      const created = await this.createSession(options.nextSession);
      if (options.recordLastLogin && user) {
        user.lastLoginAt = options.nextSession.now;
        user.updatedAt = options.nextSession.now;
      }

      if (options.onAudit) {
        try {
          await options.onAudit(created);
        } catch (err) {
          // Full atomic rollback
          this.sessions.delete(created.id);
          if (priorSession && priorSnapshot) {
            Object.assign(priorSession, priorSnapshot);
          }
          if (user && userSnapshot) {
            Object.assign(user, userSnapshot);
          }
          throw err;
        }
      }
      return created;
    });
  }

  async completeMfaEnrollment(
    options: CompleteMfaEnrollmentOptions
  ): Promise<AdminSessionRecord> {
    return this.withUserRowLock(options.adminUserId, async () => {
      const user = this.users.get(options.adminUserId);
      if (!user) throw new Error('User not found');
      if (user.mfaEnrolled) {
        throw new MfaStateConflictError(
          'MFA_ALREADY_ENROLLED',
          'MFA is already enrolled.'
        );
      }
      if (
        !user.mfaPendingSecretEncrypted ||
        user.mfaPendingSecretEncrypted !==
          options.expectedPendingSecretEncrypted
      ) {
        throw new MfaStateConflictError(
          'MFA_ENROLLMENT_NOT_STARTED',
          'Pending MFA enrollment is missing or superseded.'
        );
      }
      if (
        user.mfaLastTotpStep !== null &&
        options.matchedTotpStep <= user.mfaLastTotpStep
      ) {
        throw new TotpReplayError();
      }

      const userSnapshot = {
        ...user,
        mfaRecoveryCodeHashes: [...user.mfaRecoveryCodeHashes],
      };
      const oldSession = this.sessions.get(options.oldSessionId);
      const oldSnapshot = oldSession ? { ...oldSession } : null;

      user.mfaEnrolled = true;
      user.mfaSecretEncrypted = options.encryptedActiveSecret;
      user.mfaPendingSecretEncrypted = null;
      user.mfaEnrolledAt = options.nextSession.now;
      user.mfaRecoveryCodeHashes = options.recoveryCodeHashes;
      user.mfaLastTotpStep = options.matchedTotpStep;
      user.lastLoginAt = options.nextSession.now;
      user.updatedAt = options.nextSession.now;

      if (oldSession && oldSession.revokedAt === null) {
        oldSession.revokedAt = options.nextSession.now;
        oldSession.revokedReason = 'mfa_enrollment_completed';
      }

      const created = await this.createSession(options.nextSession);

      if (options.onAudit) {
        try {
          await options.onAudit(created);
        } catch (err) {
          this.sessions.delete(created.id);
          Object.assign(user, userSnapshot);
          if (oldSession && oldSnapshot) {
            Object.assign(oldSession, oldSnapshot);
          }
          throw err;
        }
      }
      return created;
    });
  }

  async completeMfaVerification(
    options: CompleteMfaVerificationOptions
  ): Promise<{
    readonly session: AdminSessionRecord;
    readonly remainingRecoveryCodes?: number;
  }> {
    return this.withUserRowLock(options.adminUserId, async () => {
      const user = this.users.get(options.adminUserId);
      if (!user) throw new Error('User not found');

      const userSnapshot = {
        ...user,
        mfaRecoveryCodeHashes: user.mfaRecoveryCodeHashes.map((h) => ({ ...h })),
      };
      const oldSession = this.sessions.get(options.oldSessionId);
      const oldSnapshot = oldSession ? { ...oldSession } : null;

      let remainingRecoveryCodes: number | undefined;

      if (options.method === 'totp') {
        if (
          user.mfaLastTotpStep !== null &&
          options.matchedTotpStep <= user.mfaLastTotpStep
        ) {
          throw new TotpReplayError();
        }
        user.mfaLastTotpStep = options.matchedTotpStep;
      } else {
        const result = options.consumeFromStoredHashes(
          user.mfaRecoveryCodeHashes
        );
        if (!result.valid) {
          throw new RecoveryCodeConsumptionError();
        }
        user.mfaRecoveryCodeHashes = result.updatedHashes;
        remainingRecoveryCodes = result.remainingRecoveryCodes;
      }

      user.lastLoginAt = options.nextSession.now;
      user.updatedAt = options.nextSession.now;

      if (oldSession && oldSession.revokedAt === null) {
        oldSession.revokedAt = options.nextSession.now;
        oldSession.revokedReason =
          options.method === 'totp'
            ? 'mfa_verified_totp'
            : 'mfa_verified_recovery_code';
      }

      const created = await this.createSession(options.nextSession);

      try {
        if (options.method === 'totp' && options.onAudit) {
          await options.onAudit(created);
        } else if (options.method === 'recovery_code' && options.onAudit) {
          await options.onAudit(created, remainingRecoveryCodes ?? 0);
        }
      } catch (err) {
        this.sessions.delete(created.id);
        Object.assign(user, userSnapshot);
        if (oldSession && oldSnapshot) {
          Object.assign(oldSession, oldSnapshot);
        }
        throw err;
      }

      return { session: created, remainingRecoveryCodes };
    });
  }

  // ---- AdminManagementRepository ----

  private computeGovernanceSnapshot() {
    let activeOwnerCount = 0;
    let activeSystemManagerCount = 0;
    for (const user of this.users.values()) {
      if (user.status !== 'active') continue;
      const roles = this.getRolesForUser(user.id);
      if (roles.includes('OWNER')) activeOwnerCount += 1;
      const perms = this.getPermissionsForUser(user.id);
      if (perms.includes('admins.manage') && perms.includes('roles.manage')) {
        activeSystemManagerCount += 1;
      }
    }
    return { activeOwnerCount, activeSystemManagerCount };
  }

  async getOverview(options: {
    readonly now: Date;
    readonly includeAuditStreams: boolean;
  }) {
    const allUsers = [...this.users.values()];
    const activeSessions = [...this.sessions.values()].filter(
      (s) => deriveSessionStatus(s, options.now) === 'active'
    ).length;

    const sortedAudit = [...this.auditLogs].sort((a, b) =>
      b.occurredAt.localeCompare(a.occurredAt)
    );
    return {
      counts: {
        totalAdmins: allUsers.length,
        activeAdmins: allUsers.filter((u) => u.status === 'active').length,
        pendingAdmins: allUsers.filter((u) => u.status === 'pending').length,
        suspendedAdmins: allUsers.filter((u) => u.status === 'suspended').length,
        disabledAdmins: allUsers.filter((u) => u.status === 'disabled').length,
        availableRoles: this.roles.size,
        activeSessions,
      },
      recentSecurityEvents: options.includeAuditStreams
        ? sortedAudit.slice(0, 8)
        : [],
      recentAdminActivities: options.includeAuditStreams
        ? sortedAudit.slice(0, 8)
        : [],
    };
  }

  async listUsers(query: {
    readonly page: number;
    readonly pageSize: number;
    readonly search?: string;
    readonly role?: string;
    readonly status?: AdminUserRecord['status'];
    readonly sortBy: 'createdAt' | 'lastLoginAt' | 'email' | 'displayName' | 'status';
    readonly sortDir: 'asc' | 'desc';
  }) {
    let items = [...this.users.values()].map((u) => this.toUserSummary(u));
    if (query.status) {
      items = items.filter((u) => u.status === query.status);
    }
    if (query.role) {
      items = items.filter((u) => u.roles.includes(query.role!));
    }
    if (query.search) {
      const q = query.search.toLowerCase();
      items = items.filter(
        (u) =>
          u.email.toLowerCase().includes(q) ||
          (u.displayName ?? '').toLowerCase().includes(q)
      );
    }
    items.sort((a, b) => {
      const av = String(a[query.sortBy] ?? '');
      const bv = String(b[query.sortBy] ?? '');
      return query.sortDir === 'asc'
        ? av.localeCompare(bv)
        : bv.localeCompare(av);
    });
    const total = items.length;
    const start = (query.page - 1) * query.pageSize;
    return {
      items: items.slice(start, start + query.pageSize),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    };
  }

  async getUserDetail(
    userId: string,
    options: { readonly now: Date; readonly includeRecentActivity: boolean }
  ) {
    const user = this.users.get(userId);
    if (!user) return null;
    const activeSessionCount = [...this.sessions.values()].filter(
      (s) =>
        s.adminUserId === userId &&
        deriveSessionStatus(s, options.now) === 'active'
    ).length;
    const recentActivity = options.includeRecentActivity
      ? this.auditLogs.filter(
          (l) => l.actorUserId === userId || l.resourceId === userId
        )
      : [];
    return {
      ...this.toUserSummary(user),
      firebaseUid: user.firebaseUid,
      activeSessionCount,
      recentActivity,
    };
  }

  async getUserGovernanceRecord(userId: string) {
    const user = this.users.get(userId);
    if (!user) return null;
    const snapshot = this.computeGovernanceSnapshot();
    return {
      user: this.toUserSummary(user),
      permissions: this.getPermissionsForUser(userId),
      ...snapshot,
    };
  }

  async createAdminUser(options: {
    readonly firebaseUid: string;
    readonly email: string;
    readonly displayName: string | null;
    readonly status: 'pending' | 'active';
    readonly roleKeys: readonly string[];
    readonly now: Date;
    readonly onAudit?: (createdUser: SafeAdminUserSummary) => Promise<void>;
  }) {
    const email = options.email.toLowerCase();
    for (const existing of this.users.values()) {
      if (existing.email === email) {
        throw new AdminRepositoryConflictError(
          'ADMIN_EMAIL_ALREADY_EXISTS',
          'Email already exists.'
        );
      }
      if (existing.firebaseUid === options.firebaseUid) {
        throw new AdminRepositoryConflictError(
          'ADMIN_FIREBASE_UID_ALREADY_EXISTS',
          'Firebase UID already exists.'
        );
      }
    }
    const created = this.seedUser({
      firebaseUid: options.firebaseUid,
      email,
      displayName: options.displayName,
      status: options.status,
      roles: [...options.roleKeys],
      mfaEnrolled: false,
      now: options.now,
    });
    const summary = this.toUserSummary(created);
    if (options.onAudit) {
      try {
        await options.onAudit(summary);
      } catch (err) {
        this.users.delete(created.id);
        this.userRoles.delete(created.id);
        throw err;
      }
    }
    return summary;
  }

  async updateAdminUser(options: {
    readonly userId: string;
    readonly displayName?: string | null;
    readonly status?: AdminUserRecord['status'];
    readonly revokeActiveSessions: boolean;
    readonly revokeReason?: string;
    readonly now: Date;
    readonly onAudit?: (
      updatedUser: SafeAdminUserSummary,
      revokedSessionCount: number
    ) => Promise<void>;
  }) {
    const user = this.users.get(options.userId);
    if (!user) {
      throw new AdminRepositoryConflictError(
        'USER_NOT_FOUND',
        'User not found.'
      );
    }
    if (options.displayName !== undefined) {
      user.displayName = options.displayName;
    }
    if (options.status !== undefined) {
      user.status = options.status;
    }
    user.updatedAt = options.now;

    let revokedSessionCount = 0;
    if (options.revokeActiveSessions) {
      for (const s of this.sessions.values()) {
        if (s.adminUserId === user.id && s.revokedAt === null) {
          s.revokedAt = options.now;
          s.revokedReason = options.revokeReason ?? 'account_status_changed';
          revokedSessionCount += 1;
        }
      }
    }
    const summary = this.toUserSummary(user);
    if (options.onAudit) {
      await options.onAudit(summary, revokedSessionCount);
    }
    return { user: summary, revokedSessionCount };
  }

  async replaceAdminUserRoles(options: {
    readonly userId: string;
    readonly roleKeys: readonly string[];
    readonly revokeActiveSessions: boolean;
    readonly revokeReason?: string;
    readonly now: Date;
    readonly onAudit?: (
      updatedUser: SafeAdminUserSummary,
      revokedSessionCount: number
    ) => Promise<void>;
  }) {
    const user = this.users.get(options.userId);
    if (!user) {
      throw new AdminRepositoryConflictError(
        'USER_NOT_FOUND',
        'User not found.'
      );
    }
    this.userRoles.set(user.id, new Set(options.roleKeys));
    user.updatedAt = options.now;

    let revokedSessionCount = 0;
    if (options.revokeActiveSessions) {
      for (const s of this.sessions.values()) {
        if (s.adminUserId === user.id && s.revokedAt === null) {
          s.revokedAt = options.now;
          s.revokedReason = options.revokeReason ?? 'role_policy_changed';
          revokedSessionCount += 1;
        }
      }
    }

    const summary = this.toUserSummary(user);
    if (options.onAudit) {
      await options.onAudit(summary, revokedSessionCount);
    }
    return { user: summary, revokedSessionCount };
  }

  async listRoles() {
    return [...this.roles.values()].map((role) => {
      let assignedUserCount = 0;
      for (const roleSet of this.userRoles.values()) {
        if (roleSet.has(role.roleKey)) assignedUserCount += 1;
      }
      return { ...role, assignedUserCount };
    });
  }

  async getRoleById(roleId: string) {
    const list = await this.listRoles();
    return list.find((r) => r.id === roleId) ?? null;
  }

  async listPermissions() {
    return [...this.permissions.values()];
  }

  async replaceRolePermissions(options: {
    readonly roleId: string;
    readonly permissionKeys: readonly string[];
    readonly now: Date;
    readonly onAudit?: (updatedRole: SafeAdminRoleSummary) => Promise<void>;
  }) {
    const existing = this.roles.get(options.roleId);
    if (!existing) {
      throw new AdminRepositoryConflictError(
        'ROLE_NOT_FOUND',
        'Role not found.'
      );
    }
    const updated: SafeAdminRoleSummary = {
      ...existing,
      permissions: [...new Set(options.permissionKeys)].sort(),
      updatedAt: options.now.toISOString(),
    };
    this.roles.set(existing.id, updated);
    if (options.onAudit) {
      await options.onAudit(updated);
    }
    return (await this.getRoleById(existing.id))!;
  }

  async listSessions(query: {
    readonly page: number;
    readonly pageSize: number;
    readonly userId?: string;
    readonly status: 'active' | 'expired' | 'revoked' | 'all';
    readonly now: Date;
  }) {
    let items = [...this.sessions.values()].map((s) =>
      this.toSessionSummary(s, query.now)
    );
    if (query.userId) {
      items = items.filter((s) => s.adminUserId === query.userId);
    }
    if (query.status !== 'all') {
      items = items.filter((s) => s.status === query.status);
    }
    const total = items.length;
    const start = (query.page - 1) * query.pageSize;
    return {
      items: items.slice(start, start + query.pageSize),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    };
  }

  async getSessionById(sessionId: string, now: Date) {
    const s = this.sessions.get(sessionId);
    return s ? this.toSessionSummary(s, now) : null;
  }

  async revokeSessionById(options: {
    readonly sessionId: string;
    readonly reason: string;
    readonly now: Date;
    readonly onAudit?: (revokedSession: SafeAdminSessionSummary) => Promise<void>;
  }) {
    const s = this.sessions.get(options.sessionId);
    if (!s) return null;
    if (s.revokedAt === null) {
      s.revokedAt = options.now;
      s.revokedReason = options.reason;
    }
    const summary = this.toSessionSummary(s, options.now);
    if (options.onAudit) {
      await options.onAudit(summary);
    }
    return summary;
  }

  async revokeAllSessionsForUser(options: {
    readonly userId: string;
    readonly reason: string;
    readonly now: Date;
    readonly onAudit?: (revokedCount: number) => Promise<void>;
  }) {
    let revokedCount = 0;
    for (const s of this.sessions.values()) {
      if (s.adminUserId === options.userId && s.revokedAt === null) {
        s.revokedAt = options.now;
        s.revokedReason = options.reason;
        revokedCount += 1;
      }
    }
    if (options.onAudit) {
      await options.onAudit(revokedCount);
    }
    return { revokedCount };
  }

  async listAuditLogs(query: {
    readonly page: number;
    readonly pageSize: number;
    readonly action?: string;
    readonly resourceType?: string;
    readonly outcome?: string;
    readonly actorUserId?: string;
    readonly dateFrom?: Date;
    readonly dateTo?: Date;
    readonly search?: string;
  }) {
    let items = [...this.auditLogs].sort((a, b) =>
      b.occurredAt.localeCompare(a.occurredAt)
    );
    if (query.action) items = items.filter((l) => l.action === query.action);
    if (query.resourceType) {
      items = items.filter((l) => l.resourceType === query.resourceType);
    }
    if (query.outcome) items = items.filter((l) => l.outcome === query.outcome);
    if (query.actorUserId) {
      items = items.filter((l) => l.actorUserId === query.actorUserId);
    }
    if (query.dateFrom) {
      items = items.filter(
        (l) => new Date(l.occurredAt).getTime() >= query.dateFrom!.getTime()
      );
    }
    if (query.dateTo) {
      items = items.filter(
        (l) => new Date(l.occurredAt).getTime() <= query.dateTo!.getTime()
      );
    }
    if (query.search) {
      const q = query.search.toLowerCase();
      items = items.filter(
        (l) =>
          l.action.toLowerCase().includes(q) ||
          l.resourceType.toLowerCase().includes(q) ||
          (l.resourceId ?? '').toLowerCase().includes(q) ||
          (l.actorEmail ?? '').toLowerCase().includes(q)
      );
    }
    const total = items.length;
    const start = (query.page - 1) * query.pageSize;
    return {
      items: items.slice(start, start + query.pageSize),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    };
  }

  async getAuditLogById(auditId: string) {
    return this.auditLogs.find((l) => l.id === auditId) ?? null;
  }
}

function createFirebaseStub(options: {
  tokens?: Map<string, VerifiedFirebaseIdentity>;
  usersByUid?: Map<string, FirebaseUserRecordSummary>;
}): FirebaseIdentityVerifier {
  const tokens = options.tokens ?? new Map();
  const usersByUid = options.usersByUid ?? new Map();
  return {
    isConfigured: true,
    projectId: 'empower-educare-test',
    async verifyIdToken(rawIdToken: string) {
      const hit = tokens.get(rawIdToken);
      if (!hit) {
        throw new FirebaseVerificationError('INVALID_TOKEN', 'Invalid token.');
      }
      return hit;
    },
    async getUserByUid(uid: string) {
      return usersByUid.get(uid) ?? null;
    },
    async getUserByEmail(email: string) {
      const normalized = email.trim().toLowerCase();
      for (const rec of usersByUid.values()) {
        if ((rec.email ?? '').toLowerCase() === normalized) {
          return rec;
        }
      }
      return null;
    },
    async close() {
      return undefined;
    },
  };
}

async function fetchCsrfToken(
  app: FastifyInstance,
  rawSessionToken: string
): Promise<string> {
  const res = await app.inject({
    method: 'GET',
    url: '/api/v1/auth/csrf',
    headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${rawSessionToken}` },
  });
  expect(res.statusCode).toBe(200);
  return res.json().csrfToken as string;
}

describe('Admin A1.5 Master Admin Management APIs, Governance & Security Consistency', () => {
  const appsToClose: FastifyInstance[] = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) await app.close();
    }
  });

  describe('Protected Admin Endpoints: Auth, RBAC, User Provisioning, Governance & Safe DTOs', () => {
    it('blocks unauthenticated requests (401), enforces RBAC (403), returns real overview counts, and never leaks sensitive fields', async () => {
      const now = new Date('2026-11-23T12:00:00.000Z');
      const store = new UnifiedMasterAdminTestStore(now);

      const owner = store.seedUser({
        email: 'owner@empowereducare.example',
        displayName: 'Primary Owner',
        roles: ['OWNER'],
        now,
      });
      const viewer = store.seedUser({
        email: 'viewer@empowereducare.example',
        displayName: 'Audit Viewer',
        roles: ['VIEWER'],
        mfaEnrolled: false,
        now,
      });

      const ownerSess = store.seedSession(owner.id, { now });
      const viewerSess = store.seedSession(viewer.id, { now });

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        authRepository: store,
        adminRepository: store,
        auditRepository: store,
        firebaseVerifier: createFirebaseStub({}),
        now: () => now,
      });
      appsToClose.push(app);

      // 1. Unauthenticated requests rejected across all A1.5 endpoints
      for (const url of [
        '/api/v1/admin/overview',
        '/api/v1/admin/users',
        '/api/v1/admin/roles',
        '/api/v1/admin/permissions',
        '/api/v1/admin/sessions',
        '/api/v1/admin/audit-logs',
      ]) {
        const res = await app.inject({ method: 'GET', url });
        expect(res.statusCode).toBe(401);
      }

      // 2. VIEWER (has dashboard.view, lacks admins.view/roles.view/settings.view)
      const viewerOverview = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/overview',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${viewerSess.rawToken}` },
      });
      expect(viewerOverview.statusCode).toBe(200);
      expect(viewerOverview.json().counts.totalAdmins).toBeNull();
      expect(viewerOverview.json().access.canViewAdmins).toBe(false);

      for (const restrictedUrl of [
        '/api/v1/admin/users',
        '/api/v1/admin/roles',
        '/api/v1/admin/permissions',
        '/api/v1/admin/sessions',
        '/api/v1/admin/audit-logs',
      ]) {
        const denied = await app.inject({
          method: 'GET',
          url: restrictedUrl,
          headers: {
            cookie: `${ADMIN_SESSION_COOKIE_NAME}=${viewerSess.rawToken}`,
          },
        });
        expect(denied.statusCode).toBe(403);
        expect(denied.json().error.code).toBe('FORBIDDEN');
      }

      // 3. OWNER gets real overview counts & safe paginated user list without any secret fields
      const ownerOverview = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/overview',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}` },
      });
      expect(ownerOverview.statusCode).toBe(200);
      expect(ownerOverview.json().counts).toMatchObject({
        totalAdmins: 2,
        activeAdmins: 2,
        availableRoles: 7,
        activeSessions: 2,
      });

      const usersRes = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/users?page=1&pageSize=10&search=owner',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}` },
      });
      expect(usersRes.statusCode).toBe(200);
      expect(usersRes.json().total).toBe(1);
      expect(usersRes.body).not.toContain('mfaSecretEncrypted');
      expect(usersRes.body).not.toContain('mfaPendingSecretEncrypted');
      expect(usersRes.body).not.toContain('mfaRecoveryCodeHashes');
      expect(usersRes.body).not.toContain('mfaLastTotpStep');
      expect(usersRes.body).not.toContain('tokenHash');
    });

    it('provisions verified Firebase admin user, rejects invalid/unverified Firebase identity, enforces Last Owner & anti-escalation rules', async () => {
      const now = new Date('2026-11-23T12:00:00.000Z');
      const store = new UnifiedMasterAdminTestStore(now);

      const owner = store.seedUser({
        email: 'owner@empowereducare.example',
        displayName: 'Primary Owner',
        roles: ['OWNER'],
        now,
      });
      const superAdmin = store.seedUser({
        email: 'super@empowereducare.example',
        displayName: 'Super Admin',
        roles: ['SUPER_ADMIN'],
        now,
      });
      const courseMgr = store.seedUser({
        email: 'courses@empowereducare.example',
        displayName: 'Course Manager',
        roles: ['COURSE_MANAGER'],
        mfaEnrolled: false,
        now,
      });

      const ownerSess = store.seedSession(owner.id, { now });
      const superSess = store.seedSession(superAdmin.id, { now });
      const courseMgrSess = store.seedSession(courseMgr.id, { now });

      const verifier = createFirebaseStub({
        usersByUid: new Map<string, FirebaseUserRecordSummary>([
          [
            'fb-new-verified-123',
            {
              uid: 'fb-new-verified-123',
              email: 'newadmin@empowereducare.example',
              emailVerified: true,
              disabled: false,
              displayName: 'New Operations Admin',
            },
          ],
          [
            'fb-unverified-456',
            {
              uid: 'fb-unverified-456',
              email: 'unverified@empowereducare.example',
              emailVerified: false,
              disabled: false,
              displayName: 'Unverified',
            },
          ],
        ]),
      });

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        authRepository: store,
        adminRepository: store,
        auditRepository: store,
        firebaseVerifier: verifier,
        now: () => now,
      });
      appsToClose.push(app);

      const ownerCsrf = await fetchCsrfToken(app, ownerSess.rawToken);
      const superCsrf = await fetchCsrfToken(app, superSess.rawToken);

      // 1. Valid provisioning with verified Firebase UID -> 201 + audit logs
      const createOk = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/users',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
        payload: {
          firebaseUid: 'fb-new-verified-123',
          email: 'newadmin@empowereducare.example',
          displayName: 'New Operations Admin',
          status: 'active',
          roles: ['ADMIN'],
        },
      });
      expect(createOk.statusCode).toBe(201);
      expect(createOk.json().user.email).toBe('newadmin@empowereducare.example');
      expect(
        store.auditLogs.some((l) => l.action === 'admin.account_created')
      ).toBe(true);

      // 2. Rejects unverified Firebase email & unknown Firebase UID (400)
      const createUnverified = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/users',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
        payload: {
          firebaseUid: 'fb-unverified-456',
          email: 'unverified@empowereducare.example',
          roles: ['VIEWER'],
        },
      });
      expect(createUnverified.statusCode).toBe(400);
      expect(createUnverified.json().error.code).toBe(
        'FIREBASE_EMAIL_UNVERIFIED'
      );

      // 3. Rejects invalid payload (400)
      const createInvalid = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/users',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
        payload: {
          firebaseUid: 'short',
          email: 'not-an-email',
          roles: [],
        },
      });
      expect(createInvalid.statusCode).toBe(400);

      // 4. SUPER_ADMIN cannot assign OWNER role (403) or self-escalate (403)
      const superAssignOwner = await app.inject({
        method: 'PUT',
        url: `/api/v1/admin/users/${courseMgr.id}/roles`,
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${superSess.rawToken}`,
          'x-csrf-token': superCsrf,
        },
        payload: { roles: ['OWNER'] },
      });
      expect(superAssignOwner.statusCode).toBe(403);

      const superSelfEscalate = await app.inject({
        method: 'PUT',
        url: `/api/v1/admin/users/${superAdmin.id}/roles`,
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${superSess.rawToken}`,
          'x-csrf-token': superCsrf,
        },
        payload: { roles: ['OWNER'] },
      });
      expect(superSelfEscalate.statusCode).toBe(403);

      // 5. Last active OWNER cannot be demoted or suspended/disabled
      const demoteLastOwner = await app.inject({
        method: 'PUT',
        url: `/api/v1/admin/users/${owner.id}/roles`,
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
        payload: { roles: ['SUPER_ADMIN'] },
      });
      // Self role-change or last-owner protection blocks this cleanly
      expect([403, 409]).toContain(demoteLastOwner.statusCode);

      // Make another owner temporarily? No, verify non-Owner modifying Owner is blocked (403)
      const superSuspendOwner = await app.inject({
        method: 'PATCH',
        url: `/api/v1/admin/users/${owner.id}`,
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${superSess.rawToken}`,
          'x-csrf-token': superCsrf,
        },
        payload: { status: 'suspended' },
      });
      expect(superSuspendOwner.statusCode).toBe(403);

      // 6. Assigning mandatory-MFA role (ADMIN) to unenrolled user revokes their active session immediately
      const promoteCourseMgr = await app.inject({
        method: 'PUT',
        url: `/api/v1/admin/users/${courseMgr.id}/roles`,
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
        payload: { roles: ['ADMIN'] },
      });
      expect(promoteCourseMgr.statusCode).toBe(200);
      expect(promoteCourseMgr.json().revokedSessionCount).toBe(1);

      const courseMgrCheck = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: {
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${courseMgrSess.rawToken}`,
        },
      });
      expect(courseMgrCheck.statusCode).toBe(401);
    });

    it('provisions admin by verified email without manual firebaseUid and generates deterministic usr- UID for pending pre-invites', async () => {
      const now = new Date('2026-11-23T12:00:00.000Z');
      const store = new UnifiedMasterAdminTestStore(now);

      const owner = store.seedUser({
        email: 'owner@empowereducare.example',
        displayName: 'Primary Owner',
        roles: ['OWNER'],
        now,
      });
      const ownerSess = store.seedSession(owner.id, { now });

      const verifier = createFirebaseStub({
        usersByUid: new Map<string, FirebaseUserRecordSummary>([
          [
            'fb-auto-resolved-999',
            {
              uid: 'fb-auto-resolved-999',
              email: 'auto.counselor@empowereducare.example',
              emailVerified: true,
              disabled: false,
              displayName: 'Auto Resolved Counselor',
            },
          ],
        ]),
      });

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        authRepository: store,
        adminRepository: store,
        auditRepository: store,
        firebaseVerifier: verifier,
        now: () => now,
      });
      appsToClose.push(app);

      const ownerCsrf = await fetchCsrfToken(app, ownerSess.rawToken);

      // 1. Active admin provisioned by email only -> UID auto-resolved via Firebase getUserByEmail
      const autoRes = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/users',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
        payload: {
          email: 'auto.counselor@empowereducare.example',
          displayName: 'Auto Resolved Counselor',
          status: 'active',
          roles: ['ENQUIRY_MANAGER'],
        },
      });
      expect(autoRes.statusCode).toBe(201);
      const createdAutoId = autoRes.json().user.id as string;
      const autoDetail = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/users/${createdAutoId}`,
        headers: {
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
        },
      });
      expect(autoDetail.statusCode).toBe(200);
      expect(autoDetail.json().user.firebaseUid).toBe('fb-auto-resolved-999');

      // 2. Pending pre-invite admin not yet in Firebase -> deterministic usr-... UID generated
      const pendingRes = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/users',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
        payload: {
          email: 'future.faculty@empowereducare.example',
          displayName: 'Future Faculty',
          status: 'pending',
          roles: ['VIEWER'],
        },
      });
      expect(pendingRes.statusCode).toBe(201);
      const pendingId = pendingRes.json().user.id as string;
      const pendingDetail = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/users/${pendingId}`,
        headers: {
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
        },
      });
      expect(pendingDetail.statusCode).toBe(200);
      expect(pendingDetail.json().user.firebaseUid).toMatch(/^usr-[0-9a-f]{20}$/);
    });

    it('enforces role permission governance, session revocation invalidation, and strict read-only audit immutability', async () => {
      const now = new Date('2026-11-23T12:00:00.000Z');
      const store = new UnifiedMasterAdminTestStore(now);

      const owner = store.seedUser({
        email: 'owner@empowereducare.example',
        displayName: 'Primary Owner',
        roles: ['OWNER'],
        now,
      });
      const superAdmin = store.seedUser({
        email: 'super@empowereducare.example',
        displayName: 'Super Admin',
        roles: ['SUPER_ADMIN'],
        now,
      });
      const viewer = store.seedUser({
        email: 'viewer@empowereducare.example',
        displayName: 'Viewer',
        roles: ['VIEWER'],
        mfaEnrolled: false,
        now,
      });

      const ownerSess = store.seedSession(owner.id, { now });
      const superSess = store.seedSession(superAdmin.id, { now });
      const viewerSess1 = store.seedSession(viewer.id, { now });
      const viewerSess2 = store.seedSession(viewer.id, { now });

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        authRepository: store,
        adminRepository: store,
        auditRepository: store,
        firebaseVerifier: createFirebaseStub({}),
        now: () => now,
      });
      appsToClose.push(app);

      const ownerCsrf = await fetchCsrfToken(app, ownerSess.rawToken);
      const superCsrf = await fetchCsrfToken(app, superSess.rawToken);

      // 1. Roles & Permissions listing
      const rolesRes = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/roles',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}` },
      });
      expect(rolesRes.statusCode).toBe(200);
      expect(rolesRes.json().roles).toHaveLength(7);
      expect(rolesRes.json().customRolesSupported).toBe(false);

      const viewerRole = (
        rolesRes.json().roles as SafeAdminRoleSummary[]
      ).find((r) => r.roleKey === 'VIEWER')!;
      const ownerRole = (
        rolesRes.json().roles as SafeAdminRoleSummary[]
      ).find((r) => r.roleKey === 'OWNER')!;

      // 2. Non-Owner (SUPER_ADMIN) cannot modify system-managed role permissions (403)
      const superUpdateRole = await app.inject({
        method: 'PUT',
        url: `/api/v1/admin/roles/${viewerRole.id}/permissions`,
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${superSess.rawToken}`,
          'x-csrf-token': superCsrf,
        },
        payload: { permissions: ['dashboard.view', 'courses.view'] },
      });
      expect(superUpdateRole.statusCode).toBe(403);

      // 3. OWNER cannot strip core governance permissions from OWNER role (409)
      const stripOwnerCore = await app.inject({
        method: 'PUT',
        url: `/api/v1/admin/roles/${ownerRole.id}/permissions`,
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
        payload: { permissions: ['dashboard.view'] },
      });
      expect(stripOwnerCore.statusCode).toBe(409);
      expect(stripOwnerCore.json().error.code).toBe('SYSTEM_ROLE_PROTECTED');

      // 4. OWNER can update VIEWER permissions + audit log recorded
      const updateViewerRole = await app.inject({
        method: 'PUT',
        url: `/api/v1/admin/roles/${viewerRole.id}/permissions`,
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
        payload: {
          permissions: ['dashboard.view', 'courses.view', 'enquiries.view'],
        },
      });
      expect(updateViewerRole.statusCode).toBe(200);
      expect(updateViewerRole.json().role.permissions).toContain(
        'enquiries.view'
      );
      expect(
        store.auditLogs.some((l) => l.action === 'rbac.permission_changed')
      ).toBe(true);

      // 5. Sessions list returns safe DTOs (never tokenHash), blocks revoking current session directly
      const sessionsRes = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/sessions?status=active',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}` },
      });
      expect(sessionsRes.statusCode).toBe(200);
      expect(sessionsRes.json().total).toBe(4);
      expect(sessionsRes.body).not.toContain('tokenHash');

      const revokeSelf = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/sessions/${ownerSess.session.id}/revoke`,
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
      });
      expect(revokeSelf.statusCode).toBe(400);
      expect(revokeSelf.json().error.code).toBe(
        'USE_LOGOUT_FOR_CURRENT_SESSION'
      );

      // 6. Revoking single session actually invalidates it immediately
      const revokeSingle = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/sessions/${viewerSess1.session.id}/revoke`,
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
      });
      expect(revokeSingle.statusCode).toBe(200);

      expect(
        (
          await app.inject({
            method: 'GET',
            url: '/api/v1/auth/me',
            headers: {
              cookie: `${ADMIN_SESSION_COOKIE_NAME}=${viewerSess1.rawToken}`,
            },
          })
        ).statusCode
      ).toBe(401);

      // Second viewer session still valid until revoke-all
      expect(
        (
          await app.inject({
            method: 'GET',
            url: '/api/v1/auth/me',
            headers: {
              cookie: `${ADMIN_SESSION_COOKIE_NAME}=${viewerSess2.rawToken}`,
            },
          })
        ).statusCode
      ).toBe(200);

      const revokeAll = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/users/${viewer.id}/sessions/revoke-all`,
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
      });
      expect(revokeAll.statusCode).toBe(200);
      expect(revokeAll.json().revokedCount).toBe(1);

      expect(
        (
          await app.inject({
            method: 'GET',
            url: '/api/v1/auth/me',
            headers: {
              cookie: `${ADMIN_SESSION_COOKIE_NAME}=${viewerSess2.rawToken}`,
            },
          })
        ).statusCode
      ).toBe(401);

      // 7. Audit logs listing, filtering, detail, and strict API-level immutability (no PUT/PATCH/DELETE)
      const auditList = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/audit-logs?action=auth.session_revoked',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}` },
      });
      expect(auditList.statusCode).toBe(200);
      expect(auditList.json().immutable).toBe(true);
      expect(auditList.json().total).toBeGreaterThanOrEqual(2);

      const firstAuditId = auditList.json().items[0].id as string;
      const auditDetail = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/audit-logs/${firstAuditId}`,
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}` },
      });
      expect(auditDetail.statusCode).toBe(200);
      expect(auditDetail.json().event.id).toBe(firstAuditId);

      for (const method of ['PUT', 'PATCH', 'DELETE'] as const) {
        const res = await app.inject({
          method,
          url: `/api/v1/admin/audit-logs/${firstAuditId}`,
          headers: {
            origin: ADMIN_ORIGIN,
            cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
            'x-csrf-token': ownerCsrf,
          },
        });
        expect(res.statusCode).toBe(404);
      }
    });
  });

  describe('Section 10 Security Consistency Regressions (Atomicity, Concurrency & TOTP Replay Prevention)', () => {
    it('rolls back MFA enrollment confirmation atomically when critical audit persistence fails', async () => {
      const now = new Date('2026-11-23T12:00:00.000Z');
      const store = new UnifiedMasterAdminTestStore(now);
      const owner = store.seedUser({
        firebaseUid: 'fb-owner-mfa-atomic',
        email: 'owner-atomic@empowereducare.example',
        roles: ['OWNER'],
        mfaEnrolled: false,
        now,
      });
      const preEnroll = store.seedSession(owner.id, {
        now,
        state: 'mfa_enrollment_required',
      });

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        authRepository: store,
        adminRepository: store,
        auditRepository: store,
        firebaseVerifier: createFirebaseStub({}),
        now: () => now,
      });
      appsToClose.push(app);

      const csrf = await fetchCsrfToken(app, preEnroll.rawToken);
      const enrollRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/enroll',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preEnroll.rawToken}`,
          'x-csrf-token': csrf,
        },
      });
      expect(enrollRes.statusCode).toBe(200);
      const secretBase32 = enrollRes.json().secretBase32 as string;
      const pendingBefore = store.users.get(owner.id)!.mfaPendingSecretEncrypted;
      const validCode = generateTotpTokenForSecret(secretBase32, now.getTime());

      // Force critical audit failure -> entire enrollment transaction must roll back!
      store.shouldFailNextAudit = true;
      const failedConfirm = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/confirm',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preEnroll.rawToken}`,
          'x-csrf-token': csrf,
        },
        payload: { code: validCode },
      });
      expect(failedConfirm.statusCode).toBe(500);

      // Verify clean rollback: mfaEnrolled still false, pending secret preserved, old session still active, no new session created
      const ownerAfter = store.users.get(owner.id)!;
      expect(ownerAfter.mfaEnrolled).toBe(false);
      expect(ownerAfter.mfaSecretEncrypted).toBeNull();
      expect(ownerAfter.mfaPendingSecretEncrypted).toBe(pendingBefore);
      expect(ownerAfter.mfaRecoveryCodeHashes).toEqual([]);
      expect(store.sessions.size).toBe(1);
      expect(store.sessions.get(preEnroll.session.id)!.revokedAt).toBeNull();
    });

    it('rolls back recovery-code consumption on audit failure and prevents concurrent double-consumption via row locking', async () => {
      const now = new Date('2026-11-23T12:00:00.000Z');
      const store = new UnifiedMasterAdminTestStore(now);
      const code1 = 'ABCD-EFGH-2345';
      const code2 = 'JKLM-NPQR-6789';
      const owner = store.seedUser({
        firebaseUid: 'fb-owner-rec-atomic',
        email: 'owner-rec@empowereducare.example',
        roles: ['OWNER'],
        mfaEnrolled: true,
        mfaRecoveryCodeHashes: [
          { hash: hashRecoveryCode(code1, TEST_MFA_KEY_BUF), usedAt: null },
          { hash: hashRecoveryCode(code2, TEST_MFA_KEY_BUF), usedAt: null },
        ],
        now,
      });

      const sess1 = store.seedSession(owner.id, { now, state: 'mfa_required' });
      const sess2 = store.seedSession(owner.id, { now, state: 'mfa_required' });

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        authRepository: store,
        adminRepository: store,
        auditRepository: store,
        firebaseVerifier: createFirebaseStub({}),
        now: () => now,
      });
      appsToClose.push(app);

      const csrf1 = await fetchCsrfToken(app, sess1.rawToken);
      const csrf2 = await fetchCsrfToken(app, sess2.rawToken);

      // 1. Audit failure during recovery verification must roll back recovery-code consumption!
      store.shouldFailNextAudit = true;
      const failedVerify = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/verify',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sess1.rawToken}`,
          'x-csrf-token': csrf1,
        },
        payload: { recoveryCode: code1 },
      });
      expect(failedVerify.statusCode).toBe(500);
      expect(store.users.get(owner.id)!.mfaRecoveryCodeHashes[0]!.usedAt).toBeNull();

      // 2. Concurrent submission of the SAME recovery code across two sessions -> strictly 1 succeeds, 1 fails with 401!
      const [r1, r2] = await Promise.all([
        app.inject({
          method: 'POST',
          url: '/api/v1/auth/mfa/verify',
          headers: {
            origin: ADMIN_ORIGIN,
            cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sess1.rawToken}`,
            'x-csrf-token': csrf1,
          },
          payload: { recoveryCode: code1 },
        }),
        app.inject({
          method: 'POST',
          url: '/api/v1/auth/mfa/verify',
          headers: {
            origin: ADMIN_ORIGIN,
            cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sess2.rawToken}`,
            'x-csrf-token': csrf2,
          },
          payload: { recoveryCode: code1 },
        }),
      ]);

      const statuses = [r1.statusCode, r2.statusCode].sort();
      expect(statuses).toEqual([200, 401]);
      expect(
        store.users.get(owner.id)!.mfaRecoveryCodeHashes[0]!.usedAt
      ).not.toBeNull();
    });

    it('rejects TOTP code replay both sequentially and under concurrent verification requests', async () => {
      const now = new Date('2026-11-23T12:00:00.000Z');
      const store = new UnifiedMasterAdminTestStore(now);
      const rawSecret = 'JBSWY3DPEHPK3PXP';
      const owner = store.seedUser({
        firebaseUid: 'fb-owner-totp-replay',
        email: 'owner-replay@empowereducare.example',
        roles: ['OWNER'],
        mfaEnrolled: true,
        mfaSecretEncrypted: encryptTotpSecret(rawSecret, TEST_MFA_KEY_BUF),
        now,
      });

      const sessA = store.seedSession(owner.id, { now, state: 'mfa_required' });
      const sessB = store.seedSession(owner.id, { now, state: 'mfa_required' });
      const sessC = store.seedSession(owner.id, { now, state: 'mfa_required' });

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        authRepository: store,
        adminRepository: store,
        auditRepository: store,
        firebaseVerifier: createFirebaseStub({}),
        now: () => now,
      });
      appsToClose.push(app);

      const csrfA = await fetchCsrfToken(app, sessA.rawToken);
      const csrfB = await fetchCsrfToken(app, sessB.rawToken);
      const csrfC = await fetchCsrfToken(app, sessC.rawToken);
      const totpCode = generateTotpTokenForSecret(rawSecret, now.getTime());

      // Concurrent replay race with identical 6-digit TOTP code -> strictly 1 succeeds, 1 rejected!
      const [resA, resB] = await Promise.all([
        app.inject({
          method: 'POST',
          url: '/api/v1/auth/mfa/verify',
          headers: {
            origin: ADMIN_ORIGIN,
            cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sessA.rawToken}`,
            'x-csrf-token': csrfA,
          },
          payload: { code: totpCode },
        }),
        app.inject({
          method: 'POST',
          url: '/api/v1/auth/mfa/verify',
          headers: {
            origin: ADMIN_ORIGIN,
            cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sessB.rawToken}`,
            'x-csrf-token': csrfB,
          },
          payload: { code: totpCode },
        }),
      ]);

      expect([resA.statusCode, resB.statusCode].sort()).toEqual([200, 401]);

      // Sequential replay of the exact same TOTP code in the same 30s window -> 401 rejected!
      const resC = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/verify',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sessC.rawToken}`,
          'x-csrf-token': csrfC,
        },
        payload: { code: totpCode },
      });
      expect(resC.statusCode).toBe(401);
      expect(resC.json().error.code).toBe('MFA_VERIFICATION_FAILED');
    });

    it('rolls back Firebase login session & lastLoginAt atomically when critical audit fails, and enforces rate limits on admin mutations', async () => {
      const now = new Date('2026-11-23T12:00:00.000Z');
      const store = new UnifiedMasterAdminTestStore(now);
      const viewer = store.seedUser({
        firebaseUid: 'fb-viewer-atomic-login',
        email: 'viewer-atomic@empowereducare.example',
        roles: ['VIEWER'],
        mfaEnrolled: false,
        now,
      });
      viewer.lastLoginAt = null;

      const owner = store.seedUser({
        email: 'owner-rl@empowereducare.example',
        roles: ['OWNER'],
        now,
      });
      const ownerSess = store.seedSession(owner.id, { now });

      const viewerToken = 'tok.viewer.atomic.login.12345678';
      const verifier = createFirebaseStub({
        tokens: new Map([
          [
            viewerToken,
            {
              uid: 'fb-viewer-atomic-login',
              email: 'viewer-atomic@empowereducare.example',
              emailVerified: true,
              displayName: 'Viewer',
              authTimeSeconds: 1700000000,
            },
          ],
        ]),
      });

      const app = await buildApp({
        env: makeTestEnv({
          ADMIN_MUTATION_RATE_LIMIT_MAX: '5',
          ADMIN_MUTATION_RATE_LIMIT_WINDOW_MS: '60000',
        }),
        databaseClient: createHealthyDbStub(),
        authRepository: store,
        adminRepository: store,
        auditRepository: store,
        firebaseVerifier: verifier,
        now: () => now,
      });
      appsToClose.push(app);

      // 1. Force critical audit failure during Firebase login -> no session created, no lastLoginAt, no cookie set!
      store.shouldFailNextAudit = true;
      const failedLogin = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: viewerToken },
      });
      expect(failedLogin.statusCode).toBe(500);
      expect(extractCookieValue(failedLogin.headers)).toBe('');
      expect(store.users.get(viewer.id)!.lastLoginAt).toBeNull();
      expect(
        [...store.sessions.values()].filter((s) => s.adminUserId === viewer.id)
      ).toHaveLength(0);

      // 2. Admin mutation rate limit enforced (max 5 requests per window -> 6th gets 429 RATE_LIMITED)
      const ownerCsrf = await fetchCsrfToken(app, ownerSess.rawToken);
      for (let i = 0; i < 5; i += 1) {
        const res = await app.inject({
          method: 'PATCH',
          url: `/api/v1/admin/users/${viewer.id}`,
          headers: {
            origin: ADMIN_ORIGIN,
            cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
            'x-csrf-token': ownerCsrf,
          },
          payload: { displayName: `Viewer Update ${i}` },
        });
        expect(res.statusCode).toBe(200);
      }

      const throttled = await app.inject({
        method: 'PATCH',
        url: `/api/v1/admin/users/${viewer.id}`,
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${ownerSess.rawToken}`,
          'x-csrf-token': ownerCsrf,
        },
        payload: { displayName: 'Viewer Update 3' },
      });
      expect(throttled.statusCode).toBe(429);
      expect(throttled.json().error.code).toBe('RATE_LIMITED');
    });
  });
});

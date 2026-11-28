import { Buffer } from 'node:buffer';
import {
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import type { CookieSerializeOptions } from '@fastify/cookie';
import { and, eq, isNull } from 'drizzle-orm';
import type { MasterAdminDb } from '../db/client.js';
import {
  adminPermissions,
  adminRolePermissions,
  adminRoles,
  adminSessions,
  adminUserRoles,
  adminUsers,
  type AdminSessionRecord,
  type AdminSessionState,
  type AdminUserRecord,
  type StoredRecoveryCodeHash,
} from '../db/schema/admin.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — OPAQUE SESSION & AUTH REPOSITORY (PHASE A1.3)
 *
 * - Generates 256-bit cryptographically random opaque session tokens.
 * - Stores ONLY SHA-256 hex digests in PostgreSQL (`admin_sessions.token_hash`).
 * - Enforces strict host-only cookie policy: `__Host-ee_admin_sid`
 *   (HttpOnly, Secure, SameSite=Lax, Path=/, NO Domain attribute).
 * - Derives session-bound CSRF tokens via HMAC-SHA256 and verifies in constant time.
 * - Provides an explicit `AuthRepository` interface backed by Drizzle ORM for
 *   production and clean in-memory mocks for deterministic unit tests.
 */

export const ADMIN_SESSION_COOKIE_NAME = '__Host-ee_admin_sid';

const CSRF_HKDF_SALT = Buffer.from('ee-master-admin-csrf-v1', 'utf8');
const CSRF_HKDF_INFO = Buffer.from('session-csrf-hmac-key', 'utf8');
const MIN_SESSION_TOKEN_LENGTH = 32;

/**
 * Generates a 256-bit (32-byte) cryptographically secure opaque session token.
 */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * Returns the lowercase 64-char SHA-256 hex digest of an opaque session token.
 */
export function hashSessionToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

/**
 * Constant-time equality comparison for equal-length UTF-8/hex strings.
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

/**
 * Strictly compliant host-only cookie attributes for `__Host-ee_admin_sid`.
 * Never weakened for HTTP local tests and never sets a `domain` attribute.
 */
export function buildSessionCookieOptions(
  maxAgeSeconds: number
): CookieSerializeOptions {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: Math.max(0, Math.floor(maxAgeSeconds)),
  };
}

export function buildClearSessionCookieOptions(): CookieSerializeOptions {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  };
}

/**
 * Derives a dedicated 32-byte CSRF HMAC key from the server key material via HKDF.
 */
export function deriveCsrfSigningKey(masterKey: Buffer | null): Buffer {
  const ikm = masterKey && masterKey.length === 32 ? masterKey : randomBytes(32);
  const derived = hkdfSync('sha256', ikm, CSRF_HKDF_SALT, CSRF_HKDF_INFO, 32);
  return Buffer.from(derived);
}

/**
 * Produces an unforgeable session-bound CSRF token tied to the current session ID
 * and session token hash (automatically rotates whenever the session rotates).
 */
export function deriveCsrfToken(options: {
  readonly sessionId: string;
  readonly sessionTokenHash: string;
  readonly csrfSigningKey: Buffer;
}): string {
  return createHmac('sha256', options.csrfSigningKey)
    .update(`${options.sessionId}:${options.sessionTokenHash}`, 'utf8')
    .digest('base64url');
}

export function verifyCsrfToken(options: {
  readonly providedToken: string | undefined;
  readonly sessionId: string;
  readonly sessionTokenHash: string;
  readonly csrfSigningKey: Buffer;
}): boolean {
  if (!options.providedToken || options.providedToken.trim().length < 24) {
    return false;
  }

  const expected = deriveCsrfToken({
    sessionId: options.sessionId,
    sessionTokenHash: options.sessionTokenHash,
    csrfSigningKey: options.csrfSigningKey,
  });

  return timingSafeEqualStrings(options.providedToken.trim(), expected);
}

/**
 * Sanitizes an incoming User-Agent header into a short safe summary.
 */
export function summarizeUserAgent(rawHeader: string | string[] | undefined): string | null {
  const value = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (!value || typeof value !== 'string') {
    return null;
  }
  const cleaned = value.replace(/[\r\n\t\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return null;
  }
  return cleaned.slice(0, 160);
}

export function isPlausibleSessionToken(rawToken: string | undefined): rawToken is string {
  return (
    typeof rawToken === 'string' &&
    rawToken.length >= MIN_SESSION_TOKEN_LENGTH &&
    rawToken.length <= 128 &&
    /^[A-Za-z0-9_-]+$/.test(rawToken)
  );
}

export interface SessionLifecyclePolicy {
  readonly idleTimeoutMinutes: number;
  readonly absoluteTimeoutHours: number;
}

export function computeSessionExpiries(
  now: Date,
  policy: SessionLifecyclePolicy,
  state: AdminSessionState
): { readonly idleExpiresAt: Date; readonly absoluteExpiresAt: Date } {
  // Restricted pre-MFA / enrollment sessions get a tighter 10-minute window.
  const idleMinutes =
    state === 'active'
      ? policy.idleTimeoutMinutes
      : Math.min(policy.idleTimeoutMinutes, 10);

  const absoluteMs =
    state === 'active'
      ? policy.absoluteTimeoutHours * 60 * 60 * 1000
      : Math.min(policy.absoluteTimeoutHours * 60 * 60 * 1000, 30 * 60 * 1000);

  const idleExpiresAt = new Date(now.getTime() + idleMinutes * 60 * 1000);
  const absoluteExpiresAt = new Date(now.getTime() + absoluteMs);

  return {
    idleExpiresAt:
      idleExpiresAt.getTime() > absoluteExpiresAt.getTime()
        ? absoluteExpiresAt
        : idleExpiresAt,
    absoluteExpiresAt,
  };
}

export function isSessionExpired(session: AdminSessionRecord, now: Date): boolean {
  const nowMs = now.getTime();
  return (
    session.revokedAt !== null ||
    nowMs >= session.idleExpiresAt.getTime() ||
    nowMs >= session.absoluteExpiresAt.getTime()
  );
}

// -----------------------------------------------------------------------------
// AUTH REPOSITORY CONTRACT & DRIZZLE IMPLEMENTATION
// -----------------------------------------------------------------------------

export interface AdminUserWithAuthorization {
  readonly user: AdminUserRecord;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}

export interface SessionLookupResult {
  readonly session: AdminSessionRecord;
  readonly userWithAuth: AdminUserWithAuthorization;
}

export interface CreateSessionInput {
  readonly adminUserId: string;
  readonly tokenHash: string;
  readonly state: AdminSessionState;
  readonly mfaVerifiedAt: Date | null;
  readonly now: Date;
  readonly idleExpiresAt: Date;
  readonly absoluteExpiresAt: Date;
  readonly userAgentSummary: string | null;
}

export class TotpReplayError extends Error {
  readonly code = 'TOTP_REPLAY_DETECTED';

  constructor(message = 'Verification code has already been used.') {
    super(message);
    this.name = 'TotpReplayError';
  }
}

export class RecoveryCodeConsumptionError extends Error {
  readonly code = 'INVALID_OR_USED_RECOVERY_CODE';

  constructor(message = 'Recovery code is invalid or already used.') {
    super(message);
    this.name = 'RecoveryCodeConsumptionError';
  }
}

export class MfaStateConflictError extends Error {
  readonly code: 'MFA_ALREADY_ENROLLED' | 'MFA_ENROLLMENT_NOT_STARTED';

  constructor(
    code: 'MFA_ALREADY_ENROLLED' | 'MFA_ENROLLMENT_NOT_STARTED',
    message: string
  ) {
    super(message);
    this.name = 'MfaStateConflictError';
    this.code = code;
  }
}

export type AuthTransactionCallback<TResult = void> = (
  tx?: Parameters<Parameters<MasterAdminDb['transaction']>[0]>[0]
) => Promise<TResult>;

export interface CompleteFirebaseLoginOptions {
  readonly priorSessionId?: string | null;
  readonly nextSession: CreateSessionInput;
  readonly recordLastLogin: boolean;
  readonly onAudit?: (
    createdSession: AdminSessionRecord,
    tx?: Parameters<Parameters<MasterAdminDb['transaction']>[0]>[0]
  ) => Promise<void>;
}

export interface CompleteMfaEnrollmentOptions {
  readonly adminUserId: string;
  readonly expectedPendingSecretEncrypted: string;
  readonly encryptedActiveSecret: string;
  readonly recoveryCodeHashes: StoredRecoveryCodeHash[];
  readonly matchedTotpStep: number;
  readonly oldSessionId: string;
  readonly nextSession: CreateSessionInput;
  readonly onAudit?: (
    createdSession: AdminSessionRecord,
    tx?: Parameters<Parameters<MasterAdminDb['transaction']>[0]>[0]
  ) => Promise<void>;
}

export interface CompleteMfaVerificationTotpOptions {
  readonly method: 'totp';
  readonly adminUserId: string;
  readonly matchedTotpStep: number;
  readonly oldSessionId: string;
  readonly nextSession: CreateSessionInput;
  readonly onAudit?: (
    createdSession: AdminSessionRecord,
    tx?: Parameters<Parameters<MasterAdminDb['transaction']>[0]>[0]
  ) => Promise<void>;
}

export interface CompleteMfaVerificationRecoveryOptions {
  readonly method: 'recovery_code';
  readonly adminUserId: string;
  /**
   * Executed strictly inside the database row lock (`FOR UPDATE`) against the
   * latest committed recovery-code hashes so concurrent submissions cannot both consume the same code.
   */
  readonly consumeFromStoredHashes: (
    storedHashes: readonly StoredRecoveryCodeHash[]
  ) => {
    readonly valid: boolean;
    readonly updatedHashes: StoredRecoveryCodeHash[];
    readonly remainingRecoveryCodes: number;
  };
  readonly oldSessionId: string;
  readonly nextSession: CreateSessionInput;
  readonly onAudit?: (
    createdSession: AdminSessionRecord,
    remainingRecoveryCodes: number,
    tx?: Parameters<Parameters<MasterAdminDb['transaction']>[0]>[0]
  ) => Promise<void>;
}

export type CompleteMfaVerificationOptions =
  | CompleteMfaVerificationTotpOptions
  | CompleteMfaVerificationRecoveryOptions;

export interface CompleteMfaVerificationResult {
  readonly session: AdminSessionRecord;
  readonly remainingRecoveryCodes?: number;
}

export interface AuthRepository {
  findAdminByFirebaseUid(firebaseUid: string): Promise<AdminUserWithAuthorization | null>;
  findAdminById(adminUserId: string): Promise<AdminUserWithAuthorization | null>;
  findSessionByTokenHash(tokenHash: string): Promise<SessionLookupResult | null>;
  createSession(input: CreateSessionInput): Promise<AdminSessionRecord>;
  touchSession(sessionId: string, now: Date, nextIdleExpiresAt: Date): Promise<void>;
  revokeSession(
    sessionId: string,
    now: Date,
    reason: string,
    onAudit?: AuthTransactionCallback
  ): Promise<void>;
  revokeAllUserSessions(adminUserId: string, now: Date, reason: string): Promise<void>;
  rotateSession(options: {
    readonly oldSessionId: string;
    readonly revokeReason: string;
    readonly nextSession: CreateSessionInput;
    readonly onAudit?: AuthTransactionCallback;
  }): Promise<AdminSessionRecord>;
  recordSuccessfulLogin(adminUserId: string, now: Date): Promise<void>;
  savePendingMfaSecret(
    adminUserId: string,
    encryptedPendingSecret: string,
    now: Date
  ): Promise<void>;
  activateMfaEnrollment(options: {
    readonly adminUserId: string;
    readonly encryptedActiveSecret: string;
    readonly recoveryCodeHashes: StoredRecoveryCodeHash[];
    readonly now: Date;
  }): Promise<void>;
  updateRecoveryCodeHashes(
    adminUserId: string,
    recoveryCodeHashes: StoredRecoveryCodeHash[],
    now: Date
  ): Promise<void>;
  /** Atomic Phase A1.5 transaction: optional prior session revoke + new session + optional lastLoginAt + audit. */
  completeFirebaseLogin?(
    options: CompleteFirebaseLoginOptions
  ): Promise<AdminSessionRecord>;
  /** Atomic Phase A1.5 transaction: row-locked TOTP replay check + MFA activation + recovery hashes + session rotation + lastLoginAt + audit. */
  completeMfaEnrollment?(
    options: CompleteMfaEnrollmentOptions
  ): Promise<AdminSessionRecord>;
  /** Atomic Phase A1.5 transaction: row-locked TOTP replay check OR recovery code consumption + session rotation + lastLoginAt + audit. */
  completeMfaVerification?(
    options: CompleteMfaVerificationOptions
  ): Promise<CompleteMfaVerificationResult>;
}

async function loadRolesAndPermissions(
  db: MasterAdminDb,
  adminUserId: string
): Promise<{ roles: string[]; permissions: string[] }> {
  const assignedRoles = await db
    .select({
      roleId: adminRoles.id,
      roleKey: adminRoles.roleKey,
    })
    .from(adminUserRoles)
    .innerJoin(adminRoles, eq(adminUserRoles.roleId, adminRoles.id))
    .where(eq(adminUserRoles.adminUserId, adminUserId));

  const roleKeys = [...new Set(assignedRoles.map((row) => row.roleKey))];
  if (roleKeys.length === 0) {
    return { roles: [], permissions: [] };
  }

  const assignedPerms = await db
    .select({
      permissionKey: adminPermissions.permissionKey,
    })
    .from(adminUserRoles)
    .innerJoin(
      adminRolePermissions,
      eq(adminUserRoles.roleId, adminRolePermissions.roleId)
    )
    .innerJoin(
      adminPermissions,
      eq(adminRolePermissions.permissionId, adminPermissions.id)
    )
    .where(eq(adminUserRoles.adminUserId, adminUserId));

  const permissionKeys = [
    ...new Set(assignedPerms.map((row) => row.permissionKey)),
  ];

  return { roles: roleKeys, permissions: permissionKeys };
}

/**
 * Drizzle ORM implementation of `AuthRepository` backed by PostgreSQL (`empower_master_admin`).
 */
export function createDrizzleAuthRepository(db: MasterAdminDb): AuthRepository {
  const findAdminById = async (
    adminUserId: string
  ): Promise<AdminUserWithAuthorization | null> => {
    const [user] = await db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.id, adminUserId))
      .limit(1);

    if (!user) return null;
    const { roles, permissions } = await loadRolesAndPermissions(db, user.id);
    return { user, roles, permissions };
  };

  return {
    async findAdminByFirebaseUid(
      firebaseUid: string
    ): Promise<AdminUserWithAuthorization | null> {
      const [user] = await db
        .select()
        .from(adminUsers)
        .where(eq(adminUsers.firebaseUid, firebaseUid))
        .limit(1);

      if (!user) return null;
      const { roles, permissions } = await loadRolesAndPermissions(db, user.id);
      return { user, roles, permissions };
    },

    findAdminById,

    async findSessionByTokenHash(
      tokenHash: string
    ): Promise<SessionLookupResult | null> {
      const [session] = await db
        .select()
        .from(adminSessions)
        .where(eq(adminSessions.tokenHash, tokenHash))
        .limit(1);

      if (!session) return null;

      // Constant-time verification of stored SHA-256 digest.
      if (!timingSafeEqualStrings(session.tokenHash, tokenHash)) {
        return null;
      }

      const userWithAuth = await findAdminById(session.adminUserId);
      if (!userWithAuth) return null;

      return { session, userWithAuth };
    },

    async createSession(input: CreateSessionInput): Promise<AdminSessionRecord> {
      const [created] = await db
        .insert(adminSessions)
        .values({
          adminUserId: input.adminUserId,
          tokenHash: input.tokenHash,
          state: input.state,
          mfaVerifiedAt: input.mfaVerifiedAt,
          createdAt: input.now,
          lastActivityAt: input.now,
          idleExpiresAt: input.idleExpiresAt,
          absoluteExpiresAt: input.absoluteExpiresAt,
          userAgentSummary: input.userAgentSummary,
        })
        .returning();

      if (!created) {
        throw new Error('Failed to create admin session.');
      }
      return created;
    },

    async touchSession(
      sessionId: string,
      now: Date,
      nextIdleExpiresAt: Date
    ): Promise<void> {
      await db
        .update(adminSessions)
        .set({
          lastActivityAt: now,
          idleExpiresAt: nextIdleExpiresAt,
        })
        .where(
          and(eq(adminSessions.id, sessionId), isNull(adminSessions.revokedAt))
        );
    },

    async revokeSession(
      sessionId: string,
      now: Date,
      reason: string,
      onAudit?: (
        tx?: Parameters<Parameters<MasterAdminDb['transaction']>[0]>[0]
      ) => Promise<void>
    ): Promise<void> {
      if (onAudit) {
        await db.transaction(async (tx) => {
          await tx
            .update(adminSessions)
            .set({
              revokedAt: now,
              revokedReason: reason.slice(0, 120),
            })
            .where(
              and(eq(adminSessions.id, sessionId), isNull(adminSessions.revokedAt))
            );
          await onAudit(tx);
        });
        return;
      }

      await db
        .update(adminSessions)
        .set({
          revokedAt: now,
          revokedReason: reason.slice(0, 120),
        })
        .where(
          and(eq(adminSessions.id, sessionId), isNull(adminSessions.revokedAt))
        );
    },

    async revokeAllUserSessions(
      adminUserId: string,
      now: Date,
      reason: string
    ): Promise<void> {
      await db
        .update(adminSessions)
        .set({
          revokedAt: now,
          revokedReason: reason.slice(0, 120),
        })
        .where(
          and(
            eq(adminSessions.adminUserId, adminUserId),
            isNull(adminSessions.revokedAt)
          )
        );
    },

    async rotateSession(options: {
      readonly oldSessionId: string;
      readonly revokeReason: string;
      readonly nextSession: CreateSessionInput;
      readonly onAudit?: (
        tx?: Parameters<Parameters<MasterAdminDb['transaction']>[0]>[0]
      ) => Promise<void>;
    }): Promise<AdminSessionRecord> {
      return db.transaction(async (tx) => {
        await tx
          .update(adminSessions)
          .set({
            revokedAt: options.nextSession.now,
            revokedReason: options.revokeReason.slice(0, 120),
          })
          .where(
            and(
              eq(adminSessions.id, options.oldSessionId),
              isNull(adminSessions.revokedAt)
            )
          );

        const [created] = await tx
          .insert(adminSessions)
          .values({
            adminUserId: options.nextSession.adminUserId,
            tokenHash: options.nextSession.tokenHash,
            state: options.nextSession.state,
            mfaVerifiedAt: options.nextSession.mfaVerifiedAt,
            createdAt: options.nextSession.now,
            lastActivityAt: options.nextSession.now,
            idleExpiresAt: options.nextSession.idleExpiresAt,
            absoluteExpiresAt: options.nextSession.absoluteExpiresAt,
            userAgentSummary: options.nextSession.userAgentSummary,
          })
          .returning();

        if (!created) {
          throw new Error('Failed to rotate admin session.');
        }

        if (options.onAudit) {
          await options.onAudit(tx);
        }

        return created;
      });
    },

    async recordSuccessfulLogin(adminUserId: string, now: Date): Promise<void> {
      await db
        .update(adminUsers)
        .set({
          lastLoginAt: now,
          updatedAt: now,
        })
        .where(eq(adminUsers.id, adminUserId));
    },

    async savePendingMfaSecret(
      adminUserId: string,
      encryptedPendingSecret: string,
      now: Date
    ): Promise<void> {
      await db
        .update(adminUsers)
        .set({
          mfaPendingSecretEncrypted: encryptedPendingSecret,
          updatedAt: now,
        })
        .where(eq(adminUsers.id, adminUserId));
    },

    async activateMfaEnrollment(options: {
      readonly adminUserId: string;
      readonly encryptedActiveSecret: string;
      readonly recoveryCodeHashes: StoredRecoveryCodeHash[];
      readonly now: Date;
    }): Promise<void> {
      await db
        .update(adminUsers)
        .set({
          mfaEnrolled: true,
          mfaSecretEncrypted: options.encryptedActiveSecret,
          mfaPendingSecretEncrypted: null,
          mfaEnrolledAt: options.now,
          mfaRecoveryCodeHashes: options.recoveryCodeHashes,
          updatedAt: options.now,
        })
        .where(eq(adminUsers.id, options.adminUserId));
    },

    async updateRecoveryCodeHashes(
      adminUserId: string,
      recoveryCodeHashes: StoredRecoveryCodeHash[],
      now: Date
    ): Promise<void> {
      await db
        .update(adminUsers)
        .set({
          mfaRecoveryCodeHashes: recoveryCodeHashes,
          updatedAt: now,
        })
        .where(eq(adminUsers.id, adminUserId));
    },

    async completeFirebaseLogin(
      options: CompleteFirebaseLoginOptions
    ): Promise<AdminSessionRecord> {
      return db.transaction(async (tx) => {
        if (options.priorSessionId) {
          await tx
            .update(adminSessions)
            .set({
              revokedAt: options.nextSession.now,
              revokedReason: 'reauthenticated',
            })
            .where(
              and(
                eq(adminSessions.id, options.priorSessionId),
                isNull(adminSessions.revokedAt)
              )
            );
        }

        const [created] = await tx
          .insert(adminSessions)
          .values({
            adminUserId: options.nextSession.adminUserId,
            tokenHash: options.nextSession.tokenHash,
            state: options.nextSession.state,
            mfaVerifiedAt: options.nextSession.mfaVerifiedAt,
            createdAt: options.nextSession.now,
            lastActivityAt: options.nextSession.now,
            idleExpiresAt: options.nextSession.idleExpiresAt,
            absoluteExpiresAt: options.nextSession.absoluteExpiresAt,
            userAgentSummary: options.nextSession.userAgentSummary,
          })
          .returning();

        if (!created) {
          throw new Error('Failed to create admin session.');
        }

        if (options.recordLastLogin) {
          await tx
            .update(adminUsers)
            .set({
              lastLoginAt: options.nextSession.now,
              updatedAt: options.nextSession.now,
            })
            .where(eq(adminUsers.id, options.nextSession.adminUserId));
        }

        if (options.onAudit) {
          await options.onAudit(created, tx);
        }

        return created;
      });
    },

    async completeMfaEnrollment(
      options: CompleteMfaEnrollmentOptions
    ): Promise<AdminSessionRecord> {
      return db.transaction(async (tx) => {
        // Lock the admin_users row to serialize concurrent MFA confirmation attempts.
        const [lockedUser] = await tx
          .select()
          .from(adminUsers)
          .where(eq(adminUsers.id, options.adminUserId))
          .for('update');

        if (!lockedUser) {
          throw new MfaStateConflictError(
            'MFA_ENROLLMENT_NOT_STARTED',
            'Administrator account was not found.'
          );
        }

        if (lockedUser.mfaEnrolled) {
          throw new MfaStateConflictError(
            'MFA_ALREADY_ENROLLED',
            'Multi-factor authentication is already enrolled for this account.'
          );
        }

        if (
          !lockedUser.mfaPendingSecretEncrypted ||
          lockedUser.mfaPendingSecretEncrypted !==
            options.expectedPendingSecretEncrypted
        ) {
          throw new MfaStateConflictError(
            'MFA_ENROLLMENT_NOT_STARTED',
            'MFA enrollment must be initiated before confirmation.'
          );
        }

        if (
          lockedUser.mfaLastTotpStep !== null &&
          options.matchedTotpStep <= lockedUser.mfaLastTotpStep
        ) {
          throw new TotpReplayError();
        }

        await tx
          .update(adminUsers)
          .set({
            mfaEnrolled: true,
            mfaSecretEncrypted: options.encryptedActiveSecret,
            mfaPendingSecretEncrypted: null,
            mfaEnrolledAt: options.nextSession.now,
            mfaLastTotpStep: options.matchedTotpStep,
            mfaRecoveryCodeHashes: options.recoveryCodeHashes,
            lastLoginAt: options.nextSession.now,
            updatedAt: options.nextSession.now,
          })
          .where(eq(adminUsers.id, options.adminUserId));

        await tx
          .update(adminSessions)
          .set({
            revokedAt: options.nextSession.now,
            revokedReason: 'mfa_enrollment_confirmed',
          })
          .where(
            and(
              eq(adminSessions.id, options.oldSessionId),
              isNull(adminSessions.revokedAt)
            )
          );

        const [created] = await tx
          .insert(adminSessions)
          .values({
            adminUserId: options.nextSession.adminUserId,
            tokenHash: options.nextSession.tokenHash,
            state: options.nextSession.state,
            mfaVerifiedAt: options.nextSession.mfaVerifiedAt,
            createdAt: options.nextSession.now,
            lastActivityAt: options.nextSession.now,
            idleExpiresAt: options.nextSession.idleExpiresAt,
            absoluteExpiresAt: options.nextSession.absoluteExpiresAt,
            userAgentSummary: options.nextSession.userAgentSummary,
          })
          .returning();

        if (!created) {
          throw new Error('Failed to rotate admin session.');
        }

        if (options.onAudit) {
          await options.onAudit(created, tx);
        }

        return created;
      });
    },

    async completeMfaVerification(
      options: CompleteMfaVerificationOptions
    ): Promise<CompleteMfaVerificationResult> {
      return db.transaction(async (tx) => {
        // Lock the admin_users row so concurrent TOTP or recovery-code attempts serialize atomically.
        const [lockedUser] = await tx
          .select()
          .from(adminUsers)
          .where(eq(adminUsers.id, options.adminUserId))
          .for('update');

        if (!lockedUser || !lockedUser.mfaEnrolled || !lockedUser.mfaSecretEncrypted) {
          throw new RecoveryCodeConsumptionError(
            'MFA is not active for this account.'
          );
        }

        let remainingRecoveryCodes: number | undefined;

        if (options.method === 'totp') {
          if (
            lockedUser.mfaLastTotpStep !== null &&
            options.matchedTotpStep <= lockedUser.mfaLastTotpStep
          ) {
            throw new TotpReplayError();
          }

          await tx
            .update(adminUsers)
            .set({
              mfaLastTotpStep: options.matchedTotpStep,
              lastLoginAt: options.nextSession.now,
              updatedAt: options.nextSession.now,
            })
            .where(eq(adminUsers.id, options.adminUserId));
        } else {
          const consumed = options.consumeFromStoredHashes(
            lockedUser.mfaRecoveryCodeHashes ?? []
          );
          if (!consumed.valid) {
            throw new RecoveryCodeConsumptionError();
          }
          remainingRecoveryCodes = consumed.remainingRecoveryCodes;

          await tx
            .update(adminUsers)
            .set({
              mfaRecoveryCodeHashes: consumed.updatedHashes,
              lastLoginAt: options.nextSession.now,
              updatedAt: options.nextSession.now,
            })
            .where(eq(adminUsers.id, options.adminUserId));
        }

        await tx
          .update(adminSessions)
          .set({
            revokedAt: options.nextSession.now,
            revokedReason: 'mfa_verified',
          })
          .where(
            and(
              eq(adminSessions.id, options.oldSessionId),
              isNull(adminSessions.revokedAt)
            )
          );

        const [created] = await tx
          .insert(adminSessions)
          .values({
            adminUserId: options.nextSession.adminUserId,
            tokenHash: options.nextSession.tokenHash,
            state: options.nextSession.state,
            mfaVerifiedAt: options.nextSession.mfaVerifiedAt,
            createdAt: options.nextSession.now,
            lastActivityAt: options.nextSession.now,
            idleExpiresAt: options.nextSession.idleExpiresAt,
            absoluteExpiresAt: options.nextSession.absoluteExpiresAt,
            userAgentSummary: options.nextSession.userAgentSummary,
          })
          .returning();

        if (!created) {
          throw new Error('Failed to rotate admin session.');
        }

        if (options.method === 'totp' && options.onAudit) {
          await options.onAudit(created, tx);
        } else if (options.method === 'recovery_code' && options.onAudit) {
          await options.onAudit(created, remainingRecoveryCodes ?? 0, tx);
        }

        return {
          session: created,
          ...(remainingRecoveryCodes !== undefined
            ? { remainingRecoveryCodes }
            : {}),
        };
      });
    },
  };
}

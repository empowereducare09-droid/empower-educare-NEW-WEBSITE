import { Buffer } from 'node:buffer';
import { createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual, } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { adminPermissions, adminRolePermissions, adminRoles, adminSessions, adminUserRoles, adminUsers, } from '../db/schema/admin.js';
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
export function generateSessionToken() {
    return randomBytes(32).toString('base64url');
}
/**
 * Returns the lowercase 64-char SHA-256 hex digest of an opaque session token.
 */
export function hashSessionToken(rawToken) {
    return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}
/**
 * Constant-time equality comparison for equal-length UTF-8/hex strings.
 */
export function timingSafeEqualStrings(a, b) {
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
export function buildSessionCookieOptions(maxAgeSeconds) {
    return {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
        maxAge: Math.max(0, Math.floor(maxAgeSeconds)),
    };
}
export function buildClearSessionCookieOptions() {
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
export function deriveCsrfSigningKey(masterKey) {
    const ikm = masterKey && masterKey.length === 32 ? masterKey : randomBytes(32);
    const derived = hkdfSync('sha256', ikm, CSRF_HKDF_SALT, CSRF_HKDF_INFO, 32);
    return Buffer.from(derived);
}
/**
 * Produces an unforgeable session-bound CSRF token tied to the current session ID
 * and session token hash (automatically rotates whenever the session rotates).
 */
export function deriveCsrfToken(options) {
    return createHmac('sha256', options.csrfSigningKey)
        .update(`${options.sessionId}:${options.sessionTokenHash}`, 'utf8')
        .digest('base64url');
}
export function verifyCsrfToken(options) {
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
export function summarizeUserAgent(rawHeader) {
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
export function isPlausibleSessionToken(rawToken) {
    return (typeof rawToken === 'string' &&
        rawToken.length >= MIN_SESSION_TOKEN_LENGTH &&
        rawToken.length <= 128 &&
        /^[A-Za-z0-9_-]+$/.test(rawToken));
}
export function computeSessionExpiries(now, policy, state) {
    // Restricted pre-MFA / enrollment sessions get a tighter 10-minute window.
    const idleMinutes = state === 'active'
        ? policy.idleTimeoutMinutes
        : Math.min(policy.idleTimeoutMinutes, 10);
    const absoluteMs = state === 'active'
        ? policy.absoluteTimeoutHours * 60 * 60 * 1000
        : Math.min(policy.absoluteTimeoutHours * 60 * 60 * 1000, 30 * 60 * 1000);
    const idleExpiresAt = new Date(now.getTime() + idleMinutes * 60 * 1000);
    const absoluteExpiresAt = new Date(now.getTime() + absoluteMs);
    return {
        idleExpiresAt: idleExpiresAt.getTime() > absoluteExpiresAt.getTime()
            ? absoluteExpiresAt
            : idleExpiresAt,
        absoluteExpiresAt,
    };
}
export function isSessionExpired(session, now) {
    const nowMs = now.getTime();
    return (session.revokedAt !== null ||
        nowMs >= session.idleExpiresAt.getTime() ||
        nowMs >= session.absoluteExpiresAt.getTime());
}
export class TotpReplayError extends Error {
    code = 'TOTP_REPLAY_DETECTED';
    constructor(message = 'Verification code has already been used.') {
        super(message);
        this.name = 'TotpReplayError';
    }
}
export class RecoveryCodeConsumptionError extends Error {
    code = 'INVALID_OR_USED_RECOVERY_CODE';
    constructor(message = 'Recovery code is invalid or already used.') {
        super(message);
        this.name = 'RecoveryCodeConsumptionError';
    }
}
export class MfaStateConflictError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.name = 'MfaStateConflictError';
        this.code = code;
    }
}
async function loadRolesAndPermissions(db, adminUserId) {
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
        .innerJoin(adminRolePermissions, eq(adminUserRoles.roleId, adminRolePermissions.roleId))
        .innerJoin(adminPermissions, eq(adminRolePermissions.permissionId, adminPermissions.id))
        .where(eq(adminUserRoles.adminUserId, adminUserId));
    const permissionKeys = [
        ...new Set(assignedPerms.map((row) => row.permissionKey)),
    ];
    return { roles: roleKeys, permissions: permissionKeys };
}
/**
 * Drizzle ORM implementation of `AuthRepository` backed by PostgreSQL (`empower_master_admin`).
 */
export function createDrizzleAuthRepository(db) {
    const findAdminById = async (adminUserId) => {
        const [user] = await db
            .select()
            .from(adminUsers)
            .where(eq(adminUsers.id, adminUserId))
            .limit(1);
        if (!user)
            return null;
        const { roles, permissions } = await loadRolesAndPermissions(db, user.id);
        return { user, roles, permissions };
    };
    return {
        async findAdminByFirebaseUid(firebaseUid) {
            const [user] = await db
                .select()
                .from(adminUsers)
                .where(eq(adminUsers.firebaseUid, firebaseUid))
                .limit(1);
            if (!user)
                return null;
            const { roles, permissions } = await loadRolesAndPermissions(db, user.id);
            return { user, roles, permissions };
        },
        findAdminById,
        async findSessionByTokenHash(tokenHash) {
            const [session] = await db
                .select()
                .from(adminSessions)
                .where(eq(adminSessions.tokenHash, tokenHash))
                .limit(1);
            if (!session)
                return null;
            // Constant-time verification of stored SHA-256 digest.
            if (!timingSafeEqualStrings(session.tokenHash, tokenHash)) {
                return null;
            }
            const userWithAuth = await findAdminById(session.adminUserId);
            if (!userWithAuth)
                return null;
            return { session, userWithAuth };
        },
        async createSession(input) {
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
        async touchSession(sessionId, now, nextIdleExpiresAt) {
            await db
                .update(adminSessions)
                .set({
                lastActivityAt: now,
                idleExpiresAt: nextIdleExpiresAt,
            })
                .where(and(eq(adminSessions.id, sessionId), isNull(adminSessions.revokedAt)));
        },
        async revokeSession(sessionId, now, reason, onAudit) {
            if (onAudit) {
                await db.transaction(async (tx) => {
                    await tx
                        .update(adminSessions)
                        .set({
                        revokedAt: now,
                        revokedReason: reason.slice(0, 120),
                    })
                        .where(and(eq(adminSessions.id, sessionId), isNull(adminSessions.revokedAt)));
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
                .where(and(eq(adminSessions.id, sessionId), isNull(adminSessions.revokedAt)));
        },
        async revokeAllUserSessions(adminUserId, now, reason) {
            await db
                .update(adminSessions)
                .set({
                revokedAt: now,
                revokedReason: reason.slice(0, 120),
            })
                .where(and(eq(adminSessions.adminUserId, adminUserId), isNull(adminSessions.revokedAt)));
        },
        async rotateSession(options) {
            return db.transaction(async (tx) => {
                await tx
                    .update(adminSessions)
                    .set({
                    revokedAt: options.nextSession.now,
                    revokedReason: options.revokeReason.slice(0, 120),
                })
                    .where(and(eq(adminSessions.id, options.oldSessionId), isNull(adminSessions.revokedAt)));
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
        async recordSuccessfulLogin(adminUserId, now) {
            await db
                .update(adminUsers)
                .set({
                lastLoginAt: now,
                updatedAt: now,
            })
                .where(eq(adminUsers.id, adminUserId));
        },
        async savePendingMfaSecret(adminUserId, encryptedPendingSecret, now) {
            await db
                .update(adminUsers)
                .set({
                mfaPendingSecretEncrypted: encryptedPendingSecret,
                updatedAt: now,
            })
                .where(eq(adminUsers.id, adminUserId));
        },
        async activateMfaEnrollment(options) {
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
        async updateRecoveryCodeHashes(adminUserId, recoveryCodeHashes, now) {
            await db
                .update(adminUsers)
                .set({
                mfaRecoveryCodeHashes: recoveryCodeHashes,
                updatedAt: now,
            })
                .where(eq(adminUsers.id, adminUserId));
        },
        async completeFirebaseLogin(options) {
            return db.transaction(async (tx) => {
                if (options.priorSessionId) {
                    await tx
                        .update(adminSessions)
                        .set({
                        revokedAt: options.nextSession.now,
                        revokedReason: 'reauthenticated',
                    })
                        .where(and(eq(adminSessions.id, options.priorSessionId), isNull(adminSessions.revokedAt)));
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
        async completeMfaEnrollment(options) {
            return db.transaction(async (tx) => {
                // Lock the admin_users row to serialize concurrent MFA confirmation attempts.
                const [lockedUser] = await tx
                    .select()
                    .from(adminUsers)
                    .where(eq(adminUsers.id, options.adminUserId))
                    .for('update');
                if (!lockedUser) {
                    throw new MfaStateConflictError('MFA_ENROLLMENT_NOT_STARTED', 'Administrator account was not found.');
                }
                if (lockedUser.mfaEnrolled) {
                    throw new MfaStateConflictError('MFA_ALREADY_ENROLLED', 'Multi-factor authentication is already enrolled for this account.');
                }
                if (!lockedUser.mfaPendingSecretEncrypted ||
                    lockedUser.mfaPendingSecretEncrypted !==
                        options.expectedPendingSecretEncrypted) {
                    throw new MfaStateConflictError('MFA_ENROLLMENT_NOT_STARTED', 'MFA enrollment must be initiated before confirmation.');
                }
                if (lockedUser.mfaLastTotpStep !== null &&
                    options.matchedTotpStep <= lockedUser.mfaLastTotpStep) {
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
                    .where(and(eq(adminSessions.id, options.oldSessionId), isNull(adminSessions.revokedAt)));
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
        async completeMfaVerification(options) {
            return db.transaction(async (tx) => {
                // Lock the admin_users row so concurrent TOTP or recovery-code attempts serialize atomically.
                const [lockedUser] = await tx
                    .select()
                    .from(adminUsers)
                    .where(eq(adminUsers.id, options.adminUserId))
                    .for('update');
                if (!lockedUser || !lockedUser.mfaEnrolled || !lockedUser.mfaSecretEncrypted) {
                    throw new RecoveryCodeConsumptionError('MFA is not active for this account.');
                }
                let remainingRecoveryCodes;
                if (options.method === 'totp') {
                    if (lockedUser.mfaLastTotpStep !== null &&
                        options.matchedTotpStep <= lockedUser.mfaLastTotpStep) {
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
                }
                else {
                    const consumed = options.consumeFromStoredHashes(lockedUser.mfaRecoveryCodeHashes ?? []);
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
                    .where(and(eq(adminSessions.id, options.oldSessionId), isNull(adminSessions.revokedAt)));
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
                }
                else if (options.method === 'recovery_code' && options.onAudit) {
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
//# sourceMappingURL=session.js.map
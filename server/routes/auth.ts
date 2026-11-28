import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { FirebaseVerificationError } from '../auth/firebase.js';
import {
  consumeRecoveryCode,
  generateRecoveryCodes,
  generateTotpEnrollment,
  MfaConfigurationError,
  verifyTotpCodeWithStep,
} from '../auth/mfa.js';
import { requiresMandatoryMfa } from '../auth/rbac.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  buildClearSessionCookieOptions,
  buildSessionCookieOptions,
  computeSessionExpiries,
  generateSessionToken,
  hashSessionToken,
  MfaStateConflictError,
  RecoveryCodeConsumptionError,
  summarizeUserAgent,
  TotpReplayError,
} from '../auth/session.js';
import type { AdminSessionState } from '../db/schema/admin.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — AUTHENTICATION API ROUTES (PHASE A1.3 / A1.4)
 *
 * Documented endpoints:
 * - POST /api/v1/auth/firebase
 * - POST /api/v1/auth/mfa/verify
 * - POST /api/v1/auth/mfa/enroll
 * - POST /api/v1/auth/mfa/confirm
 * - POST /api/v1/auth/logout
 * - GET  /api/v1/auth/me
 * - GET  /api/v1/auth/csrf
 *
 * A1.4 AUDIT & HARDENING GUARANTEES:
 * - Records structured append-only audit events for authentication, MFA, logout,
 *   and session revocations without duplicate events per logical operation.
 * - Critical state-changing security mutations persist their audit entry inside
 *   the same database transaction when backed by PostgreSQL, rolling back on failure.
 * - Enforces dedicated sliding-window rate limits on Firebase login, MFA verify/enroll/confirm,
 *   recovery-code verification (stricter separate bucket), and logout/admin mutations
 *   without permanent DoS lockouts.
 * - Never exposes database or audit infrastructure details to HTTP clients.
 */

const firebaseLoginBodySchema = z.object({
  idToken: z.string().trim().min(20, 'Invalid ID token').max(8192, 'Invalid ID token'),
});

const mfaConfirmBodySchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Verification code must be 6 digits'),
});

const mfaVerifyBodySchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Verification code must be 6 digits')
      .optional(),
    recoveryCode: z
      .string()
      .trim()
      .min(8, 'Invalid recovery code')
      .max(32, 'Invalid recovery code')
      .optional(),
  })
  .refine(
    (data) => Boolean(data.code) !== Boolean(data.recoveryCode),
    'Provide either a 6-digit TOTP code or a single-use recovery code.'
  );

/**
 * Bounded in-memory sliding-window limiter dedicated specifically to recovery-code
 * verification attempts (stricter than general TOTP MFA without permanent lockouts).
 */
function createSlidingWindowLimiter(maxAttempts: number, windowMs: number) {
  const buckets = new Map<string, number[]>();

  return {
    consume(key: string, nowMs: number): boolean {
      const cutoff = nowMs - windowMs;
      const existing = buckets.get(key) ?? [];
      const active = existing.filter((ts) => ts > cutoff);

      if (active.length >= maxAttempts) {
        buckets.set(key, active);
        return false;
      }

      active.push(nowMs);
      buckets.set(key, active);

      // Keep memory bounded against arbitrary key growth.
      if (buckets.size > 10000) {
        for (const [k, timestamps] of buckets) {
          if (timestamps.every((ts) => ts <= cutoff)) {
            buckets.delete(k);
          }
        }
      }

      return true;
    },
  };
}

function setNoStoreHeaders(reply: FastifyReply): void {
  reply.header('Cache-Control', 'no-store');
  reply.header('Pragma', 'no-cache');
}

function sendSafeError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: 400 | 401 | 403 | 409 | 429 | 503,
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

function sendGenericAuthFailure(request: FastifyRequest, reply: FastifyReply) {
  return sendSafeError(
    request,
    reply,
    401,
    'AUTHENTICATION_FAILED',
    'Authentication failed.'
  );
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  const { env } = app.auth;
  const requireCriticalAudit = (): boolean =>
    app.audit.isConfigured || env.APP_ENV !== 'local';

  const authRateLimitConfig = {
    max: env.AUTH_RATE_LIMIT_MAX,
    timeWindow: env.AUTH_RATE_LIMIT_WINDOW_MS,
    keyGenerator(request: FastifyRequest): string {
      return `auth:${request.ip}`;
    },
  };

  const mfaRateLimitConfig = {
    max: env.MFA_RATE_LIMIT_MAX,
    timeWindow: env.MFA_RATE_LIMIT_WINDOW_MS,
    keyGenerator(request: FastifyRequest): string {
      const uid = request.adminAuth?.userId ?? 'anon';
      return `mfa:${request.ip}:${uid}`;
    },
  };

  const recoveryCodeLimiter = createSlidingWindowLimiter(
    env.RECOVERY_RATE_LIMIT_MAX,
    env.RECOVERY_RATE_LIMIT_WINDOW_MS
  );

  /**
   * POST /api/v1/auth/firebase
   * Verifies a Firebase ID token, checks authorization in Master Admin PostgreSQL,
   * enforces mandatory MFA state, and issues an opaque backend-managed session cookie.
   */
  app.post(
    '/api/v1/auth/firebase',
    {
      config: { rateLimit: authRateLimitConfig },
      preHandler: [app.auth.requireExactAdminOrigin],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const { firebaseVerifier, repo, mfaEncryptionKey, now } = app.auth;
      if (!firebaseVerifier.isConfigured || !repo) {
        request.log.warn(
          { event: 'auth.firebase.service_unavailable', requestId: request.id },
          'Authentication service unavailable due to missing backend configuration'
        );
        return sendSafeError(
          request,
          reply,
          503,
          'AUTH_SERVICE_UNAVAILABLE',
          'Authentication service is currently unavailable.'
        );
      }

      const currentTime = now();
      const parsedBody = firebaseLoginBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        await app.audit.record(
          {
            action: 'auth.login_failed',
            resourceType: 'auth_session',
            outcome: 'failure',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            occurredAt: currentTime,
            metadata: { reasonCode: 'MALFORMED_REQUEST' },
          },
          { critical: false }
        );
        return sendGenericAuthFailure(request, reply);
      }

      let verifiedIdentity;
      try {
        verifiedIdentity = await firebaseVerifier.verifyIdToken(
          parsedBody.data.idToken
        );
      } catch (err) {
        const failureCode =
          err instanceof FirebaseVerificationError ? err.code : 'VERIFICATION_FAILED';
        request.log.warn(
          {
            event: 'auth.firebase.verification_rejected',
            reasonCode: failureCode,
            requestId: request.id,
          },
          'Firebase ID token verification failed'
        );
        await app.audit.record(
          {
            action: 'auth.login_failed',
            resourceType: 'auth_session',
            outcome: 'failure',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            occurredAt: currentTime,
            metadata: { reasonCode: failureCode },
          },
          { critical: false }
        );
        return sendGenericAuthFailure(request, reply);
      }

      // Resolve Firebase UID against Master Admin PostgreSQL (never auto-provision admins).
      const adminRecord = await repo.findAdminByFirebaseUid(verifiedIdentity.uid);
      if (!adminRecord) {
        request.log.warn(
          { event: 'auth.firebase.identity_unrecognized', requestId: request.id },
          'Verified external identity is not an authorized Master Admin'
        );
        await app.audit.record(
          {
            action: 'auth.login_failed',
            actor: { firebaseUid: verifiedIdentity.uid },
            resourceType: 'auth_session',
            outcome: 'failure',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            occurredAt: currentTime,
            metadata: { reasonCode: 'UNKNOWN_ADMIN_IDENTITY' },
          },
          { critical: false }
        );
        return sendGenericAuthFailure(request, reply);
      }

      const { user, roles, permissions } = adminRecord;
      if (
        user.status !== 'active' ||
        user.email.trim().toLowerCase() !== verifiedIdentity.email
      ) {
        const reasonCode =
          user.status !== 'active' ? 'ACCOUNT_NOT_ACTIVE' : 'EMAIL_MISMATCH';
        request.log.warn(
          {
            event: 'auth.firebase.account_rejected',
            accountStatus: user.status,
            requestId: request.id,
          },
          'Admin account rejected during authentication'
        );
        await app.audit.record(
          {
            action: 'auth.login_failed',
            actor: {
              userId: user.id,
              firebaseUid: verifiedIdentity.uid,
              roles,
            },
            resourceType: 'admin_user',
            resourceId: user.id,
            outcome: 'failure',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            occurredAt: currentTime,
            metadata: {
              reasonCode,
              accountStatus: user.status,
            },
          },
          { critical: false }
        );
        return sendGenericAuthFailure(request, reply);
      }

      const mfaMandatory = requiresMandatoryMfa(roles);
      let nextState: AdminSessionState;

      if (user.mfaEnrolled) {
        nextState = 'mfa_required';
      } else if (mfaMandatory) {
        nextState = 'mfa_enrollment_required';
      } else {
        nextState = 'active';
      }

      // Fail closed if MFA is required for this account but server encryption key is missing.
      if (nextState !== 'active' && !mfaEncryptionKey) {
        request.log.error(
          { event: 'auth.mfa.encryption_key_missing', requestId: request.id },
          'Refusing login because MFA is required and MFA_ENCRYPTION_KEY is unavailable'
        );
        return sendSafeError(
          request,
          reply,
          503,
          'MFA_SERVICE_UNAVAILABLE',
          'Authentication service is currently unavailable.'
        );
      }

      const priorSession = request.adminAuth
        ? {
            sessionId: request.adminAuth.sessionId,
            state: request.adminAuth.sessionState,
            userId: request.adminAuth.userId,
            firebaseUid: request.adminAuth.firebaseUid,
            roles: request.adminAuth.roles,
          }
        : null;

      const rawSessionToken = generateSessionToken();
      const tokenHash = hashSessionToken(rawSessionToken);
      const { idleExpiresAt, absoluteExpiresAt } = computeSessionExpiries(
        currentTime,
        {
          idleTimeoutMinutes: env.SESSION_IDLE_TIMEOUT_MINUTES,
          absoluteTimeoutHours: env.SESSION_ABSOLUTE_TIMEOUT_HOURS,
        },
        nextState
      );

      const nextSessionInput = {
        adminUserId: user.id,
        tokenHash,
        state: nextState,
        mfaVerifiedAt: null,
        now: currentTime,
        idleExpiresAt,
        absoluteExpiresAt,
        userAgentSummary: summarizeUserAgent(request.headers['user-agent']),
      };

      const recordLoginAudits = async (
        createdSessionId: string,
        tx?: Parameters<
          NonNullable<Parameters<NonNullable<typeof repo.completeFirebaseLogin>>[0]['onAudit']>
        >[1]
      ) => {
        if (priorSession) {
          await app.audit.record(
            {
              action: 'auth.session_revoked',
              actor: {
                userId: priorSession.userId,
                firebaseUid: priorSession.firebaseUid,
                roles: priorSession.roles,
              },
              resourceType: 'auth_session',
              resourceId: priorSession.sessionId,
              outcome: 'success',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              occurredAt: currentTime,
              metadata: {
                revocationReason: 'reauthenticated',
                sessionState: priorSession.state,
              },
            },
            { tx, critical: false }
          );
        }

        // Single logical audit event: `auth.login_success` when active immediately, or
        // `auth.firebase_verified` when MFA enrollment/verification is still required.
        await app.audit.record(
          {
            action:
              nextState === 'active'
                ? 'auth.login_success'
                : 'auth.firebase_verified',
            actor: {
              userId: user.id,
              firebaseUid: verifiedIdentity.uid,
              roles,
            },
            resourceType: 'auth_session',
            resourceId: createdSessionId,
            outcome: 'success',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            occurredAt: currentTime,
            metadata: {
              sessionState: nextState,
              mfaRequired: nextState !== 'active',
            },
          },
          { tx, critical: requireCriticalAudit() }
        );
      };

      if (repo.completeFirebaseLogin) {
        await repo.completeFirebaseLogin({
          priorSessionId: priorSession?.sessionId ?? null,
          nextSession: nextSessionInput,
          recordLastLogin: nextState === 'active',
          onAudit: async (createdSession, tx) => {
            await recordLoginAudits(createdSession.id, tx);
          },
        });
      } else {
        if (priorSession) {
          await repo
            .revokeSession(priorSession.sessionId, currentTime, 'reauthenticated')
            .catch(() => undefined);
        }
        const createdSession = await repo.createSession(nextSessionInput);
        if (nextState === 'active') {
          await repo.recordSuccessfulLogin(user.id, currentTime);
        }
        await recordLoginAudits(createdSession.id);
      }

      const cookieMaxAgeSeconds = Math.max(
        60,
        Math.floor((absoluteExpiresAt.getTime() - currentTime.getTime()) / 1000)
      );

      reply.setCookie(
        ADMIN_SESSION_COOKIE_NAME,
        rawSessionToken,
        buildSessionCookieOptions(cookieMaxAgeSeconds)
      );

      request.log.info(
        {
          event: 'auth.firebase.session_issued',
          adminUserId: user.id,
          sessionState: nextState,
          requestId: request.id,
        },
        'Master Admin session issued'
      );

      return reply.code(200).send({
        authenticated: nextState === 'active',
        sessionState: nextState,
        mfaRequired: nextState !== 'active',
        mfaEnrolled: user.mfaEnrolled,
        user: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          roles,
          permissions: nextState === 'active' ? permissions : [],
        },
      });
    }
  );

  /**
   * GET /api/v1/auth/csrf
   * Returns a session-bound CSRF token for authenticated or pre-MFA sessions.
   */
  app.get('/api/v1/auth/csrf', async (request, reply) => {
    setNoStoreHeaders(reply);

    const auth = request.adminAuth;
    if (!auth) {
      return sendSafeError(
        request,
        reply,
        401,
        'UNAUTHENTICATED',
        'Authentication is required.'
      );
    }

    const csrfToken = app.auth.issueCsrfToken(auth);
    return reply.code(200).send({
      csrfToken,
      headerName: 'X-CSRF-Token',
    });
  });

  /**
   * GET /api/v1/auth/me
   * Returns authoritative admin identity, session state, roles, and permissions.
   */
  app.get('/api/v1/auth/me', async (request, reply) => {
    setNoStoreHeaders(reply);

    const auth = request.adminAuth;
    if (!auth) {
      return sendSafeError(
        request,
        reply,
        401,
        'UNAUTHENTICATED',
        'Authentication is required.'
      );
    }

    const isFullyActive = auth.sessionState === 'active';

    return reply.code(200).send({
      authenticated: isFullyActive,
      sessionId: auth.sessionId,
      sessionState: auth.sessionState,
      mfaRequired: !isFullyActive,
      mfaEnrolled: auth.mfaEnrolled,
      mfaVerifiedAt: auth.mfaVerifiedAt ? auth.mfaVerifiedAt.toISOString() : null,
      user: {
        id: auth.userId,
        email: auth.email,
        displayName: auth.displayName,
        status: auth.status,
        roles: [...auth.roles],
        permissions: isFullyActive ? [...auth.permissions] : [],
      },
    });
  });

  /**
   * POST /api/v1/auth/mfa/enroll
   * Generates a fresh RFC 6238 TOTP secret, stores ONLY AES-256-GCM ciphertext
   * in `mfa_pending_secret_encrypted`, and returns enrollment details once.
   */
  app.post(
    '/api/v1/auth/mfa/enroll',
    {
      config: { rateLimit: mfaRateLimitConfig },
      preHandler: [app.auth.requireExactAdminOrigin, app.auth.requireCsrfProtection],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const auth = request.adminAuth;
      const { repo, mfaEncryptionKey, now } = app.auth;
      if (!auth || !repo) {
        return sendSafeError(
          request,
          reply,
          401,
          'UNAUTHENTICATED',
          'Authentication is required.'
        );
      }

      if (auth.mfaEnrolled) {
        return sendSafeError(
          request,
          reply,
          409,
          'MFA_ALREADY_ENROLLED',
          'Multi-factor authentication is already enrolled for this account.'
        );
      }

      if (
        auth.sessionState !== 'mfa_enrollment_required' &&
        auth.sessionState !== 'active'
      ) {
        return sendSafeError(
          request,
          reply,
          403,
          'FORBIDDEN',
          'MFA enrollment is not permitted in the current session state.'
        );
      }

      if (!mfaEncryptionKey) {
        return sendSafeError(
          request,
          reply,
          503,
          'MFA_SERVICE_UNAVAILABLE',
          'Multi-factor authentication service is currently unavailable.'
        );
      }

      let material;
      try {
        material = generateTotpEnrollment({
          issuer: env.MFA_ISSUER,
          accountEmail: auth.email,
          encryptionKey: mfaEncryptionKey,
        });
      } catch (err) {
        if (err instanceof MfaConfigurationError) {
          return sendSafeError(
            request,
            reply,
            503,
            'MFA_SERVICE_UNAVAILABLE',
            'Multi-factor authentication service is currently unavailable.'
          );
        }
        throw err;
      }

      const currentTime = now();
      await repo.savePendingMfaSecret(
        auth.userId,
        material.encryptedSecret,
        currentTime
      );

      await app.audit.record(
        {
          action: 'mfa.enrollment_started',
          actor: {
            userId: auth.userId,
            firebaseUid: auth.firebaseUid,
            roles: auth.roles,
          },
          resourceType: 'mfa_factor',
          resourceId: auth.userId,
          outcome: 'success',
          requestId: request.id,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
          occurredAt: currentTime,
          metadata: {
            sessionState: auth.sessionState,
          },
        },
        { critical: requireCriticalAudit() }
      );

      request.log.info(
        {
          event: 'auth.mfa.enrollment_initiated',
          adminUserId: auth.userId,
          requestId: request.id,
        },
        'TOTP MFA enrollment initiated'
      );

      return reply.code(200).send({
        issuer: env.MFA_ISSUER,
        accountEmail: auth.email,
        secretBase32: material.secretBase32,
        otpauthUri: material.otpauthUri,
        mfaEnrolled: false,
      });
    }
  );

  /**
   * POST /api/v1/auth/mfa/confirm
   * Verifies a 6-digit TOTP code against the pending encrypted secret, activates MFA,
   * stores hashed single-use recovery codes, rotates the session token into `active`,
   * and transactionally records `mfa.enrollment_completed`.
   */
  app.post(
    '/api/v1/auth/mfa/confirm',
    {
      config: { rateLimit: mfaRateLimitConfig },
      preHandler: [app.auth.requireExactAdminOrigin, app.auth.requireCsrfProtection],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const auth = request.adminAuth;
      const { repo, mfaEncryptionKey, now } = app.auth;
      if (!auth || !repo) {
        return sendSafeError(
          request,
          reply,
          401,
          'UNAUTHENTICATED',
          'Authentication is required.'
        );
      }

      if (auth.mfaEnrolled) {
        return sendSafeError(
          request,
          reply,
          409,
          'MFA_ALREADY_ENROLLED',
          'Multi-factor authentication is already enrolled for this account.'
        );
      }

      if (!mfaEncryptionKey) {
        return sendSafeError(
          request,
          reply,
          503,
          'MFA_SERVICE_UNAVAILABLE',
          'Multi-factor authentication service is currently unavailable.'
        );
      }

      const currentTime = now();
      const parsed = mfaConfirmBodySchema.safeParse(request.body);
      if (!parsed.success) {
        await app.audit.record(
          {
            action: 'mfa.verification_failed',
            actor: {
              userId: auth.userId,
              firebaseUid: auth.firebaseUid,
              roles: auth.roles,
            },
            resourceType: 'mfa_factor',
            resourceId: auth.userId,
            outcome: 'failure',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            occurredAt: currentTime,
            metadata: {
              method: 'totp',
              stage: 'enrollment_confirm',
              reasonCode: 'MALFORMED_CODE',
            },
          },
          { critical: false }
        );
        return sendSafeError(
          request,
          reply,
          401,
          'MFA_VERIFICATION_FAILED',
          'Invalid verification code.'
        );
      }

      const fullAdmin = await repo.findAdminById(auth.userId);
      const pendingEncrypted = fullAdmin?.user.mfaPendingSecretEncrypted;
      if (!fullAdmin || !pendingEncrypted) {
        return sendSafeError(
          request,
          reply,
          400,
          'MFA_ENROLLMENT_NOT_STARTED',
          'MFA enrollment must be initiated before confirmation.'
        );
      }

      const totpResult = verifyTotpCodeWithStep({
        encryptedSecret: pendingEncrypted,
        encryptionKey: mfaEncryptionKey,
        issuer: env.MFA_ISSUER,
        accountEmail: auth.email,
        code: parsed.data.code,
        timestampMs: currentTime.getTime(),
      });

      if (!totpResult.valid || totpResult.matchedStep === null) {
        request.log.warn(
          {
            event: 'auth.mfa.confirm_rejected',
            adminUserId: auth.userId,
            requestId: request.id,
          },
          'TOTP MFA enrollment confirmation rejected'
        );
        await app.audit.record(
          {
            action: 'mfa.verification_failed',
            actor: {
              userId: auth.userId,
              firebaseUid: auth.firebaseUid,
              roles: auth.roles,
            },
            resourceType: 'mfa_factor',
            resourceId: auth.userId,
            outcome: 'failure',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            occurredAt: currentTime,
            metadata: {
              method: 'totp',
              stage: 'enrollment_confirm',
              reasonCode: 'INVALID_TOTP',
            },
          },
          { critical: false }
        );
        return sendSafeError(
          request,
          reply,
          401,
          'MFA_VERIFICATION_FAILED',
          'Invalid verification code.'
        );
      }

      const recoveryBundle = generateRecoveryCodes({
        encryptionKey: mfaEncryptionKey,
        count: 10,
      });

      // Rotate session token and activate MFA atomically inside a single transaction
      // alongside TOTP step replay tracking, lastLoginAt, and critical audit persistence.
      const nextRawToken = generateSessionToken();
      const nextTokenHash = hashSessionToken(nextRawToken);
      const { idleExpiresAt, absoluteExpiresAt } = computeSessionExpiries(
        currentTime,
        {
          idleTimeoutMinutes: env.SESSION_IDLE_TIMEOUT_MINUTES,
          absoluteTimeoutHours: env.SESSION_ABSOLUTE_TIMEOUT_HOURS,
        },
        'active'
      );

      const nextSessionInput = {
        adminUserId: auth.userId,
        tokenHash: nextTokenHash,
        state: 'active' as const,
        mfaVerifiedAt: currentTime,
        now: currentTime,
        idleExpiresAt,
        absoluteExpiresAt,
        userAgentSummary: summarizeUserAgent(request.headers['user-agent']),
      };

      const recordEnrollAudit = async (
        tx?: Parameters<
          NonNullable<Parameters<NonNullable<typeof repo.completeMfaEnrollment>>[0]['onAudit']>
        >[1]
      ) => {
        await app.audit.record(
          {
            action: 'mfa.enrollment_completed',
            actor: {
              userId: auth.userId,
              firebaseUid: auth.firebaseUid,
              roles: auth.roles,
            },
            resourceType: 'mfa_factor',
            resourceId: auth.userId,
            outcome: 'success',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            occurredAt: currentTime,
            metadata: {
              method: 'totp',
              sessionState: 'active',
              recoveryCodesIssued: recoveryBundle.plaintextCodes.length,
            },
          },
          { tx, critical: requireCriticalAudit() }
        );
      };

      try {
        if (repo.completeMfaEnrollment) {
          await repo.completeMfaEnrollment({
            adminUserId: auth.userId,
            expectedPendingSecretEncrypted: pendingEncrypted,
            encryptedActiveSecret: pendingEncrypted,
            recoveryCodeHashes: recoveryBundle.hashedRecords,
            matchedTotpStep: totpResult.matchedStep,
            oldSessionId: auth.sessionId,
            nextSession: nextSessionInput,
            onAudit: async (_createdSession, tx) => {
              await recordEnrollAudit(tx);
            },
          });
        } else {
          await repo.activateMfaEnrollment({
            adminUserId: auth.userId,
            encryptedActiveSecret: pendingEncrypted,
            recoveryCodeHashes: recoveryBundle.hashedRecords,
            now: currentTime,
          });
          await repo.rotateSession({
            oldSessionId: auth.sessionId,
            revokeReason: 'mfa_enrollment_confirmed',
            nextSession: nextSessionInput,
            onAudit: async (tx) => {
              await recordEnrollAudit(tx);
            },
          });
          await repo.recordSuccessfulLogin(auth.userId, currentTime);
        }
      } catch (err) {
        if (err instanceof MfaStateConflictError) {
          return sendSafeError(
            request,
            reply,
            err.code === 'MFA_ALREADY_ENROLLED' ? 409 : 400,
            err.code,
            err.message
          );
        }
        if (err instanceof TotpReplayError) {
          await app.audit.record(
            {
              action: 'mfa.verification_failed',
              actor: {
                userId: auth.userId,
                firebaseUid: auth.firebaseUid,
                roles: auth.roles,
              },
              resourceType: 'mfa_factor',
              resourceId: auth.userId,
              outcome: 'failure',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              occurredAt: currentTime,
              metadata: {
                method: 'totp',
                stage: 'enrollment_confirm',
                reasonCode: 'TOTP_REPLAY_DETECTED',
              },
            },
            { critical: false }
          );
          return sendSafeError(
            request,
            reply,
            401,
            'MFA_VERIFICATION_FAILED',
            'Invalid verification code.'
          );
        }
        throw err;
      }

      const cookieMaxAgeSeconds = Math.max(
        60,
        Math.floor((absoluteExpiresAt.getTime() - currentTime.getTime()) / 1000)
      );
      reply.setCookie(
        ADMIN_SESSION_COOKIE_NAME,
        nextRawToken,
        buildSessionCookieOptions(cookieMaxAgeSeconds)
      );

      request.log.info(
        {
          event: 'auth.mfa.enrollment_confirmed',
          adminUserId: auth.userId,
          requestId: request.id,
        },
        'TOTP MFA enrollment confirmed and session rotated'
      );

      return reply.code(200).send({
        authenticated: true,
        mfaEnrolled: true,
        sessionState: 'active',
        recoveryCodes: recoveryBundle.plaintextCodes,
      });
    }
  );

  /**
   * POST /api/v1/auth/mfa/verify
   * Verifies either a 6-digit TOTP code or a single-use recovery code for a
   * pre-MFA session, then rotates the session token into a fully active session.
   * Recovery-code attempts additionally enforce a stricter dedicated rate limit.
   */
  app.post(
    '/api/v1/auth/mfa/verify',
    {
      config: { rateLimit: mfaRateLimitConfig },
      preHandler: [app.auth.requireExactAdminOrigin, app.auth.requireCsrfProtection],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const auth = request.adminAuth;
      const { repo, mfaEncryptionKey, now } = app.auth;
      if (!auth || !repo) {
        return sendSafeError(
          request,
          reply,
          401,
          'UNAUTHENTICATED',
          'Authentication is required.'
        );
      }

      if (auth.sessionState !== 'mfa_required' || !auth.mfaEnrolled) {
        return sendSafeError(
          request,
          reply,
          403,
          'FORBIDDEN',
          'MFA verification is not applicable to the current session state.'
        );
      }

      if (!mfaEncryptionKey) {
        return sendSafeError(
          request,
          reply,
          503,
          'MFA_SERVICE_UNAVAILABLE',
          'Multi-factor authentication service is currently unavailable.'
        );
      }

      const currentTime = now();
      const parsed = mfaVerifyBodySchema.safeParse(request.body);
      if (!parsed.success) {
        await app.audit.record(
          {
            action: 'mfa.verification_failed',
            actor: {
              userId: auth.userId,
              firebaseUid: auth.firebaseUid,
              roles: auth.roles,
            },
            resourceType: 'mfa_factor',
            resourceId: auth.userId,
            outcome: 'failure',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            occurredAt: currentTime,
            metadata: {
              method: 'unknown',
              stage: 'login_verify',
              reasonCode: 'MALFORMED_CODE',
            },
          },
          { critical: false }
        );
        return sendSafeError(
          request,
          reply,
          401,
          'MFA_VERIFICATION_FAILED',
          'Invalid verification code.'
        );
      }

      // Dedicated stricter sliding-window rate limit for recovery-code attempts.
      if (parsed.data.recoveryCode) {
        const recoveryKey = `recovery:${request.ip}:${auth.userId}`;
        if (!recoveryCodeLimiter.consume(recoveryKey, currentTime.getTime())) {
          await app.audit.record(
            {
              action: 'mfa.verification_failed',
              actor: {
                userId: auth.userId,
                firebaseUid: auth.firebaseUid,
                roles: auth.roles,
              },
              resourceType: 'mfa_factor',
              resourceId: auth.userId,
              outcome: 'failure',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              occurredAt: currentTime,
              metadata: {
                method: 'recovery_code',
                stage: 'login_verify',
                reasonCode: 'RATE_LIMITED',
              },
            },
            { critical: false }
          );
          return sendSafeError(
            request,
            reply,
            429,
            'RATE_LIMITED',
            'Too many requests. Please try again later.'
          );
        }
      }

      const fullAdmin = await repo.findAdminById(auth.userId);
      if (!fullAdmin || !fullAdmin.user.mfaSecretEncrypted) {
        return sendSafeError(
          request,
          reply,
          401,
          'MFA_VERIFICATION_FAILED',
          'Invalid verification code.'
        );
      }

      const method: 'totp' | 'recovery_code' = parsed.data.code
        ? 'totp'
        : 'recovery_code';

      let matchedTotpStep: number | null = null;
      if (parsed.data.code) {
        const totpResult = verifyTotpCodeWithStep({
          encryptedSecret: fullAdmin.user.mfaSecretEncrypted,
          encryptionKey: mfaEncryptionKey,
          issuer: env.MFA_ISSUER,
          accountEmail: auth.email,
          code: parsed.data.code,
          timestampMs: currentTime.getTime(),
        });

        if (!totpResult.valid || totpResult.matchedStep === null) {
          request.log.warn(
            {
              event: 'auth.mfa.verify_rejected',
              adminUserId: auth.userId,
              method,
              requestId: request.id,
            },
            'MFA verification failed'
          );
          await app.audit.record(
            {
              action: 'mfa.verification_failed',
              actor: {
                userId: auth.userId,
                firebaseUid: auth.firebaseUid,
                roles: auth.roles,
              },
              resourceType: 'mfa_factor',
              resourceId: auth.userId,
              outcome: 'failure',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              occurredAt: currentTime,
              metadata: {
                method: 'totp',
                stage: 'login_verify',
                reasonCode: 'INVALID_TOTP',
              },
            },
            { critical: false }
          );
          return sendSafeError(
            request,
            reply,
            401,
            'MFA_VERIFICATION_FAILED',
            'Invalid verification code.'
          );
        }

        matchedTotpStep = totpResult.matchedStep;
      }

      // Prepare rotated session token; commit replay check / recovery code consumption,
      // session rotation, lastLoginAt, and critical audit atomically in ONE transaction.
      const nextRawToken = generateSessionToken();
      const nextTokenHash = hashSessionToken(nextRawToken);
      const { idleExpiresAt, absoluteExpiresAt } = computeSessionExpiries(
        currentTime,
        {
          idleTimeoutMinutes: env.SESSION_IDLE_TIMEOUT_MINUTES,
          absoluteTimeoutHours: env.SESSION_ABSOLUTE_TIMEOUT_HOURS,
        },
        'active'
      );

      const nextSessionInput = {
        adminUserId: auth.userId,
        tokenHash: nextTokenHash,
        state: 'active' as const,
        mfaVerifiedAt: currentTime,
        now: currentTime,
        idleExpiresAt,
        absoluteExpiresAt,
        userAgentSummary: summarizeUserAgent(request.headers['user-agent']),
      };

      const recordVerifySuccessAudit = async (
        remainingRecoveryCodes?: number,
        tx?: Parameters<
          NonNullable<Parameters<NonNullable<typeof repo.completeMfaEnrollment>>[0]['onAudit']>
        >[1]
      ) => {
        await app.audit.record(
          method === 'recovery_code'
            ? {
                action: 'mfa.recovery_code_used',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'mfa_factor',
                resourceId: auth.userId,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: currentTime,
                metadata: {
                  method: 'recovery_code',
                  sessionState: 'active',
                  remainingRecoveryCodes: remainingRecoveryCodes ?? 0,
                },
              }
            : {
                action: 'mfa.verification_success',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'mfa_factor',
                resourceId: auth.userId,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: currentTime,
                metadata: {
                  method: 'totp',
                  sessionState: 'active',
                },
              },
          { tx, critical: requireCriticalAudit() }
        );
      };

      try {
        if (repo.completeMfaVerification) {
          if (method === 'totp') {
            await repo.completeMfaVerification({
              method: 'totp',
              adminUserId: auth.userId,
              matchedTotpStep: matchedTotpStep!,
              oldSessionId: auth.sessionId,
              nextSession: nextSessionInput,
              onAudit: async (_createdSession, tx) => {
                await recordVerifySuccessAudit(undefined, tx);
              },
            });
          } else {
            const submittedRecoveryCode = parsed.data.recoveryCode!;
            await repo.completeMfaVerification({
              method: 'recovery_code',
              adminUserId: auth.userId,
              consumeFromStoredHashes: (storedHashes) => {
                const consumed = consumeRecoveryCode({
                  submittedCode: submittedRecoveryCode,
                  storedHashes,
                  encryptionKey: mfaEncryptionKey,
                  now: currentTime,
                });
                return {
                  valid: consumed.valid,
                  updatedHashes: consumed.updatedHashes,
                  remainingRecoveryCodes: consumed.updatedHashes.filter(
                    (entry) => entry.usedAt === null
                  ).length,
                };
              },
              oldSessionId: auth.sessionId,
              nextSession: nextSessionInput,
              onAudit: async (_createdSession, remaining, tx) => {
                await recordVerifySuccessAudit(remaining, tx);
              },
            });
          }
        } else {
          // Legacy repository fallback for backward compatibility with minimal test mocks.
          let remainingRecoveryCodes: number | undefined;
          if (method === 'recovery_code') {
            const consumed = consumeRecoveryCode({
              submittedCode: parsed.data.recoveryCode!,
              storedHashes: fullAdmin.user.mfaRecoveryCodeHashes ?? [],
              encryptionKey: mfaEncryptionKey,
              now: currentTime,
            });
            if (!consumed.valid) {
              throw new RecoveryCodeConsumptionError();
            }
            remainingRecoveryCodes = consumed.updatedHashes.filter(
              (entry) => entry.usedAt === null
            ).length;
            await repo.updateRecoveryCodeHashes(
              auth.userId,
              consumed.updatedHashes,
              currentTime
            );
          }

          await repo.rotateSession({
            oldSessionId: auth.sessionId,
            revokeReason: 'mfa_verified',
            nextSession: nextSessionInput,
            onAudit: async (tx) => {
              await recordVerifySuccessAudit(remainingRecoveryCodes, tx);
            },
          });
          await repo.recordSuccessfulLogin(auth.userId, currentTime);
        }
      } catch (err) {
        if (
          err instanceof TotpReplayError ||
          err instanceof RecoveryCodeConsumptionError
        ) {
          request.log.warn(
            {
              event: 'auth.mfa.verify_rejected',
              adminUserId: auth.userId,
              method,
              reasonCode: err.code,
              requestId: request.id,
            },
            'MFA verification failed'
          );
          await app.audit.record(
            {
              action: 'mfa.verification_failed',
              actor: {
                userId: auth.userId,
                firebaseUid: auth.firebaseUid,
                roles: auth.roles,
              },
              resourceType: 'mfa_factor',
              resourceId: auth.userId,
              outcome: 'failure',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              occurredAt: currentTime,
              metadata: {
                method,
                stage: 'login_verify',
                reasonCode: err.code,
              },
            },
            { critical: false }
          );
          return sendSafeError(
            request,
            reply,
            401,
            'MFA_VERIFICATION_FAILED',
            'Invalid verification code.'
          );
        }
        throw err;
      }

      const cookieMaxAgeSeconds = Math.max(
        60,
        Math.floor((absoluteExpiresAt.getTime() - currentTime.getTime()) / 1000)
      );
      reply.setCookie(
        ADMIN_SESSION_COOKIE_NAME,
        nextRawToken,
        buildSessionCookieOptions(cookieMaxAgeSeconds)
      );

      request.log.info(
        {
          event: 'auth.mfa.verify_succeeded',
          adminUserId: auth.userId,
          method,
          requestId: request.id,
        },
        'MFA verification succeeded and session rotated'
      );

      return reply.code(200).send({
        authenticated: true,
        sessionState: 'active',
        mfaVerified: true,
        method,
      });
    }
  );

  /**
   * POST /api/v1/auth/logout
   * Revokes the active backend session in PostgreSQL, records `auth.logout`
   * transactionally, and clears the host-only cookie.
   */
  app.post(
    '/api/v1/auth/logout',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [app.auth.requireExactAdminOrigin, app.auth.requireCsrfProtection],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const auth = request.adminAuth;
      const { repo, now } = app.auth;

      if (auth && repo) {
        const currentTime = now();
        await repo.revokeSession(
          auth.sessionId,
          currentTime,
          'user_logout',
          async (tx) => {
            await app.audit.record(
              {
                action: 'auth.logout',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'auth_session',
                resourceId: auth.sessionId,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: currentTime,
                metadata: {
                  sessionState: auth.sessionState,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          }
        );

        request.log.info(
          {
            event: 'auth.logout.revoked',
            adminUserId: auth.userId,
            requestId: request.id,
          },
          'Master Admin session revoked on logout'
        );
      }

      reply.setCookie(
        ADMIN_SESSION_COOKIE_NAME,
        '',
        buildClearSessionCookieOptions()
      );

      return reply.code(200).send({
        loggedOut: true,
      });
    }
  );
}

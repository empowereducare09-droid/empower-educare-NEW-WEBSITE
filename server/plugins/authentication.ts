import type { Buffer } from 'node:buffer';
import fastifyCookie from '@fastify/cookie';
import fastifyRateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  createFirebaseIdentityVerifier,
  type FirebaseIdentityVerifier,
} from '../auth/firebase.js';
import {
  requiresMandatoryMfa,
  type AuthenticatedAdminContext,
} from '../auth/rbac.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  computeSessionExpiries,
  createDrizzleAuthRepository,
  deriveCsrfSigningKey,
  deriveCsrfToken,
  hashSessionToken,
  isPlausibleSessionToken,
  isSessionExpired,
  verifyCsrfToken,
  type AuthRepository,
} from '../auth/session.js';
import { decodeSymmetricKey32, type ServerEnv } from '../config/env.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — AUTHENTICATION & CSRF PLUGIN (PHASE A1.3 / A1.4)
 *
 * Registers:
 * - `@fastify/cookie` for `__Host-ee_admin_sid` cookie parsing/serialization.
 * - `@fastify/rate-limit` (`global: false`) for explicit auth, MFA, and admin mutation rate limiting.
 * - Typed `app.auth` decoration holding Firebase verifier, AuthRepository,
 *   MFA AES-256-GCM key buffer, CSRF signing key, reusable rate-limit policies,
 *   and clock provider (testable).
 * - Session resolution hook loading `request.adminAuth` from PostgreSQL on every
 *   request carrying `__Host-ee_admin_sid` (enforcing idle timeout, absolute
 *   timeout, revocation, account status, and recording `auth.session_revoked` audit telemetry).
 * - Exact `Origin` and session-bound `X-CSRF-Token` enforcement helpers.
 */

export interface AuthRateLimitPolicies {
  readonly adminMutation: {
    readonly max: number;
    readonly timeWindow: number;
    keyGenerator(request: FastifyRequest): string;
  };
}

export interface AuthenticationServices {
  readonly env: ServerEnv;
  readonly firebaseVerifier: FirebaseIdentityVerifier;
  readonly repo: AuthRepository | null;
  readonly mfaEncryptionKey: Buffer | null;
  readonly csrfSigningKey: Buffer;
  readonly rateLimits: AuthRateLimitPolicies;
  readonly now: () => Date;
  issueCsrfToken(auth: AuthenticatedAdminContext): string;
  requireExactAdminOrigin(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void>;
  requireCsrfProtection(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void>;
}

export interface AuthenticationPluginOptions {
  readonly env: ServerEnv;
  /** Optional injected Firebase verifier for deterministic unit tests. */
  readonly firebaseVerifier?: FirebaseIdentityVerifier;
  /** Optional injected AuthRepository for deterministic unit tests. */
  readonly authRepository?: AuthRepository | null;
  /** Optional deterministic clock for idle/absolute timeout tests. */
  readonly now?: () => Date;
}

declare module 'fastify' {
  interface FastifyInstance {
    readonly auth: AuthenticationServices;
  }
}

async function authenticationPluginImpl(
  app: FastifyInstance,
  options: AuthenticationPluginOptions
): Promise<void> {
  const { env } = options;
  const now = options.now ?? (() => new Date());

  await app.register(fastifyCookie);
  await app.register(fastifyRateLimit, {
    global: false,
    errorResponseBuilder(_request, context) {
      const rateLimitError = new Error(
        'Too many requests. Please try again later.'
      ) as Error & { statusCode: number; code: string };
      rateLimitError.statusCode = context.statusCode ?? 429;
      rateLimitError.code = 'RATE_LIMITED';
      return rateLimitError;
    },
  });

  const firebaseVerifier =
    options.firebaseVerifier ?? createFirebaseIdentityVerifier(env);

  const repo: AuthRepository | null =
    options.authRepository !== undefined
      ? options.authRepository
      : app.db.orm
        ? createDrizzleAuthRepository(app.db.orm)
        : null;

  const mfaEncryptionKey = env.MFA_ENCRYPTION_KEY
    ? decodeSymmetricKey32(env.MFA_ENCRYPTION_KEY)
    : null;

  const csrfSigningKey = deriveCsrfSigningKey(mfaEncryptionKey);

  const rateLimits: AuthRateLimitPolicies = Object.freeze({
    adminMutation: Object.freeze({
      max: env.ADMIN_MUTATION_RATE_LIMIT_MAX,
      timeWindow: env.ADMIN_MUTATION_RATE_LIMIT_WINDOW_MS,
      keyGenerator(request: FastifyRequest): string {
        const uid = request.adminAuth?.userId ?? 'anon';
        return `admin-mutation:${request.ip}:${uid}`;
      },
    }),
  });

  const requireExactAdminOrigin = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> => {
    const originHeader = request.headers.origin;
    const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;

    if (!origin || origin !== env.CORS_ADMIN_ORIGIN) {
      await reply.code(403).send({
        error: {
          code: 'INVALID_ORIGIN',
          message: 'Request origin is not permitted.',
          requestId: request.id,
        },
      });
    }
  };

  const requireCsrfProtection = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> => {
    const auth = request.adminAuth;
    if (!auth) {
      await reply.code(401).send({
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication is required.',
          requestId: request.id,
        },
      });
      return;
    }

    const rawHeader = request.headers['x-csrf-token'];
    const providedToken = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

    const valid = verifyCsrfToken({
      providedToken,
      sessionId: auth.sessionId,
      sessionTokenHash: auth.sessionTokenHash,
      csrfSigningKey,
    });

    if (!valid) {
      await reply.code(403).send({
        error: {
          code: 'CSRF_INVALID',
          message: 'Invalid or missing CSRF token.',
          requestId: request.id,
        },
      });
    }
  };

  const services: AuthenticationServices = Object.freeze({
    env,
    firebaseVerifier,
    repo,
    mfaEncryptionKey,
    csrfSigningKey,
    rateLimits,
    now,
    issueCsrfToken(auth: AuthenticatedAdminContext): string {
      return deriveCsrfToken({
        sessionId: auth.sessionId,
        sessionTokenHash: auth.sessionTokenHash,
        csrfSigningKey,
      });
    },
    requireExactAdminOrigin,
    requireCsrfProtection,
  });

  app.decorate('auth', services);
  app.decorateRequest('adminAuth', null);

  // Resolve and validate backend-managed opaque session from `__Host-ee_admin_sid`
  // on every incoming request (never fails /health/live or public unauthenticated routes).
  app.addHook('preHandler', async (request) => {
    request.adminAuth = null;

    if (!repo) {
      return;
    }

    const rawCookieToken = request.cookies?.[ADMIN_SESSION_COOKIE_NAME];
    if (!isPlausibleSessionToken(rawCookieToken)) {
      return;
    }

    const tokenHash = hashSessionToken(rawCookieToken);
    const lookup = await repo.findSessionByTokenHash(tokenHash);
    if (!lookup) {
      return;
    }

    const { session, userWithAuth } = lookup;
    const currentTime = now();

    // Enforce server-side revocation, idle timeout (30m), and absolute lifetime (8h).
    if (isSessionExpired(session, currentTime)) {
      if (session.revokedAt === null) {
        const reason =
          currentTime.getTime() >= session.absoluteExpiresAt.getTime()
            ? 'absolute_timeout'
            : 'idle_timeout';
        await repo
          .revokeSession(session.id, currentTime, reason)
          .catch(() => undefined);

        await app.audit.record(
          {
            action: 'auth.session_revoked',
            actor: {
              userId: userWithAuth.user.id,
              firebaseUid: userWithAuth.user.firebaseUid,
              roles: userWithAuth.roles,
            },
            resourceType: 'auth_session',
            resourceId: session.id,
            outcome: 'success',
            requestId: request.id,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            occurredAt: currentTime,
            metadata: {
              revocationReason: reason,
              sessionState: session.state,
            },
          },
          { critical: false }
        );
      }
      return;
    }

    // Suspended, disabled, or pending accounts cannot continue using existing sessions.
    if (userWithAuth.user.status !== 'active') {
      const reason = `account_${userWithAuth.user.status}`;
      await repo
        .revokeSession(session.id, currentTime, reason)
        .catch(() => undefined);

      await app.audit.record(
        {
          action: 'auth.session_revoked',
          actor: {
            userId: userWithAuth.user.id,
            firebaseUid: userWithAuth.user.firebaseUid,
            roles: userWithAuth.roles,
          },
          resourceType: 'auth_session',
          resourceId: session.id,
          outcome: 'success',
          requestId: request.id,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
          occurredAt: currentTime,
          metadata: {
            revocationReason: reason,
            sessionState: session.state,
          },
        },
        { critical: false }
      );
      return;
    }

    const mfaRequired =
      requiresMandatoryMfa(userWithAuth.roles) || userWithAuth.user.mfaEnrolled;

    // Slide the idle expiry window on valid active sessions (capped at absoluteExpiresAt).
    if (session.state === 'active') {
      const nextExpiries = computeSessionExpiries(
        currentTime,
        {
          idleTimeoutMinutes: env.SESSION_IDLE_TIMEOUT_MINUTES,
          absoluteTimeoutHours: env.SESSION_ABSOLUTE_TIMEOUT_HOURS,
        },
        'active'
      );
      const cappedIdleExpiry =
        nextExpiries.idleExpiresAt.getTime() > session.absoluteExpiresAt.getTime()
          ? session.absoluteExpiresAt
          : nextExpiries.idleExpiresAt;

      await repo.touchSession(session.id, currentTime, cappedIdleExpiry);
    }

    request.adminAuth = Object.freeze({
      sessionId: session.id,
      sessionState: session.state,
      sessionTokenHash: session.tokenHash,
      mfaVerifiedAt: session.mfaVerifiedAt,
      userId: userWithAuth.user.id,
      firebaseUid: userWithAuth.user.firebaseUid,
      email: userWithAuth.user.email,
      displayName: userWithAuth.user.displayName,
      status: userWithAuth.user.status,
      mfaEnrolled: userWithAuth.user.mfaEnrolled,
      mfaRequired,
      roles: Object.freeze([...userWithAuth.roles]),
      permissions: new Set(userWithAuth.permissions),
    });
  });

  app.addHook('onClose', async () => {
    await firebaseVerifier.close();
  });
}

(authenticationPluginImpl as unknown as Record<symbol, boolean>)[
  Symbol.for('skip-override')
] = true;

export const authenticationPlugin = authenticationPluginImpl;

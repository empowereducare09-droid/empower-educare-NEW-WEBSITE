import { randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import {
  FirebaseVerificationError,
  validateDecodedFirebaseToken,
  type FirebaseIdentityVerifier,
  type VerifiedFirebaseIdentity,
} from '../auth/firebase.js';
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpTokenForSecret,
  hashRecoveryCode,
} from '../auth/mfa.js';
import { requireAuthenticatedAdmin } from '../auth/rbac.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  generateSessionToken,
  hashSessionToken,
  type AdminUserWithAuthorization,
  type AuthRepository,
  type CreateSessionInput,
  type SessionLookupResult,
} from '../auth/session.js';
import {
  decodeSymmetricKey32,
  EnvValidationError,
  parseEnv,
  type ServerEnv,
} from '../config/env.js';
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
const PUBLIC_ORIGIN = 'https://public-test.example';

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
    CORS_PUBLIC_ORIGIN: PUBLIC_ORIGIN,
    FIREBASE_PROJECT_ID: 'empower-educare-test',
    MFA_ENCRYPTION_KEY: TEST_MFA_KEY_HEX,
    MFA_ISSUER: 'Empower Educare Master Admin',
    SESSION_IDLE_TIMEOUT_MINUTES: '30',
    SESSION_ABSOLUTE_TIMEOUT_HOURS: '8',
    AUTH_RATE_LIMIT_MAX: '25',
    AUTH_RATE_LIMIT_WINDOW_MS: '60000',
    MFA_RATE_LIMIT_MAX: '5',
    MFA_RATE_LIMIT_WINDOW_MS: '300000',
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
      return fn({} as Parameters<Parameters<DatabaseClient['withTransaction']>[0]>[0]);
    },
    async close() {
      return undefined;
    },
  };
}

interface MockAdminEntry {
  user: AdminUserRecord;
  roles: string[];
  permissions: string[];
}

class InMemoryAuthRepository implements AuthRepository {
  readonly users = new Map<string, MockAdminEntry>();
  readonly sessions = new Map<string, AdminSessionRecord>();

  seedUser(entry: MockAdminEntry): void {
    this.users.set(entry.user.id, entry);
  }

  async findAdminByFirebaseUid(
    firebaseUid: string
  ): Promise<AdminUserWithAuthorization | null> {
    for (const entry of this.users.values()) {
      if (entry.user.firebaseUid === firebaseUid) {
        return {
          user: { ...entry.user },
          roles: [...entry.roles],
          permissions: [...entry.permissions],
        };
      }
    }
    return null;
  }

  async findAdminById(
    adminUserId: string
  ): Promise<AdminUserWithAuthorization | null> {
    const entry = this.users.get(adminUserId);
    if (!entry) return null;
    return {
      user: { ...entry.user },
      roles: [...entry.roles],
      permissions: [...entry.permissions],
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
    const session = this.sessions.get(sessionId);
    if (session && session.revokedAt === null) {
      session.lastActivityAt = now;
      session.idleExpiresAt = nextIdleExpiresAt;
    }
  }

  async revokeSession(
    sessionId: string,
    now: Date,
    reason: string
  ): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (session && session.revokedAt === null) {
      session.revokedAt = now;
      session.revokedReason = reason;
    }
  }

  async revokeAllUserSessions(
    adminUserId: string,
    now: Date,
    reason: string
  ): Promise<void> {
    for (const session of this.sessions.values()) {
      if (session.adminUserId === adminUserId && session.revokedAt === null) {
        session.revokedAt = now;
        session.revokedReason = reason;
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

  async recordSuccessfulLogin(adminUserId: string, now: Date): Promise<void> {
    const entry = this.users.get(adminUserId);
    if (entry) {
      entry.user.lastLoginAt = now;
      entry.user.updatedAt = now;
    }
  }

  async savePendingMfaSecret(
    adminUserId: string,
    encryptedPendingSecret: string,
    now: Date
  ): Promise<void> {
    const entry = this.users.get(adminUserId);
    if (entry) {
      entry.user.mfaPendingSecretEncrypted = encryptedPendingSecret;
      entry.user.updatedAt = now;
    }
  }

  async activateMfaEnrollment(options: {
    readonly adminUserId: string;
    readonly encryptedActiveSecret: string;
    readonly recoveryCodeHashes: StoredRecoveryCodeHash[];
    readonly now: Date;
  }): Promise<void> {
    const entry = this.users.get(options.adminUserId);
    if (entry) {
      entry.user.mfaEnrolled = true;
      entry.user.mfaSecretEncrypted = options.encryptedActiveSecret;
      entry.user.mfaPendingSecretEncrypted = null;
      entry.user.mfaEnrolledAt = options.now;
      entry.user.mfaRecoveryCodeHashes = options.recoveryCodeHashes;
      entry.user.updatedAt = options.now;
    }
  }

  async updateRecoveryCodeHashes(
    adminUserId: string,
    recoveryCodeHashes: StoredRecoveryCodeHash[],
    now: Date
  ): Promise<void> {
    const entry = this.users.get(adminUserId);
    if (entry) {
      entry.user.mfaRecoveryCodeHashes = recoveryCodeHashes;
      entry.user.updatedAt = now;
    }
  }
}

function makeAdminUserRecord(
  overrides: Partial<AdminUserRecord> = {}
): AdminUserRecord {
  const now = new Date('2026-11-23T10:00:00.000Z');
  return {
    id: randomUUID(),
    firebaseUid: `fb-uid-${randomUUID().slice(0, 8)}`,
    email: 'admin@empowereducare.example',
    displayName: 'Test Admin',
    status: 'active',
    mfaEnrolled: false,
    mfaSecretEncrypted: null,
    mfaPendingSecretEncrypted: null,
    mfaEnrolledAt: null,
    mfaRecoveryCodeHashes: [],
    mfaLastTotpStep: null,
    isInitialOwnerBootstrap: false,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: null,
    ...overrides,
  };
}

function createMockFirebaseVerifier(
  tokenMap: ReadonlyMap<
    string,
    VerifiedFirebaseIdentity | FirebaseVerificationError
  >
): FirebaseIdentityVerifier {
  return {
    isConfigured: true,
    projectId: 'empower-educare-test',
    async verifyIdToken(rawIdToken: string): Promise<VerifiedFirebaseIdentity> {
      const entry = tokenMap.get(rawIdToken);
      if (!entry) {
        throw new FirebaseVerificationError(
          'INVALID_TOKEN',
          'Invalid Firebase token.'
        );
      }
      if (entry instanceof FirebaseVerificationError) {
        throw entry;
      }
      return entry;
    },
    async getUserByUid() {
      return null;
    },
    async close() {
      return undefined;
    },
  };
}

function extractSetCookieHeader(headers: Record<string, unknown>): string {
  const raw = headers['set-cookie'];
  if (Array.isArray(raw)) {
    return String(raw[0] ?? '');
  }
  return typeof raw === 'string' ? raw : '';
}

function extractSessionCookieValue(setCookieHeader: string): string {
  const match = setCookieHeader.match(
    new RegExp(`${ADMIN_SESSION_COOKIE_NAME}=([^;]+)`)
  );
  return match?.[1] ?? '';
}

describe('Admin A1.3 Authentication, Sessions, MFA & Security (Mocked Unit + Fastify app.inject)', () => {
  const appsToClose: FastifyInstance[] = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) {
        await app.close();
      }
    }
  });

  describe('Environment Validation (Fail-Closed for Firebase & MFA)', () => {
    it('fails closed in staging and production when FIREBASE_PROJECT_ID or MFA_ENCRYPTION_KEY is missing or malformed without echoing secrets', () => {
      const secretKeyLeak = 'BAD_SECRET_KEY_VALUE_12345';
      try {
        parseEnv({
          NODE_ENV: 'production',
          APP_ENV: 'production',
          API_PORT: '4000',
          API_HOST: '0.0.0.0',
          LOG_LEVEL: 'info',
          CORS_ADMIN_ORIGIN: 'https://admin.example',
          CORS_PUBLIC_ORIGIN: 'https://public.example',
          DATABASE_URL:
            'postgresql://u:p@db.internal:5432/empower_master_admin',
          DATABASE_SSL_MODE: 'verify-full',
          DATABASE_POOL_MAX: '10',
          DATABASE_IDLE_TIMEOUT_MS: '30000',
          DATABASE_CONNECTION_TIMEOUT_MS: '5000',
          DATABASE_STATEMENT_TIMEOUT_MS: '10000',
          MFA_ENCRYPTION_KEY: secretKeyLeak,
        });
        expect.fail('Expected EnvValidationError');
      } catch (err) {
        expect(err).toBeInstanceOf(EnvValidationError);
        expect((err as Error).message).toContain('FIREBASE_PROJECT_ID');
        expect((err as Error).message).toContain('MFA_ENCRYPTION_KEY');
        expect((err as Error).message).not.toContain(secretKeyLeak);
      }
    });
  });

  describe('Firebase Identity Verification (Tests 1–7 & 34)', () => {
    it('validates decoded Firebase project audience/issuer and rejects wrong Firebase project', () => {
      const valid = validateDecodedFirebaseToken(
        {
          aud: 'empower-educare-test',
          iss: 'https://securetoken.google.com/empower-educare-test',
          uid: 'uid-owner-1',
          email: 'Owner@EmpowerEducare.example',
          email_verified: true,
          name: 'Institute Owner',
          auth_time: 1700000000,
        },
        'empower-educare-test'
      );
      expect(valid.uid).toBe('uid-owner-1');
      expect(valid.email).toBe('owner@empowereducare.example');

      expect(() =>
        validateDecodedFirebaseToken(
          {
            aud: 'wrong-firebase-project',
            iss: 'https://securetoken.google.com/wrong-firebase-project',
            uid: 'uid-owner-1',
            email: 'owner@empowereducare.example',
            email_verified: true,
          },
          'empower-educare-test'
        )
      ).toThrowError(FirebaseVerificationError);
    });

    it('accepts valid Firebase identity for an authorized active viewer and issues strict __Host-ee_admin_sid cookie', async () => {
      const repo = new InMemoryAuthRepository();
      const viewer = makeAdminUserRecord({
        firebaseUid: 'fb-viewer-1',
        email: 'viewer@empowereducare.example',
        status: 'active',
        mfaEnrolled: false,
      });
      repo.seedUser({
        user: viewer,
        roles: ['VIEWER'],
        permissions: ['dashboard.view', 'courses.view'],
      });

      const validToken = 'header.payload.valid-viewer-token-signature';
      const verifier = createMockFirebaseVerifier(
        new Map([
          [
            validToken,
            {
              uid: 'fb-viewer-1',
              email: 'viewer@empowereducare.example',
              emailVerified: true,
              displayName: 'Viewer',
              authTimeSeconds: 1700000000,
            },
          ],
        ])
      );

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        firebaseVerifier: verifier,
        authRepository: repo,
      });
      appsToClose.push(app);

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: validToken },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.authenticated).toBe(true);
      expect(body.sessionState).toBe('active');
      expect(body.mfaRequired).toBe(false);
      // Raw tokens must never appear in JSON responses.
      expect(res.body).not.toContain(validToken);

      // Verify strict host-only cookie policy: HttpOnly, Secure, SameSite=Lax, Path=/, NO Domain.
      const setCookie = extractSetCookieHeader(res.headers);
      expect(setCookie).toContain(`${ADMIN_SESSION_COOKIE_NAME}=`);
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('Secure');
      expect(setCookie).toContain('SameSite=Lax');
      expect(setCookie).toContain('Path=/');
      expect(setCookie.toLowerCase()).not.toContain('domain=');

      const rawSessionToken = extractSessionCookieValue(setCookie);
      expect(rawSessionToken.length).toBeGreaterThanOrEqual(43); // 256 bits base64url
      expect(res.body).not.toContain(rawSessionToken);

      // Verify ONLY the SHA-256 hash is stored in PostgreSQL repository.
      const storedSessions = [...repo.sessions.values()];
      expect(storedSessions).toHaveLength(1);
      expect(storedSessions[0]!.tokenHash).toBe(hashSessionToken(rawSessionToken));
      expect(storedSessions[0]!.tokenHash).not.toBe(rawSessionToken);
    });

    it('rejects invalid token, expired token, wrong project, unknown admin, suspended admin, and disabled admin with identical generic 401 failure (no user enumeration)', async () => {
      const repo = new InMemoryAuthRepository();
      repo.seedUser({
        user: makeAdminUserRecord({
          firebaseUid: 'fb-suspended',
          email: 'suspended@empowereducare.example',
          status: 'suspended',
        }),
        roles: ['VIEWER'],
        permissions: ['dashboard.view'],
      });
      repo.seedUser({
        user: makeAdminUserRecord({
          firebaseUid: 'fb-disabled',
          email: 'disabled@empowereducare.example',
          status: 'disabled',
        }),
        roles: ['VIEWER'],
        permissions: ['dashboard.view'],
      });

      const verifier = createMockFirebaseVerifier(
        new Map<string, VerifiedFirebaseIdentity | FirebaseVerificationError>([
          [
            'tok.expired.111111111111111111',
            new FirebaseVerificationError('EXPIRED_TOKEN', 'Expired'),
          ],
          [
            'tok.wrongproj.1111111111111111',
            new FirebaseVerificationError('PROJECT_MISMATCH', 'Wrong project'),
          ],
          [
            'tok.unknown.111111111111111111',
            {
              uid: 'fb-unknown-not-in-postgres',
              email: 'stranger@example.com',
              emailVerified: true,
              displayName: null,
              authTimeSeconds: 1700000000,
            },
          ],
          [
            'tok.suspended.1111111111111111',
            {
              uid: 'fb-suspended',
              email: 'suspended@empowereducare.example',
              emailVerified: true,
              displayName: null,
              authTimeSeconds: 1700000000,
            },
          ],
          [
            'tok.disabled.11111111111111111',
            {
              uid: 'fb-disabled',
              email: 'disabled@empowereducare.example',
              emailVerified: true,
              displayName: null,
              authTimeSeconds: 1700000000,
            },
          ],
        ])
      );

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        firebaseVerifier: verifier,
        authRepository: repo,
      });
      appsToClose.push(app);

      const failureCases = [
        'tok.invalid.111111111111111111', // invalid token
        'tok.expired.111111111111111111', // expired token
        'tok.wrongproj.1111111111111111', // wrong Firebase project
        'tok.unknown.111111111111111111', // unknown admin identity
        'tok.suspended.1111111111111111', // suspended admin
        'tok.disabled.11111111111111111', // disabled admin
      ];

      for (const idToken of failureCases) {
        const res = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/firebase',
          headers: { origin: ADMIN_ORIGIN },
          payload: { idToken },
        });

        expect(res.statusCode).toBe(401);
        const body = res.json();
        expect(body.error.code).toBe('AUTHENTICATION_FAILED');
        expect(body.error.message).toBe('Authentication failed.');
        expect(extractSetCookieHeader(res.headers)).toBe('');
      }

      // Zero sessions created for any failed authentication attempt.
      expect(repo.sessions.size).toBe(0);
    });
  });

  describe('Sessions Lifecycle: Entropy, Hash Storage, Idle/Absolute Timeouts, Revocation & Logout (Tests 8–15)', () => {
    it('generates unique 256-bit opaque session tokens and enforces idle timeout (30m), absolute timeout (8h), revocation, and logout', async () => {
      const t1 = generateSessionToken();
      const t2 = generateSessionToken();
      expect(t1).not.toBe(t2);
      expect(t1.length).toBeGreaterThanOrEqual(43);

      let currentNow = new Date('2026-11-23T10:00:00.000Z');
      const repo = new InMemoryAuthRepository();
      const viewer = makeAdminUserRecord({
        firebaseUid: 'fb-session-test',
        email: 'session@empowereducare.example',
        status: 'active',
        mfaEnrolled: false,
      });
      repo.seedUser({
        user: viewer,
        roles: ['VIEWER'],
        permissions: ['dashboard.view'],
      });

      const loginToken = 'tok.session.test.valid.1234567890';
      const verifier = createMockFirebaseVerifier(
        new Map([
          [
            loginToken,
            {
              uid: 'fb-session-test',
              email: 'session@empowereducare.example',
              emailVerified: true,
              displayName: 'Session Tester',
              authTimeSeconds: 1700000000,
            },
          ],
        ])
      );

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        firebaseVerifier: verifier,
        authRepository: repo,
        now: () => currentNow,
      });
      appsToClose.push(app);

      // 1. Login at T=0
      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: loginToken },
      });
      expect(loginRes.statusCode).toBe(200);
      const sid1 = extractSessionCookieValue(
        extractSetCookieHeader(loginRes.headers)
      );

      // 2. Active at T=+20m (slides idle expiry forward)
      currentNow = new Date('2026-11-23T10:20:00.000Z');
      const meActive = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid1}` },
      });
      expect(meActive.statusCode).toBe(200);
      expect(meActive.json().authenticated).toBe(true);

      // 3. Idle timeout test: advance 31 minutes without activity (T=10:51) -> rejected
      currentNow = new Date('2026-11-23T10:51:00.000Z');
      const meIdleExpired = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid1}` },
      });
      expect(meIdleExpired.statusCode).toBe(401);

      // 4. Absolute timeout test (8h): re-login at T=11:00, keep active every 20m, fail at T=19:00
      currentNow = new Date('2026-11-23T11:00:00.000Z');
      const login2 = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: loginToken },
      });
      const sid2 = extractSessionCookieValue(
        extractSetCookieHeader(login2.headers)
      );

      // Slide idle timeout continuously every 20 minutes up to T=18:40 (7h40m) — still valid!
      const baseMs = new Date('2026-11-23T11:00:00.000Z').getTime();
      for (let minutes = 20; minutes <= 460; minutes += 20) {
        currentNow = new Date(baseMs + minutes * 60 * 1000);
        const meActiveStep = await app.inject({
          method: 'GET',
          url: '/api/v1/auth/me',
          headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid2}` },
        });
        expect(meActiveStep.statusCode).toBe(200);
      }

      // At T=19:00:01 (past 8h absolute lifetime despite recent activity 20m ago) -> rejected!
      currentNow = new Date('2026-11-23T19:00:01.000Z');
      const meAfterAbs = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid2}` },
      });
      expect(meAfterAbs.statusCode).toBe(401);

      // 5. Explicit logout revocation & cookie clearing
      currentNow = new Date('2026-11-23T20:00:00.000Z');
      const login3 = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: loginToken },
      });
      const sid3 = extractSessionCookieValue(
        extractSetCookieHeader(login3.headers)
      );

      const csrfRes = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/csrf',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid3}` },
      });
      const csrfToken = csrfRes.json().csrfToken as string;

      const logoutRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/logout',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid3}`,
          'x-csrf-token': csrfToken,
        },
      });
      expect(logoutRes.statusCode).toBe(200);
      expect(logoutRes.json().loggedOut).toBe(true);
      const clearedCookie = extractSetCookieHeader(logoutRes.headers);
      expect(clearedCookie).toContain('Max-Age=0');
      expect(clearedCookie).toContain('HttpOnly');
      expect(clearedCookie).toContain('Secure');

      // Reusing revoked session token after logout is rejected.
      const meAfterLogout = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid3}` },
      });
      expect(meAfterLogout.statusCode).toBe(401);
    });
  });

  describe('TOTP MFA Enrollment, Verification, Mandatory Enforcement, Recovery Codes & Rate Limiting (Tests 15–22)', () => {
    it('enforces mandatory MFA enrollment for OWNER, encrypts TOTP secret at rest, rejects invalid OTP, rotates session on confirm, and enforces single-use hashed recovery codes', async () => {
      const currentNow = new Date('2026-11-23T12:00:00.000Z');
      const repo = new InMemoryAuthRepository();
      const owner = makeAdminUserRecord({
        firebaseUid: 'fb-owner-mfa',
        email: 'owner@empowereducare.example',
        status: 'active',
        mfaEnrolled: false,
      });
      repo.seedUser({
        user: owner,
        roles: ['OWNER'],
        permissions: ['dashboard.view', 'admins.manage'],
      });

      const ownerToken = 'tok.owner.mfa.valid.99999999999';
      const verifier = createMockFirebaseVerifier(
        new Map([
          [
            ownerToken,
            {
              uid: 'fb-owner-mfa',
              email: 'owner@empowereducare.example',
              emailVerified: true,
              displayName: 'Owner',
              authTimeSeconds: 1700000000,
            },
          ],
        ])
      );

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        firebaseVerifier: verifier,
        authRepository: repo,
        now: () => currentNow,
      });
      appsToClose.push(app);

      // Register a protected route to confirm pre-MFA sessions are strictly blocked.
      app.get(
        '/__test/protected-admin',
        { preHandler: [requireAuthenticatedAdmin] },
        async () => ({ secret: 'ok' })
      );

      // 1. OWNER signs in without MFA enrolled -> restricted `mfa_enrollment_required` state!
      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: ownerToken },
      });
      expect(loginRes.statusCode).toBe(200);
      expect(loginRes.json().authenticated).toBe(false);
      expect(loginRes.json().sessionState).toBe('mfa_enrollment_required');
      expect(loginRes.json().user.permissions).toEqual([]);

      const preEnrollSid = extractSessionCookieValue(
        extractSetCookieHeader(loginRes.headers)
      );

      // Restricted session CANNOT access protected admin route.
      const blockedRes = await app.inject({
        method: 'GET',
        url: '/__test/protected-admin',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preEnrollSid}` },
      });
      expect(blockedRes.statusCode).toBe(403);
      expect(blockedRes.json().error.code).toBe('MFA_ENROLLMENT_REQUIRED');

      // 2. Fetch CSRF token and initiate TOTP enrollment
      const csrf1 = (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/csrf',
          headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preEnrollSid}` },
        })
      ).json().csrfToken as string;

      const enrollRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/enroll',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preEnrollSid}`,
          'x-csrf-token': csrf1,
        },
      });
      expect(enrollRes.statusCode).toBe(200);
      const { secretBase32, otpauthUri } = enrollRes.json() as {
        secretBase32: string;
        otpauthUri: string;
      };
      expect(otpauthUri).toContain('otpauth://totp/');

      // Secret persisted ONLY as AES-256-GCM ciphertext, never plaintext; mfaEnrolled remains false!
      const storedOwner = repo.users.get(owner.id)!.user;
      expect(storedOwner.mfaEnrolled).toBe(false);
      expect(storedOwner.mfaPendingSecretEncrypted).toBeTruthy();
      expect(storedOwner.mfaPendingSecretEncrypted).not.toContain(secretBase32);
      expect(
        decryptTotpSecret(
          storedOwner.mfaPendingSecretEncrypted!,
          TEST_MFA_KEY_BUF
        )
      ).toBe(secretBase32);

      // 3. Invalid TOTP code rejected during enrollment confirm
      const badConfirm = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/confirm',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preEnrollSid}`,
          'x-csrf-token': csrf1,
        },
        payload: { code: '000000' },
      });
      expect(badConfirm.statusCode).toBe(401);
      expect(repo.users.get(owner.id)!.user.mfaEnrolled).toBe(false);

      // 4. Valid TOTP code confirms enrollment, stores hashed recovery codes, and ROTATES session!
      const validCode = generateTotpTokenForSecret(
        secretBase32,
        currentNow.getTime()
      );
      const confirmRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/confirm',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preEnrollSid}`,
          'x-csrf-token': csrf1,
        },
        payload: { code: validCode },
      });
      expect(confirmRes.statusCode).toBe(200);
      const confirmBody = confirmRes.json() as {
        authenticated: boolean;
        mfaEnrolled: boolean;
        sessionState: string;
        recoveryCodes: string[];
      };
      expect(confirmBody.authenticated).toBe(true);
      expect(confirmBody.mfaEnrolled).toBe(true);
      expect(confirmBody.sessionState).toBe('active');
      expect(confirmBody.recoveryCodes).toHaveLength(10);

      // Verify recovery codes stored ONLY as hashes (never plaintext).
      const confirmedUser = repo.users.get(owner.id)!.user;
      expect(confirmedUser.mfaRecoveryCodeHashes).toHaveLength(10);
      for (const plain of confirmBody.recoveryCodes) {
        const expectedHash = hashRecoveryCode(plain, TEST_MFA_KEY_BUF);
        expect(
          confirmedUser.mfaRecoveryCodeHashes.some((h) => h.hash === expectedHash)
        ).toBe(true);
        expect(JSON.stringify(confirmedUser.mfaRecoveryCodeHashes)).not.toContain(
          plain
        );
      }

      // Session rotated: new cookie != old cookie, old cookie is now revoked!
      const activeSid = extractSessionCookieValue(
        extractSetCookieHeader(confirmRes.headers)
      );
      expect(activeSid).not.toBe(preEnrollSid);

      const oldSidCheck = await app.inject({
        method: 'GET',
        url: '/__test/protected-admin',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preEnrollSid}` },
      });
      expect(oldSidCheck.statusCode).toBe(401);

      const newSidCheck = await app.inject({
        method: 'GET',
        url: '/__test/protected-admin',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${activeSid}` },
      });
      expect(newSidCheck.statusCode).toBe(200);

      // 5. Subsequent login for enrolled OWNER enters `mfa_required`, verifies with single-use recovery code, and blocks reuse!
      const reloginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: ownerToken },
      });
      expect(reloginRes.statusCode).toBe(200);
      expect(reloginRes.json().sessionState).toBe('mfa_required');
      const preVerifySid = extractSessionCookieValue(
        extractSetCookieHeader(reloginRes.headers)
      );

      // Pre-verify session blocked from protected route.
      const preVerifyBlocked = await app.inject({
        method: 'GET',
        url: '/__test/protected-admin',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preVerifySid}` },
      });
      expect(preVerifyBlocked.statusCode).toBe(403);
      expect(preVerifyBlocked.json().error.code).toBe('MFA_REQUIRED');

      const csrf2 = (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/csrf',
          headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preVerifySid}` },
        })
      ).json().csrfToken as string;

      const firstRecoveryCode = confirmBody.recoveryCodes[0]!;
      const verifyRecoveryRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/verify',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preVerifySid}`,
          'x-csrf-token': csrf2,
        },
        payload: { recoveryCode: firstRecoveryCode },
      });
      expect(verifyRecoveryRes.statusCode).toBe(200);
      expect(verifyRecoveryRes.json().authenticated).toBe(true);
      expect(verifyRecoveryRes.json().method).toBe('recovery_code');

      // Re-login and attempt to REUSE the exact same single-use recovery code -> REJECTED!
      const relogin2 = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: ownerToken },
      });
      const preVerifySid2 = extractSessionCookieValue(
        extractSetCookieHeader(relogin2.headers)
      );
      const csrf3 = (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/csrf',
          headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preVerifySid2}` },
        })
      ).json().csrfToken as string;

      const replayRecovery = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/verify',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preVerifySid2}`,
          'x-csrf-token': csrf3,
        },
        payload: { recoveryCode: firstRecoveryCode },
      });
      expect(replayRecovery.statusCode).toBe(401);
      expect(replayRecovery.json().error.code).toBe('MFA_VERIFICATION_FAILED');
    });

    it('never silently bypasses MFA when MFA_ENCRYPTION_KEY is missing (fail closed)', async () => {
      const repo = new InMemoryAuthRepository();
      repo.seedUser({
        user: makeAdminUserRecord({
          firebaseUid: 'fb-admin-nomfakey',
          email: 'admin@empowereducare.example',
          status: 'active',
          mfaEnrolled: false,
        }),
        roles: ['ADMIN'],
        permissions: ['dashboard.view'],
      });

      const tok = 'tok.admin.nomfakey.valid.123456';
      const verifier = createMockFirebaseVerifier(
        new Map([
          [
            tok,
            {
              uid: 'fb-admin-nomfakey',
              email: 'admin@empowereducare.example',
              emailVerified: true,
              displayName: 'Admin',
              authTimeSeconds: 1700000000,
            },
          ],
        ])
      );

      const envWithoutMfaKey = makeTestEnv({ MFA_ENCRYPTION_KEY: '' });
      const app = await buildApp({
        env: envWithoutMfaKey,
        databaseClient: createHealthyDbStub(),
        firebaseVerifier: verifier,
        authRepository: repo,
      });
      appsToClose.push(app);

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: tok },
      });
      expect(res.statusCode).toBe(503);
      expect(extractSetCookieHeader(res.headers)).toBe('');
      expect(repo.sessions.size).toBe(0);
    });

    it('enforces strict MFA endpoint rate limiting (HTTP 429 after max failed attempts)', async () => {
      const repo = new InMemoryAuthRepository();
      const encrypted = encryptTotpSecret('JBSWY3DPEHPK3PXP', TEST_MFA_KEY_BUF);
      const admin = makeAdminUserRecord({
        firebaseUid: 'fb-mfa-ratelimit',
        email: 'ratelimit@empowereducare.example',
        status: 'active',
        mfaEnrolled: true,
        mfaSecretEncrypted: encrypted,
      });
      repo.seedUser({
        user: admin,
        roles: ['ADMIN'],
        permissions: ['dashboard.view'],
      });

      const tok = 'tok.mfa.ratelimit.valid.1234567';
      const verifier = createMockFirebaseVerifier(
        new Map([
          [
            tok,
            {
              uid: 'fb-mfa-ratelimit',
              email: 'ratelimit@empowereducare.example',
              emailVerified: true,
              displayName: 'Admin',
              authTimeSeconds: 1700000000,
            },
          ],
        ])
      );

      const app = await buildApp({
        env: makeTestEnv({ MFA_RATE_LIMIT_MAX: '3', MFA_RATE_LIMIT_WINDOW_MS: '60000' }),
        databaseClient: createHealthyDbStub(),
        firebaseVerifier: verifier,
        authRepository: repo,
      });
      appsToClose.push(app);

      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: tok },
      });
      const sid = extractSessionCookieValue(
        extractSetCookieHeader(loginRes.headers)
      );
      const csrf = (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/csrf',
          headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid}` },
        })
      ).json().csrfToken as string;

      for (let i = 0; i < 3; i += 1) {
        const failRes = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/mfa/verify',
          headers: {
            origin: ADMIN_ORIGIN,
            cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid}`,
            'x-csrf-token': csrf,
          },
          payload: { code: '111111' },
        });
        expect(failRes.statusCode).toBe(401);
      }

      const throttled = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/verify',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid}`,
          'x-csrf-token': csrf,
        },
        payload: { code: '111111' },
      });
      expect(throttled.statusCode).toBe(429);
      expect(throttled.json().error.code).toBe('RATE_LIMITED');
    });
  });

  describe('Security Controls: CSRF, Exact Origin, No Wildcard CORS, Log Redaction & Unauthenticated Access (Tests 30–35)', () => {
    it('enforces exact Origin validation, CSRF token validation, non-wildcard CORS, and blocks unauthenticated access', async () => {
      const repo = new InMemoryAuthRepository();
      const viewer = makeAdminUserRecord({
        firebaseUid: 'fb-sec-test',
        email: 'sec@empowereducare.example',
        status: 'active',
        mfaEnrolled: false,
      });
      repo.seedUser({
        user: viewer,
        roles: ['VIEWER'],
        permissions: ['dashboard.view'],
      });

      const tok = 'tok.security.valid.123456789012';
      const verifier = createMockFirebaseVerifier(
        new Map([
          [
            tok,
            {
              uid: 'fb-sec-test',
              email: 'sec@empowereducare.example',
              emailVerified: true,
              displayName: 'Sec',
              authTimeSeconds: 1700000000,
            },
          ],
        ])
      );

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        firebaseVerifier: verifier,
        authRepository: repo,
      });
      appsToClose.push(app);

      // Unauthenticated access to protected auth endpoints rejected with 401.
      expect(
        (await app.inject({ method: 'GET', url: '/api/v1/auth/me' })).statusCode
      ).toBe(401);
      expect(
        (await app.inject({ method: 'GET', url: '/api/v1/auth/csrf' }))
          .statusCode
      ).toBe(401);

      // Missing or untrusted Origin rejected with 403 INVALID_ORIGIN.
      const missingOrigin = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        payload: { idToken: tok },
      });
      expect(missingOrigin.statusCode).toBe(403);
      expect(missingOrigin.json().error.code).toBe('INVALID_ORIGIN');

      const untrustedOrigin = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: 'https://evil-attacker.example' },
        payload: { idToken: tok },
      });
      expect(untrustedOrigin.statusCode).toBe(403);
      expect(untrustedOrigin.headers['access-control-allow-origin']).toBeUndefined();

      // Public Website origin is also rejected on admin authentication mutation routes.
      const publicOriginOnAuth = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: PUBLIC_ORIGIN },
        payload: { idToken: tok },
      });
      expect(publicOriginOnAuth.statusCode).toBe(403);

      // Valid exact Admin origin succeeds without wildcard CORS.
      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: tok },
      });
      expect(loginRes.statusCode).toBe(200);
      expect(loginRes.headers['access-control-allow-origin']).toBe(ADMIN_ORIGIN);
      expect(loginRes.headers['access-control-allow-origin']).not.toBe('*');

      const sid = extractSessionCookieValue(
        extractSetCookieHeader(loginRes.headers)
      );

      // State-changing authenticated request without CSRF token rejected with 403 CSRF_INVALID.
      const noCsrfLogout = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/logout',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid}`,
        },
      });
      expect(noCsrfLogout.statusCode).toBe(403);
      expect(noCsrfLogout.json().error.code).toBe('CSRF_INVALID');

      // Forged CSRF token rejected.
      const forgedCsrfLogout = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/logout',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid}`,
          'x-csrf-token': 'forged-invalid-csrf-token-value-123456',
        },
      });
      expect(forgedCsrfLogout.statusCode).toBe(403);
      expect(forgedCsrfLogout.json().error.code).toBe('CSRF_INVALID');
    });

    it('never writes Firebase tokens, session cookies, CSRF tokens, TOTP secrets, OTP codes, or recovery codes to Pino logs', async () => {
      const logChunks: string[] = [];
      const captureStream = new Writable({
        write(chunk, _encoding, callback) {
          logChunks.push(String(chunk));
          callback();
        },
      });

      const currentNow = new Date('2026-11-23T15:00:00.000Z');
      const repo = new InMemoryAuthRepository();
      const owner = makeAdminUserRecord({
        firebaseUid: 'fb-log-redact',
        email: 'redact@empowereducare.example',
        status: 'active',
        mfaEnrolled: false,
      });
      repo.seedUser({
        user: owner,
        roles: ['OWNER'],
        permissions: ['dashboard.view'],
      });

      const rawFirebaseToken = 'hdr.SUPER_SECRET_FIREBASE_ID_TOKEN_XYZ.sig';
      const verifier = createMockFirebaseVerifier(
        new Map([
          [
            rawFirebaseToken,
            {
              uid: 'fb-log-redact',
              email: 'redact@empowereducare.example',
              emailVerified: true,
              displayName: 'Redact Owner',
              authTimeSeconds: 1700000000,
            },
          ],
        ])
      );

      const app = await buildApp({
        env: makeTestEnv(),
        databaseClient: createHealthyDbStub(),
        firebaseVerifier: verifier,
        authRepository: repo,
        now: () => currentNow,
        logStream: captureStream,
      });
      appsToClose.push(app);

      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: rawFirebaseToken },
      });
      const sid1 = extractSessionCookieValue(
        extractSetCookieHeader(loginRes.headers)
      );
      const csrf1 = (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/csrf',
          headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid1}` },
        })
      ).json().csrfToken as string;

      const enrollRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/enroll',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid1}`,
          'x-csrf-token': csrf1,
        },
      });
      const secretBase32 = enrollRes.json().secretBase32 as string;
      const otpCode = generateTotpTokenForSecret(
        secretBase32,
        currentNow.getTime()
      );

      const confirmRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/confirm',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid1}`,
          'x-csrf-token': csrf1,
        },
        payload: { code: otpCode },
      });
      const recoveryCodes = confirmRes.json().recoveryCodes as string[];
      const sid2 = extractSessionCookieValue(
        extractSetCookieHeader(confirmRes.headers)
      );

      const allLogs = logChunks.join('\n');
      expect(allLogs.length).toBeGreaterThan(0);
      expect(allLogs).not.toContain(rawFirebaseToken);
      expect(allLogs).not.toContain(sid1);
      expect(allLogs).not.toContain(sid2);
      expect(allLogs).not.toContain(csrf1);
      expect(allLogs).not.toContain(secretBase32);
      expect(allLogs).not.toContain(otpCode);
      expect(allLogs).not.toContain(TEST_MFA_KEY_HEX);
      for (const code of recoveryCodes) {
        expect(allLogs).not.toContain(code);
      }
    });
  });
});

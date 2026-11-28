import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { Writable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import {
  AuditValidationError,
  createAuditService,
  prepareAuditEntry,
  type AuditRepository,
  type SanitizedAuditEntry,
} from '../audit/auditService.js';
import { AUDIT_ACTIONS } from '../audit/eventCatalogue.js';
import {
  FirebaseVerificationError,
  type FirebaseIdentityVerifier,
  type VerifiedFirebaseIdentity,
} from '../auth/firebase.js';
import {
  generateTotpTokenForSecret,
} from '../auth/mfa.js';
import { requirePermission } from '../auth/rbac.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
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
  StoredRecoveryCodeHash,
} from '../db/schema/admin.js';

const TEST_MFA_KEY_HEX =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const ADMIN_ORIGIN = 'https://admin-test.example';

function makeAuditTestEnv(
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
    AUTH_RATE_LIMIT_MAX: '50',
    MFA_RATE_LIMIT_MAX: '20',
    RECOVERY_RATE_LIMIT_MAX: '2',
    RECOVERY_RATE_LIMIT_WINDOW_MS: '60000',
    AUDIT_LOG_CAPTURE_IP: 'false',
    TRUST_PROXY: 'false',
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

class InMemoryAuditRepository implements AuditRepository {
  readonly entries: Array<SanitizedAuditEntry & { id: string }> = [];
  shouldFailNext = false;

  async insert(entry: SanitizedAuditEntry): Promise<{ readonly id: string }> {
    if (this.shouldFailNext) {
      this.shouldFailNext = false;
      throw new Error(
        'pg error: relation audit_logs failed on internal_host=10.0.0.5'
      );
    }
    const id = randomUUID();
    this.entries.push({ ...entry, id });
    return { id };
  }
}

class TransactionalMockAuthRepository implements AuthRepository {
  readonly users = new Map<
    string,
    { user: AdminUserRecord; roles: string[]; permissions: string[] }
  >();
  readonly sessions = new Map<string, AdminSessionRecord>();

  seedUser(
    user: AdminUserRecord,
    roles: string[],
    permissions: string[]
  ): void {
    this.users.set(user.id, { user, roles, permissions });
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
    reason: string,
    onAudit?: () => Promise<void>
  ): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session || session.revokedAt !== null) return;

    const prevRevokedAt = session.revokedAt;
    const prevReason = session.revokedReason;
    session.revokedAt = now;
    session.revokedReason = reason;

    if (onAudit) {
      try {
        await onAudit();
      } catch (err) {
        // Simulate PostgreSQL transaction rollback when critical audit persistence fails.
        session.revokedAt = prevRevokedAt;
        session.revokedReason = prevReason;
        throw err;
      }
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
    readonly onAudit?: () => Promise<void>;
  }): Promise<AdminSessionRecord> {
    const oldSession = this.sessions.get(options.oldSessionId);
    const prevRevokedAt = oldSession?.revokedAt ?? null;
    const prevReason = oldSession?.revokedReason ?? null;

    if (oldSession && oldSession.revokedAt === null) {
      oldSession.revokedAt = options.nextSession.now;
      oldSession.revokedReason = options.revokeReason;
    }

    const created = await this.createSession(options.nextSession);

    if (options.onAudit) {
      try {
        await options.onAudit();
      } catch (err) {
        // Simulate PostgreSQL transaction rollback on critical audit failure.
        this.sessions.delete(created.id);
        if (oldSession) {
          oldSession.revokedAt = prevRevokedAt;
          oldSession.revokedReason = prevReason;
        }
        throw err;
      }
    }

    return created;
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

function makeAdminUser(overrides: Partial<AdminUserRecord> = {}): AdminUserRecord {
  const now = new Date('2026-11-23T10:00:00.000Z');
  return {
    id: randomUUID(),
    firebaseUid: `fb-${randomUUID().slice(0, 8)}`,
    email: 'owner@empowereducare.example',
    displayName: 'Owner',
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

function extractCookieValue(headers: Record<string, unknown>): string {
  const raw = Array.isArray(headers['set-cookie'])
    ? String(headers['set-cookie'][0] ?? '')
    : typeof headers['set-cookie'] === 'string'
      ? headers['set-cookie']
      : '';
  const match = raw.match(new RegExp(`${ADMIN_SESSION_COOKIE_NAME}=([^;]+)`));
  return match?.[1] ?? '';
}

function createMockVerifier(
  tokens: ReadonlyMap<string, VerifiedFirebaseIdentity | FirebaseVerificationError>
): FirebaseIdentityVerifier {
  return {
    isConfigured: true,
    projectId: 'empower-educare-test',
    async verifyIdToken(rawIdToken: string): Promise<VerifiedFirebaseIdentity> {
      const match = tokens.get(rawIdToken);
      if (!match) {
        throw new FirebaseVerificationError('INVALID_TOKEN', 'Invalid token');
      }
      if (match instanceof FirebaseVerificationError) {
        throw match;
      }
      return match;
    },
    async getUserByUid() {
      return null;
    },
    async close() {
      return undefined;
    },
  };
}

describe('Admin A1.4 Audit Logging & Security Hardening', () => {
  const appsToClose: FastifyInstance[] = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) {
        await app.close();
      }
    }
  });

  describe('Audit Event Catalogue, Metadata Allowlist & Append-Only Migration', () => {
    it('enforces explicit metadata allowlists and rejects secret-bearing keys, secret-like values, and nested payloads', () => {
      expect(AUDIT_ACTIONS.length).toBe(82);
      expect(AUDIT_ACTIONS).toContain('ebook.created');
      expect(AUDIT_ACTIONS).toContain('ebook.updated');
      expect(AUDIT_ACTIONS).toContain('ebook.whitelabel_docx.attach');
      expect(AUDIT_ACTIONS).toContain('ebook.whitelabel_docx.removed');
      expect(AUDIT_ACTIONS).toContain('cms.founder_profile_updated');
      expect(AUDIT_ACTIONS).toContain('fee.online_submission_created');
      expect(AUDIT_ACTIONS).toContain('fee.online_submission_verified');
      expect(AUDIT_ACTIONS).toContain('exam.questions_bulk_imported');
      expect(AUDIT_ACTIONS).toContain('course.created');
      expect(AUDIT_ACTIONS).toContain('course.pricing_updated');
      expect(AUDIT_ACTIONS).toContain('course.syllabus_updated');
      expect(AUDIT_ACTIONS).toContain('cms.page_published');
      expect(AUDIT_ACTIONS).toContain('crm.lead_created');
      expect(AUDIT_ACTIONS).toContain('crm.lead_converted');
      expect(AUDIT_ACTIONS).toContain('admission.created');
      expect(AUDIT_ACTIONS).toContain('admission.updated');
      expect(AUDIT_ACTIONS).toContain('enrollment.additional_course_added');
      expect(AUDIT_ACTIONS).toContain('fee.plan_created');
      expect(AUDIT_ACTIONS).toContain('fee.plan_updated');
      expect(AUDIT_ACTIONS).toContain('fee.payment_recorded');
      expect(AUDIT_ACTIONS).toContain('fee.receipt_voided_reissued');
      expect(AUDIT_ACTIONS).toContain('fee.refund_issued');
      expect(AUDIT_ACTIONS).toContain('expense.recorded');
      expect(AUDIT_ACTIONS).toContain('expense.updated');
      expect(AUDIT_ACTIONS).toContain('expense.approved');
      expect(AUDIT_ACTIONS).toContain('deposit.recorded');
      expect(AUDIT_ACTIONS).toContain('deposit.updated');
      expect(AUDIT_ACTIONS).toContain('student.profile_updated');
      expect(AUDIT_ACTIONS).toContain('batch.created');
      expect(AUDIT_ACTIONS).toContain('batch.updated');
      expect(AUDIT_ACTIONS).toContain('batch.student_assigned');
      expect(AUDIT_ACTIONS).toContain('attendance.batch_marked');
      expect(AUDIT_ACTIONS).toContain('lms.material_accessed');
      expect(AUDIT_ACTIONS).toContain('lms.offline_vault_synced');
      expect(AUDIT_ACTIONS).toContain('lms.drm_devices_reset');
      expect(AUDIT_ACTIONS).toContain('notice.published');
      expect(AUDIT_ACTIONS).toContain('notice.updated');
      expect(AUDIT_ACTIONS).toContain('lms.module_created');
      expect(AUDIT_ACTIONS).toContain('lms.module_updated');
      expect(AUDIT_ACTIONS).toContain('lms.lesson_published');
      expect(AUDIT_ACTIONS).toContain('lms.lesson_updated');
      expect(AUDIT_ACTIONS).toContain('lms.material_published');
      expect(AUDIT_ACTIONS).toContain('lms.material_updated');
      expect(AUDIT_ACTIONS).toContain('lms.assignment_graded');
      expect(AUDIT_ACTIONS).toContain('student.lesson_completed');

      const validEntry = prepareAuditEntry(
        {
          action: 'auth.login_failed',
          resourceType: 'auth_session',
          outcome: 'failure',
          requestId: 'req-audit-123456',
          ipAddress: '203.0.113.10',
          userAgent: 'Mozilla/5.0\r\nInjectedHeader',
          metadata: { reasonCode: 'INVALID_TOKEN' },
        },
        { captureIpAddress: false }
      );

      expect(validEntry.ipAddress).toBeNull();
      expect(validEntry.userAgent).toBe('Mozilla/5.0 InjectedHeader');
      expect(validEntry.metadata).toEqual({ reasonCode: 'INVALID_TOKEN' });

      // IP is persisted only when explicitly enabled.
      const entryWithIp = prepareAuditEntry(
        {
          action: 'auth.login_failed',
          resourceType: 'auth_session',
          outcome: 'failure',
          ipAddress: '203.0.113.10',
          metadata: { reasonCode: 'INVALID_TOKEN' },
        },
        { captureIpAddress: true }
      );
      expect(entryWithIp.ipAddress).toBe('203.0.113.10');

      // Non-allowlisted arbitrary field rejected.
      expect(() =>
        prepareAuditEntry(
          {
            action: 'auth.login_failed',
            resourceType: 'auth_session',
            outcome: 'failure',
            metadata: { arbitraryField: 'nope' },
          },
          { captureIpAddress: false }
        )
      ).toThrowError(AuditValidationError);

      // Secret-bearing keys rejected even if someone tries to pass them.
      for (const secretKey of [
        'password',
        'idToken',
        'sessionToken',
        'tokenHash',
        'cookie',
        'totpSecret',
        'recoveryCode',
        'databaseUrl',
        'apiKey',
        'rawBody',
      ]) {
        expect(() =>
          prepareAuditEntry(
            {
              action: 'auth.login_failed',
              resourceType: 'auth_session',
              outcome: 'failure',
              metadata: { [secretKey]: 'sensitive' },
            },
            { captureIpAddress: false }
          )
        ).toThrowError(AuditValidationError);
      }

      // Secret-like string values rejected even inside an allowlisted key.
      expect(() =>
        prepareAuditEntry(
          {
            action: 'auth.login_failed',
            resourceType: 'auth_session',
            outcome: 'failure',
            metadata: {
              reasonCode: 'postgresql://user:pass@host:5432/empower_master_admin',
            },
          },
          { captureIpAddress: false }
        )
      ).toThrowError(AuditValidationError);

      expect(() =>
        prepareAuditEntry(
          {
            action: 'auth.login_failed',
            resourceType: 'auth_session',
            outcome: 'failure',
            metadata: {
              reasonCode: 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturevalue123',
            },
          },
          { captureIpAddress: false }
        )
      ).toThrowError(AuditValidationError);
    });

    it('exposes INSERT-only AuditService API and ships PostgreSQL append-only triggers blocking UPDATE, DELETE, and TRUNCATE', () => {
      const repo = new InMemoryAuditRepository();
      const service = createAuditService({ repo, captureIpAddress: false });

      expect(typeof service.record).toBe('function');
      expect('update' in service).toBe(false);
      expect('delete' in service).toBe(false);
      expect('truncate' in service).toBe(false);

      const triggerMigrationSql = fs.readFileSync(
        path.resolve(
          process.cwd(),
          'server/db/migrations/0002_admin_a14_audit_logs_append_only.sql'
        ),
        'utf8'
      );
      expect(triggerMigrationSql).toContain('prevent_audit_logs_mutation');
      expect(triggerMigrationSql).toContain('BEFORE UPDATE OR DELETE ON "public"."audit_logs"');
      expect(triggerMigrationSql).toContain('BEFORE TRUNCATE ON "public"."audit_logs"');
      expect(triggerMigrationSql).toContain(
        'REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "public"."audit_logs" FROM PUBLIC;'
      );
    });
  });

  describe('End-to-End Audit Integration, Transactional Rollback & Recovery Rate Limiting', () => {
    it('records non-duplicate audit events across auth, MFA enrollment/verify, recovery code use, RBAC denial, logout, and session revocation without logging full audit events to Pino', async () => {
      const currentNow = new Date('2026-11-23T14:00:00.000Z');
      const authRepo = new TransactionalMockAuthRepository();
      const auditRepo = new InMemoryAuditRepository();

      const owner = makeAdminUser({
        firebaseUid: 'fb-owner-audit',
        email: 'owner@empowereducare.example',
        status: 'active',
        mfaEnrolled: false,
      });
      authRepo.seedUser(owner, ['OWNER'], ['dashboard.view', 'courses.view']);

      const ownerToken = 'tok.owner.audit.valid.1234567890';
      const verifier = createMockVerifier(
        new Map([
          [
            ownerToken,
            {
              uid: 'fb-owner-audit',
              email: 'owner@empowereducare.example',
              emailVerified: true,
              displayName: 'Owner',
              authTimeSeconds: 1700000000,
            },
          ],
        ])
      );

      const logChunks: string[] = [];
      const captureStream = new Writable({
        write(chunk, _enc, cb) {
          logChunks.push(String(chunk));
          cb();
        },
      });

      const app = await buildApp({
        env: makeAuditTestEnv(),
        databaseClient: createHealthyDbStub(),
        firebaseVerifier: verifier,
        authRepository: authRepo,
        auditRepository: auditRepo,
        now: () => currentNow,
        logStream: captureStream,
      });
      appsToClose.push(app);

      app.get(
        '/__test/publish',
        { preHandler: [requirePermission('courses.publish')] },
        async () => ({ ok: true })
      );

      // Health endpoints must NOT create audit log noise.
      await app.inject({ method: 'GET', url: '/health/live' });
      await app.inject({ method: 'GET', url: '/health/ready' });
      expect(auditRepo.entries).toHaveLength(0);

      // 1. Failed Firebase login -> single `auth.login_failed` event.
      const failLogin = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: 'tok.invalid.111111111111111111' },
      });
      expect(failLogin.statusCode).toBe(401);
      expect(auditRepo.entries.map((e) => e.action)).toEqual([
        'auth.login_failed',
      ]);

      // 2. Valid OWNER Firebase login (needs MFA enrollment) -> single `auth.firebase_verified`.
      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: ownerToken },
      });
      expect(loginRes.statusCode).toBe(200);
      const preSid = extractCookieValue(loginRes.headers);
      expect(auditRepo.entries.map((e) => e.action)).toEqual([
        'auth.login_failed',
        'auth.firebase_verified',
      ]);

      const csrf1 = (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/csrf',
          headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preSid}` },
        })
      ).json().csrfToken as string;

      // 3. MFA enroll -> `mfa.enrollment_started`
      const enrollRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/enroll',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preSid}`,
          'x-csrf-token': csrf1,
        },
      });
      const secretBase32 = enrollRes.json().secretBase32 as string;

      // 4. Bad OTP -> `mfa.verification_failed`
      await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/confirm',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preSid}`,
          'x-csrf-token': csrf1,
        },
        payload: { code: '000000' },
      });

      // 5. Valid OTP -> `mfa.enrollment_completed`
      const validOtp = generateTotpTokenForSecret(
        secretBase32,
        currentNow.getTime()
      );
      const confirmRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/confirm',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preSid}`,
          'x-csrf-token': csrf1,
        },
        payload: { code: validOtp },
      });
      expect(confirmRes.statusCode).toBe(200);
      const recoveryCodes = confirmRes.json().recoveryCodes as string[];
      const activeSid = extractCookieValue(confirmRes.headers);

      // 6. RBAC permission denial -> `rbac.authorization_denied`
      const deniedRes = await app.inject({
        method: 'GET',
        url: '/__test/publish',
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${activeSid}` },
      });
      expect(deniedRes.statusCode).toBe(403);

      // 7. Logout -> `auth.logout`
      const csrf2 = (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/csrf',
          headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${activeSid}` },
        })
      ).json().csrfToken as string;
      const logoutRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/logout',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${activeSid}`,
          'x-csrf-token': csrf2,
        },
      });
      expect(logoutRes.statusCode).toBe(200);

      // 8. Re-login -> verify with recovery code -> `mfa.recovery_code_used`
      const reloginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: ownerToken },
      });
      const preVerifySid = extractCookieValue(reloginRes.headers);
      const csrf3 = (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/csrf',
          headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preVerifySid}` },
        })
      ).json().csrfToken as string;

      const recoveryRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/verify',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${preVerifySid}`,
          'x-csrf-token': csrf3,
        },
        payload: { recoveryCode: recoveryCodes[0]! },
      });
      expect(recoveryRes.statusCode).toBe(200);

      expect(auditRepo.entries.map((e) => e.action)).toEqual([
        'auth.login_failed',
        'auth.firebase_verified',
        'mfa.enrollment_started',
        'mfa.verification_failed',
        'mfa.enrollment_completed',
        'rbac.authorization_denied',
        'auth.logout',
        'auth.firebase_verified',
        'mfa.recovery_code_used',
      ]);

      // Verify zero secrets ever entered any audit record or Pino logs.
      const serializedAudit = JSON.stringify(auditRepo.entries);
      expect(serializedAudit).not.toContain(ownerToken);
      expect(serializedAudit).not.toContain(secretBase32);
      expect(serializedAudit).not.toContain(validOtp);
      expect(serializedAudit).not.toContain(preSid);
      expect(serializedAudit).not.toContain(activeSid);
      for (const code of recoveryCodes) {
        expect(serializedAudit).not.toContain(code);
      }

      const serializedLogs = logChunks.join('\n');
      expect(serializedLogs).not.toContain('mfa.recovery_code_used');
      expect(serializedLogs).not.toContain(recoveryCodes[0]!);
    });

    it('rolls back critical mutation when audit persistence fails and handles non-critical audit failures without exposing DB internals', async () => {
      const authRepo = new TransactionalMockAuthRepository();
      const auditRepo = new InMemoryAuditRepository();
      const viewer = makeAdminUser({
        firebaseUid: 'fb-viewer-tx',
        email: 'viewer@empowereducare.example',
        status: 'active',
        mfaEnrolled: false,
      });
      authRepo.seedUser(viewer, ['VIEWER'], ['dashboard.view']);

      const viewerToken = 'tok.viewer.tx.valid.1234567890';
      const verifier = createMockVerifier(
        new Map([
          [
            viewerToken,
            {
              uid: 'fb-viewer-tx',
              email: 'viewer@empowereducare.example',
              emailVerified: true,
              displayName: 'Viewer',
              authTimeSeconds: 1700000000,
            },
          ],
        ])
      );

      const app = await buildApp({
        env: makeAuditTestEnv(),
        databaseClient: createHealthyDbStub(),
        firebaseVerifier: verifier,
        authRepository: authRepo,
        auditRepository: auditRepo,
      });
      appsToClose.push(app);

      // 1. Non-critical auth failure telemetry: DB audit failure MUST NOT leak internals or break 401.
      auditRepo.shouldFailNext = true;
      const failedLogin = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: 'tok.bad.1111111111111111111111' },
      });
      expect(failedLogin.statusCode).toBe(401);
      expect(failedLogin.body).not.toContain('10.0.0.5');
      expect(failedLogin.body).not.toContain('audit_logs');

      // 2. Normal login succeeds.
      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: viewerToken },
      });
      expect(loginRes.statusCode).toBe(200);
      const sid = extractCookieValue(loginRes.headers);
      const csrf = (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/csrf',
          headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid}` },
        })
      ).json().csrfToken as string;

      // 3. Critical logout mutation: audit failure rolls back session revocation & returns safe 500 without DB leak!
      auditRepo.shouldFailNext = true;
      const failedLogout = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/logout',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid}`,
          'x-csrf-token': csrf,
        },
      });
      expect(failedLogout.statusCode).toBe(500);
      expect(failedLogout.body).not.toContain('10.0.0.5');
      expect(failedLogout.body).not.toContain('audit_logs');
      // Session revocation was rolled back cleanly because critical audit failed!
      const storedSession = [...authRepo.sessions.values()][0]!;
      expect(storedSession.revokedAt).toBeNull();
    });

    it('enforces a stricter dedicated rate limit on recovery-code verification without permanent account lockout', async () => {
      let currentNow = new Date('2026-11-23T16:00:00.000Z');
      const authRepo = new TransactionalMockAuthRepository();
      const auditRepo = new InMemoryAuditRepository();
      const owner = makeAdminUser({
        firebaseUid: 'fb-owner-rec-rl',
        email: 'owner@empowereducare.example',
        status: 'active',
        mfaEnrolled: true,
        mfaSecretEncrypted: 'v1:placeholder',
        mfaRecoveryCodeHashes: [],
      });
      authRepo.seedUser(owner, ['OWNER'], ['dashboard.view']);

      const tok = 'tok.owner.rec.rl.123456789012';
      const verifier = createMockVerifier(
        new Map([
          [
            tok,
            {
              uid: 'fb-owner-rec-rl',
              email: 'owner@empowereducare.example',
              emailVerified: true,
              displayName: 'Owner',
              authTimeSeconds: 1700000000,
            },
          ],
        ])
      );

      const app = await buildApp({
        env: makeAuditTestEnv({
          MFA_RATE_LIMIT_MAX: '20',
          RECOVERY_RATE_LIMIT_MAX: '2',
          RECOVERY_RATE_LIMIT_WINDOW_MS: '60000',
        }),
        databaseClient: createHealthyDbStub(),
        firebaseVerifier: verifier,
        authRepository: authRepo,
        auditRepository: auditRepo,
        now: () => currentNow,
      });
      appsToClose.push(app);

      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/firebase',
        headers: { origin: ADMIN_ORIGIN },
        payload: { idToken: tok },
      });
      const sid = extractCookieValue(loginRes.headers);
      const csrf = (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/csrf',
          headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid}` },
        })
      ).json().csrfToken as string;

      // 2 invalid recovery-code attempts -> 401
      for (let i = 0; i < 2; i += 1) {
        const res = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/mfa/verify',
          headers: {
            origin: ADMIN_ORIGIN,
            cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid}`,
            'x-csrf-token': csrf,
          },
          payload: { recoveryCode: 'AAAA-BBBB-CCCC' },
        });
        expect(res.statusCode).toBe(401);
      }

      // 3rd attempt within 60s window -> 429 RATE_LIMITED (even though MFA_RATE_LIMIT_MAX is 20!)
      const throttled = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/verify',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid}`,
          'x-csrf-token': csrf,
        },
        payload: { recoveryCode: 'AAAA-BBBB-CCCC' },
      });
      expect(throttled.statusCode).toBe(429);
      expect(throttled.json().error.code).toBe('RATE_LIMITED');

      // After 61s sliding window expires -> no permanent lockout; allowed to attempt again (returns 401, not 429).
      currentNow = new Date(currentNow.getTime() + 61 * 1000);
      const afterWindow = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa/verify',
        headers: {
          origin: ADMIN_ORIGIN,
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sid}`,
          'x-csrf-token': csrf,
        },
        payload: { recoveryCode: 'AAAA-BBBB-CCCC' },
      });
      expect(afterWindow.statusCode).toBe(401);
    });
  });
});

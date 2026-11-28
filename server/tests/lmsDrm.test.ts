import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import type {
  AuditRepository,
  SanitizedAuditEntry,
} from '../audit/auditService.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  hashSessionToken,
  type AuthRepository,
  type SessionLookupResult,
} from '../auth/session.js';
import { parseEnv, type ServerEnv } from '../config/env.js';
import type { DatabaseClient } from '../db/client.js';
import { verifyDrmContentToken } from '../lms/lmsDrmService.js';
import { createInMemoryLmsRepository } from '../lms/lmsRepository.js';
import type { AuthenticatedStudentContext } from '../plugins/lms.js';

const TEST_MFA_KEY_HEX =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const ADMIN_ORIGIN = 'https://admin-drm-test.example';
const FIXED_NOW = new Date('2026-11-25T05:30:00.000Z'); // 11:00:00 AM IST

const COURSE_CAE_ID = '11111111-1111-4111-8111-111111111201';
const STUDENT_ACTIVE_ID = '22222222-2222-4222-8222-222222222301';
const STUDENT_LOCKED_ID = '22222222-2222-4222-8222-222222222302';
const STUDENT_EXPIRED_ID = '22222222-2222-4222-8222-222222222303';

function makeTestEnv(): ServerEnv {
  return parseEnv({
    NODE_ENV: 'test',
    APP_ENV: 'local',
    API_PORT: '4000',
    API_HOST: '127.0.0.1',
    LOG_LEVEL: 'silent',
    CORS_ADMIN_ORIGIN: ADMIN_ORIGIN,
    CORS_PUBLIC_ORIGIN: 'https://public-drm-test.example',
    FIREBASE_PROJECT_ID: 'empower-educare-test',
    MFA_ENCRYPTION_KEY: TEST_MFA_KEY_HEX,
    AUTH_RATE_LIMIT_MAX: '50',
    MFA_RATE_LIMIT_MAX: '20',
    ADMIN_MUTATION_RATE_LIMIT_MAX: '100',
    AUDIT_LOG_CAPTURE_IP: 'false',
    TRUST_PROXY: 'false',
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

class InMemoryAuditRepository implements AuditRepository {
  readonly entries: Array<SanitizedAuditEntry & { id: string }> = [];

  async insert(entry: SanitizedAuditEntry): Promise<{ readonly id: string }> {
    const id = crypto.randomUUID();
    this.entries.push({ ...entry, id });
    return { id };
  }
}

class MockDrmAuthRepository implements AuthRepository {
  private readonly sessions = new Map<string, SessionLookupResult>();

  seedActiveSession(params: {
    userId?: string;
    email: string;
    displayName: string;
    roles: string[];
    permissions: string[];
  }): { userId: string; rawToken: string; cookieHeader: string } {
    const userId = params.userId ?? crypto.randomUUID();
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashSessionToken(rawToken);
    const record: SessionLookupResult = {
      session: {
        id: crypto.randomUUID(),
        adminUserId: userId,
        tokenHash,
        state: 'active',
        createdAt: FIXED_NOW,
        lastActivityAt: FIXED_NOW,
        idleExpiresAt: new Date(FIXED_NOW.getTime() + 60 * 60 * 1000),
        absoluteExpiresAt: new Date(FIXED_NOW.getTime() + 12 * 60 * 60 * 1000),
        mfaVerifiedAt: FIXED_NOW,
        revokedAt: null,
        revokedReason: null,
        userAgentSummary: 'Vitest',
      },
      userWithAuth: {
        user: {
          id: userId,
          firebaseUid: `fb-${userId}`,
          email: params.email,
          displayName: params.displayName,
          status: 'active',
          isInitialOwnerBootstrap: false,
          mfaEnrolled: true,
          mfaEnrolledAt: FIXED_NOW,
          mfaSecretEncrypted: null,
          mfaPendingSecretEncrypted: null,
          mfaRecoveryCodeHashes: [],
          mfaLastTotpStep: null,
          lastLoginAt: FIXED_NOW,
          createdAt: FIXED_NOW,
          updatedAt: FIXED_NOW,
        },
        roles: [...params.roles],
        permissions: [...params.permissions],
      },
    };
    this.sessions.set(tokenHash, record);
    return {
      userId,
      rawToken,
      cookieHeader: `${ADMIN_SESSION_COOKIE_NAME}=${rawToken}`,
    };
  }

  async findAdminByFirebaseUid() {
    return null;
  }
  async findAdminById() {
    return null;
  }
  async findSessionByTokenHash(tokenHash: string) {
    return this.sessions.get(tokenHash) ?? null;
  }
  async createSession(): Promise<never> {
    throw new Error('Not needed');
  }
  async touchSession() {
    return undefined;
  }
  async revokeSession() {
    return undefined;
  }
  async revokeAllUserSessions() {
    return undefined;
  }
  async rotateSession(): Promise<never> {
    throw new Error('Not needed');
  }
  async recordSuccessfulLogin() {
    return undefined;
  }
  async savePendingMfaSecret() {
    return undefined;
  }
  async activateMfaEnrollment() {
    return undefined;
  }
  async updateRecoveryCodeHashes() {
    return undefined;
  }
}

async function fetchCsrf(
  app: FastifyInstance,
  cookieHeader: string
): Promise<string> {
  const res = await app.inject({
    method: 'GET',
    url: '/api/v1/auth/csrf',
    headers: { cookie: cookieHeader },
  });
  expect(res.statusCode).toBe(200);
  return (res.json() as { csrfToken: string }).csrfToken;
}

function buildSeededRepo(adminUserId: string) {
  return createInMemoryLmsRepository({
    courses: [
      {
        id: COURSE_CAE_ID,
        courseCode: 'EE-CRS-01',
        slug: 'cae',
        title: 'CAE',
        displayOrder: 1,
      },
    ],
    students: [
      {
        id: STUDENT_ACTIVE_ID,
        studentCode: 'EE-STU-2026-0401',
        fullName: 'Saurabh Pandey',
        email: 'saurabh@example.com',
        mobile: '7905334405',
      },
      {
        id: STUDENT_LOCKED_ID,
        studentCode: 'EE-STU-2026-0402',
        fullName: 'Locked Learner',
        email: 'locked@example.com',
        mobile: '9876543210',
      },
      {
        id: STUDENT_EXPIRED_ID,
        studentCode: 'EE-STU-2026-0403',
        fullName: 'Expired Learner',
        email: 'expired@example.com',
        mobile: '9876543211',
      },
    ],
    enrollments: [
      {
        id: '33333333-3333-4333-8333-333333333401',
        enrollmentCode: 'EE-ENR-2026-0401',
        studentId: STUDENT_ACTIVE_ID,
        courseId: COURSE_CAE_ID,
        courseSlug: 'cae',
        courseTitle: 'CAE',
        learningMode: 'Hybrid',
        batchCode: 'BCH-2026-0001',
        digitalAccessGranted: true,
        digitalAccessStatus: 'ACTIVE',
        accessValidUntil: new Date(FIXED_NOW.getTime() + 90 * 86400 * 1000),
      },
      {
        id: '33333333-3333-4333-8333-333333333402',
        enrollmentCode: 'EE-ENR-2026-0402',
        studentId: STUDENT_LOCKED_ID,
        courseId: COURSE_CAE_ID,
        courseSlug: 'cae',
        courseTitle: 'CAE',
        learningMode: 'Online',
        batchCode: null,
        digitalAccessGranted: false,
        digitalAccessStatus: 'PENDING_ACTIVATION',
        accessValidUntil: null,
      },
      {
        id: '33333333-3333-4333-8333-333333333403',
        enrollmentCode: 'EE-ENR-2026-0403',
        studentId: STUDENT_EXPIRED_ID,
        courseId: COURSE_CAE_ID,
        courseSlug: 'cae',
        courseTitle: 'CAE',
        learningMode: 'Online',
        batchCode: null,
        digitalAccessGranted: true,
        digitalAccessStatus: 'ACTIVE',
        accessValidUntil: new Date(FIXED_NOW.getTime() - 2 * 86400 * 1000),
      },
    ],
    adminLabels: new Map([[adminUserId, 'Ashish Verma']]),
  });
}

describe('Phase 8.0 — Dual-Tier DRM, 2-Device Binding, Signed Content Stream & Offline Vault API', () => {
  const appsToClose: FastifyInstance[] = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) await app.close();
    }
  });

  async function setupHarness() {
    const authRepo = new MockDrmAuthRepository();
    const auditRepo = new InMemoryAuditRepository();
    const admin = authRepo.seedActiveSession({
      email: 'director@empowereducare.example',
      displayName: 'Ashish Verma',
      roles: ['OWNER'],
      permissions: [
        'lms.view',
        'lms.content.manage',
        'materials.manage',
        'students.view',
        'students.manage',
      ],
    });
    const viewerOnly = authRepo.seedActiveSession({
      email: 'viewer@empowereducare.example',
      displayName: 'Read Only Faculty',
      roles: ['VIEWER'],
      permissions: ['lms.view', 'students.view'],
    });

    const lmsRepo = buildSeededRepo(admin.userId);
    const studentsByHeader: Record<string, AuthenticatedStudentContext> = {
      active: {
        studentId: STUDENT_ACTIVE_ID,
        studentCode: 'EE-STU-2026-0401',
        fullName: 'Saurabh Pandey',
        email: 'saurabh@example.com',
        firebaseUid: 'fb-stu-drm-1',
        authMethod: 'injected_test',
      },
      locked: {
        studentId: STUDENT_LOCKED_ID,
        studentCode: 'EE-STU-2026-0402',
        fullName: 'Locked Learner',
        email: 'locked@example.com',
        firebaseUid: 'fb-stu-drm-2',
        authMethod: 'injected_test',
      },
      expired: {
        studentId: STUDENT_EXPIRED_ID,
        studentCode: 'EE-STU-2026-0403',
        fullName: 'Expired Learner',
        email: 'expired@example.com',
        firebaseUid: 'fb-stu-drm-3',
        authMethod: 'injected_test',
      },
    };

    const app = await buildApp({
      env: makeTestEnv(),
      databaseClient: createHealthyDbStub(),
      authRepository: authRepo,
      auditRepository: auditRepo,
      lmsRepository: lmsRepo,
      now: () => FIXED_NOW,
      studentContextResolver: async (request) => {
        const key = request.headers['x-test-student'];
        if (typeof key === 'string' && studentsByHeader[key]) {
          return studentsByHeader[key];
        }
        return null;
      },
    });
    appsToClose.push(app);
    return { app, admin, viewerOnly, auditRepo, lmsRepo };
  }

  it('enforces the 2-device binding limit and allows Admin RBAC-protected device reset', async () => {
    const { app, admin, viewerOnly, auditRepo } = await setupHarness();

    // 1. Register Device 1
    const reg1 = await app.inject({
      method: 'POST',
      url: '/api/v1/student/drm/register-device',
      headers: { 'x-test-student': 'active' },
      payload: {
        deviceFingerprint: 'device-fp-laptop-alpha-001',
        deviceLabel: 'Chrome on Windows',
      },
    });
    expect(reg1.statusCode).toBe(201);
    expect(reg1.json().newlyRegistered).toBe(true);
    expect(reg1.json().activeDeviceCount).toBe(1);
    expect(reg1.json().maxDevices).toBe(2);

    // 2. Re-register Device 1 (idempotent, count remains 1)
    const reg1Again = await app.inject({
      method: 'POST',
      url: '/api/v1/student/drm/register-device',
      headers: { 'x-test-student': 'active' },
      payload: {
        deviceFingerprint: 'device-fp-laptop-alpha-001',
        deviceLabel: 'Chrome on Windows',
      },
    });
    expect(reg1Again.statusCode).toBe(200);
    expect(reg1Again.json().newlyRegistered).toBe(false);
    expect(reg1Again.json().activeDeviceCount).toBe(1);

    // 3. Register Device 2
    const reg2 = await app.inject({
      method: 'POST',
      url: '/api/v1/student/drm/register-device',
      headers: { 'x-test-student': 'active' },
      payload: {
        deviceFingerprint: 'device-fp-android-beta-002',
        deviceLabel: 'Chrome on Android',
      },
    });
    expect(reg2.statusCode).toBe(201);
    expect(reg2.json().activeDeviceCount).toBe(2);

    // 4. Attempt Device 3 -> blocked with 403 DEVICE_LIMIT_EXCEEDED
    const reg3 = await app.inject({
      method: 'POST',
      url: '/api/v1/student/drm/register-device',
      headers: { 'x-test-student': 'active' },
      payload: {
        deviceFingerprint: 'device-fp-tablet-gamma-003',
        deviceLabel: 'Safari on iOS',
      },
    });
    expect(reg3.statusCode).toBe(403);
    expect(reg3.json().error.code).toBe('DEVICE_LIMIT_EXCEEDED');

    // 5. Viewer can inspect student DRM devices, but CANNOT reset them
    const viewerList = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/lms/students/${STUDENT_ACTIVE_ID}/drm-devices`,
      headers: { cookie: viewerOnly.cookieHeader },
    });
    expect(viewerList.statusCode).toBe(200);
    expect(viewerList.json().activeDeviceCount).toBe(2);

    const viewerCsrf = await fetchCsrf(app, viewerOnly.cookieHeader);
    const viewerReset = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/students/${STUDENT_ACTIVE_ID}/drm-devices/reset`,
      headers: {
        cookie: viewerOnly.cookieHeader,
        origin: ADMIN_ORIGIN,
        'x-csrf-token': viewerCsrf,
      },
      payload: { reason: 'Unauthorized attempt' },
    });
    expect(viewerReset.statusCode).toBe(403);

    // 6. Owner with students.manage resets bound devices
    const adminCsrf = await fetchCsrf(app, admin.cookieHeader);
    const adminReset = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/students/${STUDENT_ACTIVE_ID}/drm-devices/reset`,
      headers: {
        cookie: admin.cookieHeader,
        origin: ADMIN_ORIGIN,
        'x-csrf-token': adminCsrf,
      },
      payload: { reason: 'Verified student replaced laptop' },
    });
    expect(adminReset.statusCode).toBe(200);
    expect(adminReset.json().revokedCount).toBe(2);

    // Verify non-PII critical audit log entry
    const resetAudit = auditRepo.entries.find(
      (e) => e.action === 'lms.drm_devices_reset'
    );
    expect(resetAudit).toBeDefined();
    expect(resetAudit?.metadata).toMatchObject({
      studentCode: 'EE-STU-2026-0401',
      revokedCount: 2,
      reasonProvided: true,
    });
    expect(JSON.stringify(resetAudit?.metadata)).not.toContain('7905334405');
    expect(JSON.stringify(resetAudit?.metadata)).not.toContain(
      'saurabh@example.com'
    );

    // 7. Device 3 now succeeds after Admin reset
    const reg3AfterReset = await app.inject({
      method: 'POST',
      url: '/api/v1/student/drm/register-device',
      headers: { 'x-test-student': 'active' },
      payload: {
        deviceFingerprint: 'device-fp-tablet-gamma-003',
        deviceLabel: 'Safari on iOS',
      },
    });
    expect(reg3AfterReset.statusCode).toBe(201);
    expect(reg3AfterReset.json().activeDeviceCount).toBe(1);
  });

  it('issues HMAC-SHA256 signed DRM tokens, hides raw Google Drive URLs, and enforces Dual-Tier print & offline vault policies', async () => {
    const { app, admin, auditRepo } = await setupHarness();
    const csrf = await fetchCsrf(app, admin.cookieHeader);

    // 1. Tier 1 STUDENT_INDIVIDUAL with allowAuthorizedPrint=true must be rejected (400)
    const invalidTier1 = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/courses/${COURSE_CAE_ID}/materials`,
      headers: {
        cookie: admin.cookieHeader,
        origin: ADMIN_ORIGIN,
        'x-csrf-token': csrf,
      },
      payload: {
        title: 'Illegal Tier 1 Printable Guide',
        resourceType: 'EBOOK',
        viewOnlyUrl: 'https://drive.google.com/file/d/1SecretDriveFileId/preview',
        licenseTier: 'STUDENT_INDIVIDUAL',
        allowOfflineVault: true,
        allowAuthorizedPrint: true,
      },
    });
    expect(invalidTier1.statusCode).toBe(400);

    // 2. Create valid Tier 1 Student material (Offline Vault enabled, Print disabled)
    const secretOriginUrl =
      'https://drive.google.com/file/d/1SecretDriveFileId987654/preview';
    const createTier1 = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/courses/${COURSE_CAE_ID}/materials`,
      headers: {
        cookie: admin.cookieHeader,
        origin: ADMIN_ORIGIN,
        'x-csrf-token': csrf,
      },
      payload: {
        title: 'GST & TallyPrime Zero-Forward E-Book',
        resourceType: 'EBOOK',
        viewOnlyUrl: secretOriginUrl,
        licenseTier: 'STUDENT_INDIVIDUAL',
        allowOfflineVault: true,
        allowAuthorizedPrint: false,
        maxDevices: 2,
      },
    });
    expect(createTier1.statusCode).toBe(201);
    const tier1MaterialId = createTier1.json().material.id as string;

    // 3. Create valid Tier 2 Franchisee Partner material (Print enabled, Offline Vault disabled)
    const createTier2 = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/courses/${COURSE_CAE_ID}/materials`,
      headers: {
        cookie: admin.cookieHeader,
        origin: ADMIN_ORIGIN,
        'x-csrf-token': csrf,
      },
      payload: {
        title: 'Authorized Partner Classroom Slide Deck',
        resourceType: 'SLIDES',
        viewOnlyUrl: '/viewer/cae-partner-slides-v1',
        licenseTier: 'FRANCHISEE_PARTNER',
        allowOfflineVault: false,
        allowAuthorizedPrint: true,
        maxDevices: 2,
      },
    });
    expect(createTier2.statusCode).toBe(201);
    const tier2MaterialId = createTier2.json().material.id as string;

    // 4. Active student requests signed DRM content token for Tier 1 material
    const deviceFp = 'device-fp-student-primary-101';
    const tokenRes = await app.inject({
      method: 'GET',
      url: `/api/v1/student/drm/content-token/${tier1MaterialId}?deviceFingerprint=${encodeURIComponent(deviceFp)}&deviceLabel=${encodeURIComponent('Chrome on Windows')}`,
      headers: { 'x-test-student': 'active' },
    });
    expect(tokenRes.statusCode).toBe(200);
    const rawBody = tokenRes.body;
    const payload = tokenRes.json().drm;

    // Zero raw Google Drive or origin URL leakage
    expect(rawBody).not.toContain('drive.google.com');
    expect(rawBody).not.toContain('1SecretDriveFileId987654');
    expect(payload.streamRef).toMatch(/^drm:\/\/empower-educare\/vault\//);

    // Cryptographically verify HMAC-SHA256 content token
    const verifiedClaims = verifyDrmContentToken(
      payload.contentToken,
      FIXED_NOW
    );
    expect(verifiedClaims).not.toBeNull();
    expect(verifiedClaims?.sub).toBe(STUDENT_ACTIVE_ID);
    expect(verifiedClaims?.mat).toBe(tier1MaterialId);
    expect(verifiedClaims?.tier).toBe('STUDENT_INDIVIDUAL');
    expect(verifiedClaims?.print).toBe(false);
    expect(verifiedClaims?.offline).toBe(true);

    // Verify forensic watermark has masked mobile & IST timestamp
    expect(payload.watermark.maskedMobile).toBe('+91-XXXXXX4405');
    expect(payload.watermark.timestampIst).toContain('IST');
    expect(payload.vaultWrapping.algorithm).toBe('AES-GCM');
    expect(payload.vaultWrapping.keyLengthBits).toBe(256);

    // Verify non-PII audit log for material access
    const accessAudit = auditRepo.entries.find(
      (e) => e.action === 'lms.material_accessed'
    );
    expect(accessAudit).toBeDefined();
    expect(accessAudit?.metadata).toMatchObject({
      courseId: COURSE_CAE_ID,
      studentCode: 'EE-STU-2026-0401',
      licenseTier: 'STUDENT_INDIVIDUAL',
    });
    expect(JSON.stringify(accessAudit?.metadata)).not.toContain('7905334405');

    // 5. Offline vault sync succeeds for Tier 1 (enabled) & logs non-PII event
    const syncTier1 = await app.inject({
      method: 'POST',
      url: `/api/v1/student/drm/offline-vault-sync/${tier1MaterialId}`,
      headers: { 'x-test-student': 'active' },
      payload: {
        deviceFingerprint: deviceFp,
        deviceLabel: 'Chrome on Windows',
      },
    });
    expect(syncTier1.statusCode).toBe(200);
    expect(syncTier1.json().synced).toBe(true);
    expect(
      auditRepo.entries.some((e) => e.action === 'lms.offline_vault_synced')
    ).toBe(true);

    // 6. Tier 2 material allows partner print, blocks offline vault sync when disabled
    const tier2TokenRes = await app.inject({
      method: 'GET',
      url: `/api/v1/student/drm/content-token/${tier2MaterialId}?deviceFingerprint=${encodeURIComponent(deviceFp)}`,
      headers: { 'x-test-student': 'active' },
    });
    expect(tier2TokenRes.statusCode).toBe(200);
    expect(tier2TokenRes.json().drm.licensePolicy.licenseTier).toBe(
      'FRANCHISEE_PARTNER'
    );
    expect(tier2TokenRes.json().drm.licensePolicy.allowAuthorizedPrint).toBe(
      true
    );

    const syncTier2Disabled = await app.inject({
      method: 'POST',
      url: `/api/v1/student/drm/offline-vault-sync/${tier2MaterialId}`,
      headers: { 'x-test-student': 'active' },
      payload: {
        deviceFingerprint: deviceFp,
      },
    });
    expect(syncTier2Disabled.statusCode).toBe(403);
    expect(syncTier2Disabled.json().error.code).toBe('OFFLINE_VAULT_DISABLED');

    // 7. Locked and expired students are denied DRM content tokens (403)
    const lockedRes = await app.inject({
      method: 'GET',
      url: `/api/v1/student/drm/content-token/${tier1MaterialId}?deviceFingerprint=locked-device-fp-001`,
      headers: { 'x-test-student': 'locked' },
    });
    expect(lockedRes.statusCode).toBe(403);
    expect(lockedRes.json().error.code).toBe('DIGITAL_ACCESS_LOCKED');

    const expiredRes = await app.inject({
      method: 'GET',
      url: `/api/v1/student/drm/content-token/${tier1MaterialId}?deviceFingerprint=expired-device-fp-001`,
      headers: { 'x-test-student': 'expired' },
    });
    expect(expiredRes.statusCode).toBe(403);
    expect(expiredRes.json().error.code).toBe('DIGITAL_ACCESS_LOCKED');
  });
});

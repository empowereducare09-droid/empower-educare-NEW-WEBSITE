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
import { createInMemoryLmsRepository } from '../lms/lmsRepository.js';
import type { AuthenticatedStudentContext } from '../plugins/lms.js';

const TEST_MFA_KEY_HEX =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const ADMIN_ORIGIN = 'https://admin-lms-test.example';
const FIXED_NOW = new Date('2026-11-24T10:30:00.000Z');

const COURSE_CAE_ID = '11111111-1111-4111-8111-111111111101';
const COURSE_TALLY_ID = '11111111-1111-4111-8111-111111111102';

const STUDENT_ACTIVE_ID = '22222222-2222-4222-8222-222222222201';
const STUDENT_LOCKED_ID = '22222222-2222-4222-8222-222222222202';
const STUDENT_EXPIRED_ID = '22222222-2222-4222-8222-222222222203';

function makeTestEnv(): ServerEnv {
  return parseEnv({
    NODE_ENV: 'test',
    APP_ENV: 'local',
    API_PORT: '4000',
    API_HOST: '127.0.0.1',
    LOG_LEVEL: 'silent',
    CORS_ADMIN_ORIGIN: ADMIN_ORIGIN,
    CORS_PUBLIC_ORIGIN: 'https://public-lms-test.example',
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

class MockLmsAuthRepository implements AuthRepository {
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

function buildSeededLmsRepo(adminUserId: string) {
  return createInMemoryLmsRepository({
    courses: [
      {
        id: COURSE_CAE_ID,
        courseCode: 'EE-CRS-01',
        slug: 'cae',
        title: 'CAE',
        displayOrder: 1,
      },
      {
        id: COURSE_TALLY_ID,
        courseCode: 'EE-CRS-02',
        slug: 'tallyprime-ultimate',
        title: 'TallyPrime Ultimate',
        displayOrder: 2,
      },
    ],
    students: [
      {
        id: STUDENT_ACTIVE_ID,
        studentCode: 'EE-STU-2026-0201',
        fullName: 'Saurabh Pandey',
        email: 'saurabh@example.com',
        mobile: '7905334405',
      },
      {
        id: STUDENT_LOCKED_ID,
        studentCode: 'EE-STU-2026-0202',
        fullName: 'Locked Learner',
        email: 'locked@example.com',
        mobile: '9876543210',
      },
      {
        id: STUDENT_EXPIRED_ID,
        studentCode: 'EE-STU-2026-0203',
        fullName: 'Expired Learner',
        email: 'expired@example.com',
        mobile: '9876543211',
      },
    ],
    enrollments: [
      {
        id: '33333333-3333-4333-8333-333333333301',
        enrollmentCode: 'EE-ENR-2026-0101',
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
        id: '33333333-3333-4333-8333-333333333302',
        enrollmentCode: 'EE-ENR-2026-0102',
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
        id: '33333333-3333-4333-8333-333333333303',
        enrollmentCode: 'EE-ENR-2026-0103',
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
    attendance: [
      { studentId: STUDENT_ACTIVE_ID, status: 'PRESENT' },
      { studentId: STUDENT_ACTIVE_ID, status: 'PRESENT' },
      { studentId: STUDENT_ACTIVE_ID, status: 'LATE' },
      { studentId: STUDENT_ACTIVE_ID, status: 'ABSENT' },
    ],
    feePlans: [
      {
        studentId: STUDENT_ACTIVE_ID,
        netPayableInr: 10499,
        paidAmountInr: 7499,
        balanceDueInr: 3000,
      },
    ],
    adminLabels: new Map([[adminUserId, 'Ashish Verma']]),
  });
}

describe('Phase 6.0 — Student LMS, View-Only Materials, Progress, Grading & RBAC API', () => {
  const appsToClose: FastifyInstance[] = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) await app.close();
    }
  });

  async function setupHarness() {
    const authRepo = new MockLmsAuthRepository();
    const auditRepo = new InMemoryAuditRepository();
    const admin = authRepo.seedActiveSession({
      email: 'director@empowereducare.example',
      displayName: 'Ashish Verma',
      roles: ['OWNER'],
      permissions: [
        'lms.view',
        'lms.content.manage',
        'lms.assignments.grade',
        'materials.manage',
      ],
    });
    const viewerOnly = authRepo.seedActiveSession({
      email: 'viewer@empowereducare.example',
      displayName: 'Read Only Faculty',
      roles: ['VIEWER'],
      permissions: ['lms.view'],
    });

    const lmsRepo = buildSeededLmsRepo(admin.userId);
    const studentsByHeader: Record<string, AuthenticatedStudentContext> = {
      active: {
        studentId: STUDENT_ACTIVE_ID,
        studentCode: 'EE-STU-2026-0201',
        fullName: 'Saurabh Pandey',
        email: 'saurabh@example.com',
        firebaseUid: 'fb-stu-1',
        authMethod: 'injected_test',
      },
      locked: {
        studentId: STUDENT_LOCKED_ID,
        studentCode: 'EE-STU-2026-0202',
        fullName: 'Locked Learner',
        email: 'locked@example.com',
        firebaseUid: 'fb-stu-2',
        authMethod: 'injected_test',
      },
      expired: {
        studentId: STUDENT_EXPIRED_ID,
        studentCode: 'EE-STU-2026-0203',
        fullName: 'Expired Learner',
        email: 'expired@example.com',
        firebaseUid: 'fb-stu-3',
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
    return { app, admin, viewerOnly, auditRepo };
  }

  it('enforces strict course-enrolment & digital-access locks (401 unauthenticated, 403 DIGITAL_ACCESS_LOCKED for locked/expired/unenrolled)', async () => {
    const { app, admin } = await setupHarness();
    const csrf = await fetchCsrf(app, admin.cookieHeader);

    // Author 1 published module & 1 published lesson
    const modRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/courses/${COURSE_CAE_ID}/modules`,
      headers: {
        cookie: admin.cookieHeader,
        'x-csrf-token': csrf,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        moduleNumber: 1,
        title: 'Module 1: Practical Accounting',
        isPublished: true,
      },
    });
    expect(modRes.statusCode).toBe(201);
    const moduleId = (modRes.json() as { module: { id: string } }).module.id;

    const lesRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/modules/${moduleId}/lessons`,
      headers: {
        cookie: admin.cookieHeader,
        'x-csrf-token': csrf,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        lessonNumber: 1,
        title: 'Voucher Foundations',
        contentType: 'READING',
        durationMinutes: 15,
        isPublished: true,
      },
    });
    expect(lesRes.statusCode).toBe(201);
    const lessonId = (lesRes.json() as { lesson: { id: string } }).lesson.id;

    // 1. Unauthenticated student -> 401
    const unauthDash = await app.inject({
      method: 'GET',
      url: '/api/v1/student/dashboard',
    });
    expect(unauthDash.statusCode).toBe(401);

    // 2. Active enrolled student -> 200 on CAE, 403 on unenrolled TallyPrime
    const activePlayer = await app.inject({
      method: 'GET',
      url: `/api/v1/student/courses/${COURSE_CAE_ID}/player`,
      headers: { 'x-test-student': 'active' },
    });
    expect(activePlayer.statusCode).toBe(200);

    const unenrolledPlayer = await app.inject({
      method: 'GET',
      url: `/api/v1/student/courses/${COURSE_TALLY_ID}/player`,
      headers: { 'x-test-student': 'active' },
    });
    expect(unenrolledPlayer.statusCode).toBe(403);
    expect(unenrolledPlayer.json()).toMatchObject({
      error: { code: 'DIGITAL_ACCESS_LOCKED' },
    });

    // 3. PENDING / digitalAccessGranted=false student -> 403 DIGITAL_ACCESS_LOCKED
    const lockedPlayer = await app.inject({
      method: 'GET',
      url: `/api/v1/student/courses/${COURSE_CAE_ID}/player`,
      headers: { 'x-test-student': 'locked' },
    });
    expect(lockedPlayer.statusCode).toBe(403);
    expect(lockedPlayer.json()).toMatchObject({
      error: { code: 'DIGITAL_ACCESS_LOCKED' },
    });

    const lockedMaterials = await app.inject({
      method: 'GET',
      url: `/api/v1/student/courses/${COURSE_CAE_ID}/materials`,
      headers: { 'x-test-student': 'locked' },
    });
    expect(lockedMaterials.statusCode).toBe(403);

    const lockedProgress = await app.inject({
      method: 'PUT',
      url: `/api/v1/student/lessons/${lessonId}/progress`,
      headers: { 'x-test-student': 'locked' },
      payload: { status: 'COMPLETED', watchSeconds: 60 },
    });
    expect(lockedProgress.statusCode).toBe(403);

    // 4. Expired accessValidUntil student -> 403 DIGITAL_ACCESS_LOCKED
    const expiredPlayer = await app.inject({
      method: 'GET',
      url: `/api/v1/student/courses/${COURSE_CAE_ID}/player`,
      headers: { 'x-test-student': 'expired' },
    });
    expect(expiredPlayer.statusCode).toBe(403);
    expect(expiredPlayer.json()).toMatchObject({
      error: { code: 'DIGITAL_ACCESS_LOCKED' },
    });
  });

  it('blocks unsafe schemes, raw Google Drive folders, and direct download URLs for view-only study materials while accepting controlled preview URLs', async () => {
    const { app, admin, auditRepo } = await setupHarness();
    const csrf = await fetchCsrf(app, admin.cookieHeader);

    const forbiddenUrls = [
      'javascript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp',
      'https://drive.google.com/uc?export=download&id=1AbCdEf',
      'https://viewer.empowereducare.com/handbook?dl=1',
      'https://127.0.0.1/internal-secret.pdf',
    ];

    for (const badUrl of forbiddenUrls) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/lms/courses/${COURSE_CAE_ID}/materials`,
        headers: {
          cookie: admin.cookieHeader,
          'x-csrf-token': csrf,
          origin: ADMIN_ORIGIN,
        },
        payload: {
          title: 'Unsafe Material Test',
          resourceType: 'EBOOK',
          viewOnlyUrl: badUrl,
          versionLabel: 'v1.0',
          isActive: true,
        },
      });
      expect(res.statusCode).toBe(400);
    }

    // Controlled single-file preview URL succeeds and generates MAT-YYYY-XXXX
    const okRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/courses/${COURSE_CAE_ID}/materials`,
      headers: {
        cookie: admin.cookieHeader,
        'x-csrf-token': csrf,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        title: 'CAE Official GST Handbook',
        resourceType: 'EBOOK',
        viewOnlyUrl: 'https://drive.google.com/file/d/abc123XYZ/preview',
        versionLabel: 'v2.0',
        isActive: true,
      },
    });
    expect(okRes.statusCode).toBe(201);
    const okBody = okRes.json() as {
      material: { materialCode: string; viewOnlyUrl: string };
    };
    expect(okBody.material.materialCode).toMatch(/^MAT-2026-\d{4}$/);

    // Audit trail recorded
    expect(
      auditRepo.entries.some((e) => e.action === 'lms.material_published')
    ).toBe(true);
  });

  it('tracks live lesson progress completion % against published lessons only and emits student.lesson_completed audit event', async () => {
    const { app, admin, auditRepo } = await setupHarness();
    const csrf = await fetchCsrf(app, admin.cookieHeader);

    const modRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/courses/${COURSE_CAE_ID}/modules`,
      headers: {
        cookie: admin.cookieHeader,
        'x-csrf-token': csrf,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        moduleNumber: 1,
        title: 'GST Filing Fundamentals',
        isPublished: true,
      },
    });
    const moduleId = (modRes.json() as { module: { id: string } }).module.id;

    // 2 published lessons + 1 unpublished draft lesson
    const l1Res = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/modules/${moduleId}/lessons`,
      headers: {
        cookie: admin.cookieHeader,
        'x-csrf-token': csrf,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        lessonNumber: 1,
        title: 'GSTR-1 Overview',
        contentType: 'READING',
        durationMinutes: 20,
        isPublished: true,
      },
    });
    const l2Res = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/modules/${moduleId}/lessons`,
      headers: {
        cookie: admin.cookieHeader,
        'x-csrf-token': csrf,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        lessonNumber: 2,
        title: 'GSTR-2B Reconciliation',
        contentType: 'PRACTICE',
        durationMinutes: 25,
        isPublished: true,
      },
    });
    await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/modules/${moduleId}/lessons`,
      headers: {
        cookie: admin.cookieHeader,
        'x-csrf-token': csrf,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        lessonNumber: 3,
        title: 'Internal Draft Lesson',
        contentType: 'READING',
        durationMinutes: 10,
        isPublished: false,
      },
    });

    const lesson1Id = (l1Res.json() as { lesson: { id: string } }).lesson.id;
    const lesson2Id = (l2Res.json() as { lesson: { id: string } }).lesson.id;

    // Student completes Lesson 1 -> 50% (ignores unpublished draft)
    const p1Res = await app.inject({
      method: 'PUT',
      url: `/api/v1/student/lessons/${lesson1Id}/progress`,
      headers: { 'x-test-student': 'active' },
      payload: { status: 'COMPLETED', watchSeconds: 900 },
    });
    expect(p1Res.statusCode).toBe(200);
    expect(p1Res.json()).toMatchObject({
      progress: {
        status: 'COMPLETED',
        completedLessons: 1,
        totalPublishedLessons: 2,
        courseCompletionPercent: 50,
        newlyCompleted: true,
      },
    });

    expect(
      auditRepo.entries.some((e) => e.action === 'student.lesson_completed')
    ).toBe(true);

    // Student completes Lesson 2 -> 100%
    const p2Res = await app.inject({
      method: 'PUT',
      url: `/api/v1/student/lessons/${lesson2Id}/progress`,
      headers: { 'x-test-student': 'active' },
      payload: { status: 'COMPLETED', watchSeconds: 1200 },
    });
    expect(p2Res.statusCode).toBe(200);
    expect(p2Res.json()).toMatchObject({
      progress: {
        completedLessons: 2,
        totalPublishedLessons: 2,
        courseCompletionPercent: 100,
      },
    });

    // Dashboard reflects live attendance (75%), fee balance (3000), and 100% completion
    const dashRes = await app.inject({
      method: 'GET',
      url: '/api/v1/student/dashboard',
      headers: { 'x-test-student': 'active' },
    });
    expect(dashRes.statusCode).toBe(200);
    expect(dashRes.json()).toMatchObject({
      dashboard: {
        kpis: {
          overallCompletionPercent: 100,
          attendancePercent: 75,
          totalFeeBalanceDueInr: 3000,
        },
      },
    });
  });

  it('handles student assignment submission, enforces marksAwarded <= maxMarks, records lms.assignment_graded audit, and enforces Admin RBAC', async () => {
    const { app, admin, viewerOnly, auditRepo } = await setupHarness();
    const adminCsrf = await fetchCsrf(app, admin.cookieHeader);
    const viewerCsrf = await fetchCsrf(app, viewerOnly.cookieHeader);

    // Viewer-only user can list LMS courses (lms.view) but cannot author content or grade
    const viewerList = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/lms/courses',
      headers: { cookie: viewerOnly.cookieHeader },
    });
    expect(viewerList.statusCode).toBe(200);

    const viewerBlockedMod = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/courses/${COURSE_CAE_ID}/modules`,
      headers: {
        cookie: viewerOnly.cookieHeader,
        'x-csrf-token': viewerCsrf,
        origin: ADMIN_ORIGIN,
      },
      payload: { moduleNumber: 1, title: 'Unauthorized', isPublished: true },
    });
    expect(viewerBlockedMod.statusCode).toBe(403);

    const viewerBlockedMat = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/courses/${COURSE_CAE_ID}/materials`,
      headers: {
        cookie: viewerOnly.cookieHeader,
        'x-csrf-token': viewerCsrf,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        title: 'Unauthorized Material',
        resourceType: 'EBOOK',
        viewOnlyUrl: '/viewer/test-doc',
      },
    });
    expect(viewerBlockedMat.statusCode).toBe(403);

    // Admin creates assignment (maxMarks: 50, passingMarks: 20)
    const asnRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/lms/courses/${COURSE_CAE_ID}/assignments`,
      headers: {
        cookie: admin.cookieHeader,
        'x-csrf-token': adminCsrf,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        title: 'GSTR-2B ITC Case Study',
        instructions: 'Compute eligible ITC and explain mismatches.',
        maxMarks: 50,
        passingMarks: 20,
        dueDaysFromEnrolment: 14,
        isPublished: true,
      },
    });
    expect(asnRes.statusCode).toBe(201);
    const assignmentId = (
      asnRes.json() as { assignment: { id: string; assignmentCode: string } }
    ).assignment.id;

    // Student submits solution
    const subRes = await app.inject({
      method: 'POST',
      url: `/api/v1/student/assignments/${assignmentId}/submit`,
      headers: { 'x-test-student': 'active' },
      payload: {
        submissionText:
          'Verified all 12 purchase invoices against GSTR-2B. Net eligible ITC is INR 24,500.',
        attachmentRef: 'https://viewer.empowereducare.com/submissions/itc.pdf',
      },
    });
    expect(subRes.statusCode).toBe(201);
    const submissionId = (
      subRes.json() as { submission: { id: string; status: string } }
    ).submission.id;

    // Viewer-only admin cannot grade submissions
    const viewerBlockedGrade = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/lms/submissions/${submissionId}/grade`,
      headers: {
        cookie: viewerOnly.cookieHeader,
        'x-csrf-token': viewerCsrf,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        status: 'GRADED',
        marksAwarded: 40,
        facultyFeedback: 'Good work',
      },
    });
    expect(viewerBlockedGrade.statusCode).toBe(403);

    // Admin attempting marksAwarded > maxMarks (60 > 50) -> 400
    const overMaxRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/lms/submissions/${submissionId}/grade`,
      headers: {
        cookie: admin.cookieHeader,
        'x-csrf-token': adminCsrf,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        status: 'GRADED',
        marksAwarded: 60,
        facultyFeedback: 'Exceeds max marks',
      },
    });
    expect(overMaxRes.statusCode).toBe(400);

    // Valid grading -> 200 & lms.assignment_graded audit
    const gradedRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/lms/submissions/${submissionId}/grade`,
      headers: {
        cookie: admin.cookieHeader,
        'x-csrf-token': adminCsrf,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        status: 'GRADED',
        marksAwarded: 44,
        facultyFeedback: 'Accurate GSTR-2B reconciliation and ITC breakdown.',
      },
    });
    expect(gradedRes.statusCode).toBe(200);
    expect(gradedRes.json()).toMatchObject({
      submission: {
        status: 'GRADED',
        marksAwarded: 44,
        passed: true,
      },
    });

    expect(
      auditRepo.entries.some((e) => e.action === 'lms.assignment_graded')
    ).toBe(true);
  });
});

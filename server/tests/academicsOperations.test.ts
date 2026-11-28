import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { InMemoryAcademicsRepository } from '../academics/academicsRepository.js';
import { buildApp } from '../app.js';
import type { AuditRepository, SanitizedAuditEntry } from '../audit/auditService.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  hashSessionToken,
  type AuthRepository,
  type SessionLookupResult,
} from '../auth/session.js';
import { parseEnv, type ServerEnv } from '../config/env.js';
import type { DatabaseClient } from '../db/client.js';

const TEST_MFA_KEY_HEX =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const ADMIN_ORIGIN = 'https://admin-academics-test.example';
const FIXED_NOW = new Date('2026-11-24T10:30:00.000Z');

function makeTestEnv(): ServerEnv {
  return parseEnv({
    NODE_ENV: 'test',
    APP_ENV: 'local',
    API_PORT: '4000',
    API_HOST: '127.0.0.1',
    LOG_LEVEL: 'silent',
    CORS_ADMIN_ORIGIN: ADMIN_ORIGIN,
    CORS_PUBLIC_ORIGIN: 'https://public-academics-test.example',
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

class MockAcademicsAuthRepository implements AuthRepository {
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

async function fetchCsrf(app: FastifyInstance, cookieHeader: string): Promise<string> {
  const res = await app.inject({
    method: 'GET',
    url: '/api/v1/auth/csrf',
    headers: { cookie: cookieHeader },
  });
  expect(res.statusCode).toBe(200);
  return (res.json() as { csrfToken: string }).csrfToken;
}

describe('Phase 5.0 — Academic Batches, Timetable, Attendance & Notices API', () => {
  const appsToClose: FastifyInstance[] = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) await app.close();
    }
  });

  it('creates batches with timetable slots, enforces capacity limits, and transfers students atomically across batches', async () => {
    const authRepo = new MockAcademicsAuthRepository();
    const auditRepo = new InMemoryAuditRepository();
    const academicsRepo = new InMemoryAcademicsRepository();

    const admin = authRepo.seedActiveSession({
      email: 'admin@empowereducare.example',
      displayName: 'Academic Director',
      roles: ['ADMIN'],
      permissions: [
        'academics.view',
        'batches.manage',
        'attendance.view',
        'attendance.mark',
        'notices.manage',
      ],
    });
    academicsRepo.seedAdminUser({
      id: admin.userId,
      email: 'admin@empowereducare.example',
      displayName: 'Academic Director',
    });

    const courseId = crypto.randomUUID();
    academicsRepo.seedCourse({ id: courseId, name: 'AI-Powered ADFA' });

    const student1Id = crypto.randomUUID();
    const student2Id = crypto.randomUUID();
    const enroll1Id = crypto.randomUUID();
    const enroll2Id = crypto.randomUUID();

    academicsRepo.seedStudent({
      id: student1Id,
      studentCode: 'EE-STU-2026-0301',
      fullName: 'Ananya Verma',
      mobile: '9839001122',
    });
    academicsRepo.seedStudent({
      id: student2Id,
      studentCode: 'EE-STU-2026-0302',
      fullName: 'Rohan Gupta',
      mobile: '9839003344',
    });
    academicsRepo.seedEnrollment({
      id: enroll1Id,
      studentId: student1Id,
      enrollmentCode: 'EE-ENR-2026-0301',
      courseTitle: 'AI-Powered ADFA',
    });
    academicsRepo.seedEnrollment({
      id: enroll2Id,
      studentId: student2Id,
      enrollmentCode: 'EE-ENR-2026-0302',
      courseTitle: 'AI-Powered ADFA',
    });

    const app = await buildApp({
      env: makeTestEnv(),
      databaseClient: createHealthyDbStub(),
      authRepository: authRepo,
      auditRepository: auditRepo,
      academicsRepository: academicsRepo,
      now: () => FIXED_NOW,
    });
    appsToClose.push(app);

    const csrf = await fetchCsrf(app, admin.cookieHeader);
    const mutationHeaders = {
      origin: ADMIN_ORIGIN,
      cookie: admin.cookieHeader,
      'x-csrf-token': csrf,
    };

    // 1. Create Batch A with capacity = 1 and 2 timetable slots
    const createBatchA = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/academics/batches',
      headers: mutationHeaders,
      payload: {
        batchName: 'ADFA Morning Lab A',
        courseId,
        mode: 'HYBRID',
        classroomLabel: 'Lab 01',
        facultyName: 'Ashish Verma',
        maxCapacity: 1,
        startDate: '2026-11-25',
        endDate: '2027-05-25',
        scheduleSummary: 'Mon / Wed · 09:00–11:00',
        status: 'ACTIVE',
        timetableSlots: [
          {
            dayOfWeek: 'WED',
            startTime: '09:00',
            endTime: '11:00',
            topicOrRoom: 'TallyPrime Lab 01',
            facultyName: 'Ashish Verma',
          },
          {
            dayOfWeek: 'MON',
            startTime: '09:00',
            endTime: '11:00',
            topicOrRoom: 'GST Filing Lab 01',
            facultyName: 'Ashish Verma',
          },
        ],
      },
    });
    expect(createBatchA.statusCode).toBe(201);
    const batchA = createBatchA.json().batch;
    expect(batchA.batchCode).toBe('BCH-2026-0001');
    expect(batchA.timetableSlots).toHaveLength(2);
    // Slots sorted deterministically MON before WED
    expect(batchA.timetableSlots[0].dayOfWeek).toBe('MON');
    expect(batchA.timetableSlots[1].dayOfWeek).toBe('WED');

    // 2. Create Batch B with capacity = 5
    const createBatchB = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/academics/batches',
      headers: mutationHeaders,
      payload: {
        batchName: 'ADFA Evening Lab B',
        courseId,
        mode: 'CLASSROOM',
        classroomLabel: 'Lab 02',
        facultyName: 'Priya Singh',
        maxCapacity: 5,
        startDate: '2026-11-26',
        status: 'ACTIVE',
        timetableSlots: [],
      },
    });
    expect(createBatchB.statusCode).toBe(201);
    const batchB = createBatchB.json().batch;
    expect(batchB.batchCode).toBe('BCH-2026-0002');

    // 3. Assign Student 1 into Batch A (fills capacity 1/1)
    const assign1 = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/academics/batches/${batchA.id}/students`,
      headers: mutationHeaders,
      payload: {
        studentId: student1Id,
        enrollmentId: enroll1Id,
      },
    });
    expect(assign1.statusCode).toBe(201);
    expect(assign1.json().batch.enrolledCount).toBe(1);
    expect(assign1.json().transferredFromBatchCode).toBeNull();

    // 4. Attempting to assign Student 2 into full Batch A -> 409 BATCH_CAPACITY_FULL
    const assignFull = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/academics/batches/${batchA.id}/students`,
      headers: mutationHeaders,
      payload: {
        studentId: student2Id,
        enrollmentId: enroll2Id,
      },
    });
    expect(assignFull.statusCode).toBe(409);
    expect(assignFull.json().error.code).toBe('BATCH_CAPACITY_FULL');

    // 5. Attempting to shrink Batch A capacity below enrolledCount (1) -> 400
    const shrinkRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/academics/batches/${batchA.id}`,
      headers: mutationHeaders,
      payload: { maxCapacity: 0 },
    });
    expect(shrinkRes.statusCode).toBe(400);

    // 6. Transfer Student 1 from Batch A -> Batch B atomically
    const transferRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/academics/batches/${batchB.id}/students`,
      headers: mutationHeaders,
      payload: {
        studentId: student1Id,
        enrollmentId: enroll1Id,
        transferNote: 'Requested evening schedule',
      },
    });
    expect(transferRes.statusCode).toBe(201);
    expect(transferRes.json().transferredFromBatchCode).toBe('BCH-2026-0001');
    expect(transferRes.json().batch.enrolledCount).toBe(1);

    // Verify Batch A now has enrolledCount = 0 and historical TRANSFERRED assignment
    const batchADetailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/academics/batches/${batchA.id}`,
      headers: { cookie: admin.cookieHeader },
    });
    expect(batchADetailRes.statusCode).toBe(200);
    expect(batchADetailRes.json().batch.enrolledCount).toBe(0);
    expect(batchADetailRes.json().batch.students[0].status).toBe('TRANSFERRED');

    // Now Student 2 can be seated in Batch A cleanly
    const assign2AfterTransfer = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/academics/batches/${batchA.id}/students`,
      headers: mutationHeaders,
      payload: {
        studentId: student2Id,
        enrollmentId: enroll2Id,
      },
    });
    expect(assign2AfterTransfer.statusCode).toBe(201);
    expect(assign2AfterTransfer.json().batch.enrolledCount).toBe(1);

    // Verify batch.updated audit action works cleanly
    const patchBatchB = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/academics/batches/${batchB.id}`,
      headers: mutationHeaders,
      payload: { maxCapacity: 8 },
    });
    expect(patchBatchB.statusCode).toBe(200);
    expect(patchBatchB.json().batch.maxCapacity).toBe(8);

    const actions = auditRepo.entries.map((e) => e.action);
    expect(actions).toContain('batch.created');
    expect(actions).toContain('batch.student_assigned');
    expect(actions).toContain('batch.updated');
  });

  it('marks daily batch attendance with idempotent upserts, accurate percentage math, notices publishing, and RBAC enforcement', async () => {
    const authRepo = new MockAcademicsAuthRepository();
    const auditRepo = new InMemoryAuditRepository();
    const academicsRepo = new InMemoryAcademicsRepository();

    const admin = authRepo.seedActiveSession({
      email: 'ops@empowereducare.example',
      displayName: 'Academic Ops',
      roles: ['ADMIN'],
      permissions: [
        'academics.view',
        'batches.manage',
        'attendance.view',
        'attendance.mark',
        'notices.manage',
      ],
    });
    const viewer = authRepo.seedActiveSession({
      email: 'viewer@empowereducare.example',
      displayName: 'Read-Only Auditor',
      roles: ['VIEWER'],
      permissions: ['academics.view', 'attendance.view'],
    });

    academicsRepo.seedAdminUser({
      id: admin.userId,
      email: 'ops@empowereducare.example',
      displayName: 'Academic Ops',
    });

    const student1Id = crypto.randomUUID();
    const student2Id = crypto.randomUUID();
    const outsiderId = crypto.randomUUID();
    const enroll1Id = crypto.randomUUID();
    const enroll2Id = crypto.randomUUID();

    academicsRepo.seedStudent({
      id: student1Id,
      studentCode: 'EE-STU-2026-0401',
      fullName: 'Deepak Sharma',
      mobile: '9839112200',
    });
    academicsRepo.seedStudent({
      id: student2Id,
      studentCode: 'EE-STU-2026-0402',
      fullName: 'Meera Joshi',
      mobile: '9839112201',
    });
    academicsRepo.seedStudent({
      id: outsiderId,
      studentCode: 'EE-STU-2026-0403',
      fullName: 'Unassigned Student',
      mobile: '9839112202',
    });
    academicsRepo.seedEnrollment({
      id: enroll1Id,
      studentId: student1Id,
      enrollmentCode: 'EE-ENR-2026-0401',
      courseTitle: 'CAE',
    });
    academicsRepo.seedEnrollment({
      id: enroll2Id,
      studentId: student2Id,
      enrollmentCode: 'EE-ENR-2026-0402',
      courseTitle: 'CAE',
    });

    const app = await buildApp({
      env: makeTestEnv(),
      databaseClient: createHealthyDbStub(),
      authRepository: authRepo,
      auditRepository: auditRepo,
      academicsRepository: academicsRepo,
      now: () => FIXED_NOW,
    });
    appsToClose.push(app);

    const adminCsrf = await fetchCsrf(app, admin.cookieHeader);
    const viewerCsrf = await fetchCsrf(app, viewer.cookieHeader);
    const adminHeaders = {
      origin: ADMIN_ORIGIN,
      cookie: admin.cookieHeader,
      'x-csrf-token': adminCsrf,
    };
    const viewerHeaders = {
      origin: ADMIN_ORIGIN,
      cookie: viewer.cookieHeader,
      'x-csrf-token': viewerCsrf,
    };

    // Seed batch & assign 2 students
    const batchRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/academics/batches',
      headers: adminHeaders,
      payload: {
        batchName: 'CAE Attendance Cohort',
        mode: 'CLASSROOM',
        facultyName: 'Ashish Verma',
        maxCapacity: 20,
        startDate: '2026-11-01',
        status: 'ACTIVE',
      },
    });
    const batchId = batchRes.json().batch.id as string;

    await app.inject({
      method: 'POST',
      url: `/api/v1/admin/academics/batches/${batchId}/students`,
      headers: adminHeaders,
      payload: { studentId: student1Id, enrollmentId: enroll1Id },
    });
    await app.inject({
      method: 'POST',
      url: `/api/v1/admin/academics/batches/${batchId}/students`,
      headers: adminHeaders,
      payload: { studentId: student2Id, enrollmentId: enroll2Id },
    });

    // Reject attendance for an unassigned student (400 STUDENT_NOT_IN_BATCH)
    const badAtt = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/academics/batches/${batchId}/attendance`,
      headers: adminHeaders,
      payload: {
        attendanceDate: '2026-11-24',
        entries: [{ studentId: outsiderId, status: 'PRESENT' }],
      },
    });
    expect(badAtt.statusCode).toBe(400);
    expect(badAtt.json().error.code).toBe('STUDENT_NOT_IN_BATCH');

    // Mark attendance: 1 PRESENT, 1 ABSENT -> 50%
    const mark1 = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/academics/batches/${batchId}/attendance`,
      headers: adminHeaders,
      payload: {
        attendanceDate: '2026-11-24',
        entries: [
          { studentId: student1Id, status: 'PRESENT', remarks: 'On time' },
          { studentId: student2Id, status: 'ABSENT', remarks: 'Medical leave' },
        ],
      },
    });
    expect(mark1.statusCode).toBe(200);
    expect(mark1.json().sheet.summary).toMatchObject({
      totalStudents: 2,
      markedCount: 2,
      presentCount: 1,
      absentCount: 1,
      lateCount: 0,
      excusedCount: 0,
      attendancePercent: 50,
    });

    // Upsert same date: change student2 from ABSENT -> LATE -> 100% (PRESENT + LATE)
    const mark2 = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/academics/batches/${batchId}/attendance`,
      headers: adminHeaders,
      payload: {
        attendanceDate: '2026-11-24',
        entries: [{ studentId: student2Id, status: 'LATE', remarks: 'Arrived 15m late' }],
      },
    });
    expect(mark2.statusCode).toBe(200);
    expect(mark2.json().sheet.summary).toMatchObject({
      markedCount: 2,
      presentCount: 1,
      absentCount: 0,
      lateCount: 1,
      attendancePercent: 100,
    });

    // Publish a BATCH_SPECIFIC URGENT notice
    const noticeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/academics/notices',
      headers: adminHeaders,
      payload: {
        title: 'Practical Exam Tomorrow at 09:00 AM',
        body: 'All CAE Attendance Cohort learners must bring lab workbooks.',
        audience: 'BATCH_SPECIFIC',
        batchId,
        priority: 'URGENT',
      },
    });
    expect(noticeRes.statusCode).toBe(201);
    expect(noticeRes.json().notice.noticeCode).toBe('NTC-2026-0001');
    expect(noticeRes.json().notice.batchCode).toBe('BCH-2026-0001');

    // Overview KPIs reflect live active batch, 2 seated students, 100% attendance, 1 urgent notice
    const kpiRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/academics/overview?date=2026-11-24',
      headers: { cookie: viewer.cookieHeader },
    });
    expect(kpiRes.statusCode).toBe(200);
    expect(kpiRes.json().kpis).toMatchObject({
      activeBatches: 1,
      totalSeatedStudents: 2,
      todayAttendanceMarkedCount: 2,
      todayPresentOrLateCount: 2,
      todayAttendancePercent: 100,
      activeNoticesCount: 1,
      urgentNoticesCount: 1,
    });

    // RBAC guards: VIEWER can read sheets & notices, but is denied all mutations (403 FORBIDDEN)
    const viewerSheet = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/academics/batches/${batchId}/attendance?date=2026-11-24`,
      headers: { cookie: viewer.cookieHeader },
    });
    expect(viewerSheet.statusCode).toBe(200);

    const viewerCreateBatch = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/academics/batches',
      headers: viewerHeaders,
      payload: {
        batchName: 'Unauthorized Batch',
        mode: 'ONLINE',
        facultyName: 'Nobody',
        maxCapacity: 10,
        startDate: '2026-12-01',
      },
    });
    expect(viewerCreateBatch.statusCode).toBe(403);
    expect(viewerCreateBatch.json().error.code).toBe('FORBIDDEN');

    const viewerMarkAttendance = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/academics/batches/${batchId}/attendance`,
      headers: viewerHeaders,
      payload: {
        attendanceDate: '2026-11-24',
        entries: [{ studentId: student1Id, status: 'ABSENT' }],
      },
    });
    expect(viewerMarkAttendance.statusCode).toBe(403);

    const viewerPublishNotice = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/academics/notices',
      headers: viewerHeaders,
      payload: {
        title: 'Unauthorized Notice',
        body: 'Should be blocked by RBAC.',
        audience: 'ALL',
        priority: 'NORMAL',
      },
    });
    expect(viewerPublishNotice.statusCode).toBe(403);

    // Audit entries include attendance.batch_marked & notice.published without PII remarks
    const actions = auditRepo.entries.map((e) => e.action);
    expect(actions).toContain('attendance.batch_marked');
    expect(actions).toContain('notice.published');
    expect(JSON.stringify(auditRepo.entries)).not.toContain('Medical leave');
  });

  it('updates academic notices via PATCH /api/v1/admin/academics/notices/:id with audit logging and RBAC', async () => {
    const authRepo = new MockAcademicsAuthRepository();
    const auditRepo = new InMemoryAuditRepository();
    const academicsRepo = new InMemoryAcademicsRepository();

    const admin = authRepo.seedActiveSession({
      email: 'admin@empowereducare.example',
      displayName: 'Academic Director',
      roles: ['ADMIN'],
      permissions: ['academics.view', 'notices.manage'],
    });
    const viewer = authRepo.seedActiveSession({
      email: 'viewer@empowereducare.example',
      displayName: 'Viewer',
      roles: ['VIEWER'],
      permissions: ['academics.view'],
    });
    academicsRepo.seedAdminUser({
      id: admin.userId,
      email: 'admin@empowereducare.example',
      displayName: 'Academic Director',
    });

    const app = await buildApp({
      env: makeTestEnv(),
      databaseClient: createHealthyDbStub(),
      authRepository: authRepo,
      auditRepository: auditRepo,
      academicsRepository: academicsRepo,
      now: () => FIXED_NOW,
    });
    appsToClose.push(app);

    const adminHeaders = {
      origin: ADMIN_ORIGIN,
      cookie: admin.cookieHeader,
      'x-csrf-token': await fetchCsrf(app, admin.cookieHeader),
    };
    const viewerHeaders = {
      origin: ADMIN_ORIGIN,
      cookie: viewer.cookieHeader,
      'x-csrf-token': await fetchCsrf(app, viewer.cookieHeader),
    };

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/academics/notices',
      headers: adminHeaders,
      payload: {
        title: 'Holiday Notice',
        body: 'Institute closed this Sunday for maintenance.',
        audience: 'ALL',
        priority: 'NORMAL',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const noticeId = createRes.json().notice.id as string;

    const viewerPatch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/academics/notices/${noticeId}`,
      headers: viewerHeaders,
      payload: { title: 'Blocked Edit' },
    });
    expect(viewerPatch.statusCode).toBe(403);

    const updateRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/academics/notices/${noticeId}`,
      headers: adminHeaders,
      payload: {
        title: 'Updated Exam & Holiday Circular',
        body: 'Institute open for special doubt-clearing lab from 10 AM IST.',
        audience: 'STUDENTS',
        priority: 'IMPORTANT',
        publishedAt: '2026-11-24T08:00:00.000Z',
        expiresAt: '2026-11-24T09:00:00.000Z',
      },
    });
    expect(updateRes.statusCode).toBe(200);
    const updated = updateRes.json().notice;
    expect(updated.title).toBe('Updated Exam & Holiday Circular');
    expect(updated.audience).toBe('STUDENTS');
    expect(updated.priority).toBe('IMPORTANT');
    expect(updated.isActive).toBe(false);

    expect(auditRepo.entries.some((e) => e.action === 'notice.updated')).toBe(
      true
    );
  });
});


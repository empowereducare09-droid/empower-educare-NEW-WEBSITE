import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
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
import { InMemoryFinanceRepository } from '../finance/financeRepository.js';

const TEST_MFA_KEY_HEX =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const ADMIN_ORIGIN = 'https://admin-finance-test.example';
const FIXED_NOW = new Date('2026-11-24T10:30:00.000Z');

function makeTestEnv(): ServerEnv {
  return parseEnv({
    NODE_ENV: 'test',
    APP_ENV: 'local',
    API_PORT: '4000',
    API_HOST: '127.0.0.1',
    LOG_LEVEL: 'silent',
    CORS_ADMIN_ORIGIN: ADMIN_ORIGIN,
    CORS_PUBLIC_ORIGIN: 'https://public-finance-test.example',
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
      return fn({} as Parameters<Parameters<DatabaseClient['withTransaction']>[0]>[0]);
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

class MockFinanceAuthRepository implements AuthRepository {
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

async function getCsrfToken(
  app: FastifyInstance,
  cookieHeader: string
): Promise<string> {
  const res = await app.inject({
    method: 'GET',
    url: '/api/v1/auth/csrf',
    headers: { cookie: cookieHeader },
  });
  expect(res.statusCode).toBe(200);
  return res.json().csrfToken as string;
}

describe('Phase 4.0 Student Management, Fees, Receipts, Refunds & Office Finance API', () => {
  const appsToClose: FastifyInstance[] = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) {
        await app.close();
      }
    }
  });

  async function setupHarness() {
    const authRepo = new MockFinanceAuthRepository();
    const auditRepo = new InMemoryAuditRepository();
    const financeRepo = new InMemoryFinanceRepository();

    const owner = authRepo.seedActiveSession({
      email: 'owner@empowereducare.in',
      displayName: 'Institute Owner',
      roles: ['OWNER'],
      permissions: [
        'dashboard.view',
        'students.view',
        'students.manage',
        'fees.view',
        'fees.collect',
        'fees.refund',
        'finance.view',
        'expenses.manage',
        'expenses.approve',
      ],
    });
    const viewer = authRepo.seedActiveSession({
      email: 'viewer@empowereducare.in',
      displayName: 'Read Only Viewer',
      roles: ['VIEWER'],
      permissions: ['dashboard.view', 'students.view', 'fees.view', 'finance.view'],
    });

    financeRepo.seedAdminUser({
      id: owner.userId,
      displayName: 'Institute Owner',
      email: 'owner@empowereducare.in',
    });

    const studentId = '11111111-1111-4111-8111-111111111101';
    const enrollmentId = '22222222-2222-4222-8222-222222222201';
    const admissionId = '33333333-3333-4333-8333-333333333301';

    financeRepo.seedStudent({
      id: studentId,
      studentCode: 'EE-STU-2026-0301',
      fullName: 'Aarav Tiwari',
      mobile: '9839001122',
      email: 'aarav.tiwari@example.com',
      cityOrArea: 'Civil Lines, Deoria',
      qualification: 'B.Com 2nd Year',
      createdAt: FIXED_NOW,
    });
    financeRepo.seedEnrollment({
      id: enrollmentId,
      enrollmentCode: 'EE-ENR-2026-0301',
      admissionId,
      admissionNumber: 'EE-ADM-2026-0301',
      admissionStatus: 'CONFIRMED',
      studentId,
      courseSlug: 'ai-powered-adca',
      courseTitle: 'AI-Powered ADCA',
      learningMode: 'Hybrid',
      batchCode: 'DEORIA-NOV-2026-A',
      digitalAccessStatus: 'ACTIVE',
      createdAt: FIXED_NOW,
    });

    const app = await buildApp({
      env: makeTestEnv(),
      databaseClient: createHealthyDbStub(),
      authRepository: authRepo,
      auditRepository: auditRepo,
      financeRepository: financeRepo,
      now: () => FIXED_NOW,
    });
    appsToClose.push(app);

    const ownerCsrf = await getCsrfToken(app, owner.cookieHeader);
    const viewerCsrf = await getCsrfToken(app, viewer.cookieHeader);

    return {
      app,
      auditRepo,
      financeRepo,
      owner,
      viewer,
      ownerCsrf,
      viewerCsrf,
      studentId,
      enrollmentId,
    };
  }

  it('lists students, retrieves Student 360 profile, updates guardian profile with audit event, and enforces RBAC', async () => {
    const { app, auditRepo, owner, viewer, ownerCsrf, viewerCsrf, studentId } =
      await setupHarness();

    // Unauthenticated blocked
    const unauth = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/students',
    });
    expect(unauth.statusCode).toBe(401);

    // Directory list works for viewer with students.view
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/students?search=Aarav',
      headers: { cookie: viewer.cookieHeader },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().items).toHaveLength(1);
    expect(listRes.json().items[0].studentCode).toBe('EE-STU-2026-0301');

    // Viewer cannot mutate student profile (403)
    const viewerPatch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/students/${studentId}/profile`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: viewer.cookieHeader,
        'x-csrf-token': viewerCsrf,
      },
      payload: { guardianName: 'Unauthorized Edit' },
    });
    expect(viewerPatch.statusCode).toBe(403);

    // Owner updates guardian profile & status -> 200 + audit log
    const ownerPatch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/students/${studentId}/profile`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        guardianName: 'Rajendra Tiwari',
        guardianMobile: '9415009988',
        guardianRelation: 'Father',
        address: 'Raghav Nagar, Deoria',
        status: 'ACTIVE',
      },
    });
    expect(ownerPatch.statusCode).toBe(200);
    expect(ownerPatch.json().profile.guardianName).toBe('Rajendra Tiwari');
    expect(ownerPatch.json().enrollments).toHaveLength(1);
    expect(
      auditRepo.entries.some((e) => e.action === 'student.profile_updated')
    ).toBe(true);
  });

  it('enforces installment sum validation, idempotent fee payments, over-collection guard, and immutable refunds', async () => {
    const { app, auditRepo, owner, ownerCsrf, studentId, enrollmentId } =
      await setupHarness();

    // 1. Mismatched installment sum -> 400
    const badPlan = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/fee-plans',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        enrollmentId,
        studentId,
        onlineFeeInr: 4999,
        optionalClassroomOpted: true,
        optionalClassroomFeeInr: 6000,
        discountInr: 999,
        planType: 'INSTALLMENT',
        installments: [
          { installmentNumber: 1, dueDate: '2026-12-01', amountInr: 5000 },
          { installmentNumber: 2, dueDate: '2027-01-01', amountInr: 4000 },
        ],
      },
    });
    expect(badPlan.statusCode).toBe(400);

    // 2. Valid separated Online + Optional Classroom installment plan (Net = 10,000)
    const createPlan = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/fee-plans',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        enrollmentId,
        studentId,
        onlineFeeInr: 4999,
        optionalClassroomOpted: true,
        optionalClassroomFeeInr: 6000,
        discountInr: 999,
        planType: 'INSTALLMENT',
        installments: [
          { installmentNumber: 1, dueDate: '2026-12-01', amountInr: 6000 },
          { installmentNumber: 2, dueDate: '2027-01-01', amountInr: 4000 },
        ],
      },
    });
    expect(createPlan.statusCode).toBe(201);
    const feePlan = createPlan.json().feePlan;
    expect(feePlan.netPayableInr).toBe(10000);
    expect(feePlan.balanceDueInr).toBe(10000);
    expect(feePlan.installments).toHaveLength(2);
    const firstInstallmentId = feePlan.installments[0].id as string;

    // 3. Duplicate plan for same enrollment -> 409
    const dupPlan = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/fee-plans',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        enrollmentId,
        onlineFeeInr: 4999,
        optionalClassroomOpted: false,
        optionalClassroomFeeInr: 0,
        discountInr: 0,
        planType: 'FULL',
      },
    });
    expect(dupPlan.statusCode).toBe(409);

    // 4. Payment without Idempotency-Key -> 400
    const missingKey = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/payments',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        feePlanId: feePlan.id,
        installmentId: firstInstallmentId,
        amountInr: 6000,
        paymentMode: 'UPI',
      },
    });
    expect(missingKey.statusCode).toBe(400);

    // 5. Valid payment with Idempotency-Key -> 201 + RCP-2026-00001
    const pay1 = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/payments',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
        'idempotency-key': 'pay-aarav-inst-1-key',
      },
      payload: {
        feePlanId: feePlan.id,
        installmentId: firstInstallmentId,
        feeComponent: 'COMBINED',
        amountInr: 6000,
        paymentMode: 'UPI',
        transactionRef: 'UTR123456789',
      },
    });
    expect(pay1.statusCode).toBe(201);
    const receipt1 = pay1.json().receipt;
    expect(receipt1.receiptNumber).toBe('RCP-2026-00001');
    expect(pay1.json().feePlan.paidAmountInr).toBe(6000);
    expect(pay1.json().feePlan.balanceDueInr).toBe(4000);
    expect(pay1.json().feePlan.status).toBe('PARTIAL');
    expect(pay1.json().deduplicated).toBe(false);

    // 6. Replay with same Idempotency-Key & same payload -> 200 deduplicated
    const payReplay = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/payments',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
        'idempotency-key': 'pay-aarav-inst-1-key',
      },
      payload: {
        feePlanId: feePlan.id,
        installmentId: firstInstallmentId,
        feeComponent: 'COMBINED',
        amountInr: 6000,
        paymentMode: 'UPI',
        transactionRef: 'UTR123456789',
      },
    });
    expect(payReplay.statusCode).toBe(200);
    expect(payReplay.json().deduplicated).toBe(true);
    expect(payReplay.json().receipt.id).toBe(receipt1.id);

    // 7. Replay with same Idempotency-Key & DIFFERENT amount -> 409 conflict
    const payConflict = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/payments',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
        'idempotency-key': 'pay-aarav-inst-1-key',
      },
      payload: {
        feePlanId: feePlan.id,
        installmentId: firstInstallmentId,
        feeComponent: 'COMBINED',
        amountInr: 3000,
        paymentMode: 'UPI',
      },
    });
    expect(payConflict.statusCode).toBe(409);

    // 8. Over-collection (> balanceDueInr 4000) -> 400
    const overPay = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/payments',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
        'idempotency-key': 'pay-aarav-overpay-key',
      },
      payload: {
        feePlanId: feePlan.id,
        amountInr: 5000,
        paymentMode: 'CASH',
      },
    });
    expect(overPay.statusCode).toBe(400);

    // 9. Over-refund (> receipt 6000) -> 400
    const overRefund = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/refunds',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        paymentId: receipt1.id,
        amountInr: 7000,
        refundMode: 'UPI',
        reason: 'Over refund test',
      },
    });
    expect(overRefund.statusCode).toBe(400);

    // 10. Valid partial refund (INR 1000) -> 201 + RFD-2026-00001 + balance reconciled
    const refundRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/refunds',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        paymentId: receipt1.id,
        amountInr: 1000,
        refundMode: 'UPI',
        reason: 'Scholarship adjustment approved by director',
      },
    });
    expect(refundRes.statusCode).toBe(201);
    expect(refundRes.json().refund.refundNumber).toBe('RFD-2026-00001');
    expect(refundRes.json().feePlan.paidAmountInr).toBe(5000);
    expect(refundRes.json().feePlan.balanceDueInr).toBe(5000);

    expect(auditRepo.entries.map((e) => e.action)).toEqual([
      'fee.plan_created',
      'fee.payment_recorded',
      'fee.refund_issued',
    ]);
  });

  it('records office expenses, enforces approval workflow & RBAC, and computes accurate finance summary KPIs', async () => {
    const { app, auditRepo, owner, viewer, ownerCsrf, viewerCsrf, enrollmentId } =
      await setupHarness();

    // Seed 1 fee plan + payment (INR 5000)
    const planRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/fee-plans',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        enrollmentId,
        onlineFeeInr: 5000,
        optionalClassroomOpted: false,
        optionalClassroomFeeInr: 0,
        discountInr: 0,
        planType: 'FULL',
      },
    });
    const planId = planRes.json().feePlan.id as string;

    await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/payments',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
        'idempotency-key': 'pay-summary-test-001',
      },
      payload: {
        feePlanId: planId,
        amountInr: 5000,
        paymentMode: 'BANK_TRANSFER',
      },
    });

    // Viewer cannot record expenses -> 403
    const viewerExp = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/expenses',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: viewer.cookieHeader,
        'x-csrf-token': viewerCsrf,
      },
      payload: {
        category: 'UTILITIES',
        vendorName: 'UPPCL Deoria',
        amountInr: 1200,
        expenseDate: '2026-11-20',
        paymentMode: 'UPI',
        description: 'Monthly electricity bill',
      },
    });
    expect(viewerExp.statusCode).toBe(403);

    // Owner records expense -> 201 EXP-2026-00001 (PENDING)
    const createExp = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/expenses',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        category: 'UTILITIES',
        vendorName: 'UPPCL Deoria',
        amountInr: 1200,
        expenseDate: '2026-11-20',
        paymentMode: 'UPI',
        description: 'Monthly electricity bill for lab',
      },
    });
    expect(createExp.statusCode).toBe(201);
    const expense = createExp.json().expense;
    expect(expense.expenseNumber).toBe('EXP-2026-00001');
    expect(expense.approvalStatus).toBe('PENDING');

    // Owner approves expense -> 200 APPROVED
    const approveExp = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/finance/expenses/${expense.id}/approval`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: { decision: 'APPROVED' },
    });
    expect(approveExp.statusCode).toBe(200);
    expect(approveExp.json().expense.approvalStatus).toBe('APPROVED');

    // Second approval attempt -> 409 conflict
    const doubleApprove = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/finance/expenses/${expense.id}/approval`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: { decision: 'REJECTED' },
    });
    expect(doubleApprove.statusCode).toBe(409);

    // Finance summary KPIs reflect collections (5000), approved expenses (1200), net operating balance (3800)
    const summaryRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/finance/summary?month=2026-11',
      headers: { cookie: viewer.cookieHeader },
    });
    expect(summaryRes.statusCode).toBe(200);
    const summary = summaryRes.json().summary;
    expect(summary.totalCollectionsInr).toBe(5000);
    expect(summary.approvedExpensesInr).toBe(1200);
    expect(summary.netOperatingBalanceInr).toBe(3800);
    expect(summary.outstandingDuesInr).toBe(0);

    expect(
      auditRepo.entries.some((e) => e.action === 'expense.recorded')
    ).toBe(true);
    expect(
      auditRepo.entries.some((e) => e.action === 'expense.approved')
    ).toBe(true);
  });

  it('updates full student profile fields and ON_HOLD status via PATCH /api/v1/admin/students/:id', async () => {
    const { app, auditRepo, owner, viewer, ownerCsrf, viewerCsrf, studentId } =
      await setupHarness();

    // Viewer cannot update student profile -> 403
    const deniedRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/students/${studentId}`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: viewer.cookieHeader,
        'x-csrf-token': viewerCsrf,
      },
      payload: {
        fullName: 'Unauthorized Update',
      },
    });
    expect(deniedRes.statusCode).toBe(403);

    // Owner updates student personal details, guardian metadata, and ON_HOLD status
    const updateRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/students/${studentId}`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        fullName: 'Aarav Tiwari Updated',
        mobile: '9839009988',
        email: 'aarav.updated@example.com',
        dateOfBirth: '2004-08-15',
        qualification: 'B.Com Final Year',
        cityOrArea: 'Sigra, Varanasi',
        guardianName: 'Shri Ramesh Tiwari',
        guardianMobile: '9450112233',
        guardianRelation: 'Father',
        address: 'Sigra Main Road, Varanasi 221010',
        status: 'ON_HOLD',
        remarks: 'Temporary medical leave requested.',
      },
    });
    expect(updateRes.statusCode).toBe(200);
    const body = updateRes.json();
    expect(body.student.fullName).toBe('Aarav Tiwari Updated');
    expect(body.student.mobile).toBe('9839009988');
    expect(body.student.email).toBe('aarav.updated@example.com');
    expect(body.student.dateOfBirth).toBe('2004-08-15');
    expect(body.student.qualification).toBe('B.Com Final Year');
    expect(body.student.cityOrArea).toBe('Sigra, Varanasi');
    expect(body.student.status).toBe('ON_HOLD');
    expect(body.profile.guardianName).toBe('Shri Ramesh Tiwari');
    expect(body.profile.status).toBe('ON_HOLD');

    expect(
      auditRepo.entries.some((e) => e.action === 'student.profile_updated')
    ).toBe(true);
  });

  it('persists bankName & depositDate on BANK_TRANSFER/CHEQUE fee payments, safely edits fee plans, and executes immutable void-and-reissue receipt corrections', async () => {
    const { app, auditRepo, owner, ownerCsrf, enrollmentId } =
      await setupHarness();

    // 1. Create Fee Plan (Net 10000)
    const planRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/fee-plans',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        enrollmentId,
        onlineFeeInr: 4000,
        optionalClassroomOpted: true,
        optionalClassroomFeeInr: 6000,
        discountInr: 0,
        planType: 'FULL',
      },
    });
    expect(planRes.statusCode).toBe(201);
    const feePlan = planRes.json().feePlan;

    // 2. Collect INR 4000 via BANK_TRANSFER with bankName & depositDate
    const payRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/payments',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
        'idempotency-key': 'pay-bank-transfer-001',
      },
      payload: {
        feePlanId: feePlan.id,
        feeComponent: 'ONLINE_FEE',
        amountInr: 4000,
        paymentMode: 'BANK_TRANSFER',
        transactionRef: 'NEFT20261124001',
        bankName: 'State Bank of India',
        depositDate: '2026-11-24',
      },
    });
    expect(payRes.statusCode).toBe(201);
    const receipt1 = payRes.json().receipt;
    expect(receipt1.paymentMode).toBe('BANK_TRANSFER');
    expect(receipt1.bankName).toBe('State Bank of India');
    expect(receipt1.depositDate).toBe('2026-11-24');

    // 3. Reject Fee Plan edit if revised Net Payable < already paidAmountInr (4000) -> 400
    const invalidPlanEdit = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/finance/fee-plans/${feePlan.id}`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        onlineFeeInr: 3500,
        optionalClassroomOpted: false,
        optionalClassroomFeeInr: 0,
        discountInr: 0,
      },
    });
    expect(invalidPlanEdit.statusCode).toBe(400);
    expect(invalidPlanEdit.json().error.code).toBe('NET_PAYABLE_BELOW_PAID');

    // 4. Valid Fee Plan edit (apply INR 1000 discount -> Net 9000, Due 5000)
    const validPlanEdit = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/finance/fee-plans/${feePlan.id}`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        discountInr: 1000,
        notes: 'Merit scholarship discount applied',
      },
    });
    expect(validPlanEdit.statusCode).toBe(200);
    expect(validPlanEdit.json().feePlan.netPayableInr).toBe(9000);
    expect(validPlanEdit.json().feePlan.balanceDueInr).toBe(5000);

    // 5. Void and Re-issue RCP-2026-00001 (adjust to INR 4500 CHEQUE on HDFC Bank)
    const voidRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/finance/receipts/${receipt1.id}/void-and-reissue`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        correctionReason: 'Corrected cheque amount and issuing bank name',
        feeComponent: 'COMBINED',
        amountInr: 4500,
        paymentMode: 'CHEQUE',
        transactionRef: 'CHQ-998811',
        bankName: 'HDFC Bank Varanasi',
        depositDate: '2026-11-25',
      },
    });
    expect(voidRes.statusCode).toBe(201);
    const voidBody = voidRes.json();
    expect(voidBody.voidedReceipt.isVoided).toBe(true);
    expect(voidBody.voidedReceipt.supersededByReceiptNumber).toBe(
      voidBody.replacementReceipt.receiptNumber
    );
    expect(voidBody.replacementReceipt.replacesReceiptNumber).toBe(
      receipt1.receiptNumber
    );
    expect(voidBody.replacementReceipt.amountInr).toBe(4500);
    expect(voidBody.replacementReceipt.bankName).toBe('HDFC Bank Varanasi');
    expect(voidBody.replacementReceipt.depositDate).toBe('2026-11-25');
    expect(voidBody.feePlan.paidAmountInr).toBe(4500);
    expect(voidBody.feePlan.balanceDueInr).toBe(4500);

    // 6. Double-voiding the already voided receipt must fail with 409
    const doubleVoidRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/finance/receipts/${receipt1.id}/void-and-reissue`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        correctionReason: 'Duplicate void attempt',
        amountInr: 4500,
        paymentMode: 'CASH',
      },
    });
    expect(doubleVoidRes.statusCode).toBe(409);

    // 7. Finance summary excludes voided receipt (4000) and counts replacement (4500)
    const summaryRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/finance/summary?month=2026-11',
      headers: { cookie: owner.cookieHeader },
    });
    expect(summaryRes.statusCode).toBe(200);
    expect(summaryRes.json().summary.totalCollectionsInr).toBe(4500);

    // 8. Cannot void a receipt that already has a refund -> 409
    const refundRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/refunds',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        paymentId: voidBody.replacementReceipt.id,
        amountInr: 500,
        refundMode: 'UPI',
        reason: 'Partial fee adjustment after reissue',
      },
    });
    expect(refundRes.statusCode).toBe(201);

    const voidAfterRefund = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/finance/receipts/${voidBody.replacementReceipt.id}/void-and-reissue`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        correctionReason: 'Attempt after refund',
        amountInr: 4000,
        paymentMode: 'CASH',
      },
    });
    expect(voidAfterRefund.statusCode).toBe(409);

    expect(auditRepo.entries.some((e) => e.action === 'fee.plan_updated')).toBe(
      true
    );
    expect(
      auditRepo.entries.some((e) => e.action === 'fee.receipt_voided_reissued')
    ).toBe(true);
  });

  it('edits office expenses, enforces Cash-in-Hand overdraft guard on Bank Deposits, and reconciles Cash in Hand + Bank Balance', async () => {
    const { app, auditRepo, owner, viewer, ownerCsrf, enrollmentId } =
      await setupHarness();

    // Seed Fee Plan + CASH payment (6000) + BANK_TRANSFER payment (4000)
    const planRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/fee-plans',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        enrollmentId,
        onlineFeeInr: 10000,
        optionalClassroomOpted: false,
        optionalClassroomFeeInr: 0,
        discountInr: 0,
        planType: 'FULL',
      },
    });
    const planId = planRes.json().feePlan.id as string;

    await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/payments',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
        'idempotency-key': 'pay-cash-6000',
      },
      payload: {
        feePlanId: planId,
        amountInr: 6000,
        paymentMode: 'CASH',
      },
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/payments',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
        'idempotency-key': 'pay-bank-4000',
      },
      payload: {
        feePlanId: planId,
        amountInr: 4000,
        paymentMode: 'BANK_TRANSFER',
        bankName: 'ICICI Bank',
        depositDate: '2026-11-24',
      },
    });

    // Record & Edit an Office Expense (CASH 1000 -> CASH 1500), then approve
    const expCreateRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/expenses',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        category: 'PRINTING',
        vendorName: 'Kashi Stationers',
        amountInr: 1000,
        expenseDate: '2026-11-24',
        paymentMode: 'CASH',
        description: 'Printer paper and markers',
      },
    });
    expect(expCreateRes.statusCode).toBe(201);
    const expenseId = expCreateRes.json().expense.id as string;

    const expEditRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/finance/expenses/${expenseId}`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        vendorName: 'Kashi Stationers & Co.',
        amountInr: 1500,
        description: 'Printer paper, markers, and toners',
      },
    });
    expect(expEditRes.statusCode).toBe(200);
    expect(expEditRes.json().expense.vendorName).toBe('Kashi Stationers & Co.');
    expect(expEditRes.json().expense.amountInr).toBe(1500);

    await app.inject({
      method: 'POST',
      url: `/api/v1/admin/finance/expenses/${expenseId}/approval`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: { decision: 'APPROVED' },
    });

    // Available Cash in Hand is now 6000 - 1500 = 4500.
    // Overdraft Bank Deposit (5000 > 4500) -> 400 INSUFFICIENT_CASH_IN_HAND
    const overdraftRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/bank-deposits',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        amountInr: 5000,
        bankAccountName: 'HDFC Bank Current A/c',
        depositDate: '2026-11-24',
      },
    });
    expect(overdraftRes.statusCode).toBe(400);
    expect(overdraftRes.json().error.code).toBe('INSUFFICIENT_CASH_IN_HAND');

    // Valid Bank Deposit (2500 <= 4500) -> 201 DEP-2026-00001
    const depositRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/finance/bank-deposits',
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        amountInr: 2500,
        bankAccountName: 'HDFC Bank Current A/c',
        depositDate: '2026-11-24',
        slipOrUtrRef: 'SLIP-001',
        depositedBy: 'Institute Owner',
      },
    });
    expect(depositRes.statusCode).toBe(201);
    const deposit = depositRes.json().deposit;
    expect(deposit.depositCode).toBe('DEP-2026-00001');

    // Update Bank Deposit (2500 -> 3000) -> 200
    const patchDepRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/finance/bank-deposits/${deposit.id}`,
      headers: {
        origin: ADMIN_ORIGIN,
        cookie: owner.cookieHeader,
        'x-csrf-token': ownerCsrf,
      },
      payload: {
        amountInr: 3000,
        notes: 'Corrected slip amount',
      },
    });
    expect(patchDepRes.statusCode).toBe(200);
    expect(patchDepRes.json().deposit.amountInr).toBe(3000);

    // List Bank Deposits -> 200
    const listDepRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/finance/bank-deposits',
      headers: { cookie: viewer.cookieHeader },
    });
    expect(listDepRes.statusCode).toBe(200);
    expect(listDepRes.json().items).toHaveLength(1);

    // Double-entry reconciliation:
    // Cash in Hand = 6000 - 1500 - 3000 = 1500
    // Bank Balance = 4000 + 3000 = 7000
    // Net Operating Balance = 10000 - 1500 = 8500 === 1500 + 7000
    const summaryRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/finance/summary?month=2026-11',
      headers: { cookie: viewer.cookieHeader },
    });
    expect(summaryRes.statusCode).toBe(200);
    const summary = summaryRes.json().summary;
    expect(summary.cashInHandInr).toBe(1500);
    expect(summary.bankBalanceInr).toBe(7000);
    expect(summary.totalBankDepositsInr).toBe(3000);
    expect(summary.netOperatingBalanceInr).toBe(8500);
    expect(summary.cashInHandInr + summary.bankBalanceInr).toBe(
      summary.netOperatingBalanceInr
    );

    expect(auditRepo.entries.some((e) => e.action === 'expense.updated')).toBe(
      true
    );
    expect(auditRepo.entries.some((e) => e.action === 'deposit.recorded')).toBe(
      true
    );
    expect(auditRepo.entries.some((e) => e.action === 'deposit.updated')).toBe(
      true
    );
  });
});


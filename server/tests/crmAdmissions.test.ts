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
import { InMemoryCrmRepository } from '../crm/crmRepository.js';
import type { DatabaseClient } from '../db/client.js';

const TEST_MFA_KEY_HEX =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const ADMIN_ORIGIN = 'https://admin-crm-test.example';
const FIXED_NOW = new Date('2026-11-24T09:00:00.000Z');

function makeTestEnv(): ServerEnv {
  return parseEnv({
    NODE_ENV: 'test',
    APP_ENV: 'local',
    API_PORT: '4000',
    API_HOST: '127.0.0.1',
    LOG_LEVEL: 'silent',
    CORS_ADMIN_ORIGIN: ADMIN_ORIGIN,
    CORS_PUBLIC_ORIGIN: 'https://public-crm-test.example',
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

class MockCrmAuthRepository implements AuthRepository {
  private readonly sessions = new Map<string, SessionLookupResult>();

  seedActiveSession(params: {
    userId?: string;
    email: string;
    displayName: string;
    roles: string[];
    permissions: string[];
    mfaEnrolled?: boolean;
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
          mfaEnrolled: params.mfaEnrolled ?? true,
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

describe('Phase 3.0 CRM, Public Enquiries & Admissions Integration', () => {
  const appsToClose: FastifyInstance[] = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) await app.close();
    }
  });

  async function buildTestFixture() {
    const authRepo = new MockCrmAuthRepository();
    const auditRepo = new InMemoryAuditRepository();
    const crmRepo = new InMemoryCrmRepository();

    const manager = authRepo.seedActiveSession({
      email: 'counselor@empowereducare.example',
      displayName: 'Ananya Verma',
      roles: ['ENQUIRY_MANAGER'],
      permissions: [
        'dashboard.view',
        'crm.leads.view',
        'crm.leads.create',
        'crm.leads.update',
        'crm.leads.assign',
        'crm.followups.manage',
        'crm.leads.convert',
        'admissions.view',
        'admissions.create',
        'admissions.update',
        'students.view',
      ],
    });

    const viewer = authRepo.seedActiveSession({
      email: 'viewer@empowereducare.example',
      displayName: 'Read Only Viewer',
      roles: ['VIEWER'],
      permissions: ['dashboard.view', 'crm.leads.view', 'admissions.view'],
      mfaEnrolled: false,
    });

    crmRepo.seedCounselor({
      id: manager.userId,
      email: 'counselor@empowereducare.example',
      displayName: 'Ananya Verma',
    });

    const app = await buildApp({
      env: makeTestEnv(),
      databaseClient: createHealthyDbStub(),
      authRepository: authRepo,
      auditRepository: auditRepo,
      crmRepository: crmRepo,
      now: () => FIXED_NOW,
    });
    appsToClose.push(app);

    const getCsrf = async (cookieHeader: string): Promise<string> => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/csrf',
        headers: { cookie: cookieHeader },
      });
      expect(res.statusCode).toBe(200);
      return res.json().csrfToken as string;
    };

    const managerCsrf = await getCsrf(manager.cookieHeader);
    const viewerCsrf = await getCsrf(viewer.cookieHeader);

    return {
      app,
      crmRepo,
      auditRepo,
      manager: { ...manager, csrfToken: managerCsrf },
      viewer: { ...viewer, csrfToken: viewerCsrf },
    };
  }

  it('accepts public enquiries across all 3 endpoints, deduplicates via Idempotency-Key, and rejects honeypot spam', async () => {
    const { app, auditRepo } = await buildTestFixture();

    // 1. Course enquiry with Idempotency-Key
    const courseRes1 = await app.inject({
      method: 'POST',
      url: '/api/v1/public/course-enquiries',
      headers: {
        'idempotency-key': 'idem-course-enquiry-001',
      },
      payload: {
        studentName: 'Aarav Mishra',
        mobile: '9876543210',
        email: 'aarav@example.com',
        courseSlug: 'cae-certified-accounting-executive',
        courseTitle: 'CAE — Certified Accounting Executive',
        learningMode: 'Hybrid',
        qualification: 'B.Com Final Year',
        cityOrArea: 'Varanasi',
        enquirySource: 'course-detail',
        utmSource: 'google',
        utmMedium: 'cpc',
        utmCampaign: 'varanasi-admissions',
        consentAccepted: true,
      },
    });
    expect(courseRes1.statusCode).toBe(201);
    const body1 = courseRes1.json();
    expect(body1.ok).toBe(true);
    expect(body1.deduplicated).toBe(false);
    expect(body1.enquiryRef).toMatch(/^EE-LEAD-/);

    // Repeat with same Idempotency-Key -> 200 deduplicated with identical ref
    const courseRes2 = await app.inject({
      method: 'POST',
      url: '/api/v1/public/course-enquiries',
      headers: {
        'idempotency-key': 'idem-course-enquiry-001',
      },
      payload: {
        studentName: 'Aarav Mishra',
        mobile: '9876543210',
        courseSlug: 'cae-certified-accounting-executive',
        courseTitle: 'CAE — Certified Accounting Executive',
        learningMode: 'Hybrid',
        consentAccepted: true,
      },
    });
    expect(courseRes2.statusCode).toBe(200);
    const body2 = courseRes2.json();
    expect(body2.deduplicated).toBe(true);
    expect(body2.enquiryRef).toBe(body1.enquiryRef);

    // 2. General Contact Enquiry
    const contactRes = await app.inject({
      method: 'POST',
      url: '/api/v1/public/enquiries',
      payload: {
        fullName: 'Dr. Rakesh Singh',
        mobile: '9839011223',
        subjectCategory: 'White-Label Study Materials (B2B / Institutes)',
        organizationName: 'Kashi Skill Institute',
        message: 'Interested in white-label TallyPrime training material licensing.',
        consentAccepted: true,
      },
    });
    expect(contactRes.statusCode).toBe(201);
    expect(contactRes.json().enquiryRef).toMatch(/^EE-LEAD-/);

    // 3. Career Quiz Lead
    const quizRes = await app.inject({
      method: 'POST',
      url: '/api/v1/public/career-quiz-leads',
      payload: {
        fullName: 'Priya Tiwari',
        mobile: '9123456789',
        recommendedCourseSlug: 'adfa-advanced-diploma-in-financial-accounting',
        recommendedCourseTitle: 'ADFA — Advanced Diploma in Financial Accounting',
        learningMode: 'Online',
        answers: {
          background: 'graduate',
          goal: 'complete-accounting',
          timeline: '12-months',
          mode: 'Online',
        },
        consentAccepted: true,
      },
    });
    expect(quizRes.statusCode).toBe(201);
    expect(quizRes.json().enquiryRef).toMatch(/^EE-LEAD-/);

    // 4. Honeypot spam rejection
    const spamRes = await app.inject({
      method: 'POST',
      url: '/api/v1/public/enquiries',
      payload: {
        fullName: 'Spam Bot',
        mobile: '9876500000',
        subjectCategory: 'General Enquiry',
        message: 'Spam payload with hidden honeypot field populated.',
        consentAccepted: true,
        websiteHoneypot: 'https://spam.example',
      },
    });
    expect(spamRes.statusCode).toBe(400);
    expect(spamRes.json().error.code).toBe('SPAM_REJECTED');

    // Audit entries created for all 3 valid public leads
    const createdLeadAudits = auditRepo.entries.filter((e) => e.action === 'crm.lead_created');
    expect(createdLeadAudits.length).toBe(3);
  });

  it('runs full Admin CRM lifecycle: create, assign, status transition + mandatory LOST reason, follow-up, atomic Lead->Admission conversion, duplicate 409, and Admissions update', async () => {
    const { app, auditRepo, manager } = await buildTestFixture();
    const managerHeaders = {
      origin: ADMIN_ORIGIN,
      cookie: manager.cookieHeader,
      'x-csrf-token': manager.csrfToken,
    };

    // 1. Create Lead from Admin CRM
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/crm/leads',
      headers: managerHeaders,
      payload: {
        fullName: 'Neha Yadav',
        mobile: '9988776655',
        email: 'neha@example.com',
        courseSlug: 'cae-certified-accounting-executive',
        courseTitle: 'CAE — Certified Accounting Executive',
        learningMode: 'Hybrid',
        source: 'CAMPUS_WALKIN',
        priority: 'HOT',
        message: 'Visited Varanasi campus with parents.',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const leadId = createRes.json().lead.id as string;

    // 2. Assign Counselor
    const assignRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/crm/leads/${leadId}/assign`,
      headers: managerHeaders,
      payload: { counselorUserId: manager.userId },
    });
    expect(assignRes.statusCode).toBe(200);
    expect(assignRes.json().lead.assignedCounselorId).toBe(manager.userId);

    // 3. Enforce mandatory closure reason (>= 5 chars) when marking LOST
    const invalidLostRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/crm/leads/${leadId}/status`,
      headers: managerHeaders,
      payload: { nextStatus: 'LOST', reason: 'no' },
    });
    expect(invalidLostRes.statusCode).toBe(400);

    // Valid transition to COUNSELING_SCHEDULED
    const statusRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/crm/leads/${leadId}/status`,
      headers: managerHeaders,
      payload: {
        nextStatus: 'COUNSELING_SCHEDULED',
        reason: 'Explained separate Online vs Optional Classroom fee schedule.',
      },
    });
    expect(statusRes.statusCode).toBe(200);
    expect(statusRes.json().lead.status).toBe('COUNSELING_SCHEDULED');

    // 4. Log Follow-Up
    const followUpRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/crm/leads/${leadId}/followups`,
      headers: managerHeaders,
      payload: {
        channel: 'CALL',
        summary: 'Confirmed morning Hybrid batch and fee installment schedule.',
        outcome: 'Ready to enroll today',
        nextFollowUpAt: '2026-11-24T15:00:00.000Z',
      },
    });
    expect(followUpRes.statusCode).toBe(201);
    expect(followUpRes.json().lead.followUps.length).toBe(1);

    // 5. Atomic Convert Lead -> Admission (with separated Online vs Optional Classroom Fees)
    const convertRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/crm/leads/${leadId}/convert`,
      headers: managerHeaders,
      payload: {
        courseSlug: 'cae-certified-accounting-executive',
        courseTitle: 'CAE — Certified Accounting Executive',
        learningMode: 'Hybrid',
        batchCode: 'VNS-CAE-2026-M1',
        campusLocation: 'Varanasi Main Campus',
        onlineFeeInr: 5000,
        optionalClassroomOpted: true,
        optionalClassroomFeeInr: 7000,
        discountInr: 500,
        paymentSummaryNote: 'Booking deposit ₹3,000 paid via UPI',
        digitalAccessMonths: 12,
        digitalAccessStatus: 'ACTIVE',
      },
    });
    expect(convertRes.statusCode).toBe(201);
    const { admission, lead: convertedLead } = convertRes.json();
    expect(convertedLead.status).toBe('CONVERTED');
    expect(convertedLead.convertedAdmissionId).toBe(admission.id);
    expect(admission.admissionNumber).toMatch(/^EE-ADM-/);
    expect(admission.studentCode).toMatch(/^EE-STU-/);
    expect(admission.onlineFeeInr).toBe(5000);
    expect(admission.optionalClassroomOpted).toBe(true);
    expect(admission.optionalClassroomFeeInr).toBe(7000);
    expect(admission.discountInr).toBe(500);
    expect(admission.netPayableInr).toBe(11500);
    expect(admission.enrollment).toBeTruthy();

    // 6. Duplicate conversion must return 409 Conflict
    const dupConvertRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/crm/leads/${leadId}/convert`,
      headers: managerHeaders,
      payload: {
        courseSlug: 'cae-certified-accounting-executive',
        courseTitle: 'CAE — Certified Accounting Executive',
        learningMode: 'Hybrid',
        onlineFeeInr: 5000,
        optionalClassroomOpted: false,
        discountInr: 0,
      },
    });
    expect(dupConvertRes.statusCode).toBe(409);

    // 7. CRM & Admissions Filter Queries + Admissions Patch (including separated fees)
    const filteredLeadsRes = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/crm/leads?tab=all&source=CAMPUS_WALKIN&assignedCounselorId=${manager.userId}`,
      headers: { cookie: manager.cookieHeader },
    });
    expect(filteredLeadsRes.statusCode).toBe(200);
    expect(filteredLeadsRes.json().items.length).toBe(1);

    const listAdmRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/admissions?search=Neha&digitalAccessStatus=ACTIVE&learningMode=Hybrid',
      headers: { cookie: manager.cookieHeader },
    });
    expect(listAdmRes.statusCode).toBe(200);
    expect(listAdmRes.json().items.length).toBe(1);

    const patchAdmRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/admissions/${admission.id}`,
      headers: managerHeaders,
      payload: {
        admissionStatus: 'ACTIVE',
        digitalAccessStatus: 'ACTIVE',
        batchCode: 'VNS-CAE-2026-M2',
        onlineFeeInr: 5500,
        optionalClassroomOpted: true,
        optionalClassroomFeeInr: 7000,
        discountInr: 1000,
        digitalAccessMonths: 18,
      },
    });
    expect(patchAdmRes.statusCode).toBe(200);
    expect(patchAdmRes.json().admission.batchCode).toBe('VNS-CAE-2026-M2');
    expect(patchAdmRes.json().admission.netPayableInr).toBe(11500);
    expect(patchAdmRes.json().admission.digitalAccessMonths).toBe(18);

    // 8. Verify Audit Trail recorded CRM & Admission events
    const actions = new Set(auditRepo.entries.map((e) => e.action));
    expect(actions.has('crm.lead_created')).toBe(true);
    expect(actions.has('crm.lead_assigned')).toBe(true);
    expect(actions.has('crm.lead_status_changed')).toBe(true);
    expect(actions.has('crm.followup_logged')).toBe(true);
    expect(actions.has('crm.lead_converted')).toBe(true);
    expect(actions.has('admission.updated')).toBe(true);
  });

  it('enforces server-side RBAC by blocking VIEWER from mutating CRM leads or Admissions', async () => {
    const { app, viewer } = await buildTestFixture();
    const viewerHeaders = {
      origin: ADMIN_ORIGIN,
      cookie: viewer.cookieHeader,
      'x-csrf-token': viewer.csrfToken,
    };

    // VIEWER can read CRM KPIs
    const kpiRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/crm/kpis',
      headers: { cookie: viewer.cookieHeader },
    });
    expect(kpiRes.statusCode).toBe(200);

    // VIEWER cannot create a CRM lead (403)
    const createDenied = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/crm/leads',
      headers: viewerHeaders,
      payload: {
        fullName: 'Blocked Attempt',
        mobile: '9876543210',
        learningMode: 'Online',
        source: 'MANUAL_ADMIN',
      },
    });
    expect(createDenied.statusCode).toBe(403);

    // VIEWER cannot enroll an existing student into an additional course (403)
    const enrollDenied = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/admissions/enroll-existing',
      headers: viewerHeaders,
      payload: {
        studentId: 'EE-STU-2026-0999',
        courseId: 'tallyprime-ultimate',
        learningMode: 'ONLINE',
      },
    });
    expect(enrollDenied.statusCode).toBe(403);
  });

  it('enrolls an existing student in an additional course without duplicating Student ID, records audit event, and blocks duplicate active course enrollment', async () => {
    const { app, crmRepo, auditRepo, manager } = await buildTestFixture();
    const managerHeaders = {
      origin: ADMIN_ORIGIN,
      cookie: manager.cookieHeader,
      'x-csrf-token': manager.csrfToken,
    };

    // 1. Create initial lead & convert to admission in AI Powered BOC
    const leadRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/crm/leads',
      headers: managerHeaders,
      payload: {
        fullName: 'Ananya Verma',
        mobile: '9839551122',
        email: 'ananya.verma@example.com',
        courseSlug: 'boc-basic-of-computer',
        courseTitle: 'AI Powered BOC (Basic of Computer)',
        learningMode: 'Online',
        source: 'CAMPUS_WALKIN',
        priority: 'HIGH',
      },
    });
    expect(leadRes.statusCode).toBe(201);
    const leadId = leadRes.json().lead.id as string;

    const firstConvertRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/crm/leads/${leadId}/convert`,
      headers: managerHeaders,
      payload: {
        courseSlug: 'boc-basic-of-computer',
        courseTitle: 'AI Powered BOC (Basic of Computer)',
        learningMode: 'Online',
        onlineFeeInr: 1499,
        optionalClassroomOpted: false,
        discountInr: 0,
        digitalAccessMonths: 6,
        digitalAccessStatus: 'ACTIVE',
      },
    });
    expect(firstConvertRes.statusCode).toBe(201);
    const firstAdmission = firstConvertRes.json().admission;
    const studentId = firstAdmission.studentId as string;
    const studentCode = firstAdmission.studentCode as string;

    // 2. Enroll the SAME existing student into AI Powered TallyPrime Ultimate
    const enrollRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/admissions/enroll-existing',
      headers: managerHeaders,
      payload: {
        studentId: studentCode,
        courseId: 'tallyprime-ultimate',
        learningMode: 'ONLINE',
        onlineFeeInr: 2999,
        optionalClassroomOpted: false,
        discountInr: 0,
        digitalAccessMonths: 9,
        digitalAccessStatus: 'ACTIVE',
        paymentSummaryNote: 'Second course under unified Student ID',
      },
    });
    expect(enrollRes.statusCode).toBe(201);
    const secondAdmission = enrollRes.json().admission;
    expect(secondAdmission.studentId).toBe(studentId);
    expect(secondAdmission.studentCode).toBe(studentCode);
    expect(secondAdmission.courseSlug).toBe('tallyprime-ultimate');
    expect(secondAdmission.netPayableInr).toBe(2999);
    expect(secondAdmission.enrollment.studentId).toBe(studentId);
    expect(secondAdmission.enrollment.enrollmentCode).toMatch(/^EE-ENR-/);
    expect(crmRepo.studentsMap.size).toBe(1);

    // 3. Duplicate active enrollment in the SAME course must fail with 409 ALREADY_ENROLLED_IN_COURSE
    const dupEnrollRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/admissions/enroll-existing',
      headers: managerHeaders,
      payload: {
        studentId,
        courseId: 'tallyprime-ultimate',
        learningMode: 'ONLINE',
      },
    });
    expect(dupEnrollRes.statusCode).toBe(409);
    expect(dupEnrollRes.json().error.code).toBe('ALREADY_ENROLLED_IN_COURSE');

    // 4. Verify non-PII critical audit event recorded
    const addCourseAudit = auditRepo.entries.find(
      (entry) => entry.action === 'enrollment.additional_course_added'
    );
    expect(addCourseAudit).toBeTruthy();
    expect(addCourseAudit?.metadata?.studentCode).toBe(studentCode);
    expect(addCourseAudit?.metadata?.courseSlug).toBe('tallyprime-ultimate');
  });

  it('updates CRM lead mobile & organizationName and updates Admission learningMode with audit events', async () => {
    const { app, auditRepo, manager } = await buildTestFixture();
    const managerHeaders = {
      origin: ADMIN_ORIGIN,
      cookie: manager.cookieHeader,
      'x-csrf-token': manager.csrfToken,
    };

    const createLeadRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/crm/leads',
      headers: managerHeaders,
      payload: {
        fullName: 'Vikram Singh',
        mobile: '9839112233',
        organizationName: 'Old College Name',
        courseSlug: 'ai-powered-adca',
        courseTitle: 'AI Powered ADCA',
        learningMode: 'Online',
        source: 'MANUAL_ADMIN',
      },
    });
    expect(createLeadRes.statusCode).toBe(201);
    const leadId = createLeadRes.json().lead.id as string;

    const patchLeadRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/crm/leads/${leadId}`,
      headers: managerHeaders,
      payload: {
        mobile: '9450998877',
        organizationName: 'Kashi Vidyapith Campus',
      },
    });
    expect(patchLeadRes.statusCode).toBe(200);
    expect(patchLeadRes.json().lead.mobile).toBe('9450998877');
    expect(patchLeadRes.json().lead.organizationName).toBe(
      'Kashi Vidyapith Campus'
    );

    const convertRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/crm/leads/${leadId}/convert`,
      headers: managerHeaders,
      payload: {
        courseSlug: 'ai-powered-adca',
        courseTitle: 'AI Powered ADCA',
        learningMode: 'Online',
        onlineFeeInr: 6999,
        optionalClassroomOpted: false,
      },
    });
    expect(convertRes.statusCode).toBe(201);
    const admissionId = convertRes.json().admission.id as string;

    const patchAdmRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/admissions/${admissionId}`,
      headers: managerHeaders,
      payload: {
        learningMode: 'HYBRID',
      },
    });
    expect(patchAdmRes.statusCode).toBe(200);
    expect(patchAdmRes.json().admission.learningMode).toBe('Hybrid');

    expect(
      auditRepo.entries.some((e) => e.action === 'crm.lead_updated')
    ).toBe(true);
    expect(
      auditRepo.entries.some((e) => e.action === 'admission.updated')
    ).toBe(true);
  });
});


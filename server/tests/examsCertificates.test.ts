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
import {
  CertificatesDomainError,
  evaluateAssessmentStages,
  formatCertificateNumber,
  type CertificateDetailDto,
  type CertificateEligibilityCandidateDto,
  type CertificatesRepository,
  type IssueCertificateInput,
  type PublicCertificateVerificationResult,
  type RevokeCertificateInput,
} from '../certificates/certificatesRepository.js';
import { parseEnv, type ServerEnv } from '../config/env.js';
import type { DatabaseClient } from '../db/client.js';
import {
  computeCertificateGrade,
  EXAM_DURATION_GRACE_SECONDS,
  ExamsDomainError,
  MIN_PASSING_PERCENTAGE,
  roundPercentage,
  type AdminExamResultDto,
  type AssessmentDto,
  type BulkImportQuestionError,
  type BulkImportQuestionInputRow,
  type BulkImportQuestionsResult,
  type CreateAssessmentInput,
  type CreateExamQuestionInput,
  type ExamQuestionDto,
  type ExamsRepository,
  type GradedQuestionBreakdownItem,
  type StartedStudentExamAttemptDto,
  type StudentExamListItemDto,
  type SubmittedStudentExamResultDto,
  type UpdateAssessmentInput,
  type UpdateExamQuestionInput,
} from '../exams/examsRepository.js';
import { createInMemoryLmsRepository } from '../lms/lmsRepository.js';
import type { AuthenticatedStudentContext } from '../plugins/lms.js';

const TEST_MFA_KEY_HEX =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const ADMIN_ORIGIN = 'https://admin-exams-test.example';
const COURSE_TALLY_ID = '11111111-1111-4111-8111-111111111101';
const COURSE_CAE_ID = '11111111-1111-4111-8111-111111111102';

const STUDENT_PAID_ID = '22222222-2222-4222-8222-222222222201';
const STUDENT_DUES_ID = '22222222-2222-4222-8222-222222222202';

const ENROLLMENT_PAID_ID = '33333333-3333-4333-8333-333333333301';
const ENROLLMENT_DUES_ID = '33333333-3333-4333-8333-333333333302';

function makeTestEnv(): ServerEnv {
  return parseEnv({
    NODE_ENV: 'test',
    APP_ENV: 'local',
    API_PORT: '4000',
    API_HOST: '127.0.0.1',
    LOG_LEVEL: 'silent',
    CORS_ADMIN_ORIGIN: ADMIN_ORIGIN,
    CORS_PUBLIC_ORIGIN: 'https://public-exams-test.example',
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

class MockAuthRepository implements AuthRepository {
  private readonly sessions = new Map<string, SessionLookupResult>();

  constructor(private readonly nowFn: () => Date) {}

  seedActiveSession(params: {
    userId?: string;
    email: string;
    displayName: string;
    roles: string[];
    permissions: string[];
  }): { userId: string; cookieHeader: string } {
    const now = this.nowFn();
    const userId = params.userId ?? crypto.randomUUID();
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashSessionToken(rawToken);
    const record: SessionLookupResult = {
      session: {
        id: crypto.randomUUID(),
        adminUserId: userId,
        tokenHash,
        state: 'active',
        createdAt: now,
        lastActivityAt: now,
        idleExpiresAt: new Date(now.getTime() + 60 * 60 * 1000),
        absoluteExpiresAt: new Date(now.getTime() + 12 * 60 * 60 * 1000),
        mfaVerifiedAt: now,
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
          mfaEnrolledAt: now,
          mfaSecretEncrypted: null,
          mfaPendingSecretEncrypted: null,
          mfaRecoveryCodeHashes: [],
          mfaLastTotpStep: null,
          lastLoginAt: now,
          createdAt: now,
          updatedAt: now,
        },
        roles: [...params.roles],
        permissions: [...params.permissions],
      },
    };
    this.sessions.set(tokenHash, record);
    return {
      userId,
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
  async savePendingMfaSecret() {
    return undefined;
  }
  async activateMfaEnrollment() {
    return undefined;
  }
  async updateMfaUsage() {
    return undefined;
  }
  async resetMfaEnrollment() {
    return undefined;
  }
  async recordSuccessfulLogin() {
    return undefined;
  }
  async updateRecoveryCodeHashes() {
    return undefined;
  }
  async getLastAuditHash() {
    return null;
  }
}

interface StoredAttempt {
  id: string;
  assessmentId: string;
  studentId: string;
  enrollmentId: string;
  attemptNumber: number;
  questionIds: string[];
  answers: Record<string, number>;
  scoreObtained: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  startedAt: Date;
  submittedAt: Date | null;
}

interface StoredStudent {
  id: string;
  studentCode: string;
  fullName: string;
  mobile: string;
  email: string;
  address: string;
}

interface StoredEnrollment {
  id: string;
  enrollmentCode: string;
  studentId: string;
  courseId: string;
  digitalAccessStatus: 'ACTIVE' | 'LOCKED' | 'EXPIRED';
  balanceDueInr: number;
}

/**
 * In-memory Phase 7 harness faithful to Drizzle repository domain rules.
 */
class InMemoryExamsAndCertificatesHarness {
  readonly courses = new Map<string, string>([
    [COURSE_TALLY_ID, 'TallyPrime Ultimate (Basic to Expert + GST + TDS + Payroll + AI)'],
    [COURSE_CAE_ID, 'AI Powered CAE (Certified Accounts Executive + AI-Powered Accounting)'],
  ]);

  readonly courseMeta = new Map<
    string,
    { readonly id: string; readonly courseCode: string; readonly slug: string }
  >([
    [
      COURSE_TALLY_ID,
      {
        id: COURSE_TALLY_ID,
        courseCode: 'EE-MASTER-08',
        slug: 'tallyprime-ultimate',
      },
    ],
    [
      COURSE_CAE_ID,
      {
        id: COURSE_CAE_ID,
        courseCode: 'EE-MASTER-04',
        slug: 'cae',
      },
    ],
  ]);

  readonly students = new Map<string, StoredStudent>([
    [
      STUDENT_PAID_ID,
      {
        id: STUDENT_PAID_ID,
        studentCode: 'STU-2026-0202',
        fullName: 'Neha Agarwal',
        mobile: '+91 9839001122',
        email: 'neha.agarwal.private@example.com',
        address: 'Sigra, Varanasi 221010',
      },
    ],
    [
      STUDENT_DUES_ID,
      {
        id: STUDENT_DUES_ID,
        studentCode: 'STU-2026-0201',
        fullName: 'Saurabh Pandey',
        mobile: '+91 9839009988',
        email: 'saurabh.pandey.private@example.com',
        address: 'Nichibagh, Varanasi 221001',
      },
    ],
  ]);

  readonly enrollments = new Map<string, StoredEnrollment>([
    [
      ENROLLMENT_PAID_ID,
      {
        id: ENROLLMENT_PAID_ID,
        enrollmentCode: 'ENR-2026-0302',
        studentId: STUDENT_PAID_ID,
        courseId: COURSE_TALLY_ID,
        digitalAccessStatus: 'ACTIVE',
        balanceDueInr: 0,
      },
    ],
    [
      ENROLLMENT_DUES_ID,
      {
        id: ENROLLMENT_DUES_ID,
        enrollmentCode: 'ENR-2026-0301',
        studentId: STUDENT_DUES_ID,
        courseId: COURSE_CAE_ID,
        digitalAccessStatus: 'ACTIVE',
        balanceDueInr: 4000,
      },
    ],
  ]);

  readonly questions: ExamQuestionDto[] = [];
  readonly assessments: AssessmentDto[] = [];
  readonly attempts: StoredAttempt[] = [];
  readonly certificates: CertificateDetailDto[] = [];
  private certSeq = 0;

  readonly examsRepo: ExamsRepository = {
    listQuestions: async (filters) => {
      return this.questions.filter((q) => {
        if (filters.courseId && q.courseId !== filters.courseId) return false;
        if (
          filters.moduleNumber !== undefined &&
          q.moduleNumber !== filters.moduleNumber
        ) {
          return false;
        }
        if (filters.difficulty && q.difficulty !== filters.difficulty) {
          return false;
        }
        return true;
      });
    },

    createQuestion: async (input: CreateExamQuestionInput) => {
      const courseTitle = this.courses.get(input.courseId);
      if (!courseTitle) {
        throw new ExamsDomainError(404, 'COURSE_NOT_FOUND', 'Course not found.');
      }
      const nowIso = new Date().toISOString();
      const created: ExamQuestionDto = {
        id: crypto.randomUUID(),
        courseId: input.courseId,
        courseTitle,
        moduleNumber: input.moduleNumber,
        questionText: input.questionText,
        options: [...input.options],
        correctOptionIndex: input.correctOptionIndex,
        marks: input.marks,
        explanation: input.explanation ?? null,
        difficulty: input.difficulty,
        isActive: input.isActive,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.questions.push(created);
      return created;
    },

    bulkImportQuestions: async (
      rows: readonly BulkImportQuestionInputRow[]
    ): Promise<BulkImportQuestionsResult> => {
      const created: ExamQuestionDto[] = [];
      const errors: BulkImportQuestionError[] = [];
      const nowIso = new Date().toISOString();

      rows.forEach((row, index) => {
        const rowNumber = row.rowNumber ?? index + 1;
        let resolvedCourseId: string | null = null;
        if (row.courseId && this.courses.has(row.courseId)) {
          resolvedCourseId = row.courseId;
        } else if (row.courseCode) {
          const targetCode = row.courseCode.trim().toUpperCase();
          for (const meta of this.courseMeta.values()) {
            if (meta.courseCode.toUpperCase() === targetCode) {
              resolvedCourseId = meta.id;
              break;
            }
          }
        } else if (row.slug) {
          const targetSlug = row.slug.trim().toLowerCase();
          for (const meta of this.courseMeta.values()) {
            if (meta.slug.toLowerCase() === targetSlug) {
              resolvedCourseId = meta.id;
              break;
            }
          }
        }

        if (!resolvedCourseId) {
          errors.push({
            rowNumber,
            message: `Course not found for reference "${row.courseCode ?? row.slug ?? row.courseId ?? 'unknown'}".`,
          });
          return;
        }

        const item: ExamQuestionDto = {
          id: crypto.randomUUID(),
          courseId: resolvedCourseId,
          courseTitle: this.courses.get(resolvedCourseId)!,
          moduleNumber: row.moduleNumber,
          questionText: row.questionText,
          options: [...row.options],
          correctOptionIndex: row.correctOptionIndex,
          marks: row.marks,
          explanation: row.explanation ?? null,
          difficulty: row.difficulty,
          isActive: row.isActive,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        this.questions.push(item);
        created.push(item);
      });

      return {
        importedCount: created.length,
        skippedCount: errors.length,
        questions: created,
        errors,
      };
    },

    updateQuestion: async (id: string, input: UpdateExamQuestionInput) => {
      const idx = this.questions.findIndex((q) => q.id === id);
      if (idx === -1) {
        throw new ExamsDomainError(
          404,
          'QUESTION_NOT_FOUND',
          'Question not found.'
        );
      }
      const existing = this.questions[idx]!;
      const updated: ExamQuestionDto = {
        ...existing,
        ...input,
        options: input.options ? [...input.options] : existing.options,
        updatedAt: new Date().toISOString(),
      };
      this.questions[idx] = updated;
      return updated;
    },

    listAssessments: async (filters) => {
      return this.assessments
        .filter((a) => {
          if (filters.courseId && a.courseId !== filters.courseId) return false;
          if (
            filters.assessmentType &&
            a.assessmentType !== filters.assessmentType
          ) {
            return false;
          }
          if (filters.publishedOnly && !a.isPublished) return false;
          return true;
        })
        .map((a) => ({
          ...a,
          availableQuestionCount: this.questions.filter(
            (q) =>
              q.courseId === a.courseId &&
              q.isActive &&
              (a.moduleNumber === null || q.moduleNumber === a.moduleNumber)
          ).length,
        }));
    },

    createAssessment: async (input: CreateAssessmentInput) => {
      const courseTitle = this.courses.get(input.courseId);
      if (!courseTitle) {
        throw new ExamsDomainError(404, 'COURSE_NOT_FOUND', 'Course not found.');
      }
      const available = this.questions.filter(
        (q) =>
          q.courseId === input.courseId &&
          q.isActive &&
          (input.moduleNumber == null || q.moduleNumber === input.moduleNumber)
      ).length;
      const nowIso = new Date().toISOString();
      const created: AssessmentDto = {
        id: crypto.randomUUID(),
        courseId: input.courseId,
        courseTitle,
        title: input.title,
        assessmentType: input.assessmentType,
        moduleNumber: input.moduleNumber ?? null,
        durationMinutes: input.durationMinutes,
        passingPercentage: Math.max(
          MIN_PASSING_PERCENTAGE,
          input.passingPercentage
        ),
        maxAttempts: input.maxAttempts,
        questionCount: input.questionCount,
        availableQuestionCount: available,
        isPublished: input.isPublished,
        createdBy: input.createdBy,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.assessments.push(created);
      return created;
    },

    updateAssessment: async (id: string, input: UpdateAssessmentInput) => {
      const idx = this.assessments.findIndex((a) => a.id === id);
      if (idx === -1) {
        throw new ExamsDomainError(
          404,
          'ASSESSMENT_NOT_FOUND',
          'Assessment not found.'
        );
      }
      const existing = this.assessments[idx]!;
      const updated: AssessmentDto = {
        ...existing,
        ...input,
        passingPercentage:
          input.passingPercentage !== undefined
            ? Math.max(MIN_PASSING_PERCENTAGE, input.passingPercentage)
            : existing.passingPercentage,
        updatedAt: new Date().toISOString(),
      };
      this.assessments[idx] = updated;
      return updated;
    },

    listExamResults: async (filters) => {
      const results: AdminExamResultDto[] = [];
      for (const att of this.attempts) {
        if (!att.submittedAt) continue;
        const assessment = this.assessments.find(
          (a) => a.id === att.assessmentId
        );
        const student = this.students.get(att.studentId);
        const enrollment = this.enrollments.get(att.enrollmentId);
        if (!assessment || !student || !enrollment) continue;
        if (filters.courseId && assessment.courseId !== filters.courseId) {
          continue;
        }
        if (
          filters.assessmentId &&
          assessment.id !== filters.assessmentId
        ) {
          continue;
        }
        if (filters.studentId && student.id !== filters.studentId) continue;
        if (filters.passedOnly && !att.passed) continue;
        results.push({
          attemptId: att.id,
          assessmentId: assessment.id,
          assessmentTitle: assessment.title,
          assessmentType: assessment.assessmentType,
          courseId: assessment.courseId,
          courseTitle: assessment.courseTitle,
          studentId: student.id,
          studentCode: student.studentCode,
          studentName: student.fullName,
          enrollmentId: enrollment.id,
          enrollmentCode: enrollment.enrollmentCode,
          attemptNumber: att.attemptNumber,
          scoreObtained: att.scoreObtained,
          maxScore: att.maxScore,
          percentage: att.percentage,
          passed: att.passed,
          startedAt: att.startedAt.toISOString(),
          submittedAt: att.submittedAt.toISOString(),
        });
      }
      return results;
    },

    listStudentExams: async ({ studentId }) => {
      const activeEnrollments = Array.from(this.enrollments.values()).filter(
        (e) => e.studentId === studentId && e.digitalAccessStatus === 'ACTIVE'
      );
      const items: StudentExamListItemDto[] = [];
      for (const enr of activeEnrollments) {
        const courseAssessments = this.assessments.filter(
          (a) => a.courseId === enr.courseId && a.isPublished
        );
        for (const a of courseAssessments) {
          const submitted = this.attempts.filter(
            (att) =>
              att.studentId === studentId &&
              att.assessmentId === a.id &&
              att.submittedAt !== null
          );
          const best =
            submitted.length > 0
              ? Math.max(...submitted.map((s) => s.percentage))
              : null;
          items.push({
            assessmentId: a.id,
            courseId: a.courseId,
            courseTitle: a.courseTitle,
            enrollmentId: enr.id,
            enrollmentCode: enr.enrollmentCode,
            title: a.title,
            assessmentType: a.assessmentType,
            moduleNumber: a.moduleNumber,
            durationMinutes: a.durationMinutes,
            passingPercentage: a.passingPercentage,
            maxAttempts: a.maxAttempts,
            questionCount: a.questionCount,
            attemptsUsed: submitted.length,
            attemptsRemaining: Math.max(0, a.maxAttempts - submitted.length),
            bestPercentage: best,
            passed: submitted.some((s) => s.passed),
            latestAttempt: submitted.length
              ? {
                  attemptId: submitted[submitted.length - 1]!.id,
                  attemptNumber: submitted[submitted.length - 1]!.attemptNumber,
                  scoreObtained: submitted[submitted.length - 1]!.scoreObtained,
                  maxScore: submitted[submitted.length - 1]!.maxScore,
                  percentage: submitted[submitted.length - 1]!.percentage,
                  passed: submitted[submitted.length - 1]!.passed,
                  startedAt:
                    submitted[submitted.length - 1]!.startedAt.toISOString(),
                  submittedAt:
                    submitted[submitted.length - 1]!.submittedAt!.toISOString(),
                }
              : null,
            attempts: submitted.map((s) => ({
              attemptId: s.id,
              attemptNumber: s.attemptNumber,
              scoreObtained: s.scoreObtained,
              maxScore: s.maxScore,
              percentage: s.percentage,
              passed: s.passed,
              startedAt: s.startedAt.toISOString(),
              submittedAt: s.submittedAt!.toISOString(),
            })),
          });
        }
      }
      return items;
    },

    startStudentExamAttempt: async ({
      studentId,
      assessmentId,
      enrollmentId,
      now,
    }) => {
      const assessment = this.assessments.find((a) => a.id === assessmentId);
      if (!assessment || !assessment.isPublished) {
        throw new ExamsDomainError(
          404,
          'ASSESSMENT_NOT_FOUND',
          'Published assessment not found.'
        );
      }

      const enrollment = Array.from(this.enrollments.values()).find(
        (e) =>
          e.studentId === studentId &&
          e.courseId === assessment.courseId &&
          (!enrollmentId || e.id === enrollmentId)
      );
      if (!enrollment || enrollment.digitalAccessStatus !== 'ACTIVE') {
        throw new ExamsDomainError(
          403,
          'ENROLLMENT_ACCESS_REQUIRED',
          'Active enrollment is required.'
        );
      }

      const submittedAttempts = this.attempts.filter(
        (att) =>
          att.studentId === studentId &&
          att.assessmentId === assessmentId &&
          att.submittedAt !== null
      );
      if (submittedAttempts.length >= assessment.maxAttempts) {
        throw new ExamsDomainError(
          409,
          'MAX_ATTEMPTS_EXCEEDED',
          `Maximum allowed attempts (${assessment.maxAttempts}) reached.`
        );
      }

      const pool = this.questions
        .filter(
          (q) =>
            q.courseId === assessment.courseId &&
            q.isActive &&
            (assessment.moduleNumber === null ||
              q.moduleNumber === assessment.moduleNumber)
        )
        .slice(0, assessment.questionCount);

      if (pool.length === 0) {
        throw new ExamsDomainError(
          409,
          'INSUFFICIENT_QUESTIONS',
          'No active questions configured.'
        );
      }

      const maxScore = pool.reduce((sum, q) => sum + q.marks, 0);
      const attempt: StoredAttempt = {
        id: crypto.randomUUID(),
        assessmentId: assessment.id,
        studentId,
        enrollmentId: enrollment.id,
        attemptNumber: submittedAttempts.length + 1,
        questionIds: pool.map((q) => q.id),
        answers: {},
        scoreObtained: 0,
        maxScore,
        percentage: 0,
        passed: false,
        startedAt: now,
        submittedAt: null,
      };
      this.attempts.push(attempt);

      const expiresAt = new Date(
        now.getTime() + assessment.durationMinutes * 60_000
      );

      // Strictly sanitized — NEVER includes correctOptionIndex or explanation
      const response: StartedStudentExamAttemptDto = {
        attemptId: attempt.id,
        assessmentId: assessment.id,
        assessmentTitle: assessment.title,
        assessmentType: assessment.assessmentType,
        courseId: assessment.courseId,
        courseTitle: assessment.courseTitle,
        enrollmentId: enrollment.id,
        attemptNumber: attempt.attemptNumber,
        durationMinutes: assessment.durationMinutes,
        passingPercentage: assessment.passingPercentage,
        startedAt: attempt.startedAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        totalMarks: maxScore,
        questions: pool.map((q) => ({
          id: q.id,
          moduleNumber: q.moduleNumber,
          questionText: q.questionText,
          options: [...q.options],
          marks: q.marks,
          difficulty: q.difficulty,
        })),
      };
      return response;
    },

    submitStudentExamAttempt: async ({
      studentId,
      assessmentId,
      attemptId,
      answers,
      now,
    }) => {
      const attempt = this.attempts.find(
        (a) =>
          a.id === attemptId &&
          a.studentId === studentId &&
          a.assessmentId === assessmentId
      );
      if (!attempt) {
        throw new ExamsDomainError(
          404,
          'ATTEMPT_NOT_FOUND',
          'Exam attempt not found.'
        );
      }
      if (attempt.submittedAt !== null) {
        throw new ExamsDomainError(
          409,
          'ATTEMPT_ALREADY_SUBMITTED',
          'This exam attempt has already been submitted.'
        );
      }

      const assessment = this.assessments.find((a) => a.id === assessmentId)!;
      const deadlineMs =
        attempt.startedAt.getTime() +
        assessment.durationMinutes * 60_000 +
        EXAM_DURATION_GRACE_SECONDS * 1000;
      if (now.getTime() > deadlineMs) {
        throw new ExamsDomainError(
          409,
          'EXAM_DURATION_EXPIRED',
          'The exam time limit has expired.'
        );
      }

      const breakdown: GradedQuestionBreakdownItem[] = [];
      let scoreObtained = 0;
      let maxScore = 0;

      for (const qId of attempt.questionIds) {
        const q = this.questions.find((item) => item.id === qId);
        if (!q) continue;
        maxScore += q.marks;
        const selected =
          typeof answers[q.id] === 'number' ? answers[q.id]! : null;
        const isCorrect = selected !== null && selected === q.correctOptionIndex;
        const marksAwarded = isCorrect ? q.marks : 0;
        scoreObtained += marksAwarded;
        breakdown.push({
          questionId: q.id,
          questionText: q.questionText,
          options: [...q.options],
          selectedOptionIndex: selected,
          correctOptionIndex: q.correctOptionIndex,
          isCorrect,
          marksAwarded,
          maxMarks: q.marks,
          explanation: q.explanation,
        });
      }

      const percentage = roundPercentage(scoreObtained, maxScore);
      const effectivePassing = Math.max(
        MIN_PASSING_PERCENTAGE,
        assessment.passingPercentage
      );
      const passed = percentage >= effectivePassing;

      attempt.answers = { ...answers };
      attempt.scoreObtained = scoreObtained;
      attempt.maxScore = maxScore;
      attempt.percentage = percentage;
      attempt.passed = passed;
      attempt.submittedAt = now;

      const student = this.students.get(studentId)!;
      const enrollment = this.enrollments.get(attempt.enrollmentId)!;

      const result: SubmittedStudentExamResultDto = {
        attemptId: attempt.id,
        assessmentId: assessment.id,
        assessmentTitle: assessment.title,
        assessmentType: assessment.assessmentType,
        studentCode: student.studentCode,
        enrollmentCode: enrollment.enrollmentCode,
        attemptNumber: attempt.attemptNumber,
        scoreObtained,
        maxScore,
        percentage,
        passingPercentage: effectivePassing,
        passed,
        grade: passed ? computeCertificateGrade(percentage) : 'F',
        startedAt: attempt.startedAt.toISOString(),
        submittedAt: now.toISOString(),
        questionBreakdown: breakdown,
      };
      return result;
    },
  };

  readonly certificatesRepo: CertificatesRepository = {
    listCertificates: async (filters) => {
      return this.certificates.filter((c) => {
        if (filters.courseId && c.courseId !== filters.courseId) return false;
        if (filters.studentId && c.studentId !== filters.studentId) return false;
        if (filters.status && c.status !== filters.status) return false;
        return true;
      });
    },

    listEligibilityCandidates: async (filters) => {
      const candidates: CertificateEligibilityCandidateDto[] = [];
      for (const enr of this.enrollments.values()) {
        if (filters.courseId && enr.courseId !== filters.courseId) continue;
        const student = this.students.get(enr.studentId)!;
        const courseTitle = this.courses.get(enr.courseId)!;
        const courseAssessments = this.assessments.filter(
          (a) => a.courseId === enr.courseId && a.isPublished
        );
        const submitted = this.attempts.filter(
          (att) =>
            att.studentId === enr.studentId &&
            att.enrollmentId === enr.id &&
            att.submittedAt !== null
        );
        const evalResult = evaluateAssessmentStages(courseAssessments, submitted);
        const feesCleared = enr.balanceDueInr <= 0;
        const existingValid = this.certificates.find(
          (c) => c.enrollmentId === enr.id && c.status === 'VALID'
        );
        const blockingReasons: string[] = [];
        if (courseAssessments.length === 0) {
          blockingReasons.push('No published assessments configured.');
        } else if (!evalResult.allStagesPassed) {
          blockingReasons.push('Mandatory assessment stage criteria (>=33%) not met.');
        }
        if (!feesCleared) {
          blockingReasons.push(`Unpaid fee balance of ₹${enr.balanceDueInr}.`);
        }

        candidates.push({
          studentId: student.id,
          studentCode: student.studentCode,
          studentName: student.fullName,
          enrollmentId: enr.id,
          enrollmentCode: enr.enrollmentCode,
          courseId: enr.courseId,
          courseTitle,
          requiredAssessmentCount: courseAssessments.length,
          passedAssessmentCount: evalResult.passedAssessmentCount,
          allStagesPassed: evalResult.allStagesPassed,
          aggregatePercentage: evalResult.aggregatePercentage,
          computedGrade: evalResult.allStagesPassed
            ? computeCertificateGrade(evalResult.aggregatePercentage)
            : 'F',
          balanceDueInr: enr.balanceDueInr,
          feesCleared,
          isEligibleWithoutOverride:
            evalResult.allStagesPassed && feesCleared && !existingValid,
          canIssueWithOwnerOverride:
            evalResult.allStagesPassed && !feesCleared && !existingValid,
          blockingReasons,
          existingValidCertificateNumber:
            existingValid?.certificateNumber ?? null,
          stageScores: evalResult.stageScores,
        });
      }
      return candidates;
    },

    issueCertificate: async (input: IssueCertificateInput) => {
      const enrollment = this.enrollments.get(input.enrollmentId);
      if (!enrollment || enrollment.studentId !== input.studentId) {
        throw new CertificatesDomainError(
          404,
          'ENROLLMENT_NOT_FOUND',
          'Enrollment not found for this student.'
        );
      }

      const existingValid = this.certificates.find(
        (c) => c.enrollmentId === enrollment.id && c.status === 'VALID'
      );
      if (existingValid) {
        throw new CertificatesDomainError(
          409,
          'CERTIFICATE_ALREADY_ISSUED',
          `Valid certificate ${existingValid.certificateNumber} already exists.`
        );
      }

      const courseAssessments = this.assessments.filter(
        (a) => a.courseId === enrollment.courseId && a.isPublished
      );
      const submitted = this.attempts.filter(
        (att) =>
          att.studentId === input.studentId &&
          att.enrollmentId === enrollment.id &&
          att.submittedAt !== null
      );
      const evalResult = evaluateAssessmentStages(courseAssessments, submitted);

      if (
        courseAssessments.length === 0 ||
        !evalResult.allStagesPassed ||
        evalResult.aggregatePercentage < MIN_PASSING_PERCENTAGE
      ) {
        throw new CertificatesDomainError(
          409,
          'EXAM_CRITERIA_NOT_MET',
          'Certificate cannot be issued until the student passes every mandatory stage (>=33%) and achieves >=33% overall.'
        );
      }

      let feeOverrideByOwner = false;
      let feeOverrideReason: string | null = null;
      if (enrollment.balanceDueInr > 0) {
        if (!input.ownerFeeOverride) {
          throw new CertificatesDomainError(
            409,
            'UNPAID_DUES_BLOCKED',
            `Fee dues of ₹${enrollment.balanceDueInr} remain unpaid.`
          );
        }
        if (!input.isOwner) {
          throw new CertificatesDomainError(
            403,
            'OWNER_OVERRIDE_REQUIRED',
            'Only the OWNER role may override unpaid fee dues for certificate issuance.'
          );
        }
        if (
          !input.ownerFeeOverrideReason ||
          input.ownerFeeOverrideReason.trim().length < 8
        ) {
          throw new CertificatesDomainError(
            400,
            'OVERRIDE_REASON_REQUIRED',
            'Explicit audit reason (minimum 8 characters) is required for OWNER fee override.'
          );
        }
        feeOverrideByOwner = true;
        feeOverrideReason = input.ownerFeeOverrideReason.trim();
      }

      this.certSeq += 1;
      const student = this.students.get(input.studentId)!;
      const courseTitle = this.courses.get(enrollment.courseId)!;
      const cert: CertificateDetailDto = {
        id: crypto.randomUUID(),
        certificateNumber: formatCertificateNumber(
          input.now.getUTCFullYear(),
          this.certSeq
        ),
        studentId: student.id,
        studentCode: student.studentCode,
        studentName: student.fullName,
        enrollmentId: enrollment.id,
        enrollmentCode: enrollment.enrollmentCode,
        courseId: enrollment.courseId,
        courseTitle,
        grade: computeCertificateGrade(evalResult.aggregatePercentage),
        percentage: evalResult.aggregatePercentage,
        resultLabel: 'PASS',
        issuedAt: input.now.toISOString(),
        issuedBy: input.issuedByUserId,
        issuedByLabel: 'Authorized Signatory',
        feeOverrideByOwner,
        feeOverrideReason,
        status: 'VALID',
        revocationReason: null,
        revokedAt: null,
        stageScores: evalResult.stageScores,
      };
      this.certificates.unshift(cert);
      return cert;
    },

    revokeCertificate: async (input: RevokeCertificateInput) => {
      const idx = this.certificates.findIndex(
        (c) => c.id === input.certificateId
      );
      if (idx === -1) {
        throw new CertificatesDomainError(
          404,
          'CERTIFICATE_NOT_FOUND',
          'Certificate not found.'
        );
      }
      const existing = this.certificates[idx]!;
      if (existing.status === 'REVOKED') {
        throw new CertificatesDomainError(
          409,
          'ALREADY_REVOKED',
          'Certificate is already revoked.'
        );
      }
      const updated: CertificateDetailDto = {
        ...existing,
        status: 'REVOKED',
        revocationReason: input.revocationReason,
        revokedAt: input.now.toISOString(),
      };
      this.certificates[idx] = updated;
      return updated;
    },

    listStudentCertificates: async (studentId: string) => {
      return this.certificates.filter((c) => c.studentId === studentId);
    },

    verifyPublicCertificate: async (
      certificateNumber: string
    ): Promise<PublicCertificateVerificationResult> => {
      const normalized = certificateNumber.trim().toUpperCase();
      const found = this.certificates.find(
        (c) => c.certificateNumber.toUpperCase() === normalized
      );
      if (!found) {
        return { found: false, status: 'NOT_FOUND', certificate: null };
      }
      return {
        found: true,
        status: found.status,
        certificate: {
          certificateNumber: found.certificateNumber,
          studentName: found.studentName,
          courseName: found.courseTitle,
          issuedAt: found.issuedAt,
          grade: found.grade,
          result: 'PASS',
          status: found.status,
          revokedAt: found.revokedAt,
          revocationReason: found.revocationReason,
        },
      };
    },
  };
}

describe('Phase 7.0 Examination Engine, Certificate Lifecycle & Zero-PII Public Verify API', () => {
  let app: FastifyInstance | null = null;
  let currentNow = new Date('2026-11-25T10:00:00.000Z');

  afterEach(async () => {
    if (app) {
      await app.close();
      app = null;
    }
    currentNow = new Date('2026-11-25T10:00:00.000Z');
  });

  async function setupApp(studentMap?: Record<string, AuthenticatedStudentContext>) {
    const auditRepo = new InMemoryAuditRepository();
    const authRepo = new MockAuthRepository(() => currentNow);
    const harness = new InMemoryExamsAndCertificatesHarness();
    const lmsRepo = createInMemoryLmsRepository();

    const studentsByToken: Record<string, AuthenticatedStudentContext> =
      studentMap ?? {
        'token-neha': {
          studentId: STUDENT_PAID_ID,
          studentCode: 'STU-2026-0202',
          fullName: 'Neha Agarwal',
          email: 'neha.agarwal.private@example.com',
          firebaseUid: 'fb-student-neha',
          authMethod: 'injected_test',
        },
        'token-saurabh': {
          studentId: STUDENT_DUES_ID,
          studentCode: 'STU-2026-0201',
          fullName: 'Saurabh Pandey',
          email: 'saurabh.pandey.private@example.com',
          firebaseUid: 'fb-student-saurabh',
          authMethod: 'injected_test',
        },
      };

    app = await buildApp({
      env: makeTestEnv(),
      databaseClient: createHealthyDbStub(),
      authRepository: authRepo,
      auditRepository: auditRepo,
      lmsRepository: lmsRepo,
      examsRepository: harness.examsRepo,
      certificatesRepository: harness.certificatesRepo,
      studentContextResolver: async (request) => {
        const authHeader = request.headers.authorization;
        if (!authHeader?.startsWith('Bearer ')) return null;
        const token = authHeader.slice('Bearer '.length).trim();
        return studentsByToken[token] ?? null;
      },
      now: () => currentNow,
    });

    const owner = authRepo.seedActiveSession({
      email: 'owner@empowereducare.com',
      displayName: 'Ashish Verma (Owner)',
      roles: ['OWNER'],
      permissions: [
        'assessments.view',
        'assessments.manage',
        'certificates.view',
        'certificates.manage',
      ],
    });

    const courseManager = authRepo.seedActiveSession({
      email: 'faculty@empowereducare.com',
      displayName: 'Faculty Manager',
      roles: ['COURSE_MANAGER'],
      permissions: [
        'assessments.view',
        'assessments.manage',
        'certificates.view',
        'certificates.manage',
      ],
    });

    const viewer = authRepo.seedActiveSession({
      email: 'viewer@empowereducare.com',
      displayName: 'Read-Only Viewer',
      roles: ['VIEWER'],
      permissions: ['assessments.view', 'certificates.view'],
    });

    return { app, auditRepo, harness, owner, courseManager, viewer };
  }

  it('verifies pure grade computation, certificate number format, and 33% multi-stage evaluation helpers', () => {
    expect(computeCertificateGrade(92)).toBe('A');
    expect(computeCertificateGrade(75)).toBe('B');
    expect(computeCertificateGrade(60)).toBe('C');
    expect(computeCertificateGrade(45)).toBe('D');
    expect(computeCertificateGrade(33)).toBe('E');
    expect(formatCertificateNumber(2026, 7)).toBe('EE-CERT-2026-00007');

    const failStage = evaluateAssessmentStages(
      [
        {
          id: 'a1',
          title: 'Stage 1',
          assessmentType: 'MODULE_MCQ',
          passingPercentage: 33,
        },
        {
          id: 'a2',
          title: 'Final',
          assessmentType: 'FINAL_EXAM',
          passingPercentage: 33,
        },
      ],
      [
        {
          assessmentId: 'a1',
          scoreObtained: 90,
          maxScore: 100,
          percentage: 90,
          passed: true,
        },
        {
          assessmentId: 'a2',
          scoreObtained: 20,
          maxScore: 100,
          percentage: 20,
          passed: false,
        },
      ]
    );
    // Even though average is 55%, Stage 2 failed (<33%), so allStagesPassed MUST be false
    expect(failStage.allStagesPassed).toBe(false);
    expect(failStage.passedAssessmentCount).toBe(1);
  });

  it('enforces RBAC on admin exam endpoints and logs exam.assessment_created audit event', async () => {
    const { app: server, auditRepo, owner, viewer } = await setupApp();

    // Unauthenticated rejected with 401
    const unauthRes = await server.inject({
      method: 'GET',
      url: '/api/v1/admin/exams/questions',
    });
    expect(unauthRes.statusCode).toBe(401);

    // VIEWER cannot create assessments (403)
    const viewerCreate = await server.inject({
      method: 'POST',
      url: '/api/v1/admin/exams/assessments',
      headers: {
        cookie: viewer.cookieHeader,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        courseId: COURSE_TALLY_ID,
        title: 'Unauthorized Exam',
        assessmentType: 'FINAL_EXAM',
        durationMinutes: 30,
        passingPercentage: 33,
        maxAttempts: 2,
        questionCount: 2,
        isPublished: true,
      },
    });
    expect(viewerCreate.statusCode).toBe(403);

    // OWNER creates 2 questions and a published assessment
    for (let i = 1; i <= 2; i += 1) {
      const qRes = await server.inject({
        method: 'POST',
        url: '/api/v1/admin/exams/questions',
        headers: {
          cookie: owner.cookieHeader,
          origin: ADMIN_ORIGIN,
        },
        payload: {
          courseId: COURSE_TALLY_ID,
          moduleNumber: 1,
          questionText: `TallyPrime GST Question ${i}: Which return reports outward supplies?`,
          options: ['GSTR-1', 'GSTR-2B', 'GSTR-4', 'GSTR-9C'],
          correctOptionIndex: 0,
          marks: 5,
          explanation: 'GSTR-1 reports monthly/quarterly outward supplies.',
          difficulty: 'MEDIUM',
          isActive: true,
        },
      });
      expect(qRes.statusCode).toBe(201);
    }

    const assessRes = await server.inject({
      method: 'POST',
      url: '/api/v1/admin/exams/assessments',
      headers: {
        cookie: owner.cookieHeader,
        origin: ADMIN_ORIGIN,
      },
      payload: {
        courseId: COURSE_TALLY_ID,
        title: 'TallyPrime Final Certification Exam',
        assessmentType: 'FINAL_EXAM',
        durationMinutes: 15,
        passingPercentage: 33,
        maxAttempts: 2,
        questionCount: 2,
        isPublished: true,
      },
    });
    expect(assessRes.statusCode).toBe(201);

    const auditEvent = auditRepo.entries.find(
      (e) => e.action === 'exam.assessment_created'
    );
    expect(auditEvent).toBeTruthy();
    expect(auditEvent?.outcome).toBe('success');
  });

  it('never leaks answer keys on exam start, auto-grades server-side, enforces duration & maxAttempts, and logs attempt audit', async () => {
    const { app: server, auditRepo, harness } = await setupApp();

    const q1 = await harness.examsRepo.createQuestion({
      courseId: COURSE_TALLY_ID,
      moduleNumber: 1,
      questionText: 'Shortcut to open Payment Voucher in TallyPrime?',
      options: ['F4', 'F5', 'F6', 'F8'],
      correctOptionIndex: 1,
      marks: 10,
      explanation: 'F5 opens Payment Voucher.',
      difficulty: 'EASY',
      isActive: true,
    });
    const q2 = await harness.examsRepo.createQuestion({
      courseId: COURSE_TALLY_ID,
      moduleNumber: 1,
      questionText: 'Shortcut to open Sales Voucher in TallyPrime?',
      options: ['F5', 'F6', 'F8', 'F9'],
      correctOptionIndex: 2,
      marks: 10,
      explanation: 'F8 opens Sales Voucher.',
      difficulty: 'EASY',
      isActive: true,
    });
    const assessment = await harness.examsRepo.createAssessment({
      courseId: COURSE_TALLY_ID,
      title: 'TallyPrime Shortcuts Certification',
      assessmentType: 'FINAL_EXAM',
      durationMinutes: 10,
      passingPercentage: 33,
      maxAttempts: 2,
      questionCount: 2,
      isPublished: true,
      createdBy: crypto.randomUUID(),
    });

    // 1. Start attempt 1 — verify zero answer-key or explanation leak
    const start1 = await server.inject({
      method: 'POST',
      url: `/api/v1/student/exams/${assessment.id}/start`,
      headers: { authorization: 'Bearer token-neha' },
      payload: {},
    });
    expect(start1.statusCode).toBe(201);
    const rawStartBody = start1.body;
    expect(rawStartBody).not.toContain('correctOptionIndex');
    expect(rawStartBody).not.toContain('F5 opens Payment Voucher');
    const started1 = start1.json().attempt as StartedStudentExamAttemptDto;
    expect(started1.questions).toHaveLength(2);

    // 2. Submit attempt 1 with 0% (both wrong) -> fails (<33%)
    const submit1 = await server.inject({
      method: 'POST',
      url: `/api/v1/student/exams/${assessment.id}/submit`,
      headers: { authorization: 'Bearer token-neha' },
      payload: {
        attemptId: started1.attemptId,
        answers: { [q1.id]: 0, [q2.id]: 0 },
      },
    });
    expect(submit1.statusCode).toBe(200);
    const res1 = submit1.json().result as SubmittedStudentExamResultDto;
    expect(res1.scoreObtained).toBe(0);
    expect(res1.percentage).toBe(0);
    expect(res1.passed).toBe(false);
    expect(res1.grade).toBe('F');

    // Duplicate submission blocked
    const dupSubmit = await server.inject({
      method: 'POST',
      url: `/api/v1/student/exams/${assessment.id}/submit`,
      headers: { authorization: 'Bearer token-neha' },
      payload: {
        attemptId: started1.attemptId,
        answers: { [q1.id]: 1, [q2.id]: 2 },
      },
    });
    expect(dupSubmit.statusCode).toBe(409);
    expect(dupSubmit.json().error.code).toBe('ATTEMPT_ALREADY_SUBMITTED');

    // 3. Start attempt 2 and test duration expiry enforcement
    const start2 = await server.inject({
      method: 'POST',
      url: `/api/v1/student/exams/${assessment.id}/start`,
      headers: { authorization: 'Bearer token-neha' },
      payload: {},
    });
    expect(start2.statusCode).toBe(201);
    const started2 = start2.json().attempt as StartedStudentExamAttemptDto;

    // Advance clock past 10 minutes + 60s grace
    currentNow = new Date(currentNow.getTime() + 12 * 60_000);
    const expiredSubmit = await server.inject({
      method: 'POST',
      url: `/api/v1/student/exams/${assessment.id}/submit`,
      headers: { authorization: 'Bearer token-neha' },
      payload: {
        attemptId: started2.attemptId,
        answers: { [q1.id]: 1, [q2.id]: 2 },
      },
    });
    expect(expiredSubmit.statusCode).toBe(409);
    expect(expiredSubmit.json().error.code).toBe('EXAM_DURATION_EXPIRED');

    // Reset clock within attempt 2 window and submit passing 100%
    currentNow = new Date('2026-11-25T10:05:00.000Z');
    const submit2 = await server.inject({
      method: 'POST',
      url: `/api/v1/student/exams/${assessment.id}/submit`,
      headers: { authorization: 'Bearer token-neha' },
      payload: {
        attemptId: started2.attemptId,
        answers: { [q1.id]: 1, [q2.id]: 2 },
      },
    });
    expect(submit2.statusCode).toBe(200);
    const res2 = submit2.json().result as SubmittedStudentExamResultDto;
    expect(res2.scoreObtained).toBe(20);
    expect(res2.percentage).toBe(100);
    expect(res2.passed).toBe(true);
    expect(res2.grade).toBe('A');

    // 4. Attempt 3 blocked because maxAttempts = 2
    const start3 = await server.inject({
      method: 'POST',
      url: `/api/v1/student/exams/${assessment.id}/start`,
      headers: { authorization: 'Bearer token-neha' },
      payload: {},
    });
    expect(start3.statusCode).toBe(409);
    expect(start3.json().error.code).toBe('MAX_ATTEMPTS_EXCEEDED');

    // Audit recorded both submitted attempts
    const attemptAudits = auditRepo.entries.filter(
      (e) => e.action === 'exam.attempt_submitted'
    );
    expect(attemptAudits).toHaveLength(2);
  });

  it('enforces exam pass (>=33%), fee clearance / OWNER-only override, controlled revocation, and strictly zero-PII public /verify API', async () => {
    const { app: server, auditRepo, harness, owner, courseManager } =
      await setupApp();

    // Seed CAE question + published final exam for Saurabh (who has ₹4,000 unpaid dues)
    const qCae = await harness.examsRepo.createQuestion({
      courseId: COURSE_CAE_ID,
      moduleNumber: 1,
      questionText: 'What is the Golden Rule for Nominal Accounts?',
      options: [
        'Debit all expenses and losses, credit all incomes and gains',
        'Debit what comes in',
        'Debit the receiver',
        'None of the above',
      ],
      correctOptionIndex: 0,
      marks: 10,
      difficulty: 'EASY',
      isActive: true,
    });
    const caeExam = await harness.examsRepo.createAssessment({
      courseId: COURSE_CAE_ID,
      title: 'CAE Final Examination',
      assessmentType: 'FINAL_EXAM',
      durationMinutes: 20,
      passingPercentage: 33,
      maxAttempts: 2,
      questionCount: 1,
      isPublished: true,
      createdBy: owner.userId,
    });

    // 1. Attempting issuance BEFORE student passes exam MUST fail with EXAM_CRITERIA_NOT_MET
    const failBeforeExam = await server.inject({
      method: 'POST',
      url: '/api/v1/admin/certificates/issue',
      headers: { cookie: owner.cookieHeader, origin: ADMIN_ORIGIN },
      payload: {
        studentId: STUDENT_DUES_ID,
        enrollmentId: ENROLLMENT_DUES_ID,
      },
    });
    expect(failBeforeExam.statusCode).toBe(409);
    expect(failBeforeExam.json().error.code).toBe('EXAM_CRITERIA_NOT_MET');

    // 2. Saurabh passes CAE exam with 100%
    const startRes = await server.inject({
      method: 'POST',
      url: `/api/v1/student/exams/${caeExam.id}/start`,
      headers: { authorization: 'Bearer token-saurabh' },
      payload: {},
    });
    const attemptId = startRes.json().attempt.attemptId as string;
    const submitRes = await server.inject({
      method: 'POST',
      url: `/api/v1/student/exams/${caeExam.id}/submit`,
      headers: { authorization: 'Bearer token-saurabh' },
      payload: { attemptId, answers: { [qCae.id]: 0 } },
    });
    expect(submitRes.statusCode).toBe(200);
    expect(submitRes.json().result.passed).toBe(true);

    // 3. Issuance WITHOUT fee override fails because Saurabh has ₹4,000 dues
    const unpaidBlocked = await server.inject({
      method: 'POST',
      url: '/api/v1/admin/certificates/issue',
      headers: { cookie: owner.cookieHeader, origin: ADMIN_ORIGIN },
      payload: {
        studentId: STUDENT_DUES_ID,
        enrollmentId: ENROLLMENT_DUES_ID,
      },
    });
    expect(unpaidBlocked.statusCode).toBe(409);
    expect(unpaidBlocked.json().error.code).toBe('UNPAID_DUES_BLOCKED');

    // 4. Non-OWNER (COURSE_MANAGER) attempting fee override is rejected with 403
    const nonOwnerOverride = await server.inject({
      method: 'POST',
      url: '/api/v1/admin/certificates/issue',
      headers: { cookie: courseManager.cookieHeader, origin: ADMIN_ORIGIN },
      payload: {
        studentId: STUDENT_DUES_ID,
        enrollmentId: ENROLLMENT_DUES_ID,
        ownerFeeOverride: true,
        ownerFeeOverrideReason: 'Approved scholarship adjustment for placement drive.',
      },
    });
    expect(nonOwnerOverride.statusCode).toBe(403);
    expect(nonOwnerOverride.json().error.code).toBe('OWNER_OVERRIDE_REQUIRED');

    // 5. OWNER succeeds with explicit audit-logged override reason
    const issuedRes = await server.inject({
      method: 'POST',
      url: '/api/v1/admin/certificates/issue',
      headers: { cookie: owner.cookieHeader, origin: ADMIN_ORIGIN },
      payload: {
        studentId: STUDENT_DUES_ID,
        enrollmentId: ENROLLMENT_DUES_ID,
        ownerFeeOverride: true,
        ownerFeeOverrideReason: 'Director approved placement drive fee deferral.',
      },
    });
    expect(issuedRes.statusCode).toBe(201);
    const cert = issuedRes.json().certificate as CertificateDetailDto;
    expect(cert.certificateNumber).toBe('EE-CERT-2026-00001');
    expect(cert.grade).toBe('A');
    expect(cert.feeOverrideByOwner).toBe(true);

    // Audit recorded certificate.issued
    const issueAudit = auditRepo.entries.find(
      (e) => e.action === 'certificate.issued'
    );
    expect(issueAudit).toBeTruthy();
    expect(issueAudit?.metadata?.feeOverrideByOwner).toBe(true);

    // 6. Student Portal lists the issued certificate
    const studentCertsRes = await server.inject({
      method: 'GET',
      url: '/api/v1/student/certificates',
      headers: { authorization: 'Bearer token-saurabh' },
    });
    expect(studentCertsRes.statusCode).toBe(200);
    expect(studentCertsRes.json().certificates).toHaveLength(1);
    expect(studentCertsRes.json().certificates[0].certificateNumber).toBe(
      'EE-CERT-2026-00001'
    );

    // 7. Public /verify returns VALID with ZERO PII
    const verifyValid = await server.inject({
      method: 'GET',
      url: `/api/v1/public/verify/${cert.certificateNumber}`,
    });
    expect(verifyValid.statusCode).toBe(200);
    const verifyValidJson = verifyValid.json();
    expect(verifyValidJson.found).toBe(true);
    expect(verifyValidJson.status).toBe('VALID');
    expect(verifyValidJson.certificate.studentName).toBe('Saurabh Pandey');
    expect(verifyValidJson.certificate.grade).toBe('A');
    expect(verifyValidJson.certificate.result).toBe('PASS');

    // STRICT ZERO-PII ASSERTIONS
    const rawVerifyText = verifyValid.body;
    expect(rawVerifyText).not.toContain('9839009988');
    expect(rawVerifyText).not.toContain('saurabh.pandey.private@example.com');
    expect(rawVerifyText).not.toContain('Nichibagh');
    expect(rawVerifyText).not.toContain(STUDENT_DUES_ID);
    expect(rawVerifyText).not.toContain(ENROLLMENT_DUES_ID);
    expect(rawVerifyText).not.toContain('balanceDue');
    expect(rawVerifyText).not.toContain('feeOverride');

    // 8. Controlled Revocation -> immediately reflected as REVOKED on public /verify
    const revokeRes = await server.inject({
      method: 'POST',
      url: `/api/v1/admin/certificates/${cert.id}/revoke`,
      headers: { cookie: owner.cookieHeader, origin: ADMIN_ORIGIN },
      payload: {
        revocationReason: 'Academic integrity review confirmed unauthorized assistance.',
      },
    });
    expect(revokeRes.statusCode).toBe(200);
    expect(revokeRes.json().certificate.status).toBe('REVOKED');

    const revokeAudit = auditRepo.entries.find(
      (e) => e.action === 'certificate.revoked'
    );
    expect(revokeAudit).toBeTruthy();

    const verifyRevoked = await server.inject({
      method: 'GET',
      url: `/api/v1/public/verify/${cert.certificateNumber}`,
    });
    expect(verifyRevoked.statusCode).toBe(200);
    expect(verifyRevoked.json().status).toBe('REVOKED');
    expect(verifyRevoked.json().certificate.revocationReason).toContain(
      'Academic integrity'
    );

    // 9. Unknown certificate returns NOT_FOUND cleanly
    const verifyNotFound = await server.inject({
      method: 'GET',
      url: '/api/v1/public/verify/EE-CERT-2026-99999',
    });
    expect(verifyNotFound.statusCode).toBe(200);
    expect(verifyNotFound.json()).toEqual({
      found: false,
      status: 'NOT_FOUND',
      certificate: null,
    });
  });

  it('supports Zod-validated bulk MCQ import via Excel/CSV batch API with RBAC enforcement and audit logging', async () => {
    const { app: server, auditRepo, owner, viewer } = await setupApp();

    // VIEWER cannot bulk import questions (403)
    const viewerAttempt = await server.inject({
      method: 'POST',
      url: '/api/v1/admin/exams/questions/bulk-import',
      headers: { cookie: viewer.cookieHeader, origin: ADMIN_ORIGIN },
      payload: {
        sourceFileType: 'xlsx',
        rows: [
          {
            courseCode: 'EE-MASTER-08',
            moduleNumber: 1,
            questionText: 'Unauthorized bulk MCQ question text here?',
            optionA: 'Opt A',
            optionB: 'Opt B',
            optionC: 'Opt C',
            optionD: 'Opt D',
            correctOption: 'A',
          },
        ],
      },
    });
    expect(viewerAttempt.statusCode).toBe(403);

    // OWNER imports valid rows + 1 unknown course row -> partial skip & 201 summary
    const importRes = await server.inject({
      method: 'POST',
      url: '/api/v1/admin/exams/questions/bulk-import',
      headers: { cookie: owner.cookieHeader, origin: ADMIN_ORIGIN },
      payload: {
        sourceFileType: 'xlsx',
        rows: [
          {
            courseCode: 'EE-MASTER-08',
            moduleNumber: 2,
            questionText: 'Which GST ledger applies to interstate sales in TallyPrime?',
            optionA: 'CGST',
            optionB: 'IGST',
            optionC: 'SGST',
            optionD: 'Cess',
            correctOption: 'B',
            marks: 2,
            difficulty: 'MEDIUM',
            explanation: 'Interstate taxable outward supply attracts IGST.',
          },
          {
            slug: 'cae',
            moduleNumber: 1,
            questionText: 'Which accounting principle separates business entity from owner?',
            options: [
              'Business Entity Concept',
              'Conservatism',
              'Materiality',
              'Matching',
            ],
            correctOptionIndex: 0,
            marks: 4,
            difficulty: 'EASY',
          },
          {
            courseCode: 'EE-UNKNOWN-99',
            moduleNumber: 1,
            questionText: 'This row targets an unknown course code and should skip.',
            optionA: 'A',
            optionB: 'B',
            optionC: 'C',
            optionD: 'D',
            correctOption: 'C',
          },
        ],
      },
    });
    expect(importRes.statusCode).toBe(201);
    const body = importRes.json();
    expect(body.importedCount).toBe(2);
    expect(body.skippedCount).toBe(1);
    expect(body.questions).toHaveLength(2);
    expect(body.errors).toHaveLength(1);

    const bulkAudit = auditRepo.entries.find(
      (e) => e.action === 'exam.questions_bulk_imported'
    );
    expect(bulkAudit).toBeTruthy();
    expect(bulkAudit?.metadata).toMatchObject({
      importedCount: 2,
      skippedCount: 1,
      courseCount: 2,
      sourceFileType: 'xlsx',
    });
  });
});

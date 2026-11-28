import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, like, sql } from 'drizzle-orm';
import type { MasterAdminDb, MasterAdminTransaction } from '../db/client.js';
import { studentAttendanceRecords } from '../db/schema/academics.js';
import { adminUsers } from '../db/schema/admin.js';
import { courses } from '../db/schema/courses.js';
import {
  admissions,
  courseEnrollments,
  students,
  type DigitalAccessStatus,
} from '../db/schema/crm.js';
import { assessmentAttempts, assessments } from '../db/schema/exams.js';
import { studentFeePlans, studentProfiles } from '../db/schema/finance.js';
import {
  lmsAssignments,
  lmsAssignmentSubmissions,
  lmsCourseModules,
  lmsDrmDeviceBindings,
  lmsLessonProgress,
  lmsLessons,
  lmsStudyMaterials,
  type LmsAssignmentSubmissionStatus,
  type LmsLessonContentType,
  type LmsLessonProgressStatus,
  type LmsLicenseTier,
  type LmsStudyMaterialResourceType,
} from '../db/schema/lms.js';
import type { ReconciledModuleExamRecord } from '../crm/reconciledRegister.js';
import {
  evaluateCourseModuleProgression,
  type ProgressionAssessmentInput,
  type ProgressionAttemptInput,
} from '../exams/moduleProgression.js';
import { DEFAULT_DRM_MAX_DEVICES } from './lmsDrmService.js';
import {
  generateAssignmentCode,
  generateMaterialCode,
} from './lmsValidation.js';

/**
 * EMPOWER EDUCARE — PHASE 6.0 STUDENT LMS REPOSITORY
 *
 * Implements both Drizzle PostgreSQL persistence and a deterministic in-memory
 * repository with full interface parity for automated testing without a live DB.
 *
 * Key invariants enforced in both Drizzle and In-Memory implementations:
 * - Course-enrolment & digital-access validation (`digital_access_granted` &
 *   `digital_access_status = 'ACTIVE'` & unexpired `access_valid_until`) before
 *   exposing course curriculum, lessons, view-only materials, progress updates,
 *   or assignment submissions to students.
 * - Only published modules/lessons/assignments and active study materials are
 *   surfaced in the Student Portal.
 * - Grading enforces `marks_awarded <= assignment.max_marks`.
 * - Upsert on `(student_id, lesson_id)` calculates live completion percentages
 *   against published lessons in the course.
 */

export class LmsRepositoryError extends Error {
  readonly statusCode: 400 | 401 | 403 | 404 | 409;
  readonly code: string;

  constructor(
    statusCode: 400 | 401 | 403 | 404 | 409,
    code: string,
    message: string
  ) {
    super(message);
    this.name = 'LmsRepositoryError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface PaginatedLmsResult<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface StudentIdentityDto {
  readonly studentId: string;
  readonly studentCode: string;
  readonly fullName: string;
  readonly email: string | null;
  readonly mobile: string;
}

export interface LmsCourseOverviewItemDto {
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly moduleCount: number;
  readonly publishedModuleCount: number;
  readonly lessonCount: number;
  readonly publishedLessonCount: number;
  readonly materialCount: number;
  readonly assignmentCount: number;
  readonly pendingSubmissionsCount: number;
  readonly activeLearnersCount: number;
}

export interface LmsLessonDto {
  readonly id: string;
  readonly moduleId: string;
  readonly courseId: string;
  readonly lessonNumber: number;
  readonly title: string;
  readonly contentType: LmsLessonContentType;
  readonly summary: string | null;
  readonly bodyMarkdown: string | null;
  readonly videoEmbedUrl: string | null;
  readonly durationMinutes: number;
  readonly isPreview: boolean;
  readonly isPublished: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LmsModuleDto {
  readonly id: string;
  readonly courseId: string;
  readonly moduleNumber: number;
  readonly title: string;
  readonly description: string | null;
  readonly isPublished: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly lessons: readonly LmsLessonDto[];
}

export interface LmsStudyMaterialDto {
  readonly id: string;
  readonly materialCode: string;
  readonly courseId: string;
  readonly moduleId: string | null;
  readonly moduleTitle: string | null;
  readonly title: string;
  readonly resourceType: LmsStudyMaterialResourceType;
  readonly viewOnlyUrl: string;
  readonly versionLabel: string;
  readonly licenseTier: LmsLicenseTier;
  readonly allowOfflineVault: boolean;
  readonly allowAuthorizedPrint: boolean;
  readonly maxDevices: number;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LmsDrmDeviceDto {
  readonly id: string;
  readonly studentId: string;
  readonly deviceIdMasked: string;
  readonly deviceLabel: string;
  readonly userAgentSummary: string | null;
  readonly registeredAt: string;
  readonly lastSeenAt: string;
  readonly isActive: boolean;
}

export interface LmsDrmDeviceSummaryDto {
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly maxDevices: number;
  readonly activeDeviceCount: number;
  readonly devices: readonly LmsDrmDeviceDto[];
}

export interface LmsDrmDeviceRegistrationResultDto {
  readonly device: LmsDrmDeviceDto;
  readonly activeDeviceCount: number;
  readonly maxDevices: number;
  readonly newlyRegistered: boolean;
}

export interface LmsDrmResetResultDto {
  readonly studentId: string;
  readonly studentCode: string;
  readonly revokedCount: number;
  readonly resetAt: string;
}

export interface AuthorizedDrmMaterialContextDto {
  readonly material: LmsStudyMaterialDto;
  readonly courseTitle: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly mobile: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly accessValidUntil: Date | null;
  readonly activeDeviceCount: number;
  readonly maxDevices: number;
}

export interface LmsAssignmentDto {
  readonly id: string;
  readonly assignmentCode: string;
  readonly courseId: string;
  readonly moduleId: string | null;
  readonly moduleTitle: string | null;
  readonly title: string;
  readonly instructions: string;
  readonly maxMarks: number;
  readonly passingMarks: number;
  readonly dueDaysFromEnrolment: number | null;
  readonly isPublished: boolean;
  readonly submissionCount: number;
  readonly pendingReviewCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AdminLmsCourseCurriculumDto {
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly modules: readonly LmsModuleDto[];
  readonly studyMaterials: readonly LmsStudyMaterialDto[];
  readonly assignments: readonly LmsAssignmentDto[];
}

export interface LmsAssignmentSubmissionDto {
  readonly id: string;
  readonly assignmentId: string;
  readonly assignmentCode: string;
  readonly assignmentTitle: string;
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly maxMarks: number;
  readonly passingMarks: number;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly submissionText: string;
  readonly attachmentRef: string | null;
  readonly status: LmsAssignmentSubmissionStatus;
  readonly marksAwarded: number | null;
  readonly passed: boolean | null;
  readonly facultyFeedback: string | null;
  readonly gradedBy: string | null;
  readonly gradedByLabel: string | null;
  readonly submittedAt: string;
  readonly gradedAt: string | null;
  readonly updatedAt: string;
}

export interface StudentResumeLearningDto {
  readonly courseId: string;
  readonly courseTitle: string;
  readonly moduleId: string;
  readonly moduleTitle: string;
  readonly lessonId: string;
  readonly lessonTitle: string;
  readonly contentType: LmsLessonContentType;
  readonly watchSeconds: number;
  readonly status: LmsLessonProgressStatus;
}

export interface StudentDashboardCourseCardDto {
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: string;
  readonly batchCode: string | null;
  readonly digitalAccessStatus: DigitalAccessStatus;
  readonly digitalAccessGranted: boolean;
  readonly accessValidUntil: string | null;
  readonly totalPublishedLessons: number;
  readonly completedLessons: number;
  readonly completionPercent: number;
  readonly pendingAssignmentsCount: number;
  readonly gradedAssignmentsCount: number;
  readonly nextLesson: StudentResumeLearningDto | null;
}

export interface StudentDashboardSummaryDto {
  readonly student: StudentIdentityDto;
  readonly kpis: {
    readonly enrolledActiveCoursesCount: number;
    readonly overallCompletionPercent: number;
    readonly completedLessonsCount: number;
    readonly totalPublishedLessonsCount: number;
    readonly pendingAssignmentsCount: number;
    readonly attendancePercent: number;
    readonly attendedSessions: number;
    readonly totalAttendanceSessions: number;
    readonly totalFeeNetPayableInr: number;
    readonly totalFeePaidInr: number;
    readonly totalFeeBalanceDueInr: number;
  };
  readonly resumeLearning: StudentResumeLearningDto | null;
  readonly enrolledCourses: readonly StudentDashboardCourseCardDto[];
}

export interface StudentCoursePlayerLessonDto {
  readonly id: string;
  readonly moduleId: string;
  readonly lessonNumber: number;
  readonly title: string;
  readonly contentType: LmsLessonContentType;
  readonly summary: string | null;
  readonly bodyMarkdown: string | null;
  readonly videoEmbedUrl: string | null;
  readonly durationMinutes: number;
  readonly isPreview: boolean;
  readonly progress: {
    readonly status: LmsLessonProgressStatus;
    readonly watchSeconds: number;
    readonly completedAt: string | null;
    readonly updatedAt: string | null;
  };
}

export interface StudentCoursePlayerModuleDto {
  readonly id: string;
  readonly moduleNumber: number;
  readonly title: string;
  readonly description: string | null;
  readonly completedLessons: number;
  readonly totalLessons: number;
  readonly locked?: boolean;
  readonly lockReason?: string | null;
  readonly practicalSubmitted?: boolean;
  readonly moduleTestPassed?: boolean;
  readonly lessons: readonly StudentCoursePlayerLessonDto[];
}

export interface StudentCoursePlayerAssignmentDto {
  readonly id: string;
  readonly assignmentCode: string;
  readonly moduleId: string | null;
  readonly moduleTitle: string | null;
  readonly title: string;
  readonly instructions: string;
  readonly maxMarks: number;
  readonly passingMarks: number;
  readonly dueDaysFromEnrolment: number | null;
  readonly submission: {
    readonly id: string;
    readonly status: LmsAssignmentSubmissionStatus;
    readonly submissionText: string;
    readonly attachmentRef: string | null;
    readonly marksAwarded: number | null;
    readonly passed: boolean | null;
    readonly facultyFeedback: string | null;
    readonly submittedAt: string;
    readonly gradedAt: string | null;
  } | null;
}

export interface StudentCoursePlayerDto {
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: string;
  readonly batchCode: string | null;
  readonly digitalAccessStatus: DigitalAccessStatus;
  readonly digitalAccessGranted: boolean;
  readonly accessValidUntil: string | null;
  readonly totalPublishedLessons: number;
  readonly completedLessons: number;
  readonly completionPercent: number;
  readonly modules: readonly StudentCoursePlayerModuleDto[];
  readonly studyMaterials: readonly LmsStudyMaterialDto[];
  readonly assignments: readonly StudentCoursePlayerAssignmentDto[];
}

export interface StudentLessonProgressResultDto {
  readonly id: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly courseId: string;
  readonly lessonId: string;
  readonly status: LmsLessonProgressStatus;
  readonly watchSeconds: number;
  readonly completedAt: string | null;
  readonly updatedAt: string;
  readonly completedLessons: number;
  readonly totalPublishedLessons: number;
  readonly courseCompletionPercent: number;
  readonly newlyCompleted: boolean;
}

export interface LmsRepository {
  findStudentById(studentId: string): Promise<StudentIdentityDto | null>;
  findStudentByEmail(email: string): Promise<StudentIdentityDto | null>;
  findStudentByCode(studentCode: string): Promise<StudentIdentityDto | null>;

  // Admin LMS Operations
  listAdminLmsCourses(params: {
    readonly page: number;
    readonly pageSize: number;
    readonly search?: string;
  }): Promise<PaginatedLmsResult<LmsCourseOverviewItemDto>>;

  getAdminCourseCurriculum(
    courseId: string
  ): Promise<AdminLmsCourseCurriculumDto | null>;

  createModule(input: {
    readonly courseId: string;
    readonly moduleNumber: number;
    readonly title: string;
    readonly description?: string | null;
    readonly isPublished: boolean;
    readonly now: Date;
    readonly onAudit?: (
      meta: { readonly module: LmsModuleDto; readonly courseCode: string },
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<LmsModuleDto>;

  updateModule(input: {
    readonly moduleId: string;
    readonly moduleNumber?: number;
    readonly title?: string;
    readonly description?: string | null;
    readonly isPublished?: boolean;
    readonly now: Date;
    readonly onAudit?: (
      module: LmsModuleDto,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<LmsModuleDto>;

  createLesson(input: {
    readonly moduleId: string;
    readonly lessonNumber: number;
    readonly title: string;
    readonly contentType: LmsLessonContentType;
    readonly summary?: string | null;
    readonly bodyMarkdown?: string | null;
    readonly videoEmbedUrl?: string | null;
    readonly durationMinutes: number;
    readonly isPreview: boolean;
    readonly isPublished: boolean;
    readonly now: Date;
    readonly onAudit?: (
      lesson: LmsLessonDto,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<LmsLessonDto>;

  updateLesson(input: {
    readonly lessonId: string;
    readonly lessonNumber?: number;
    readonly title?: string;
    readonly contentType?: LmsLessonContentType;
    readonly summary?: string | null;
    readonly bodyMarkdown?: string | null;
    readonly videoEmbedUrl?: string | null;
    readonly durationMinutes?: number;
    readonly isPreview?: boolean;
    readonly isPublished?: boolean;
    readonly now: Date;
    readonly onAudit?: (
      lesson: LmsLessonDto,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<LmsLessonDto>;

  createStudyMaterial(input: {
    readonly courseId: string;
    readonly moduleId?: string | null;
    readonly materialCode?: string;
    readonly title: string;
    readonly resourceType: LmsStudyMaterialResourceType;
    readonly viewOnlyUrl: string;
    readonly versionLabel: string;
    readonly licenseTier?: LmsLicenseTier;
    readonly allowOfflineVault?: boolean;
    readonly allowAuthorizedPrint?: boolean;
    readonly maxDevices?: number;
    readonly isActive: boolean;
    readonly now: Date;
    readonly onAudit?: (
      material: LmsStudyMaterialDto,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<LmsStudyMaterialDto>;

  updateStudyMaterial(input: {
    readonly materialId: string;
    readonly moduleId?: string | null;
    readonly title?: string;
    readonly resourceType?: LmsStudyMaterialResourceType;
    readonly viewOnlyUrl?: string;
    readonly versionLabel?: string;
    readonly licenseTier?: LmsLicenseTier;
    readonly allowOfflineVault?: boolean;
    readonly allowAuthorizedPrint?: boolean;
    readonly maxDevices?: number;
    readonly isActive?: boolean;
    readonly now: Date;
    readonly onAudit?: (
      material: LmsStudyMaterialDto,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<LmsStudyMaterialDto>;

  createAssignment(input: {
    readonly courseId: string;
    readonly moduleId?: string | null;
    readonly assignmentCode?: string;
    readonly title: string;
    readonly instructions: string;
    readonly maxMarks: number;
    readonly passingMarks: number;
    readonly dueDaysFromEnrolment?: number | null;
    readonly isPublished: boolean;
    readonly now: Date;
  }): Promise<LmsAssignmentDto>;

  updateAssignment(input: {
    readonly assignmentId: string;
    readonly moduleId?: string | null;
    readonly title?: string;
    readonly instructions?: string;
    readonly maxMarks?: number;
    readonly passingMarks?: number;
    readonly dueDaysFromEnrolment?: number | null;
    readonly isPublished?: boolean;
    readonly now: Date;
  }): Promise<LmsAssignmentDto>;

  listAssignmentSubmissions(params: {
    readonly page: number;
    readonly pageSize: number;
    readonly courseId?: string;
    readonly assignmentId?: string;
    readonly status?: LmsAssignmentSubmissionStatus;
    readonly search?: string;
  }): Promise<PaginatedLmsResult<LmsAssignmentSubmissionDto>>;

  gradeAssignmentSubmission(input: {
    readonly submissionId: string;
    readonly status: 'GRADED' | 'RESUBMIT_REQUIRED';
    readonly marksAwarded?: number | null;
    readonly facultyFeedback: string;
    readonly gradedByUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      submission: LmsAssignmentSubmissionDto,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<LmsAssignmentSubmissionDto>;

  // Student Portal Operations
  getStudentDashboard(params: {
    readonly studentId: string;
    readonly now: Date;
  }): Promise<StudentDashboardSummaryDto>;

  getStudentCoursePlayer(params: {
    readonly studentId: string;
    readonly courseId: string;
    readonly now: Date;
  }): Promise<StudentCoursePlayerDto>;

  listStudentCourseMaterials(params: {
    readonly studentId: string;
    readonly courseId: string;
    readonly now: Date;
  }): Promise<readonly LmsStudyMaterialDto[]>;

  upsertStudentLessonProgress(input: {
    readonly studentId: string;
    readonly lessonId: string;
    readonly status: LmsLessonProgressStatus;
    readonly watchSeconds: number;
    readonly now: Date;
    readonly onAudit?: (
      result: StudentLessonProgressResultDto,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<StudentLessonProgressResultDto>;

  submitStudentAssignment(input: {
    readonly studentId: string;
    readonly assignmentId: string;
    readonly submissionText: string;
    readonly attachmentRef?: string | null;
    readonly now: Date;
  }): Promise<LmsAssignmentSubmissionDto>;

  // Phase 8.0 Dual-Tier DRM & Device Binding Operations
  registerDrmDevice(input: {
    readonly studentId: string;
    readonly deviceFingerprint: string;
    readonly deviceLabel: string;
    readonly userAgentSummary?: string | null;
    readonly maxDevices?: number;
    readonly now: Date;
  }): Promise<LmsDrmDeviceRegistrationResultDto>;

  listStudentDrmDevices(studentId: string): Promise<LmsDrmDeviceSummaryDto>;

  resetStudentDrmDevices(input: {
    readonly studentId: string;
    readonly reason?: string | null;
    readonly now: Date;
    readonly onAudit?: (
      result: LmsDrmResetResultDto,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<LmsDrmResetResultDto>;

  getAuthorizedMaterialForDrm(input: {
    readonly studentId: string;
    readonly materialId: string;
    readonly deviceFingerprint: string;
    readonly deviceLabel?: string;
    readonly userAgentSummary?: string | null;
    readonly now: Date;
  }): Promise<AuthorizedDrmMaterialContextDto>;
}

function maskDeviceFingerprint(fp: string): string {
  const clean = fp.trim();
  if (clean.length <= 8) return `DEV-${clean.slice(-4).toUpperCase()}`;
  return `${clean.slice(0, 4).toUpperCase()}••••${clean.slice(-4).toUpperCase()}`;
}

function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; cause?: { code?: unknown } };
  return record.code === '23505' || record.cause?.code === '23505';
}

function computePercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.min(100, Math.round((numerator / denominator) * 100));
}

function isDigitalAccessActive(
  digitalAccessStatus: DigitalAccessStatus,
  accessValidUntil: Date | null,
  now: Date,
  digitalAccessGrantedFlag?: boolean
): boolean {
  if (digitalAccessGrantedFlag === false) return false;
  if (digitalAccessStatus !== 'ACTIVE') return false;
  if (accessValidUntil && accessValidUntil.getTime() < now.getTime()) {
    return false;
  }
  return true;
}

function parseCodeSeq(code: string, prefix: string): number {
  const suffix = code.slice(prefix.length);
  const num = Number.parseInt(suffix, 10);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

// =============================================================================
// DRIZZLE POSTGRESQL IMPLEMENTATION
// =============================================================================

function requireRow<T>(row: T | undefined, label: string): T {
  if (!row) {
    throw new Error(`Expected database row for ${label}, received empty result.`);
  }
  return row;
}

function mergeModuleExamRecords(
  existingRecords: readonly ReconciledModuleExamRecord[] | null | undefined,
  nextRecord: ReconciledModuleExamRecord
): {
  readonly records: ReconciledModuleExamRecord[];
  readonly overallPercentage: number | null;
} {
  const current = Array.isArray(existingRecords) ? [...existingRecords] : [];
  const idx = current.findIndex((r) => r.moduleNo === nextRecord.moduleNo);
  if (idx >= 0) {
    current[idx] = nextRecord;
  } else {
    current.push(nextRecord);
  }
  current.sort((a, b) => a.moduleNo - b.moduleNo);

  const gradedRows = current.filter((r) => r.maxMarks > 0 && r.obtainedMarks >= 0 && r.examDate);
  const totalMax = gradedRows.reduce((s, r) => s + r.maxMarks, 0);
  const totalObtained = gradedRows.reduce((s, r) => s + r.obtainedMarks, 0);
  const overallPercentage =
    totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : null;

  return { records: current, overallPercentage };
}

function toIstDateOnly(date: Date): string {
  const ist = new Date(date.getTime() + (5 * 60 + 30) * 60_000);
  return ist.toISOString().slice(0, 10);
}

export function createDrizzleLmsRepository(db: MasterAdminDb): LmsRepository {
  async function syncModuleRecordTx(
    tx: MasterAdminTransaction,
    params: {
      readonly studentId: string;
      readonly courseId: string;
      readonly moduleId: string | null;
      readonly maxMarks: number;
      readonly passingMarks: number;
      readonly status: LmsAssignmentSubmissionStatus;
      readonly marksAwarded: number | null;
      readonly now: Date;
    }
  ): Promise<void> {
    if (!params.moduleId) return;
    const [modRow] = await tx
      .select()
      .from(lmsCourseModules)
      .where(eq(lmsCourseModules.id, params.moduleId))
      .limit(1);
    if (!modRow) return;

    const record: ReconciledModuleExamRecord = {
      moduleNo: modRow.moduleNumber,
      moduleTitle: modRow.title,
      assignmentSubmitted: params.status !== 'RESUBMIT_REQUIRED',
      maxMarks: params.maxMarks,
      obtainedMarks:
        params.status === 'GRADED' && params.marksAwarded !== null
          ? params.marksAwarded
          : 0,
      examDate: params.status === 'GRADED' ? toIstDateOnly(params.now) : null,
      passed:
        params.status === 'GRADED' &&
        params.marksAwarded !== null &&
        params.marksAwarded >= params.passingMarks,
    };

    const [profileRow] = await tx
      .select()
      .from(studentProfiles)
      .where(eq(studentProfiles.studentId, params.studentId))
      .limit(1);

    if (profileRow) {
      const mergedProfile = mergeModuleExamRecords(
        profileRow.moduleExamRecordsJson,
        record
      );
      await tx
        .update(studentProfiles)
        .set({
          moduleExamRecordsJson: [...mergedProfile.records],
          ...(mergedProfile.overallPercentage !== null
            ? { overallPercentage: mergedProfile.overallPercentage }
            : {}),
          updatedAt: params.now,
        })
        .where(eq(studentProfiles.id, profileRow.id));
    } else {
      await tx.insert(studentProfiles).values({
        studentId: params.studentId,
        moduleExamRecordsJson: [record],
        overallPercentage:
          record.examDate && record.maxMarks > 0
            ? Math.round((record.obtainedMarks / record.maxMarks) * 100)
            : null,
        updatedAt: params.now,
      });
    }

    const admissionRows = await tx
      .select()
      .from(admissions)
      .where(
        and(
          eq(admissions.studentId, params.studentId),
          eq(admissions.courseId, params.courseId)
        )
      );
    for (const adm of admissionRows) {
      const mergedAdm = mergeModuleExamRecords(adm.moduleExamRecordsJson, record);
      await tx
        .update(admissions)
        .set({
          moduleExamRecordsJson: [...mergedAdm.records],
          ...(mergedAdm.overallPercentage !== null
            ? { overallPercentage: mergedAdm.overallPercentage }
            : {}),
          updatedAt: params.now,
        })
        .where(eq(admissions.id, adm.id));
    }
  }
  async function nextMaterialCodeTx(
    tx: MasterAdminTransaction,
    year: number
  ): Promise<string> {
    const prefix = `MAT-${year}-`;
    const rows = await tx
      .select({ code: lmsStudyMaterials.materialCode })
      .from(lmsStudyMaterials)
      .where(like(lmsStudyMaterials.materialCode, `${prefix}%`));
    let maxSeq = 0;
    for (const r of rows) {
      maxSeq = Math.max(maxSeq, parseCodeSeq(r.code, prefix));
    }
    return generateMaterialCode(year, maxSeq + 1);
  }

  async function nextAssignmentCodeTx(
    tx: MasterAdminTransaction,
    year: number
  ): Promise<string> {
    const prefix = `ASN-${year}-`;
    const rows = await tx
      .select({ code: lmsAssignments.assignmentCode })
      .from(lmsAssignments)
      .where(like(lmsAssignments.assignmentCode, `${prefix}%`));
    let maxSeq = 0;
    for (const r of rows) {
      maxSeq = Math.max(maxSeq, parseCodeSeq(r.code, prefix));
    }
    return generateAssignmentCode(year, maxSeq + 1);
  }

  async function assertActiveStudentEnrollment(
    executor: MasterAdminDb | MasterAdminTransaction,
    studentId: string,
    courseId: string,
    now: Date
  ) {
    const enrollmentRows = await executor
      .select()
      .from(courseEnrollments)
      .where(
        and(
          eq(courseEnrollments.studentId, studentId),
          eq(courseEnrollments.courseId, courseId)
        )
      )
      .orderBy(desc(courseEnrollments.createdAt));

    const active = enrollmentRows.find((e) =>
      isDigitalAccessActive(e.digitalAccessStatus, e.accessValidUntil, now)
    );
    if (!active) {
      throw new LmsRepositoryError(
        403,
        'DIGITAL_ACCESS_LOCKED',
        'Active digital course access is required to view or interact with this LMS course.'
      );
    }
    return active;
  }

  function mapLessonRow(row: typeof lmsLessons.$inferSelect): LmsLessonDto {
    return {
      id: row.id,
      moduleId: row.moduleId,
      courseId: row.courseId,
      lessonNumber: row.lessonNumber,
      title: row.title,
      contentType: row.contentType,
      summary: row.summary,
      bodyMarkdown: row.bodyMarkdown,
      videoEmbedUrl: row.videoEmbedUrl,
      durationMinutes: row.durationMinutes,
      isPreview: row.isPreview,
      isPublished: row.isPublished,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async function mapSubmissionDto(
    executor: MasterAdminDb | MasterAdminTransaction,
    submissionRow: typeof lmsAssignmentSubmissions.$inferSelect
  ): Promise<LmsAssignmentSubmissionDto> {
    const [assignmentRow] = await executor
      .select()
      .from(lmsAssignments)
      .where(eq(lmsAssignments.id, submissionRow.assignmentId))
      .limit(1);
    const [courseRow] = assignmentRow
      ? await executor
          .select()
          .from(courses)
          .where(eq(courses.id, assignmentRow.courseId))
          .limit(1)
      : [undefined];
    const [studentRow] = await executor
      .select()
      .from(students)
      .where(eq(students.id, submissionRow.studentId))
      .limit(1);
    const [enrollmentRow] = await executor
      .select()
      .from(courseEnrollments)
      .where(eq(courseEnrollments.id, submissionRow.enrollmentId))
      .limit(1);
    const [graderRow] = submissionRow.gradedBy
      ? await executor
          .select()
          .from(adminUsers)
          .where(eq(adminUsers.id, submissionRow.gradedBy))
          .limit(1)
      : [undefined];

    const maxMarks = assignmentRow?.maxMarks ?? 100;
    const passingMarks = assignmentRow?.passingMarks ?? 0;
    const passed =
      submissionRow.status === 'GRADED' && submissionRow.marksAwarded !== null
        ? submissionRow.marksAwarded >= passingMarks
        : null;

    return {
      id: submissionRow.id,
      assignmentId: submissionRow.assignmentId,
      assignmentCode: assignmentRow?.assignmentCode ?? 'UNKNOWN',
      assignmentTitle: assignmentRow?.title ?? 'Assignment',
      courseId: assignmentRow?.courseId ?? '',
      courseCode: courseRow?.courseCode ?? '',
      courseTitle: courseRow?.name ?? 'Course',
      maxMarks,
      passingMarks,
      studentId: submissionRow.studentId,
      studentCode: studentRow?.studentCode ?? '',
      studentName: studentRow?.fullName ?? 'Student',
      enrollmentId: submissionRow.enrollmentId,
      enrollmentCode: enrollmentRow?.enrollmentCode ?? '',
      submissionText: submissionRow.submissionText,
      attachmentRef: submissionRow.attachmentRef,
      status: submissionRow.status,
      marksAwarded: submissionRow.marksAwarded,
      passed,
      facultyFeedback: submissionRow.facultyFeedback,
      gradedBy: submissionRow.gradedBy,
      gradedByLabel: graderRow
        ? graderRow.displayName || graderRow.email
        : null,
      submittedAt: submissionRow.submittedAt.toISOString(),
      gradedAt: submissionRow.gradedAt
        ? submissionRow.gradedAt.toISOString()
        : null,
      updatedAt: submissionRow.updatedAt.toISOString(),
    };
  }

  return {
    async findStudentById(studentId) {
      const [row] = await db
        .select()
        .from(students)
        .where(eq(students.id, studentId))
        .limit(1);
      if (!row) return null;
      return {
        studentId: row.id,
        studentCode: row.studentCode,
        fullName: row.fullName,
        email: row.email,
        mobile: row.mobile,
      };
    },

    async findStudentByEmail(email) {
      const normalized = email.trim().toLowerCase();
      const [row] = await db
        .select()
        .from(students)
        .where(sql`lower(${students.email}) = ${normalized}`)
        .limit(1);
      if (!row) return null;
      return {
        studentId: row.id,
        studentCode: row.studentCode,
        fullName: row.fullName,
        email: row.email,
        mobile: row.mobile,
      };
    },

    async findStudentByCode(studentCode) {
      const normalized = studentCode.trim().toUpperCase();
      const [row] = await db
        .select()
        .from(students)
        .where(sql`upper(${students.studentCode}) = ${normalized}`)
        .limit(1);
      if (!row) return null;
      return {
        studentId: row.id,
        studentCode: row.studentCode,
        fullName: row.fullName,
        email: row.email,
        mobile: row.mobile,
      };
    },

    async listAdminLmsCourses({ page, pageSize, search }) {
      const allCourses = await db
        .select({
          id: courses.id,
          courseCode: courses.courseCode,
          slug: courses.slug,
          title: courses.name,
        })
        .from(courses)
        .orderBy(asc(courses.displayOrder), asc(courses.name));

      const searchLower = search?.trim().toLowerCase();
      const filteredCourses = searchLower
        ? allCourses.filter(
            (c) =>
              c.title.toLowerCase().includes(searchLower) ||
              c.courseCode.toLowerCase().includes(searchLower) ||
              c.slug.toLowerCase().includes(searchLower)
          )
        : allCourses;

      const total = filteredCourses.length;
      const offset = (page - 1) * pageSize;
      const pageCourses = filteredCourses.slice(offset, offset + pageSize);
      const courseIds = pageCourses.map((c) => c.id);

      if (courseIds.length === 0) {
        return { items: [], total, page, pageSize };
      }

      const [modulesRows, lessonsRows, materialsRows, assignmentsRows, enrollmentsRows] =
        await Promise.all([
          db
            .select()
            .from(lmsCourseModules)
            .where(inArray(lmsCourseModules.courseId, courseIds)),
          db
            .select()
            .from(lmsLessons)
            .where(inArray(lmsLessons.courseId, courseIds)),
          db
            .select()
            .from(lmsStudyMaterials)
            .where(inArray(lmsStudyMaterials.courseId, courseIds)),
          db
            .select()
            .from(lmsAssignments)
            .where(inArray(lmsAssignments.courseId, courseIds)),
          db
            .select()
            .from(courseEnrollments)
            .where(inArray(courseEnrollments.courseId, courseIds)),
        ]);

      const assignmentIds = assignmentsRows.map((a) => a.id);
      const submissionsRows =
        assignmentIds.length > 0
          ? await db
              .select()
              .from(lmsAssignmentSubmissions)
              .where(inArray(lmsAssignmentSubmissions.assignmentId, assignmentIds))
          : [];

      const assignmentToCourse = new Map(
        assignmentsRows.map((a) => [a.id, a.courseId])
      );

      const items: LmsCourseOverviewItemDto[] = pageCourses.map((c) => {
        const cMods = modulesRows.filter((m) => m.courseId === c.id);
        const cLessons = lessonsRows.filter((l) => l.courseId === c.id);
        const cMats = materialsRows.filter(
          (m) => m.courseId === c.id && m.isActive
        );
        const cAssigns = assignmentsRows.filter((a) => a.courseId === c.id);
        const cPendingSubs = submissionsRows.filter(
          (s) =>
            assignmentToCourse.get(s.assignmentId) === c.id &&
            (s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW')
        );
        const activeLearners = new Set(
          enrollmentsRows
            .filter(
              (e) => e.courseId === c.id && e.digitalAccessStatus === 'ACTIVE'
            )
            .map((e) => e.studentId)
        );

        return {
          courseId: c.id,
          courseCode: c.courseCode,
          courseSlug: c.slug,
          courseTitle: c.title,
          moduleCount: cMods.length,
          publishedModuleCount: cMods.filter((m) => m.isPublished).length,
          lessonCount: cLessons.length,
          publishedLessonCount: cLessons.filter((l) => l.isPublished).length,
          materialCount: cMats.length,
          assignmentCount: cAssigns.length,
          pendingSubmissionsCount: cPendingSubs.length,
          activeLearnersCount: activeLearners.size,
        };
      });

      return { items, total, page, pageSize };
    },

    async getAdminCourseCurriculum(courseId) {
      const [courseRow] = await db
        .select({
          id: courses.id,
          courseCode: courses.courseCode,
          slug: courses.slug,
          title: courses.name,
        })
        .from(courses)
        .where(eq(courses.id, courseId))
        .limit(1);

      if (!courseRow) return null;

      const [modulesRows, lessonsRows, materialsRows, assignmentsRows] =
        await Promise.all([
          db
            .select()
            .from(lmsCourseModules)
            .where(eq(lmsCourseModules.courseId, courseId))
            .orderBy(asc(lmsCourseModules.moduleNumber)),
          db
            .select()
            .from(lmsLessons)
            .where(eq(lmsLessons.courseId, courseId))
            .orderBy(asc(lmsLessons.lessonNumber)),
          db
            .select()
            .from(lmsStudyMaterials)
            .where(eq(lmsStudyMaterials.courseId, courseId))
            .orderBy(desc(lmsStudyMaterials.createdAt)),
          db
            .select()
            .from(lmsAssignments)
            .where(eq(lmsAssignments.courseId, courseId))
            .orderBy(desc(lmsAssignments.createdAt)),
        ]);

      const moduleTitleById = new Map(modulesRows.map((m) => [m.id, m.title]));
      const assignmentIds = assignmentsRows.map((a) => a.id);
      const submissionsRows =
        assignmentIds.length > 0
          ? await db
              .select()
              .from(lmsAssignmentSubmissions)
              .where(inArray(lmsAssignmentSubmissions.assignmentId, assignmentIds))
          : [];

      const modulesDto: LmsModuleDto[] = modulesRows.map((m) => ({
        id: m.id,
        courseId: m.courseId,
        moduleNumber: m.moduleNumber,
        title: m.title,
        description: m.description,
        isPublished: m.isPublished,
        createdAt: m.createdAt.toISOString(),
        updatedAt: m.updatedAt.toISOString(),
        lessons: lessonsRows
          .filter((l) => l.moduleId === m.id)
          .sort((a, b) => a.lessonNumber - b.lessonNumber)
          .map(mapLessonRow),
      }));

      const materialsDto: LmsStudyMaterialDto[] = materialsRows.map((mat) => ({
        id: mat.id,
        materialCode: mat.materialCode,
        courseId: mat.courseId,
        moduleId: mat.moduleId,
        moduleTitle: mat.moduleId
          ? (moduleTitleById.get(mat.moduleId) ?? null)
          : null,
        title: mat.title,
        resourceType: mat.resourceType,
        viewOnlyUrl: mat.viewOnlyUrl,
        versionLabel: mat.versionLabel,
        licenseTier: mat.licenseTier,
        allowOfflineVault: mat.allowOfflineVault,
        allowAuthorizedPrint:
          mat.licenseTier === 'FRANCHISEE_PARTNER'
            ? mat.allowAuthorizedPrint
            : false,
        maxDevices: mat.maxDevices,
        isActive: mat.isActive,
        createdAt: mat.createdAt.toISOString(),
        updatedAt: mat.updatedAt.toISOString(),
      }));

      const assignmentsDto: LmsAssignmentDto[] = assignmentsRows.map((asn) => {
        const subs = submissionsRows.filter((s) => s.assignmentId === asn.id);
        return {
          id: asn.id,
          assignmentCode: asn.assignmentCode,
          courseId: asn.courseId,
          moduleId: asn.moduleId,
          moduleTitle: asn.moduleId
            ? (moduleTitleById.get(asn.moduleId) ?? null)
            : null,
          title: asn.title,
          instructions: asn.instructions,
          maxMarks: asn.maxMarks,
          passingMarks: asn.passingMarks,
          dueDaysFromEnrolment: asn.dueDaysFromEnrolment,
          isPublished: asn.isPublished,
          submissionCount: subs.length,
          pendingReviewCount: subs.filter(
            (s) => s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW'
          ).length,
          createdAt: asn.createdAt.toISOString(),
          updatedAt: asn.updatedAt.toISOString(),
        };
      });

      return {
        courseId: courseRow.id,
        courseCode: courseRow.courseCode,
        courseSlug: courseRow.slug,
        courseTitle: courseRow.title,
        modules: modulesDto,
        studyMaterials: materialsDto,
        assignments: assignmentsDto,
      };
    },

    async createModule(input) {
      return db.transaction(async (tx) => {
        const [courseRow] = await tx
          .select({ id: courses.id, courseCode: courses.courseCode })
          .from(courses)
          .where(eq(courses.id, input.courseId))
          .limit(1);
        if (!courseRow) {
          throw new LmsRepositoryError(
            404,
            'COURSE_NOT_FOUND',
            'Target course does not exist.'
          );
        }

        try {
          const [insertedRow] = await tx
            .insert(lmsCourseModules)
            .values({
              courseId: input.courseId,
              moduleNumber: input.moduleNumber,
              title: input.title,
              description: input.description ?? null,
              isPublished: input.isPublished,
              createdAt: input.now,
              updatedAt: input.now,
            })
            .returning();
          const inserted = requireRow(insertedRow, 'lms_course_modules insert');

          const dto: LmsModuleDto = {
            id: inserted.id,
            courseId: inserted.courseId,
            moduleNumber: inserted.moduleNumber,
            title: inserted.title,
            description: inserted.description,
            isPublished: inserted.isPublished,
            createdAt: inserted.createdAt.toISOString(),
            updatedAt: inserted.updatedAt.toISOString(),
            lessons: [],
          };

          if (input.onAudit) {
            await input.onAudit(
              { module: dto, courseCode: courseRow.courseCode },
              tx
            );
          }

          return dto;
        } catch (err) {
          if (isPgUniqueViolation(err)) {
            throw new LmsRepositoryError(
              409,
              'MODULE_NUMBER_EXISTS',
              `Module #${input.moduleNumber} already exists for this course.`
            );
          }
          throw err;
        }
      });
    },

    async updateModule(input) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(lmsCourseModules)
          .where(eq(lmsCourseModules.id, input.moduleId))
          .limit(1);
        if (!existing) {
          throw new LmsRepositoryError(
            404,
            'MODULE_NOT_FOUND',
            'LMS course module not found.'
          );
        }

        try {
          const [updatedRow] = await tx
            .update(lmsCourseModules)
            .set({
              moduleNumber: input.moduleNumber ?? existing.moduleNumber,
              title: input.title ?? existing.title,
              description:
                input.description !== undefined
                  ? input.description
                  : existing.description,
              isPublished:
                input.isPublished !== undefined
                  ? input.isPublished
                  : existing.isPublished,
              updatedAt: input.now,
            })
            .where(eq(lmsCourseModules.id, input.moduleId))
            .returning();
          const updated = requireRow(updatedRow, 'lms_course_modules update');

          const lessonsRows = await tx
            .select()
            .from(lmsLessons)
            .where(eq(lmsLessons.moduleId, updated.id))
            .orderBy(asc(lmsLessons.lessonNumber));

          const dto: LmsModuleDto = {
            id: updated.id,
            courseId: updated.courseId,
            moduleNumber: updated.moduleNumber,
            title: updated.title,
            description: updated.description,
            isPublished: updated.isPublished,
            createdAt: updated.createdAt.toISOString(),
            updatedAt: updated.updatedAt.toISOString(),
            lessons: lessonsRows.map(mapLessonRow),
          };
          if (input.onAudit) {
            await input.onAudit(dto, tx);
          }
          return dto;
        } catch (err) {
          if (isPgUniqueViolation(err)) {
            throw new LmsRepositoryError(
              409,
              'MODULE_NUMBER_EXISTS',
              `Module #${input.moduleNumber} already exists for this course.`
            );
          }
          throw err;
        }
      });
    },

    async createLesson(input) {
      return db.transaction(async (tx) => {
        const [moduleRow] = await tx
          .select()
          .from(lmsCourseModules)
          .where(eq(lmsCourseModules.id, input.moduleId))
          .limit(1);
        if (!moduleRow) {
          throw new LmsRepositoryError(
            404,
            'MODULE_NOT_FOUND',
            'Target LMS module not found.'
          );
        }

        try {
          const [insertedRow] = await tx
            .insert(lmsLessons)
            .values({
              moduleId: moduleRow.id,
              courseId: moduleRow.courseId,
              lessonNumber: input.lessonNumber,
              title: input.title,
              contentType: input.contentType,
              summary: input.summary ?? null,
              bodyMarkdown: input.bodyMarkdown ?? null,
              videoEmbedUrl: input.videoEmbedUrl ?? null,
              durationMinutes: input.durationMinutes,
              isPreview: input.isPreview,
              isPublished: input.isPublished,
              createdAt: input.now,
              updatedAt: input.now,
            })
            .returning();
          const inserted = requireRow(insertedRow, 'lms_lessons insert');

          const dto = mapLessonRow(inserted);
          if (input.onAudit && dto.isPublished) {
            await input.onAudit(dto, tx);
          }
          return dto;
        } catch (err) {
          if (isPgUniqueViolation(err)) {
            throw new LmsRepositoryError(
              409,
              'LESSON_NUMBER_EXISTS',
              `Lesson #${input.lessonNumber} already exists in this module.`
            );
          }
          throw err;
        }
      });
    },

    async updateLesson(input) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(lmsLessons)
          .where(eq(lmsLessons.id, input.lessonId))
          .limit(1);
        if (!existing) {
          throw new LmsRepositoryError(
            404,
            'LESSON_NOT_FOUND',
            'LMS lesson not found.'
          );
        }

        const nextContentType = input.contentType ?? existing.contentType;
        const nextIsPublished =
          input.isPublished !== undefined
            ? input.isPublished
            : existing.isPublished;
        const nextVideoEmbedUrl =
          input.videoEmbedUrl !== undefined
            ? input.videoEmbedUrl
            : existing.videoEmbedUrl;

        if (
          nextContentType === 'VIDEO' &&
          nextIsPublished &&
          !nextVideoEmbedUrl
        ) {
          throw new LmsRepositoryError(
            400,
            'VIDEO_EMBED_REQUIRED',
            'Published VIDEO lessons must provide a valid HTTPS videoEmbedUrl.'
          );
        }

        try {
          const [updatedRow] = await tx
            .update(lmsLessons)
            .set({
              lessonNumber: input.lessonNumber ?? existing.lessonNumber,
              title: input.title ?? existing.title,
              contentType: nextContentType,
              summary:
                input.summary !== undefined ? input.summary : existing.summary,
              bodyMarkdown:
                input.bodyMarkdown !== undefined
                  ? input.bodyMarkdown
                  : existing.bodyMarkdown,
              videoEmbedUrl: nextVideoEmbedUrl,
              durationMinutes:
                input.durationMinutes ?? existing.durationMinutes,
              isPreview:
                input.isPreview !== undefined
                  ? input.isPreview
                  : existing.isPreview,
              isPublished: nextIsPublished,
              updatedAt: input.now,
            })
            .where(eq(lmsLessons.id, input.lessonId))
            .returning();
          const updated = requireRow(updatedRow, 'lms_lessons update');

          const dto = mapLessonRow(updated);
          if (input.onAudit) {
            await input.onAudit(dto, tx);
          }
          return dto;
        } catch (err) {
          if (isPgUniqueViolation(err)) {
            throw new LmsRepositoryError(
              409,
              'LESSON_NUMBER_EXISTS',
              `Lesson #${input.lessonNumber} already exists in this module.`
            );
          }
          throw err;
        }
      });
    },

    async createStudyMaterial(input) {
      return db.transaction(async (tx) => {
        const [courseRow] = await tx
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.id, input.courseId))
          .limit(1);
        if (!courseRow) {
          throw new LmsRepositoryError(
            404,
            'COURSE_NOT_FOUND',
            'Target course does not exist.'
          );
        }

        let moduleTitle: string | null = null;
        if (input.moduleId) {
          const [modRow] = await tx
            .select()
            .from(lmsCourseModules)
            .where(
              and(
                eq(lmsCourseModules.id, input.moduleId),
                eq(lmsCourseModules.courseId, input.courseId)
              )
            )
            .limit(1);
          if (!modRow) {
            throw new LmsRepositoryError(
              400,
              'INVALID_MODULE_FOR_COURSE',
              'Specified module does not belong to this course.'
            );
          }
          moduleTitle = modRow.title;
        }

        const materialCode =
          input.materialCode ??
          (await nextMaterialCodeTx(tx, input.now.getUTCFullYear()));

        const effectiveTier: LmsLicenseTier =
          input.licenseTier ?? 'STUDENT_INDIVIDUAL';
        const effectiveAllowOffline = input.allowOfflineVault ?? true;
        const effectiveAllowPrint =
          effectiveTier === 'FRANCHISEE_PARTNER'
            ? (input.allowAuthorizedPrint ?? false)
            : false;
        const effectiveMaxDevices = input.maxDevices ?? DEFAULT_DRM_MAX_DEVICES;

        try {
          const [insertedRow] = await tx
            .insert(lmsStudyMaterials)
            .values({
              materialCode,
              courseId: input.courseId,
              moduleId: input.moduleId ?? null,
              title: input.title,
              resourceType: input.resourceType,
              viewOnlyUrl: input.viewOnlyUrl,
              versionLabel: input.versionLabel,
              licenseTier: effectiveTier,
              allowOfflineVault: effectiveAllowOffline,
              allowAuthorizedPrint: effectiveAllowPrint,
              maxDevices: effectiveMaxDevices,
              isActive: input.isActive,
              createdAt: input.now,
              updatedAt: input.now,
            })
            .returning();
          const inserted = requireRow(insertedRow, 'lms_study_materials insert');

          const dto: LmsStudyMaterialDto = {
            id: inserted.id,
            materialCode: inserted.materialCode,
            courseId: inserted.courseId,
            moduleId: inserted.moduleId,
            moduleTitle,
            title: inserted.title,
            resourceType: inserted.resourceType,
            viewOnlyUrl: inserted.viewOnlyUrl,
            versionLabel: inserted.versionLabel,
            licenseTier: inserted.licenseTier,
            allowOfflineVault: inserted.allowOfflineVault,
            allowAuthorizedPrint:
              inserted.licenseTier === 'FRANCHISEE_PARTNER'
                ? inserted.allowAuthorizedPrint
                : false,
            maxDevices: inserted.maxDevices,
            isActive: inserted.isActive,
            createdAt: inserted.createdAt.toISOString(),
            updatedAt: inserted.updatedAt.toISOString(),
          };

          if (input.onAudit) {
            await input.onAudit(dto, tx);
          }

          return dto;
        } catch (err) {
          if (isPgUniqueViolation(err)) {
            throw new LmsRepositoryError(
              409,
              'MATERIAL_CODE_EXISTS',
              `Study material code ${materialCode} already exists.`
            );
          }
          throw err;
        }
      });
    },

    async updateStudyMaterial(input) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(lmsStudyMaterials)
          .where(eq(lmsStudyMaterials.id, input.materialId))
          .limit(1);
        if (!existing) {
          throw new LmsRepositoryError(
            404,
            'MATERIAL_NOT_FOUND',
            'Study material not found.'
          );
        }

        const nextModuleId =
          input.moduleId !== undefined ? input.moduleId : existing.moduleId;
        let moduleTitle: string | null = null;
        if (nextModuleId) {
          const [modRow] = await tx
            .select()
            .from(lmsCourseModules)
            .where(
              and(
                eq(lmsCourseModules.id, nextModuleId),
                eq(lmsCourseModules.courseId, existing.courseId)
              )
            )
            .limit(1);
          if (!modRow) {
            throw new LmsRepositoryError(
              400,
              'INVALID_MODULE_FOR_COURSE',
              'Specified module does not belong to this course.'
            );
          }
          moduleTitle = modRow.title;
        }

        const nextLicenseTier: LmsLicenseTier =
          input.licenseTier ?? existing.licenseTier;
        if (
          nextLicenseTier === 'STUDENT_INDIVIDUAL' &&
          input.allowAuthorizedPrint === true
        ) {
          throw new LmsRepositoryError(
            400,
            'INVALID_DRM_POLICY',
            'Authorized print is only permitted for FRANCHISEE_PARTNER licenses.'
          );
        }
        const nextAllowPrint =
          nextLicenseTier === 'FRANCHISEE_PARTNER'
            ? (input.allowAuthorizedPrint ?? existing.allowAuthorizedPrint)
            : false;

        const [updatedRow] = await tx
          .update(lmsStudyMaterials)
          .set({
            moduleId: nextModuleId,
            title: input.title ?? existing.title,
            resourceType: input.resourceType ?? existing.resourceType,
            viewOnlyUrl: input.viewOnlyUrl ?? existing.viewOnlyUrl,
            versionLabel: input.versionLabel ?? existing.versionLabel,
            licenseTier: nextLicenseTier,
            allowOfflineVault:
              input.allowOfflineVault !== undefined
                ? input.allowOfflineVault
                : existing.allowOfflineVault,
            allowAuthorizedPrint: nextAllowPrint,
            maxDevices: input.maxDevices ?? existing.maxDevices,
            isActive:
              input.isActive !== undefined ? input.isActive : existing.isActive,
            updatedAt: input.now,
          })
          .where(eq(lmsStudyMaterials.id, input.materialId))
          .returning();
        const updated = requireRow(updatedRow, 'lms_study_materials update');

        const dto: LmsStudyMaterialDto = {
          id: updated.id,
          materialCode: updated.materialCode,
          courseId: updated.courseId,
          moduleId: updated.moduleId,
          moduleTitle,
          title: updated.title,
          resourceType: updated.resourceType,
          viewOnlyUrl: updated.viewOnlyUrl,
          versionLabel: updated.versionLabel,
          licenseTier: updated.licenseTier,
          allowOfflineVault: updated.allowOfflineVault,
          allowAuthorizedPrint:
            updated.licenseTier === 'FRANCHISEE_PARTNER'
              ? updated.allowAuthorizedPrint
              : false,
          maxDevices: updated.maxDevices,
          isActive: updated.isActive,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        };

        if (input.onAudit) {
          await input.onAudit(dto, tx);
        }

        return dto;
      });
    },

    async createAssignment(input) {
      return db.transaction(async (tx) => {
        const [courseRow] = await tx
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.id, input.courseId))
          .limit(1);
        if (!courseRow) {
          throw new LmsRepositoryError(
            404,
            'COURSE_NOT_FOUND',
            'Target course does not exist.'
          );
        }

        let moduleTitle: string | null = null;
        if (input.moduleId) {
          const [modRow] = await tx
            .select()
            .from(lmsCourseModules)
            .where(
              and(
                eq(lmsCourseModules.id, input.moduleId),
                eq(lmsCourseModules.courseId, input.courseId)
              )
            )
            .limit(1);
          if (!modRow) {
            throw new LmsRepositoryError(
              400,
              'INVALID_MODULE_FOR_COURSE',
              'Specified module does not belong to this course.'
            );
          }
          moduleTitle = modRow.title;
        }

        const assignmentCode =
          input.assignmentCode ??
          (await nextAssignmentCodeTx(tx, input.now.getUTCFullYear()));

        try {
          const [insertedRow] = await tx
            .insert(lmsAssignments)
            .values({
              assignmentCode,
              courseId: input.courseId,
              moduleId: input.moduleId ?? null,
              title: input.title,
              instructions: input.instructions,
              maxMarks: input.maxMarks,
              passingMarks: input.passingMarks,
              dueDaysFromEnrolment: input.dueDaysFromEnrolment ?? null,
              isPublished: input.isPublished,
              createdAt: input.now,
              updatedAt: input.now,
            })
            .returning();
          const inserted = requireRow(insertedRow, 'lms_assignments insert');

          return {
            id: inserted.id,
            assignmentCode: inserted.assignmentCode,
            courseId: inserted.courseId,
            moduleId: inserted.moduleId,
            moduleTitle,
            title: inserted.title,
            instructions: inserted.instructions,
            maxMarks: inserted.maxMarks,
            passingMarks: inserted.passingMarks,
            dueDaysFromEnrolment: inserted.dueDaysFromEnrolment,
            isPublished: inserted.isPublished,
            submissionCount: 0,
            pendingReviewCount: 0,
            createdAt: inserted.createdAt.toISOString(),
            updatedAt: inserted.updatedAt.toISOString(),
          };
        } catch (err) {
          if (isPgUniqueViolation(err)) {
            throw new LmsRepositoryError(
              409,
              'ASSIGNMENT_CODE_EXISTS',
              `Assignment code ${assignmentCode} already exists.`
            );
          }
          throw err;
        }
      });
    },

    async updateAssignment(input) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(lmsAssignments)
          .where(eq(lmsAssignments.id, input.assignmentId))
          .limit(1);
        if (!existing) {
          throw new LmsRepositoryError(
            404,
            'ASSIGNMENT_NOT_FOUND',
            'LMS assignment not found.'
          );
        }

        const nextMaxMarks = input.maxMarks ?? existing.maxMarks;
        const nextPassingMarks = input.passingMarks ?? existing.passingMarks;
        if (nextPassingMarks > nextMaxMarks) {
          throw new LmsRepositoryError(
            400,
            'INVALID_MARKS_RANGE',
            'passingMarks cannot exceed maxMarks.'
          );
        }

        const nextModuleId =
          input.moduleId !== undefined ? input.moduleId : existing.moduleId;
        let moduleTitle: string | null = null;
        if (nextModuleId) {
          const [modRow] = await tx
            .select()
            .from(lmsCourseModules)
            .where(
              and(
                eq(lmsCourseModules.id, nextModuleId),
                eq(lmsCourseModules.courseId, existing.courseId)
              )
            )
            .limit(1);
          if (!modRow) {
            throw new LmsRepositoryError(
              400,
              'INVALID_MODULE_FOR_COURSE',
              'Specified module does not belong to this course.'
            );
          }
          moduleTitle = modRow.title;
        }

        const [updatedRow] = await tx
          .update(lmsAssignments)
          .set({
            moduleId: nextModuleId,
            title: input.title ?? existing.title,
            instructions: input.instructions ?? existing.instructions,
            maxMarks: nextMaxMarks,
            passingMarks: nextPassingMarks,
            dueDaysFromEnrolment:
              input.dueDaysFromEnrolment !== undefined
                ? input.dueDaysFromEnrolment
                : existing.dueDaysFromEnrolment,
            isPublished:
              input.isPublished !== undefined
                ? input.isPublished
                : existing.isPublished,
            updatedAt: input.now,
          })
          .where(eq(lmsAssignments.id, input.assignmentId))
          .returning();
        const updated = requireRow(updatedRow, 'lms_assignments update');

        const subs = await tx
          .select()
          .from(lmsAssignmentSubmissions)
          .where(eq(lmsAssignmentSubmissions.assignmentId, updated.id));

        return {
          id: updated.id,
          assignmentCode: updated.assignmentCode,
          courseId: updated.courseId,
          moduleId: updated.moduleId,
          moduleTitle,
          title: updated.title,
          instructions: updated.instructions,
          maxMarks: updated.maxMarks,
          passingMarks: updated.passingMarks,
          dueDaysFromEnrolment: updated.dueDaysFromEnrolment,
          isPublished: updated.isPublished,
          submissionCount: subs.length,
          pendingReviewCount: subs.filter(
            (s) => s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW'
          ).length,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        };
      });
    },

    async listAssignmentSubmissions({
      page,
      pageSize,
      courseId,
      assignmentId,
      status,
      search,
    }) {
      const allSubmissions = await db
        .select()
        .from(lmsAssignmentSubmissions)
        .orderBy(desc(lmsAssignmentSubmissions.submittedAt));

      const dtos = await Promise.all(
        allSubmissions.map((s) => mapSubmissionDto(db, s))
      );

      const searchLower = search?.trim().toLowerCase();
      const filtered = dtos.filter((item) => {
        if (courseId && item.courseId !== courseId) return false;
        if (assignmentId && item.assignmentId !== assignmentId) return false;
        if (status && item.status !== status) return false;
        if (searchLower) {
          const hay = `${item.assignmentCode} ${item.assignmentTitle} ${item.studentCode} ${item.studentName} ${item.courseTitle}`.toLowerCase();
          if (!hay.includes(searchLower)) return false;
        }
        return true;
      });

      const total = filtered.length;
      const offset = (page - 1) * pageSize;
      return {
        items: filtered.slice(offset, offset + pageSize),
        total,
        page,
        pageSize,
      };
    },

    async gradeAssignmentSubmission(input) {
      return db.transaction(async (tx) => {
        const [submission] = await tx
          .select()
          .from(lmsAssignmentSubmissions)
          .where(eq(lmsAssignmentSubmissions.id, input.submissionId))
          .limit(1);
        if (!submission) {
          throw new LmsRepositoryError(
            404,
            'SUBMISSION_NOT_FOUND',
            'Assignment submission not found.'
          );
        }

        const [assignment] = await tx
          .select()
          .from(lmsAssignments)
          .where(eq(lmsAssignments.id, submission.assignmentId))
          .limit(1);
        if (!assignment) {
          throw new LmsRepositoryError(
            404,
            'ASSIGNMENT_NOT_FOUND',
            'Associated LMS assignment not found.'
          );
        }

        const awarded =
          input.status === 'GRADED' ? (input.marksAwarded ?? null) : null;
        if (awarded !== null && awarded > assignment.maxMarks) {
          throw new LmsRepositoryError(
            400,
            'MARKS_EXCEED_MAX',
            `marksAwarded (${awarded}) cannot exceed assignment maxMarks (${assignment.maxMarks}).`
          );
        }

        const [updatedRow] = await tx
          .update(lmsAssignmentSubmissions)
          .set({
            status: input.status,
            marksAwarded: awarded,
            facultyFeedback: input.facultyFeedback,
            gradedBy: input.gradedByUserId,
            gradedAt: input.now,
            updatedAt: input.now,
          })
          .where(eq(lmsAssignmentSubmissions.id, input.submissionId))
          .returning();
        const updated = requireRow(updatedRow, 'lms_assignment_submissions grade');

        const dto = await mapSubmissionDto(tx, updated);
        await syncModuleRecordTx(tx, {
          studentId: submission.studentId,
          courseId: assignment.courseId,
          moduleId: assignment.moduleId,
          maxMarks: assignment.maxMarks,
          passingMarks: assignment.passingMarks,
          status: input.status,
          marksAwarded: awarded,
          now: input.now,
        });
        if (input.onAudit) {
          await input.onAudit(dto, tx);
        }
        return dto;
      });
    },

    async getStudentDashboard({ studentId, now }) {
      const [studentRow] = await db
        .select()
        .from(students)
        .where(eq(students.id, studentId))
        .limit(1);
      if (!studentRow) {
        throw new LmsRepositoryError(
          404,
          'STUDENT_NOT_FOUND',
          'Student profile not found.'
        );
      }

      const [enrollmentsRows, attendanceRows, feePlanRows] = await Promise.all([
        db
          .select()
          .from(courseEnrollments)
          .where(eq(courseEnrollments.studentId, studentId))
          .orderBy(desc(courseEnrollments.createdAt)),
        db
          .select()
          .from(studentAttendanceRecords)
          .where(eq(studentAttendanceRecords.studentId, studentId)),
        db
          .select()
          .from(studentFeePlans)
          .where(eq(studentFeePlans.studentId, studentId)),
      ]);

      const activeEnrollments = enrollmentsRows.filter(
        (e) =>
          e.courseId !== null &&
          isDigitalAccessActive(e.digitalAccessStatus, e.accessValidUntil, now)
      );

      const courseIds = [
        ...new Set(
          activeEnrollments
            .map((e) => e.courseId)
            .filter((id): id is string => id !== null)
        ),
      ];

      const [
        courseRows,
        modulesRows,
        lessonsRows,
        progressRows,
        assignmentsRows,
        submissionsRows,
      ] =
        courseIds.length > 0
          ? await Promise.all([
              db
                .select()
                .from(courses)
                .where(inArray(courses.id, courseIds)),
              db
                .select()
                .from(lmsCourseModules)
                .where(
                  and(
                    inArray(lmsCourseModules.courseId, courseIds),
                    eq(lmsCourseModules.isPublished, true)
                  )
                )
                .orderBy(asc(lmsCourseModules.moduleNumber)),
              db
                .select()
                .from(lmsLessons)
                .where(
                  and(
                    inArray(lmsLessons.courseId, courseIds),
                    eq(lmsLessons.isPublished, true)
                  )
                )
                .orderBy(asc(lmsLessons.lessonNumber)),
              db
                .select()
                .from(lmsLessonProgress)
                .where(eq(lmsLessonProgress.studentId, studentId)),
              db
                .select()
                .from(lmsAssignments)
                .where(
                  and(
                    inArray(lmsAssignments.courseId, courseIds),
                    eq(lmsAssignments.isPublished, true)
                  )
                ),
              db
                .select()
                .from(lmsAssignmentSubmissions)
                .where(eq(lmsAssignmentSubmissions.studentId, studentId)),
            ])
          : [[], [], [], [], [], []];

      const courseById = new Map(courseRows.map((c) => [c.id, c]));
      const progressByLessonId = new Map(
        progressRows.map((p) => [p.lessonId, p])
      );
      const submissionByAssignmentId = new Map(
        submissionsRows.map((s) => [s.assignmentId, s])
      );

      let totalPublishedLessonsCount = 0;
      let completedLessonsCount = 0;
      let totalPendingAssignments = 0;
      let resumeCandidate: {
        dto: StudentResumeLearningDto;
        sortTs: number;
      } | null = null;

      const enrolledCourses: StudentDashboardCourseCardDto[] =
        activeEnrollments.map((enr) => {
          const cid = enr.courseId!;
          const cRow = courseById.get(cid);
          const pubMods = modulesRows
            .filter((m) => m.courseId === cid)
            .sort((a, b) => a.moduleNumber - b.moduleNumber);
          const pubModIds = new Set(pubMods.map((m) => m.id));
          const orderedLessons: Array<{
            mod: (typeof pubMods)[number];
            lesson: (typeof lessonsRows)[number];
          }> = [];

          for (const mod of pubMods) {
            const modLessons = lessonsRows
              .filter((l) => l.moduleId === mod.id && pubModIds.has(l.moduleId))
              .sort((a, b) => a.lessonNumber - b.lessonNumber);
            for (const lesson of modLessons) {
              orderedLessons.push({ mod, lesson });
            }
          }

          const totalCourseLessons = orderedLessons.length;
          let completedCourseLessons = 0;
          let nextLesson: StudentResumeLearningDto | null = null;

          for (const item of orderedLessons) {
            const prog = progressByLessonId.get(item.lesson.id);
            if (prog?.status === 'COMPLETED') {
              completedCourseLessons += 1;
            } else if (!nextLesson) {
              nextLesson = {
                courseId: cid,
                courseTitle: cRow?.name ?? enr.courseTitle,
                moduleId: item.mod.id,
                moduleTitle: item.mod.title,
                lessonId: item.lesson.id,
                lessonTitle: item.lesson.title,
                contentType: item.lesson.contentType,
                watchSeconds: prog?.watchSeconds ?? 0,
                status: prog?.status ?? 'NOT_STARTED',
              };
            }

            if (prog && prog.status === 'IN_PROGRESS') {
              const ts = prog.updatedAt.getTime();
              if (!resumeCandidate || ts > resumeCandidate.sortTs) {
                resumeCandidate = {
                  sortTs: ts,
                  dto: {
                    courseId: cid,
                    courseTitle: cRow?.name ?? enr.courseTitle,
                    moduleId: item.mod.id,
                    moduleTitle: item.mod.title,
                    lessonId: item.lesson.id,
                    lessonTitle: item.lesson.title,
                    contentType: item.lesson.contentType,
                    watchSeconds: prog.watchSeconds,
                    status: prog.status,
                  },
                };
              }
            }
          }

          totalPublishedLessonsCount += totalCourseLessons;
          completedLessonsCount += completedCourseLessons;

          const cAssignments = assignmentsRows.filter(
            (a) => a.courseId === cid
          );
          let pendingAssignmentsCount = 0;
          let gradedAssignmentsCount = 0;
          for (const asn of cAssignments) {
            const sub = submissionByAssignmentId.get(asn.id);
            if (!sub || sub.status === 'RESUBMIT_REQUIRED') {
              pendingAssignmentsCount += 1;
            } else if (sub.status === 'GRADED') {
              gradedAssignmentsCount += 1;
            }
          }
          totalPendingAssignments += pendingAssignmentsCount;

          return {
            enrollmentId: enr.id,
            enrollmentCode: enr.enrollmentCode,
            courseId: cid,
            courseCode: cRow?.courseCode ?? enr.courseSlug.toUpperCase(),
            courseSlug: cRow?.slug ?? enr.courseSlug,
            courseTitle: cRow?.name ?? enr.courseTitle,
            learningMode: enr.learningMode,
            batchCode: enr.batchCode,
            digitalAccessStatus: enr.digitalAccessStatus,
            digitalAccessGranted: true,
            accessValidUntil: enr.accessValidUntil
              ? enr.accessValidUntil.toISOString()
              : null,
            totalPublishedLessons: totalCourseLessons,
            completedLessons: completedCourseLessons,
            completionPercent: computePercent(
              completedCourseLessons,
              totalCourseLessons
            ),
            pendingAssignmentsCount,
            gradedAssignmentsCount,
            nextLesson,
          };
        });

      const resumeLearning: StudentResumeLearningDto | null =
        (resumeCandidate as { dto: StudentResumeLearningDto } | null)?.dto ??
        enrolledCourses.find((c) => c.nextLesson !== null)?.nextLesson ??
        null;

      const totalAttendanceSessions = attendanceRows.length;
      const attendedSessions = attendanceRows.filter(
        (r) => r.status === 'PRESENT' || r.status === 'LATE'
      ).length;

      const totalFeeNetPayableInr = feePlanRows.reduce(
        (sum, p) => sum + p.netPayableInr,
        0
      );
      const totalFeePaidInr = feePlanRows.reduce(
        (sum, p) => sum + p.paidAmountInr,
        0
      );
      const totalFeeBalanceDueInr = feePlanRows.reduce(
        (sum, p) => sum + p.balanceDueInr,
        0
      );

      return {
        student: {
          studentId: studentRow.id,
          studentCode: studentRow.studentCode,
          fullName: studentRow.fullName,
          email: studentRow.email,
          mobile: studentRow.mobile,
        },
        kpis: {
          enrolledActiveCoursesCount: enrolledCourses.length,
          overallCompletionPercent: computePercent(
            completedLessonsCount,
            totalPublishedLessonsCount
          ),
          completedLessonsCount,
          totalPublishedLessonsCount,
          pendingAssignmentsCount: totalPendingAssignments,
          attendancePercent: computePercent(
            attendedSessions,
            totalAttendanceSessions
          ),
          attendedSessions,
          totalAttendanceSessions,
          totalFeeNetPayableInr,
          totalFeePaidInr,
          totalFeeBalanceDueInr,
        },
        resumeLearning,
        enrolledCourses,
      };
    },

    async getStudentCoursePlayer({ studentId, courseId, now }) {
      const enrollment = await assertActiveStudentEnrollment(
        db,
        studentId,
        courseId,
        now
      );

      const [courseRow] = await db
        .select()
        .from(courses)
        .where(eq(courses.id, courseId))
        .limit(1);
      if (!courseRow) {
        throw new LmsRepositoryError(
          404,
          'COURSE_NOT_FOUND',
          'Course not found.'
        );
      }

      const [
        modulesRows,
        lessonsRows,
        materialsRows,
        assignmentsRows,
        progressRows,
        submissionsRows,
        courseAssessmentsRows,
      ] = await Promise.all([
        db
          .select()
          .from(lmsCourseModules)
          .where(
            and(
              eq(lmsCourseModules.courseId, courseId),
              eq(lmsCourseModules.isPublished, true)
            )
          )
          .orderBy(asc(lmsCourseModules.moduleNumber)),
        db
          .select()
          .from(lmsLessons)
          .where(
            and(
              eq(lmsLessons.courseId, courseId),
              eq(lmsLessons.isPublished, true)
            )
          )
          .orderBy(asc(lmsLessons.lessonNumber)),
        db
          .select()
          .from(lmsStudyMaterials)
          .where(
            and(
              eq(lmsStudyMaterials.courseId, courseId),
              eq(lmsStudyMaterials.isActive, true)
            )
          )
          .orderBy(desc(lmsStudyMaterials.createdAt)),
        db
          .select()
          .from(lmsAssignments)
          .where(
            and(
              eq(lmsAssignments.courseId, courseId),
              eq(lmsAssignments.isPublished, true)
            )
          )
          .orderBy(asc(lmsAssignments.createdAt)),
        db
          .select()
          .from(lmsLessonProgress)
          .where(
            and(
              eq(lmsLessonProgress.studentId, studentId),
              eq(lmsLessonProgress.courseId, courseId)
            )
          ),
        db
          .select()
          .from(lmsAssignmentSubmissions)
          .where(eq(lmsAssignmentSubmissions.studentId, studentId)),
        db
          .select()
          .from(assessments)
          .where(
            and(
              eq(assessments.courseId, courseId),
              eq(assessments.isPublished, true)
            )
          ),
      ]);

      const courseAssessmentIds = courseAssessmentsRows.map((a) => a.id);
      const studentAttemptRows =
        courseAssessmentIds.length > 0
          ? await db
              .select()
              .from(assessmentAttempts)
              .where(
                and(
                  eq(assessmentAttempts.studentId, studentId),
                  inArray(assessmentAttempts.assessmentId, courseAssessmentIds)
                )
              )
          : [];

      const progression = evaluateCourseModuleProgression({
        modules: modulesRows,
        assignments: assignmentsRows,
        submissions: submissionsRows,
        assessments: courseAssessmentsRows,
        attempts: studentAttemptRows,
      });

      const moduleTitleById = new Map(modulesRows.map((m) => [m.id, m.title]));
      const progressByLessonId = new Map(
        progressRows.map((p) => [p.lessonId, p])
      );
      const submissionByAssignmentId = new Map(
        submissionsRows.map((s) => [s.assignmentId, s])
      );

      let totalPublishedLessons = 0;
      let completedLessons = 0;

      const playerModules: StudentCoursePlayerModuleDto[] = modulesRows.map(
        (mod) => {
          const modLessons = lessonsRows
            .filter((l) => l.moduleId === mod.id)
            .sort((a, b) => a.lessonNumber - b.lessonNumber);
          let modCompleted = 0;
          const mappedLessons: StudentCoursePlayerLessonDto[] = modLessons.map(
            (l) => {
              const prog = progressByLessonId.get(l.id);
              const status: LmsLessonProgressStatus =
                prog?.status ?? 'NOT_STARTED';
              if (status === 'COMPLETED') modCompleted += 1;
              return {
                id: l.id,
                moduleId: l.moduleId,
                lessonNumber: l.lessonNumber,
                title: l.title,
                contentType: l.contentType,
                summary: l.summary,
                bodyMarkdown: l.bodyMarkdown,
                videoEmbedUrl: l.videoEmbedUrl,
                durationMinutes: l.durationMinutes,
                isPreview: l.isPreview,
                progress: {
                  status,
                  watchSeconds: prog?.watchSeconds ?? 0,
                  completedAt: prog?.completedAt
                    ? prog.completedAt.toISOString()
                    : null,
                  updatedAt: prog?.updatedAt
                    ? prog.updatedAt.toISOString()
                    : null,
                },
              };
            }
          );

          totalPublishedLessons += mappedLessons.length;
          completedLessons += modCompleted;
          const lockInfo = progression.isModuleLocked(mod.moduleNumber);

          return {
            id: mod.id,
            moduleNumber: mod.moduleNumber,
            title: mod.title,
            description: mod.description,
            completedLessons: modCompleted,
            totalLessons: mappedLessons.length,
            locked: lockInfo.locked,
            lockReason: lockInfo.lockReason,
            practicalSubmitted: lockInfo.practicalSubmitted,
            moduleTestPassed: lockInfo.moduleTestPassed,
            lessons: mappedLessons,
          };
        }
      );

      const studyMaterials: LmsStudyMaterialDto[] = materialsRows.map((mat) => ({
        id: mat.id,
        materialCode: mat.materialCode,
        courseId: mat.courseId,
        moduleId: mat.moduleId,
        moduleTitle: mat.moduleId
          ? (moduleTitleById.get(mat.moduleId) ?? null)
          : null,
        title: mat.title,
        resourceType: mat.resourceType,
        viewOnlyUrl: mat.viewOnlyUrl,
        versionLabel: mat.versionLabel,
        licenseTier: mat.licenseTier,
        allowOfflineVault: mat.allowOfflineVault,
        allowAuthorizedPrint:
          mat.licenseTier === 'FRANCHISEE_PARTNER'
            ? mat.allowAuthorizedPrint
            : false,
        maxDevices: mat.maxDevices,
        isActive: mat.isActive,
        createdAt: mat.createdAt.toISOString(),
        updatedAt: mat.updatedAt.toISOString(),
      }));

      const playerAssignments: StudentCoursePlayerAssignmentDto[] =
        assignmentsRows.map((asn) => {
          const sub = submissionByAssignmentId.get(asn.id);
          return {
            id: asn.id,
            assignmentCode: asn.assignmentCode,
            moduleId: asn.moduleId,
            moduleTitle: asn.moduleId
              ? (moduleTitleById.get(asn.moduleId) ?? null)
              : null,
            title: asn.title,
            instructions: asn.instructions,
            maxMarks: asn.maxMarks,
            passingMarks: asn.passingMarks,
            dueDaysFromEnrolment: asn.dueDaysFromEnrolment,
            submission: sub
              ? {
                  id: sub.id,
                  status: sub.status,
                  submissionText: sub.submissionText,
                  attachmentRef: sub.attachmentRef,
                  marksAwarded: sub.marksAwarded,
                  passed:
                    sub.status === 'GRADED' && sub.marksAwarded !== null
                      ? sub.marksAwarded >= asn.passingMarks
                      : null,
                  facultyFeedback: sub.facultyFeedback,
                  submittedAt: sub.submittedAt.toISOString(),
                  gradedAt: sub.gradedAt ? sub.gradedAt.toISOString() : null,
                }
              : null,
          };
        });

      return {
        enrollmentId: enrollment.id,
        enrollmentCode: enrollment.enrollmentCode,
        courseId: courseRow.id,
        courseCode: courseRow.courseCode,
        courseSlug: courseRow.slug,
        courseTitle: courseRow.name,
        learningMode: enrollment.learningMode,
        batchCode: enrollment.batchCode,
        digitalAccessStatus: enrollment.digitalAccessStatus,
        digitalAccessGranted: true,
        accessValidUntil: enrollment.accessValidUntil
          ? enrollment.accessValidUntil.toISOString()
          : null,
        totalPublishedLessons,
        completedLessons,
        completionPercent: computePercent(
          completedLessons,
          totalPublishedLessons
        ),
        modules: playerModules,
        studyMaterials,
        assignments: playerAssignments,
      };
    },

    async listStudentCourseMaterials({ studentId, courseId, now }) {
      await assertActiveStudentEnrollment(db, studentId, courseId, now);

      const [modulesRows, materialsRows] = await Promise.all([
        db
          .select({ id: lmsCourseModules.id, title: lmsCourseModules.title })
          .from(lmsCourseModules)
          .where(eq(lmsCourseModules.courseId, courseId)),
        db
          .select()
          .from(lmsStudyMaterials)
          .where(
            and(
              eq(lmsStudyMaterials.courseId, courseId),
              eq(lmsStudyMaterials.isActive, true)
            )
          )
          .orderBy(desc(lmsStudyMaterials.createdAt)),
      ]);

      const moduleTitleById = new Map(modulesRows.map((m) => [m.id, m.title]));
      return materialsRows.map((mat) => ({
        id: mat.id,
        materialCode: mat.materialCode,
        courseId: mat.courseId,
        moduleId: mat.moduleId,
        moduleTitle: mat.moduleId
          ? (moduleTitleById.get(mat.moduleId) ?? null)
          : null,
        title: mat.title,
        resourceType: mat.resourceType,
        viewOnlyUrl: mat.viewOnlyUrl,
        versionLabel: mat.versionLabel,
        licenseTier: mat.licenseTier,
        allowOfflineVault: mat.allowOfflineVault,
        allowAuthorizedPrint:
          mat.licenseTier === 'FRANCHISEE_PARTNER'
            ? mat.allowAuthorizedPrint
            : false,
        maxDevices: mat.maxDevices,
        isActive: mat.isActive,
        createdAt: mat.createdAt.toISOString(),
        updatedAt: mat.updatedAt.toISOString(),
      }));
    },

    async upsertStudentLessonProgress(input) {
      return db.transaction(async (tx) => {
        const [lessonRow] = await tx
          .select()
          .from(lmsLessons)
          .where(eq(lmsLessons.id, input.lessonId))
          .limit(1);
        if (!lessonRow || !lessonRow.isPublished) {
          throw new LmsRepositoryError(
            404,
            'LESSON_NOT_FOUND',
            'Published lesson not found.'
          );
        }

        const [moduleRow] = await tx
          .select()
          .from(lmsCourseModules)
          .where(eq(lmsCourseModules.id, lessonRow.moduleId))
          .limit(1);
        if (!moduleRow || !moduleRow.isPublished) {
          throw new LmsRepositoryError(
            404,
            'LESSON_NOT_FOUND',
            'Published lesson not found.'
          );
        }

        const enrollment = await assertActiveStudentEnrollment(
          tx,
          input.studentId,
          lessonRow.courseId,
          input.now
        );

        const [
          courseModulesRows,
          courseAssignmentsRows,
          studentSubmissionRows,
          courseAssessmentsRows,
        ] = await Promise.all([
          tx
            .select()
            .from(lmsCourseModules)
            .where(
              and(
                eq(lmsCourseModules.courseId, lessonRow.courseId),
                eq(lmsCourseModules.isPublished, true)
              )
            )
            .orderBy(asc(lmsCourseModules.moduleNumber)),
          tx
            .select()
            .from(lmsAssignments)
            .where(
              and(
                eq(lmsAssignments.courseId, lessonRow.courseId),
                eq(lmsAssignments.isPublished, true)
              )
            ),
          tx
            .select()
            .from(lmsAssignmentSubmissions)
            .where(eq(lmsAssignmentSubmissions.studentId, input.studentId)),
          tx
            .select()
            .from(assessments)
            .where(
              and(
                eq(assessments.courseId, lessonRow.courseId),
                eq(assessments.isPublished, true)
              )
            ),
        ]);
        const courseAssmIds = courseAssessmentsRows.map((a) => a.id);
        const studentAttemptRows =
          courseAssmIds.length > 0
            ? await tx
                .select()
                .from(assessmentAttempts)
                .where(
                  and(
                    eq(assessmentAttempts.studentId, input.studentId),
                    inArray(assessmentAttempts.assessmentId, courseAssmIds)
                  )
                )
            : [];
        const progression = evaluateCourseModuleProgression({
          modules: courseModulesRows,
          assignments: courseAssignmentsRows,
          submissions: studentSubmissionRows,
          assessments: courseAssessmentsRows,
          attempts: studentAttemptRows,
        });
        const lockCheck = progression.isModuleLocked(moduleRow.moduleNumber);
        if (lockCheck.locked) {
          throw new LmsRepositoryError(
            403,
            'MODULE_PROGRESSION_LOCKED',
            lockCheck.lockReason ??
              `Module ${moduleRow.moduleNumber} is locked until earlier module practicals and MCQs (>=33%) are completed.`
          );
        }

        const [studentRow] = await tx
          .select({ studentCode: students.studentCode })
          .from(students)
          .where(eq(students.id, input.studentId))
          .limit(1);

        const [existing] = await tx
          .select()
          .from(lmsLessonProgress)
          .where(
            and(
              eq(lmsLessonProgress.studentId, input.studentId),
              eq(lmsLessonProgress.lessonId, input.lessonId)
            )
          )
          .limit(1);

        const wasCompleted = existing?.status === 'COMPLETED';
        const nextWatchSeconds = existing
          ? Math.max(existing.watchSeconds, input.watchSeconds)
          : input.watchSeconds;
        const completedAt =
          input.status === 'COMPLETED'
            ? (existing?.completedAt ?? input.now)
            : null;

        let saved: typeof lmsLessonProgress.$inferSelect;
        if (existing) {
          const [updatedRow] = await tx
            .update(lmsLessonProgress)
            .set({
              enrollmentId: enrollment.id,
              status: input.status,
              watchSeconds: nextWatchSeconds,
              completedAt,
              updatedAt: input.now,
            })
            .where(eq(lmsLessonProgress.id, existing.id))
            .returning();
          saved = requireRow(updatedRow, 'lms_lesson_progress update');
        } else {
          const [insertedRow] = await tx
            .insert(lmsLessonProgress)
            .values({
              studentId: input.studentId,
              enrollmentId: enrollment.id,
              courseId: lessonRow.courseId,
              lessonId: lessonRow.id,
              status: input.status,
              watchSeconds: nextWatchSeconds,
              completedAt,
              updatedAt: input.now,
            })
            .returning();
          saved = requireRow(insertedRow, 'lms_lesson_progress insert');
        }

        const [pubModules, pubLessons, courseProgress] = await Promise.all([
          tx
            .select({ id: lmsCourseModules.id })
            .from(lmsCourseModules)
            .where(
              and(
                eq(lmsCourseModules.courseId, lessonRow.courseId),
                eq(lmsCourseModules.isPublished, true)
              )
            ),
          tx
            .select({ id: lmsLessons.id, moduleId: lmsLessons.moduleId })
            .from(lmsLessons)
            .where(
              and(
                eq(lmsLessons.courseId, lessonRow.courseId),
                eq(lmsLessons.isPublished, true)
              )
            ),
          tx
            .select()
            .from(lmsLessonProgress)
            .where(
              and(
                eq(lmsLessonProgress.studentId, input.studentId),
                eq(lmsLessonProgress.courseId, lessonRow.courseId)
              )
            ),
        ]);

        const pubModSet = new Set(pubModules.map((m) => m.id));
        const activePubLessonIds = new Set(
          pubLessons.filter((l) => pubModSet.has(l.moduleId)).map((l) => l.id)
        );
        const totalPublishedLessons = activePubLessonIds.size;
        const completedLessons = courseProgress.filter(
          (p) =>
            activePubLessonIds.has(p.lessonId) && p.status === 'COMPLETED'
        ).length;
        const courseCompletionPercent = computePercent(
          completedLessons,
          totalPublishedLessons
        );
        const newlyCompleted = !wasCompleted && saved.status === 'COMPLETED';

        const result: StudentLessonProgressResultDto = {
          id: saved.id,
          studentId: saved.studentId,
          studentCode: studentRow?.studentCode ?? '',
          enrollmentId: saved.enrollmentId,
          enrollmentCode: enrollment.enrollmentCode,
          courseId: saved.courseId,
          lessonId: saved.lessonId,
          status: saved.status,
          watchSeconds: saved.watchSeconds,
          completedAt: saved.completedAt ? saved.completedAt.toISOString() : null,
          updatedAt: saved.updatedAt.toISOString(),
          completedLessons,
          totalPublishedLessons,
          courseCompletionPercent,
          newlyCompleted,
        };

        if (input.onAudit && newlyCompleted) {
          await input.onAudit(result, tx);
        }

        return result;
      });
    },

    async submitStudentAssignment(input) {
      return db.transaction(async (tx) => {
        const [assignment] = await tx
          .select()
          .from(lmsAssignments)
          .where(eq(lmsAssignments.id, input.assignmentId))
          .limit(1);
        if (!assignment) {
          throw new LmsRepositoryError(
            404,
            'ASSIGNMENT_NOT_FOUND',
            'Assignment not found.'
          );
        }
        if (!assignment.isPublished) {
          throw new LmsRepositoryError(
            403,
            'ASSIGNMENT_NOT_PUBLISHED',
            'This assignment is not published for student submissions.'
          );
        }

        const enrollment = await assertActiveStudentEnrollment(
          tx,
          input.studentId,
          assignment.courseId,
          input.now
        );

        const [existing] = await tx
          .select()
          .from(lmsAssignmentSubmissions)
          .where(
            and(
              eq(lmsAssignmentSubmissions.assignmentId, assignment.id),
              eq(lmsAssignmentSubmissions.studentId, input.studentId)
            )
          )
          .limit(1);

        if (existing && existing.status === 'GRADED') {
          throw new LmsRepositoryError(
            409,
            'SUBMISSION_ALREADY_GRADED',
            'This assignment submission has already been graded and cannot be overwritten.'
          );
        }

        let saved: typeof lmsAssignmentSubmissions.$inferSelect;
        if (existing) {
          const [updatedRow] = await tx
            .update(lmsAssignmentSubmissions)
            .set({
              enrollmentId: enrollment.id,
              submissionText: input.submissionText,
              attachmentRef: input.attachmentRef ?? null,
              status: 'SUBMITTED',
              submittedAt: input.now,
              updatedAt: input.now,
            })
            .where(eq(lmsAssignmentSubmissions.id, existing.id))
            .returning();
          saved = requireRow(updatedRow, 'lms_assignment_submissions update');
        } else {
          const [insertedRow] = await tx
            .insert(lmsAssignmentSubmissions)
            .values({
              assignmentId: assignment.id,
              studentId: input.studentId,
              enrollmentId: enrollment.id,
              submissionText: input.submissionText,
              attachmentRef: input.attachmentRef ?? null,
              status: 'SUBMITTED',
              submittedAt: input.now,
              updatedAt: input.now,
            })
            .returning();
          saved = requireRow(insertedRow, 'lms_assignment_submissions insert');
        }

        await syncModuleRecordTx(tx, {
          studentId: input.studentId,
          courseId: assignment.courseId,
          moduleId: assignment.moduleId,
          maxMarks: assignment.maxMarks,
          passingMarks: assignment.passingMarks,
          status: 'SUBMITTED',
          marksAwarded: null,
          now: input.now,
        });
        return mapSubmissionDto(tx, saved);
      });
    },

    async registerDrmDevice(input) {
      const maxDevices = input.maxDevices ?? DEFAULT_DRM_MAX_DEVICES;
      return db.transaction(async (tx) => {
        const [studentRow] = await tx
          .select({ id: students.id })
          .from(students)
          .where(eq(students.id, input.studentId))
          .limit(1);
        if (!studentRow) {
          throw new LmsRepositoryError(
            404,
            'STUDENT_NOT_FOUND',
            'Student profile not found.'
          );
        }

        const existingRows = await tx
          .select()
          .from(lmsDrmDeviceBindings)
          .where(eq(lmsDrmDeviceBindings.studentId, input.studentId));

        const activeRows = existingRows.filter((d) => d.isActive);
        const matched = existingRows.find(
          (d) => d.deviceFingerprint === input.deviceFingerprint
        );

        if (matched && matched.isActive) {
          const [updatedRow] = await tx
            .update(lmsDrmDeviceBindings)
            .set({
              deviceLabel: input.deviceLabel,
              userAgentSummary:
                input.userAgentSummary ?? matched.userAgentSummary,
              lastSeenAt: input.now,
            })
            .where(eq(lmsDrmDeviceBindings.id, matched.id))
            .returning();
          const saved = requireRow(updatedRow, 'lms_drm_device_bindings touch');
          return {
            device: {
              id: saved.id,
              studentId: saved.studentId,
              deviceIdMasked: maskDeviceFingerprint(saved.deviceFingerprint),
              deviceLabel: saved.deviceLabel,
              userAgentSummary: saved.userAgentSummary,
              registeredAt: saved.registeredAt.toISOString(),
              lastSeenAt: saved.lastSeenAt.toISOString(),
              isActive: saved.isActive,
            },
            activeDeviceCount: activeRows.length,
            maxDevices,
            newlyRegistered: false,
          };
        }

        if (activeRows.length >= maxDevices) {
          throw new LmsRepositoryError(
            403,
            'DEVICE_LIMIT_EXCEEDED',
            `Maximum ${maxDevices} registered devices allowed per account. Please contact Empower Educare admin to reset your device bindings for a genuine device change.`
          );
        }

        let saved: typeof lmsDrmDeviceBindings.$inferSelect;
        if (matched) {
          const [reactivated] = await tx
            .update(lmsDrmDeviceBindings)
            .set({
              deviceLabel: input.deviceLabel,
              userAgentSummary: input.userAgentSummary ?? null,
              registeredAt: input.now,
              lastSeenAt: input.now,
              isActive: true,
              revokedAt: null,
              revokedReason: null,
            })
            .where(eq(lmsDrmDeviceBindings.id, matched.id))
            .returning();
          saved = requireRow(reactivated, 'lms_drm_device_bindings reactivate');
        } else {
          const [inserted] = await tx
            .insert(lmsDrmDeviceBindings)
            .values({
              studentId: input.studentId,
              deviceFingerprint: input.deviceFingerprint,
              deviceLabel: input.deviceLabel,
              userAgentSummary: input.userAgentSummary ?? null,
              registeredAt: input.now,
              lastSeenAt: input.now,
              isActive: true,
            })
            .returning();
          saved = requireRow(inserted, 'lms_drm_device_bindings insert');
        }

        return {
          device: {
            id: saved.id,
            studentId: saved.studentId,
            deviceIdMasked: maskDeviceFingerprint(saved.deviceFingerprint),
            deviceLabel: saved.deviceLabel,
            userAgentSummary: saved.userAgentSummary,
            registeredAt: saved.registeredAt.toISOString(),
            lastSeenAt: saved.lastSeenAt.toISOString(),
            isActive: saved.isActive,
          },
          activeDeviceCount: activeRows.length + 1,
          maxDevices,
          newlyRegistered: true,
        };
      });
    },

    async listStudentDrmDevices(studentId) {
      const [studentRow] = await db
        .select({
          id: students.id,
          studentCode: students.studentCode,
          fullName: students.fullName,
        })
        .from(students)
        .where(eq(students.id, studentId))
        .limit(1);
      if (!studentRow) {
        throw new LmsRepositoryError(
          404,
          'STUDENT_NOT_FOUND',
          'Student profile not found.'
        );
      }

      const rows = await db
        .select()
        .from(lmsDrmDeviceBindings)
        .where(
          and(
            eq(lmsDrmDeviceBindings.studentId, studentId),
            eq(lmsDrmDeviceBindings.isActive, true)
          )
        )
        .orderBy(desc(lmsDrmDeviceBindings.lastSeenAt));

      return {
        studentId: studentRow.id,
        studentCode: studentRow.studentCode,
        studentName: studentRow.fullName,
        maxDevices: DEFAULT_DRM_MAX_DEVICES,
        activeDeviceCount: rows.length,
        devices: rows.map((d) => ({
          id: d.id,
          studentId: d.studentId,
          deviceIdMasked: maskDeviceFingerprint(d.deviceFingerprint),
          deviceLabel: d.deviceLabel,
          userAgentSummary: d.userAgentSummary,
          registeredAt: d.registeredAt.toISOString(),
          lastSeenAt: d.lastSeenAt.toISOString(),
          isActive: d.isActive,
        })),
      };
    },

    async resetStudentDrmDevices(input) {
      return db.transaction(async (tx) => {
        const [studentRow] = await tx
          .select({
            id: students.id,
            studentCode: students.studentCode,
          })
          .from(students)
          .where(eq(students.id, input.studentId))
          .limit(1);
        if (!studentRow) {
          throw new LmsRepositoryError(
            404,
            'STUDENT_NOT_FOUND',
            'Student profile not found.'
          );
        }

        const revokedRows = await tx
          .update(lmsDrmDeviceBindings)
          .set({
            isActive: false,
            revokedAt: input.now,
            revokedReason: input.reason ?? 'Admin device binding reset',
          })
          .where(
            and(
              eq(lmsDrmDeviceBindings.studentId, input.studentId),
              eq(lmsDrmDeviceBindings.isActive, true)
            )
          )
          .returning({ id: lmsDrmDeviceBindings.id });

        const result: LmsDrmResetResultDto = {
          studentId: studentRow.id,
          studentCode: studentRow.studentCode,
          revokedCount: revokedRows.length,
          resetAt: input.now.toISOString(),
        };

        if (input.onAudit) {
          await input.onAudit(result, tx);
        }
        return result;
      });
    },

    async getAuthorizedMaterialForDrm(input) {
      const [matRow] = await db
        .select()
        .from(lmsStudyMaterials)
        .where(
          and(
            eq(lmsStudyMaterials.id, input.materialId),
            eq(lmsStudyMaterials.isActive, true)
          )
        )
        .limit(1);
      if (!matRow) {
        throw new LmsRepositoryError(
          404,
          'MATERIAL_NOT_FOUND',
          'Active study material not found.'
        );
      }

      const enrollment = await assertActiveStudentEnrollment(
        db,
        input.studentId,
        matRow.courseId,
        input.now
      );

      const deviceResult = await this.registerDrmDevice({
        studentId: input.studentId,
        deviceFingerprint: input.deviceFingerprint,
        deviceLabel: input.deviceLabel ?? 'Verified Learner Browser',
        userAgentSummary: input.userAgentSummary ?? null,
        maxDevices: matRow.maxDevices,
        now: input.now,
      });

      const [[studentRow], [courseRow], moduleRows] = await Promise.all([
        db
          .select()
          .from(students)
          .where(eq(students.id, input.studentId))
          .limit(1),
        db
          .select({ id: courses.id, name: courses.name })
          .from(courses)
          .where(eq(courses.id, matRow.courseId))
          .limit(1),
        matRow.moduleId
          ? db
              .select({ title: lmsCourseModules.title })
              .from(lmsCourseModules)
              .where(eq(lmsCourseModules.id, matRow.moduleId))
              .limit(1)
          : Promise.resolve([]),
      ]);

      if (!studentRow || !courseRow) {
        throw new LmsRepositoryError(
          404,
          'STUDENT_OR_COURSE_NOT_FOUND',
          'Unable to resolve student or course for licensed material.'
        );
      }

      return {
        material: {
          id: matRow.id,
          materialCode: matRow.materialCode,
          courseId: matRow.courseId,
          moduleId: matRow.moduleId,
          moduleTitle: moduleRows[0]?.title ?? null,
          title: matRow.title,
          resourceType: matRow.resourceType,
          viewOnlyUrl: matRow.viewOnlyUrl,
          versionLabel: matRow.versionLabel,
          licenseTier: matRow.licenseTier,
          allowOfflineVault: matRow.allowOfflineVault,
          allowAuthorizedPrint:
            matRow.licenseTier === 'FRANCHISEE_PARTNER'
              ? matRow.allowAuthorizedPrint
              : false,
          maxDevices: matRow.maxDevices,
          isActive: matRow.isActive,
          createdAt: matRow.createdAt.toISOString(),
          updatedAt: matRow.updatedAt.toISOString(),
        },
        courseTitle: courseRow.name,
        studentId: studentRow.id,
        studentCode: studentRow.studentCode,
        studentName: studentRow.fullName,
        mobile: studentRow.mobile,
        enrollmentId: enrollment.id,
        enrollmentCode: enrollment.enrollmentCode,
        accessValidUntil: enrollment.accessValidUntil,
        activeDeviceCount: deviceResult.activeDeviceCount,
        maxDevices: matRow.maxDevices,
      };
    },
  };
}

// =============================================================================
// IN-MEMORY DETERMINISTIC IMPLEMENTATION (TEST & PREVIEW PARITY)
// =============================================================================

export interface InMemoryLmsCourseSeed {
  readonly id: string;
  readonly courseCode: string;
  readonly slug: string;
  readonly title: string;
  readonly displayOrder?: number;
}

export interface InMemoryLmsStudentSeed {
  readonly id: string;
  readonly studentCode: string;
  readonly fullName: string;
  readonly email: string | null;
  readonly mobile: string;
}

export interface InMemoryLmsEnrollmentSeed {
  readonly id: string;
  readonly enrollmentCode: string;
  readonly studentId: string;
  readonly courseId: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: string;
  readonly batchCode?: string | null;
  readonly digitalAccessGranted?: boolean;
  readonly digitalAccessStatus: DigitalAccessStatus;
  readonly accessValidUntil?: Date | null;
}

export interface InMemoryLmsAttendanceSeed {
  readonly studentId: string;
  readonly status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
}

export interface InMemoryLmsFeePlanSeed {
  readonly studentId: string;
  readonly netPayableInr: number;
  readonly paidAmountInr: number;
  readonly balanceDueInr: number;
}

export interface InMemoryLmsSeed {
  readonly courses?: readonly InMemoryLmsCourseSeed[];
  readonly students?: readonly InMemoryLmsStudentSeed[];
  readonly enrollments?: readonly InMemoryLmsEnrollmentSeed[];
  readonly attendance?: readonly InMemoryLmsAttendanceSeed[];
  readonly feePlans?: readonly InMemoryLmsFeePlanSeed[];
  readonly adminLabels?: ReadonlyMap<string, string>;
  readonly examEvaluator?: (
    studentId: string,
    courseId: string
  ) => {
    readonly assessments: readonly ProgressionAssessmentInput[];
    readonly attempts: readonly ProgressionAttemptInput[];
  };
  readonly onModuleRecordSynced?: (input: {
    readonly studentId: string;
    readonly courseId: string;
    readonly record: ReconciledModuleExamRecord;
  }) => void;
}

interface StoredModule {
  id: string;
  courseId: string;
  moduleNumber: number;
  title: string;
  description: string | null;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredLesson {
  id: string;
  moduleId: string;
  courseId: string;
  lessonNumber: number;
  title: string;
  contentType: LmsLessonContentType;
  summary: string | null;
  bodyMarkdown: string | null;
  videoEmbedUrl: string | null;
  durationMinutes: number;
  isPreview: boolean;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredMaterial {
  id: string;
  materialCode: string;
  courseId: string;
  moduleId: string | null;
  title: string;
  resourceType: LmsStudyMaterialResourceType;
  viewOnlyUrl: string;
  versionLabel: string;
  licenseTier: LmsLicenseTier;
  allowOfflineVault: boolean;
  allowAuthorizedPrint: boolean;
  maxDevices: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredDrmDevice {
  id: string;
  studentId: string;
  deviceFingerprint: string;
  deviceLabel: string;
  userAgentSummary: string | null;
  registeredAt: Date;
  lastSeenAt: Date;
  isActive: boolean;
  revokedAt: Date | null;
  revokedReason: string | null;
}

interface StoredProgress {
  id: string;
  studentId: string;
  enrollmentId: string;
  courseId: string;
  lessonId: string;
  status: LmsLessonProgressStatus;
  watchSeconds: number;
  completedAt: Date | null;
  updatedAt: Date;
}

interface StoredAssignment {
  id: string;
  assignmentCode: string;
  courseId: string;
  moduleId: string | null;
  title: string;
  instructions: string;
  maxMarks: number;
  passingMarks: number;
  dueDaysFromEnrolment: number | null;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  enrollmentId: string;
  submissionText: string;
  attachmentRef: string | null;
  status: LmsAssignmentSubmissionStatus;
  marksAwarded: number | null;
  facultyFeedback: string | null;
  gradedBy: string | null;
  submittedAt: Date;
  gradedAt: Date | null;
  updatedAt: Date;
}

export function createInMemoryLmsRepository(
  seed: InMemoryLmsSeed = {}
): LmsRepository {
  const courseMap = new Map<string, InMemoryLmsCourseSeed>();
  for (const c of seed.courses ?? []) {
    courseMap.set(c.id, c);
  }

  const studentMap = new Map<string, InMemoryLmsStudentSeed>();
  for (const s of seed.students ?? []) {
    studentMap.set(s.id, s);
  }

  const enrollmentsList: InMemoryLmsEnrollmentSeed[] = [
    ...(seed.enrollments ?? []),
  ];
  const attendanceList: InMemoryLmsAttendanceSeed[] = [
    ...(seed.attendance ?? []),
  ];
  const feePlansList: InMemoryLmsFeePlanSeed[] = [...(seed.feePlans ?? [])];
  const adminLabels = new Map<string, string>(seed.adminLabels ?? []);

  const modulesMap = new Map<string, StoredModule>();
  const lessonsMap = new Map<string, StoredLesson>();
  const materialsMap = new Map<string, StoredMaterial>();
  const drmDevicesMap = new Map<string, StoredDrmDevice>();
  const progressMap = new Map<string, StoredProgress>();
  const assignmentsMap = new Map<string, StoredAssignment>();
  const submissionsMap = new Map<string, StoredSubmission>();

  function toLessonDto(l: StoredLesson): LmsLessonDto {
    return {
      id: l.id,
      moduleId: l.moduleId,
      courseId: l.courseId,
      lessonNumber: l.lessonNumber,
      title: l.title,
      contentType: l.contentType,
      summary: l.summary,
      bodyMarkdown: l.bodyMarkdown,
      videoEmbedUrl: l.videoEmbedUrl,
      durationMinutes: l.durationMinutes,
      isPreview: l.isPreview,
      isPublished: l.isPublished,
      createdAt: l.createdAt.toISOString(),
      updatedAt: l.updatedAt.toISOString(),
    };
  }

  function toModuleDto(m: StoredModule): LmsModuleDto {
    const lessons = [...lessonsMap.values()]
      .filter((l) => l.moduleId === m.id)
      .sort((a, b) => a.lessonNumber - b.lessonNumber)
      .map(toLessonDto);
    return {
      id: m.id,
      courseId: m.courseId,
      moduleNumber: m.moduleNumber,
      title: m.title,
      description: m.description,
      isPublished: m.isPublished,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
      lessons,
    };
  }

  function toMaterialDto(mat: StoredMaterial): LmsStudyMaterialDto {
    const mod = mat.moduleId ? modulesMap.get(mat.moduleId) : undefined;
    return {
      id: mat.id,
      materialCode: mat.materialCode,
      courseId: mat.courseId,
      moduleId: mat.moduleId,
      moduleTitle: mod?.title ?? null,
      title: mat.title,
      resourceType: mat.resourceType,
      viewOnlyUrl: mat.viewOnlyUrl,
      versionLabel: mat.versionLabel,
      licenseTier: mat.licenseTier,
      allowOfflineVault: mat.allowOfflineVault,
      allowAuthorizedPrint:
        mat.licenseTier === 'FRANCHISEE_PARTNER'
          ? mat.allowAuthorizedPrint
          : false,
      maxDevices: mat.maxDevices,
      isActive: mat.isActive,
      createdAt: mat.createdAt.toISOString(),
      updatedAt: mat.updatedAt.toISOString(),
    };
  }

  function toAssignmentDto(asn: StoredAssignment): LmsAssignmentDto {
    const mod = asn.moduleId ? modulesMap.get(asn.moduleId) : undefined;
    const subs = [...submissionsMap.values()].filter(
      (s) => s.assignmentId === asn.id
    );
    return {
      id: asn.id,
      assignmentCode: asn.assignmentCode,
      courseId: asn.courseId,
      moduleId: asn.moduleId,
      moduleTitle: mod?.title ?? null,
      title: asn.title,
      instructions: asn.instructions,
      maxMarks: asn.maxMarks,
      passingMarks: asn.passingMarks,
      dueDaysFromEnrolment: asn.dueDaysFromEnrolment,
      isPublished: asn.isPublished,
      submissionCount: subs.length,
      pendingReviewCount: subs.filter(
        (s) => s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW'
      ).length,
      createdAt: asn.createdAt.toISOString(),
      updatedAt: asn.updatedAt.toISOString(),
    };
  }

  function toSubmissionDto(sub: StoredSubmission): LmsAssignmentSubmissionDto {
    const asn = assignmentsMap.get(sub.assignmentId);
    const course = asn ? courseMap.get(asn.courseId) : undefined;
    const student = studentMap.get(sub.studentId);
    const enr = enrollmentsList.find((e) => e.id === sub.enrollmentId);
    const passingMarks = asn?.passingMarks ?? 0;

    return {
      id: sub.id,
      assignmentId: sub.assignmentId,
      assignmentCode: asn?.assignmentCode ?? 'UNKNOWN',
      assignmentTitle: asn?.title ?? 'Assignment',
      courseId: asn?.courseId ?? '',
      courseCode: course?.courseCode ?? '',
      courseTitle: course?.title ?? 'Course',
      maxMarks: asn?.maxMarks ?? 100,
      passingMarks,
      studentId: sub.studentId,
      studentCode: student?.studentCode ?? '',
      studentName: student?.fullName ?? 'Student',
      enrollmentId: sub.enrollmentId,
      enrollmentCode: enr?.enrollmentCode ?? '',
      submissionText: sub.submissionText,
      attachmentRef: sub.attachmentRef,
      status: sub.status,
      marksAwarded: sub.marksAwarded,
      passed:
        sub.status === 'GRADED' && sub.marksAwarded !== null
          ? sub.marksAwarded >= passingMarks
          : null,
      facultyFeedback: sub.facultyFeedback,
      gradedBy: sub.gradedBy,
      gradedByLabel: sub.gradedBy
        ? (adminLabels.get(sub.gradedBy) ?? 'Faculty Evaluator')
        : null,
      submittedAt: sub.submittedAt.toISOString(),
      gradedAt: sub.gradedAt ? sub.gradedAt.toISOString() : null,
      updatedAt: sub.updatedAt.toISOString(),
    };
  }

  function assertActiveEnrollmentMem(
    studentId: string,
    courseId: string,
    now: Date
  ): InMemoryLmsEnrollmentSeed {
    const match = enrollmentsList.find(
      (e) =>
        e.studentId === studentId &&
        e.courseId === courseId &&
        isDigitalAccessActive(
          e.digitalAccessStatus,
          e.accessValidUntil ?? null,
          now,
          e.digitalAccessGranted
        )
    );
    if (!match) {
      throw new LmsRepositoryError(
        403,
        'DIGITAL_ACCESS_LOCKED',
        'Active digital course access is required to view or interact with this LMS course.'
      );
    }
    return match;
  }

  function nextMaterialCodeMem(year: number): string {
    const prefix = `MAT-${year}-`;
    let maxSeq = 0;
    for (const m of materialsMap.values()) {
      if (m.materialCode.startsWith(prefix)) {
        maxSeq = Math.max(maxSeq, parseCodeSeq(m.materialCode, prefix));
      }
    }
    return generateMaterialCode(year, maxSeq + 1);
  }

  function nextAssignmentCodeMem(year: number): string {
    const prefix = `ASN-${year}-`;
    let maxSeq = 0;
    for (const a of assignmentsMap.values()) {
      if (a.assignmentCode.startsWith(prefix)) {
        maxSeq = Math.max(maxSeq, parseCodeSeq(a.assignmentCode, prefix));
      }
    }
    return generateAssignmentCode(year, maxSeq + 1);
  }

  return {
    async findStudentById(studentId) {
      const s = studentMap.get(studentId);
      if (!s) return null;
      return {
        studentId: s.id,
        studentCode: s.studentCode,
        fullName: s.fullName,
        email: s.email,
        mobile: s.mobile,
      };
    },

    async findStudentByEmail(email) {
      const target = email.trim().toLowerCase();
      for (const s of studentMap.values()) {
        if (s.email && s.email.toLowerCase() === target) {
          return {
            studentId: s.id,
            studentCode: s.studentCode,
            fullName: s.fullName,
            email: s.email,
            mobile: s.mobile,
          };
        }
      }
      return null;
    },

    async findStudentByCode(studentCode) {
      const target = studentCode.trim().toUpperCase();
      for (const s of studentMap.values()) {
        if (s.studentCode.toUpperCase() === target) {
          return {
            studentId: s.id,
            studentCode: s.studentCode,
            fullName: s.fullName,
            email: s.email,
            mobile: s.mobile,
          };
        }
      }
      return null;
    },

    async listAdminLmsCourses({ page, pageSize, search }) {
      const searchLower = search?.trim().toLowerCase();
      const sorted = [...courseMap.values()]
        .sort(
          (a, b) =>
            (a.displayOrder ?? 999) - (b.displayOrder ?? 999) ||
            a.title.localeCompare(b.title)
        )
        .filter((c) => {
          if (!searchLower) return true;
          return (
            c.title.toLowerCase().includes(searchLower) ||
            c.courseCode.toLowerCase().includes(searchLower) ||
            c.slug.toLowerCase().includes(searchLower)
          );
        });

      const total = sorted.length;
      const offset = (page - 1) * pageSize;
      const pageItems = sorted.slice(offset, offset + pageSize).map((c) => {
        const cMods = [...modulesMap.values()].filter(
          (m) => m.courseId === c.id
        );
        const cLessons = [...lessonsMap.values()].filter(
          (l) => l.courseId === c.id
        );
        const cMats = [...materialsMap.values()].filter(
          (m) => m.courseId === c.id && m.isActive
        );
        const cAssigns = [...assignmentsMap.values()].filter(
          (a) => a.courseId === c.id
        );
        const cAssignIds = new Set(cAssigns.map((a) => a.id));
        const pendingSubs = [...submissionsMap.values()].filter(
          (s) =>
            cAssignIds.has(s.assignmentId) &&
            (s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW')
        );
        const activeLearners = new Set(
          enrollmentsList
            .filter(
              (e) =>
                e.courseId === c.id &&
                e.digitalAccessStatus === 'ACTIVE' &&
                e.digitalAccessGranted !== false
            )
            .map((e) => e.studentId)
        );

        return {
          courseId: c.id,
          courseCode: c.courseCode,
          courseSlug: c.slug,
          courseTitle: c.title,
          moduleCount: cMods.length,
          publishedModuleCount: cMods.filter((m) => m.isPublished).length,
          lessonCount: cLessons.length,
          publishedLessonCount: cLessons.filter((l) => l.isPublished).length,
          materialCount: cMats.length,
          assignmentCount: cAssigns.length,
          pendingSubmissionsCount: pendingSubs.length,
          activeLearnersCount: activeLearners.size,
        };
      });

      return { items: pageItems, total, page, pageSize };
    },

    async getAdminCourseCurriculum(courseId) {
      const course = courseMap.get(courseId);
      if (!course) return null;

      const modules = [...modulesMap.values()]
        .filter((m) => m.courseId === courseId)
        .sort((a, b) => a.moduleNumber - b.moduleNumber)
        .map(toModuleDto);

      const studyMaterials = [...materialsMap.values()]
        .filter((m) => m.courseId === courseId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(toMaterialDto);

      const assignments = [...assignmentsMap.values()]
        .filter((a) => a.courseId === courseId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(toAssignmentDto);

      return {
        courseId: course.id,
        courseCode: course.courseCode,
        courseSlug: course.slug,
        courseTitle: course.title,
        modules,
        studyMaterials,
        assignments,
      };
    },

    async createModule(input) {
      const course = courseMap.get(input.courseId);
      if (!course) {
        throw new LmsRepositoryError(
          404,
          'COURSE_NOT_FOUND',
          'Target course does not exist.'
        );
      }

      for (const existing of modulesMap.values()) {
        if (
          existing.courseId === input.courseId &&
          existing.moduleNumber === input.moduleNumber
        ) {
          throw new LmsRepositoryError(
            409,
            'MODULE_NUMBER_EXISTS',
            `Module #${input.moduleNumber} already exists for this course.`
          );
        }
      }

      const stored: StoredModule = {
        id: randomUUID(),
        courseId: input.courseId,
        moduleNumber: input.moduleNumber,
        title: input.title,
        description: input.description ?? null,
        isPublished: input.isPublished,
        createdAt: input.now,
        updatedAt: input.now,
      };
      modulesMap.set(stored.id, stored);

      const dto = toModuleDto(stored);
      if (input.onAudit) {
        try {
          await input.onAudit({ module: dto, courseCode: course.courseCode });
        } catch (err) {
          modulesMap.delete(stored.id);
          throw err;
        }
      }
      return dto;
    },

    async updateModule(input) {
      const existing = modulesMap.get(input.moduleId);
      if (!existing) {
        throw new LmsRepositoryError(
          404,
          'MODULE_NOT_FOUND',
          'LMS course module not found.'
        );
      }

      if (
        input.moduleNumber !== undefined &&
        input.moduleNumber !== existing.moduleNumber
      ) {
        for (const other of modulesMap.values()) {
          if (
            other.id !== existing.id &&
            other.courseId === existing.courseId &&
            other.moduleNumber === input.moduleNumber
          ) {
            throw new LmsRepositoryError(
              409,
              'MODULE_NUMBER_EXISTS',
              `Module #${input.moduleNumber} already exists for this course.`
            );
          }
        }
      }

      const snapshot = { ...existing };
      existing.moduleNumber = input.moduleNumber ?? existing.moduleNumber;
      existing.title = input.title ?? existing.title;
      if (input.description !== undefined) {
        existing.description = input.description;
      }
      if (input.isPublished !== undefined) {
        existing.isPublished = input.isPublished;
      }
      existing.updatedAt = input.now;

      const dto = toModuleDto(existing);
      if (input.onAudit) {
        try {
          await input.onAudit(dto);
        } catch (err) {
          Object.assign(existing, snapshot);
          throw err;
        }
      }
      return dto;
    },

    async createLesson(input) {
      const mod = modulesMap.get(input.moduleId);
      if (!mod) {
        throw new LmsRepositoryError(
          404,
          'MODULE_NOT_FOUND',
          'Target LMS module not found.'
        );
      }

      for (const existing of lessonsMap.values()) {
        if (
          existing.moduleId === mod.id &&
          existing.lessonNumber === input.lessonNumber
        ) {
          throw new LmsRepositoryError(
            409,
            'LESSON_NUMBER_EXISTS',
            `Lesson #${input.lessonNumber} already exists in this module.`
          );
        }
      }

      const stored: StoredLesson = {
        id: randomUUID(),
        moduleId: mod.id,
        courseId: mod.courseId,
        lessonNumber: input.lessonNumber,
        title: input.title,
        contentType: input.contentType,
        summary: input.summary ?? null,
        bodyMarkdown: input.bodyMarkdown ?? null,
        videoEmbedUrl: input.videoEmbedUrl ?? null,
        durationMinutes: input.durationMinutes,
        isPreview: input.isPreview,
        isPublished: input.isPublished,
        createdAt: input.now,
        updatedAt: input.now,
      };
      lessonsMap.set(stored.id, stored);

      const dto = toLessonDto(stored);
      if (input.onAudit && dto.isPublished) {
        try {
          await input.onAudit(dto);
        } catch (err) {
          lessonsMap.delete(stored.id);
          throw err;
        }
      }
      return dto;
    },

    async updateLesson(input) {
      const existing = lessonsMap.get(input.lessonId);
      if (!existing) {
        throw new LmsRepositoryError(
          404,
          'LESSON_NOT_FOUND',
          'LMS lesson not found.'
        );
      }

      const nextContentType = input.contentType ?? existing.contentType;
      const nextIsPublished =
        input.isPublished !== undefined
          ? input.isPublished
          : existing.isPublished;
      const nextVideoEmbedUrl =
        input.videoEmbedUrl !== undefined
          ? input.videoEmbedUrl
          : existing.videoEmbedUrl;

      if (
        nextContentType === 'VIDEO' &&
        nextIsPublished &&
        !nextVideoEmbedUrl
      ) {
        throw new LmsRepositoryError(
          400,
          'VIDEO_EMBED_REQUIRED',
          'Published VIDEO lessons must provide a valid HTTPS videoEmbedUrl.'
        );
      }

      if (
        input.lessonNumber !== undefined &&
        input.lessonNumber !== existing.lessonNumber
      ) {
        for (const other of lessonsMap.values()) {
          if (
            other.id !== existing.id &&
            other.moduleId === existing.moduleId &&
            other.lessonNumber === input.lessonNumber
          ) {
            throw new LmsRepositoryError(
              409,
              'LESSON_NUMBER_EXISTS',
              `Lesson #${input.lessonNumber} already exists in this module.`
            );
          }
        }
      }

      const snapshot = { ...existing };
      existing.lessonNumber = input.lessonNumber ?? existing.lessonNumber;
      existing.title = input.title ?? existing.title;
      existing.contentType = nextContentType;
      if (input.summary !== undefined) existing.summary = input.summary;
      if (input.bodyMarkdown !== undefined) {
        existing.bodyMarkdown = input.bodyMarkdown;
      }
      existing.videoEmbedUrl = nextVideoEmbedUrl;
      existing.durationMinutes =
        input.durationMinutes ?? existing.durationMinutes;
      if (input.isPreview !== undefined) existing.isPreview = input.isPreview;
      existing.isPublished = nextIsPublished;
      existing.updatedAt = input.now;

      const dto = toLessonDto(existing);
      if (input.onAudit) {
        try {
          await input.onAudit(dto);
        } catch (err) {
          Object.assign(existing, snapshot);
          throw err;
        }
      }
      return dto;
    },

    async createStudyMaterial(input) {
      if (!courseMap.has(input.courseId)) {
        throw new LmsRepositoryError(
          404,
          'COURSE_NOT_FOUND',
          'Target course does not exist.'
        );
      }
      if (input.moduleId) {
        const mod = modulesMap.get(input.moduleId);
        if (!mod || mod.courseId !== input.courseId) {
          throw new LmsRepositoryError(
            400,
            'INVALID_MODULE_FOR_COURSE',
            'Specified module does not belong to this course.'
          );
        }
      }

      const code =
        input.materialCode ?? nextMaterialCodeMem(input.now.getUTCFullYear());
      for (const existing of materialsMap.values()) {
        if (existing.materialCode === code) {
          throw new LmsRepositoryError(
            409,
            'MATERIAL_CODE_EXISTS',
            `Study material code ${code} already exists.`
          );
        }
      }

      const effectiveTier: LmsLicenseTier =
        input.licenseTier ?? 'STUDENT_INDIVIDUAL';
      const effectiveAllowPrint =
        effectiveTier === 'FRANCHISEE_PARTNER'
          ? (input.allowAuthorizedPrint ?? false)
          : false;

      const stored: StoredMaterial = {
        id: randomUUID(),
        materialCode: code,
        courseId: input.courseId,
        moduleId: input.moduleId ?? null,
        title: input.title,
        resourceType: input.resourceType,
        viewOnlyUrl: input.viewOnlyUrl,
        versionLabel: input.versionLabel,
        licenseTier: effectiveTier,
        allowOfflineVault: input.allowOfflineVault ?? true,
        allowAuthorizedPrint: effectiveAllowPrint,
        maxDevices: input.maxDevices ?? DEFAULT_DRM_MAX_DEVICES,
        isActive: input.isActive,
        createdAt: input.now,
        updatedAt: input.now,
      };
      materialsMap.set(stored.id, stored);

      const dto = toMaterialDto(stored);
      if (input.onAudit) {
        try {
          await input.onAudit(dto);
        } catch (err) {
          materialsMap.delete(stored.id);
          throw err;
        }
      }
      return dto;
    },

    async updateStudyMaterial(input) {
      const existing = materialsMap.get(input.materialId);
      if (!existing) {
        throw new LmsRepositoryError(
          404,
          'MATERIAL_NOT_FOUND',
          'Study material not found.'
        );
      }

      const nextModuleId =
        input.moduleId !== undefined ? input.moduleId : existing.moduleId;
      if (nextModuleId) {
        const mod = modulesMap.get(nextModuleId);
        if (!mod || mod.courseId !== existing.courseId) {
          throw new LmsRepositoryError(
            400,
            'INVALID_MODULE_FOR_COURSE',
            'Specified module does not belong to this course.'
          );
        }
      }

      const nextLicenseTier: LmsLicenseTier =
        input.licenseTier ?? existing.licenseTier;
      if (
        nextLicenseTier === 'STUDENT_INDIVIDUAL' &&
        input.allowAuthorizedPrint === true
      ) {
        throw new LmsRepositoryError(
          400,
          'INVALID_DRM_POLICY',
          'Authorized print is only permitted for FRANCHISEE_PARTNER licenses.'
        );
      }

      const snapshot = { ...existing };
      existing.moduleId = nextModuleId;
      existing.title = input.title ?? existing.title;
      existing.resourceType = input.resourceType ?? existing.resourceType;
      existing.viewOnlyUrl = input.viewOnlyUrl ?? existing.viewOnlyUrl;
      existing.versionLabel = input.versionLabel ?? existing.versionLabel;
      existing.licenseTier = nextLicenseTier;
      if (input.allowOfflineVault !== undefined) {
        existing.allowOfflineVault = input.allowOfflineVault;
      }
      existing.allowAuthorizedPrint =
        nextLicenseTier === 'FRANCHISEE_PARTNER'
          ? (input.allowAuthorizedPrint ?? existing.allowAuthorizedPrint)
          : false;
      if (input.maxDevices !== undefined) {
        existing.maxDevices = input.maxDevices;
      }
      if (input.isActive !== undefined) existing.isActive = input.isActive;
      existing.updatedAt = input.now;

      const dto = toMaterialDto(existing);
      if (input.onAudit) {
        try {
          await input.onAudit(dto);
        } catch (err) {
          Object.assign(existing, snapshot);
          throw err;
        }
      }
      return dto;
    },

    async createAssignment(input) {
      if (!courseMap.has(input.courseId)) {
        throw new LmsRepositoryError(
          404,
          'COURSE_NOT_FOUND',
          'Target course does not exist.'
        );
      }
      if (input.moduleId) {
        const mod = modulesMap.get(input.moduleId);
        if (!mod || mod.courseId !== input.courseId) {
          throw new LmsRepositoryError(
            400,
            'INVALID_MODULE_FOR_COURSE',
            'Specified module does not belong to this course.'
          );
        }
      }

      const code =
        input.assignmentCode ??
        nextAssignmentCodeMem(input.now.getUTCFullYear());
      for (const existing of assignmentsMap.values()) {
        if (existing.assignmentCode === code) {
          throw new LmsRepositoryError(
            409,
            'ASSIGNMENT_CODE_EXISTS',
            `Assignment code ${code} already exists.`
          );
        }
      }

      const stored: StoredAssignment = {
        id: randomUUID(),
        assignmentCode: code,
        courseId: input.courseId,
        moduleId: input.moduleId ?? null,
        title: input.title,
        instructions: input.instructions,
        maxMarks: input.maxMarks,
        passingMarks: input.passingMarks,
        dueDaysFromEnrolment: input.dueDaysFromEnrolment ?? null,
        isPublished: input.isPublished,
        createdAt: input.now,
        updatedAt: input.now,
      };
      assignmentsMap.set(stored.id, stored);

      return toAssignmentDto(stored);
    },

    async updateAssignment(input) {
      const existing = assignmentsMap.get(input.assignmentId);
      if (!existing) {
        throw new LmsRepositoryError(
          404,
          'ASSIGNMENT_NOT_FOUND',
          'LMS assignment not found.'
        );
      }

      const nextMaxMarks = input.maxMarks ?? existing.maxMarks;
      const nextPassingMarks = input.passingMarks ?? existing.passingMarks;
      if (nextPassingMarks > nextMaxMarks) {
        throw new LmsRepositoryError(
          400,
          'INVALID_MARKS_RANGE',
          'passingMarks cannot exceed maxMarks.'
        );
      }

      const nextModuleId =
        input.moduleId !== undefined ? input.moduleId : existing.moduleId;
      if (nextModuleId) {
        const mod = modulesMap.get(nextModuleId);
        if (!mod || mod.courseId !== existing.courseId) {
          throw new LmsRepositoryError(
            400,
            'INVALID_MODULE_FOR_COURSE',
            'Specified module does not belong to this course.'
          );
        }
      }

      existing.moduleId = nextModuleId;
      existing.title = input.title ?? existing.title;
      existing.instructions = input.instructions ?? existing.instructions;
      existing.maxMarks = nextMaxMarks;
      existing.passingMarks = nextPassingMarks;
      if (input.dueDaysFromEnrolment !== undefined) {
        existing.dueDaysFromEnrolment = input.dueDaysFromEnrolment;
      }
      if (input.isPublished !== undefined) {
        existing.isPublished = input.isPublished;
      }
      existing.updatedAt = input.now;

      return toAssignmentDto(existing);
    },

    async listAssignmentSubmissions({
      page,
      pageSize,
      courseId,
      assignmentId,
      status,
      search,
    }) {
      const searchLower = search?.trim().toLowerCase();
      const filtered = [...submissionsMap.values()]
        .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime())
        .map(toSubmissionDto)
        .filter((item) => {
          if (courseId && item.courseId !== courseId) return false;
          if (assignmentId && item.assignmentId !== assignmentId) return false;
          if (status && item.status !== status) return false;
          if (searchLower) {
            const hay = `${item.assignmentCode} ${item.assignmentTitle} ${item.studentCode} ${item.studentName} ${item.courseTitle}`.toLowerCase();
            if (!hay.includes(searchLower)) return false;
          }
          return true;
        });

      const total = filtered.length;
      const offset = (page - 1) * pageSize;
      return {
        items: filtered.slice(offset, offset + pageSize),
        total,
        page,
        pageSize,
      };
    },

    async gradeAssignmentSubmission(input) {
      const existing = submissionsMap.get(input.submissionId);
      if (!existing) {
        throw new LmsRepositoryError(
          404,
          'SUBMISSION_NOT_FOUND',
          'Assignment submission not found.'
        );
      }

      const assignment = assignmentsMap.get(existing.assignmentId);
      if (!assignment) {
        throw new LmsRepositoryError(
          404,
          'ASSIGNMENT_NOT_FOUND',
          'Associated LMS assignment not found.'
        );
      }

      const awarded =
        input.status === 'GRADED' ? (input.marksAwarded ?? null) : null;
      if (awarded !== null && awarded > assignment.maxMarks) {
        throw new LmsRepositoryError(
          400,
          'MARKS_EXCEED_MAX',
          `marksAwarded (${awarded}) cannot exceed assignment maxMarks (${assignment.maxMarks}).`
        );
      }

      const snapshot = { ...existing };
      existing.status = input.status;
      existing.marksAwarded = awarded;
      existing.facultyFeedback = input.facultyFeedback;
      existing.gradedBy = input.gradedByUserId;
      existing.gradedAt = input.now;
      existing.updatedAt = input.now;

      const dto = toSubmissionDto(existing);
      if (assignment.moduleId && seed.onModuleRecordSynced) {
        const mod = modulesMap.get(assignment.moduleId);
        if (mod) {
          seed.onModuleRecordSynced({
            studentId: existing.studentId,
            courseId: assignment.courseId,
            record: {
              moduleNo: mod.moduleNumber,
              moduleTitle: mod.title,
              assignmentSubmitted: input.status !== 'RESUBMIT_REQUIRED',
              maxMarks: assignment.maxMarks,
              obtainedMarks: awarded ?? 0,
              examDate: input.status === 'GRADED' ? toIstDateOnly(input.now) : null,
              passed:
                input.status === 'GRADED' &&
                awarded !== null &&
                awarded >= assignment.passingMarks,
            },
          });
        }
      }
      if (input.onAudit) {
        try {
          await input.onAudit(dto);
        } catch (err) {
          Object.assign(existing, snapshot);
          throw err;
        }
      }
      return dto;
    },

    async getStudentDashboard({ studentId, now }) {
      const student = studentMap.get(studentId);
      if (!student) {
        throw new LmsRepositoryError(
          404,
          'STUDENT_NOT_FOUND',
          'Student profile not found.'
        );
      }

      const activeEnrollments = enrollmentsList.filter(
        (e) =>
          e.studentId === studentId &&
          isDigitalAccessActive(
            e.digitalAccessStatus,
            e.accessValidUntil ?? null,
            now,
            e.digitalAccessGranted
          )
      );

      let totalPublishedLessonsCount = 0;
      let completedLessonsCount = 0;
      let totalPendingAssignments = 0;
      let resumeCandidate: {
        dto: StudentResumeLearningDto;
        sortTs: number;
      } | null = null;

      const enrolledCourses: StudentDashboardCourseCardDto[] =
        activeEnrollments.map((enr) => {
          const cid = enr.courseId;
          const course = courseMap.get(cid);
          const pubMods = [...modulesMap.values()]
            .filter((m) => m.courseId === cid && m.isPublished)
            .sort((a, b) => a.moduleNumber - b.moduleNumber);

          const orderedLessons: Array<{
            mod: StoredModule;
            lesson: StoredLesson;
          }> = [];
          for (const mod of pubMods) {
            const modLessons = [...lessonsMap.values()]
              .filter((l) => l.moduleId === mod.id && l.isPublished)
              .sort((a, b) => a.lessonNumber - b.lessonNumber);
            for (const lesson of modLessons) {
              orderedLessons.push({ mod, lesson });
            }
          }

          let completedCourseLessons = 0;
          let nextLesson: StudentResumeLearningDto | null = null;

          for (const item of orderedLessons) {
            const prog = progressMap.get(`${studentId}:${item.lesson.id}`);
            if (prog?.status === 'COMPLETED') {
              completedCourseLessons += 1;
            } else if (!nextLesson) {
              nextLesson = {
                courseId: cid,
                courseTitle: course?.title ?? enr.courseTitle,
                moduleId: item.mod.id,
                moduleTitle: item.mod.title,
                lessonId: item.lesson.id,
                lessonTitle: item.lesson.title,
                contentType: item.lesson.contentType,
                watchSeconds: prog?.watchSeconds ?? 0,
                status: prog?.status ?? 'NOT_STARTED',
              };
            }

            if (prog && prog.status === 'IN_PROGRESS') {
              const ts = prog.updatedAt.getTime();
              if (!resumeCandidate || ts > resumeCandidate.sortTs) {
                resumeCandidate = {
                  sortTs: ts,
                  dto: {
                    courseId: cid,
                    courseTitle: course?.title ?? enr.courseTitle,
                    moduleId: item.mod.id,
                    moduleTitle: item.mod.title,
                    lessonId: item.lesson.id,
                    lessonTitle: item.lesson.title,
                    contentType: item.lesson.contentType,
                    watchSeconds: prog.watchSeconds,
                    status: prog.status,
                  },
                };
              }
            }
          }

          totalPublishedLessonsCount += orderedLessons.length;
          completedLessonsCount += completedCourseLessons;

          const cAssignments = [...assignmentsMap.values()].filter(
            (a) => a.courseId === cid && a.isPublished
          );
          let pendingAssignmentsCount = 0;
          let gradedAssignmentsCount = 0;
          for (const asn of cAssignments) {
            const sub = [...submissionsMap.values()].find(
              (s) => s.assignmentId === asn.id && s.studentId === studentId
            );
            if (!sub || sub.status === 'RESUBMIT_REQUIRED') {
              pendingAssignmentsCount += 1;
            } else if (sub.status === 'GRADED') {
              gradedAssignmentsCount += 1;
            }
          }
          totalPendingAssignments += pendingAssignmentsCount;

          return {
            enrollmentId: enr.id,
            enrollmentCode: enr.enrollmentCode,
            courseId: cid,
            courseCode: course?.courseCode ?? enr.courseSlug.toUpperCase(),
            courseSlug: course?.slug ?? enr.courseSlug,
            courseTitle: course?.title ?? enr.courseTitle,
            learningMode: enr.learningMode,
            batchCode: enr.batchCode ?? null,
            digitalAccessStatus: enr.digitalAccessStatus,
            digitalAccessGranted: true,
            accessValidUntil: enr.accessValidUntil
              ? enr.accessValidUntil.toISOString()
              : null,
            totalPublishedLessons: orderedLessons.length,
            completedLessons: completedCourseLessons,
            completionPercent: computePercent(
              completedCourseLessons,
              orderedLessons.length
            ),
            pendingAssignmentsCount,
            gradedAssignmentsCount,
            nextLesson,
          };
        });

      const resumeLearning: StudentResumeLearningDto | null =
        (resumeCandidate as { dto: StudentResumeLearningDto } | null)?.dto ??
        enrolledCourses.find((c) => c.nextLesson !== null)?.nextLesson ??
        null;

      const sAttendance = attendanceList.filter(
        (a) => a.studentId === studentId
      );
      const attendedSessions = sAttendance.filter(
        (a) => a.status === 'PRESENT' || a.status === 'LATE'
      ).length;

      const sFees = feePlansList.filter((f) => f.studentId === studentId);
      const totalFeeNetPayableInr = sFees.reduce(
        (sum, f) => sum + f.netPayableInr,
        0
      );
      const totalFeePaidInr = sFees.reduce(
        (sum, f) => sum + f.paidAmountInr,
        0
      );
      const totalFeeBalanceDueInr = sFees.reduce(
        (sum, f) => sum + f.balanceDueInr,
        0
      );

      return {
        student: {
          studentId: student.id,
          studentCode: student.studentCode,
          fullName: student.fullName,
          email: student.email,
          mobile: student.mobile,
        },
        kpis: {
          enrolledActiveCoursesCount: enrolledCourses.length,
          overallCompletionPercent: computePercent(
            completedLessonsCount,
            totalPublishedLessonsCount
          ),
          completedLessonsCount,
          totalPublishedLessonsCount,
          pendingAssignmentsCount: totalPendingAssignments,
          attendancePercent: computePercent(
            attendedSessions,
            sAttendance.length
          ),
          attendedSessions,
          totalAttendanceSessions: sAttendance.length,
          totalFeeNetPayableInr,
          totalFeePaidInr,
          totalFeeBalanceDueInr,
        },
        resumeLearning,
        enrolledCourses,
      };
    },

    async getStudentCoursePlayer({ studentId, courseId, now }) {
      const enrollment = assertActiveEnrollmentMem(studentId, courseId, now);
      const course = courseMap.get(courseId);
      if (!course) {
        throw new LmsRepositoryError(
          404,
          'COURSE_NOT_FOUND',
          'Course not found.'
        );
      }

      const pubMods = [...modulesMap.values()]
        .filter((m) => m.courseId === courseId && m.isPublished)
        .sort((a, b) => a.moduleNumber - b.moduleNumber);

      const cAssignments = [...assignmentsMap.values()].filter(
        (a) => a.courseId === courseId && a.isPublished
      );
      const sSubmissions = [...submissionsMap.values()].filter(
        (s) => s.studentId === studentId
      );
      const examContext = seed.examEvaluator
        ? seed.examEvaluator(studentId, courseId)
        : { assessments: [], attempts: [] };
      const progression = evaluateCourseModuleProgression({
        modules: pubMods,
        assignments: cAssignments,
        submissions: sSubmissions,
        assessments: examContext.assessments,
        attempts: examContext.attempts,
      });

      let totalPublishedLessons = 0;
      let completedLessons = 0;

      const modules: StudentCoursePlayerModuleDto[] = pubMods.map((mod) => {
        const modLessons = [...lessonsMap.values()]
          .filter((l) => l.moduleId === mod.id && l.isPublished)
          .sort((a, b) => a.lessonNumber - b.lessonNumber);
        let modCompleted = 0;
        const lessons: StudentCoursePlayerLessonDto[] = modLessons.map((l) => {
          const prog = progressMap.get(`${studentId}:${l.id}`);
          const status: LmsLessonProgressStatus = prog?.status ?? 'NOT_STARTED';
          if (status === 'COMPLETED') modCompleted += 1;
          return {
            id: l.id,
            moduleId: l.moduleId,
            lessonNumber: l.lessonNumber,
            title: l.title,
            contentType: l.contentType,
            summary: l.summary,
            bodyMarkdown: l.bodyMarkdown,
            videoEmbedUrl: l.videoEmbedUrl,
            durationMinutes: l.durationMinutes,
            isPreview: l.isPreview,
            progress: {
              status,
              watchSeconds: prog?.watchSeconds ?? 0,
              completedAt: prog?.completedAt
                ? prog.completedAt.toISOString()
                : null,
              updatedAt: prog?.updatedAt ? prog.updatedAt.toISOString() : null,
            },
          };
        });

        totalPublishedLessons += lessons.length;
        completedLessons += modCompleted;
        const lockInfo = progression.isModuleLocked(mod.moduleNumber);

        return {
          id: mod.id,
          moduleNumber: mod.moduleNumber,
          title: mod.title,
          description: mod.description,
          completedLessons: modCompleted,
          totalLessons: lessons.length,
          locked: lockInfo.locked,
          lockReason: lockInfo.lockReason,
          practicalSubmitted: lockInfo.practicalSubmitted,
          moduleTestPassed: lockInfo.moduleTestPassed,
          lessons,
        };
      });

      const studyMaterials = [...materialsMap.values()]
        .filter((m) => m.courseId === courseId && m.isActive)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(toMaterialDto);

      const assignments: StudentCoursePlayerAssignmentDto[] = [
        ...assignmentsMap.values(),
      ]
        .filter((a) => a.courseId === courseId && a.isPublished)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((asn) => {
          const mod = asn.moduleId ? modulesMap.get(asn.moduleId) : undefined;
          const sub = [...submissionsMap.values()].find(
            (s) => s.assignmentId === asn.id && s.studentId === studentId
          );
          return {
            id: asn.id,
            assignmentCode: asn.assignmentCode,
            moduleId: asn.moduleId,
            moduleTitle: mod?.title ?? null,
            title: asn.title,
            instructions: asn.instructions,
            maxMarks: asn.maxMarks,
            passingMarks: asn.passingMarks,
            dueDaysFromEnrolment: asn.dueDaysFromEnrolment,
            submission: sub
              ? {
                  id: sub.id,
                  status: sub.status,
                  submissionText: sub.submissionText,
                  attachmentRef: sub.attachmentRef,
                  marksAwarded: sub.marksAwarded,
                  passed:
                    sub.status === 'GRADED' && sub.marksAwarded !== null
                      ? sub.marksAwarded >= asn.passingMarks
                      : null,
                  facultyFeedback: sub.facultyFeedback,
                  submittedAt: sub.submittedAt.toISOString(),
                  gradedAt: sub.gradedAt ? sub.gradedAt.toISOString() : null,
                }
              : null,
          };
        });

      return {
        enrollmentId: enrollment.id,
        enrollmentCode: enrollment.enrollmentCode,
        courseId: course.id,
        courseCode: course.courseCode,
        courseSlug: course.slug,
        courseTitle: course.title,
        learningMode: enrollment.learningMode,
        batchCode: enrollment.batchCode ?? null,
        digitalAccessStatus: enrollment.digitalAccessStatus,
        digitalAccessGranted: true,
        accessValidUntil: enrollment.accessValidUntil
          ? enrollment.accessValidUntil.toISOString()
          : null,
        totalPublishedLessons,
        completedLessons,
        completionPercent: computePercent(
          completedLessons,
          totalPublishedLessons
        ),
        modules,
        studyMaterials,
        assignments,
      };
    },

    async listStudentCourseMaterials({ studentId, courseId, now }) {
      assertActiveEnrollmentMem(studentId, courseId, now);
      return [...materialsMap.values()]
        .filter((m) => m.courseId === courseId && m.isActive)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(toMaterialDto);
    },

    async upsertStudentLessonProgress(input) {
      const lesson = lessonsMap.get(input.lessonId);
      if (!lesson || !lesson.isPublished) {
        throw new LmsRepositoryError(
          404,
          'LESSON_NOT_FOUND',
          'Published lesson not found.'
        );
      }
      const mod = modulesMap.get(lesson.moduleId);
      if (!mod || !mod.isPublished) {
        throw new LmsRepositoryError(
          404,
          'LESSON_NOT_FOUND',
          'Published lesson not found.'
        );
      }

      const enrollment = assertActiveEnrollmentMem(
        input.studentId,
        lesson.courseId,
        input.now
      );

      const coursePubMods = [...modulesMap.values()]
        .filter((m) => m.courseId === lesson.courseId && m.isPublished)
        .sort((a, b) => a.moduleNumber - b.moduleNumber);
      const coursePubAssignments = [...assignmentsMap.values()].filter(
        (a) => a.courseId === lesson.courseId && a.isPublished
      );
      const sSubmissions = [...submissionsMap.values()].filter(
        (s) => s.studentId === input.studentId
      );
      const examContext = seed.examEvaluator
        ? seed.examEvaluator(input.studentId, lesson.courseId)
        : { assessments: [], attempts: [] };
      const progression = evaluateCourseModuleProgression({
        modules: coursePubMods,
        assignments: coursePubAssignments,
        submissions: sSubmissions,
        assessments: examContext.assessments,
        attempts: examContext.attempts,
      });
      const lockCheck = progression.isModuleLocked(mod.moduleNumber);
      if (lockCheck.locked) {
        throw new LmsRepositoryError(
          403,
          'MODULE_PROGRESSION_LOCKED',
          lockCheck.lockReason ??
            `Module ${mod.moduleNumber} is locked until earlier module practicals and MCQs (>=33%) are completed.`
        );
      }

      const student = studentMap.get(input.studentId);

      const key = `${input.studentId}:${lesson.id}`;
      const existing = progressMap.get(key);
      const wasCompleted = existing?.status === 'COMPLETED';
      const nextWatchSeconds = existing
        ? Math.max(existing.watchSeconds, input.watchSeconds)
        : input.watchSeconds;
      const completedAt =
        input.status === 'COMPLETED'
          ? (existing?.completedAt ?? input.now)
          : null;

      const snapshot = existing ? { ...existing } : null;
      const saved: StoredProgress = existing
        ? {
            ...existing,
            enrollmentId: enrollment.id,
            status: input.status,
            watchSeconds: nextWatchSeconds,
            completedAt,
            updatedAt: input.now,
          }
        : {
            id: randomUUID(),
            studentId: input.studentId,
            enrollmentId: enrollment.id,
            courseId: lesson.courseId,
            lessonId: lesson.id,
            status: input.status,
            watchSeconds: nextWatchSeconds,
            completedAt,
            updatedAt: input.now,
          };

      progressMap.set(key, saved);

      const pubModIds = new Set(
        [...modulesMap.values()]
          .filter((m) => m.courseId === lesson.courseId && m.isPublished)
          .map((m) => m.id)
      );
      const pubLessonIds = new Set(
        [...lessonsMap.values()]
          .filter(
            (l) =>
              l.courseId === lesson.courseId &&
              l.isPublished &&
              pubModIds.has(l.moduleId)
          )
          .map((l) => l.id)
      );

      let completedLessons = 0;
      for (const lId of pubLessonIds) {
        if (progressMap.get(`${input.studentId}:${lId}`)?.status === 'COMPLETED') {
          completedLessons += 1;
        }
      }

      const totalPublishedLessons = pubLessonIds.size;
      const courseCompletionPercent = computePercent(
        completedLessons,
        totalPublishedLessons
      );
      const newlyCompleted = !wasCompleted && saved.status === 'COMPLETED';

      const result: StudentLessonProgressResultDto = {
        id: saved.id,
        studentId: saved.studentId,
        studentCode: student?.studentCode ?? '',
        enrollmentId: saved.enrollmentId,
        enrollmentCode: enrollment.enrollmentCode,
        courseId: saved.courseId,
        lessonId: saved.lessonId,
        status: saved.status,
        watchSeconds: saved.watchSeconds,
        completedAt: saved.completedAt ? saved.completedAt.toISOString() : null,
        updatedAt: saved.updatedAt.toISOString(),
        completedLessons,
        totalPublishedLessons,
        courseCompletionPercent,
        newlyCompleted,
      };

      if (input.onAudit && newlyCompleted) {
        try {
          await input.onAudit(result);
        } catch (err) {
          if (snapshot) progressMap.set(key, snapshot);
          else progressMap.delete(key);
          throw err;
        }
      }

      return result;
    },

    async submitStudentAssignment(input) {
      const assignment = assignmentsMap.get(input.assignmentId);
      if (!assignment) {
        throw new LmsRepositoryError(
          404,
          'ASSIGNMENT_NOT_FOUND',
          'Assignment not found.'
        );
      }
      if (!assignment.isPublished) {
        throw new LmsRepositoryError(
          403,
          'ASSIGNMENT_NOT_PUBLISHED',
          'This assignment is not published for student submissions.'
        );
      }

      const enrollment = assertActiveEnrollmentMem(
        input.studentId,
        assignment.courseId,
        input.now
      );

      const existing = [...submissionsMap.values()].find(
        (s) =>
          s.assignmentId === assignment.id && s.studentId === input.studentId
      );
      if (existing && existing.status === 'GRADED') {
        throw new LmsRepositoryError(
          409,
          'SUBMISSION_ALREADY_GRADED',
          'This assignment submission has already been graded and cannot be overwritten.'
        );
      }

      if (existing) {
        existing.enrollmentId = enrollment.id;
        existing.submissionText = input.submissionText;
        existing.attachmentRef = input.attachmentRef ?? null;
        existing.status = 'SUBMITTED';
        existing.submittedAt = input.now;
        existing.updatedAt = input.now;
        return toSubmissionDto(existing);
      }

      const stored: StoredSubmission = {
        id: randomUUID(),
        assignmentId: assignment.id,
        studentId: input.studentId,
        enrollmentId: enrollment.id,
        submissionText: input.submissionText,
        attachmentRef: input.attachmentRef ?? null,
        status: 'SUBMITTED',
        marksAwarded: null,
        facultyFeedback: null,
        gradedBy: null,
        submittedAt: input.now,
        gradedAt: null,
        updatedAt: input.now,
      };
      submissionsMap.set(stored.id, stored);
      return toSubmissionDto(stored);
    },

    async registerDrmDevice(input) {
      const maxDevices = input.maxDevices ?? DEFAULT_DRM_MAX_DEVICES;
      if (!studentMap.has(input.studentId)) {
        throw new LmsRepositoryError(
          404,
          'STUDENT_NOT_FOUND',
          'Student profile not found.'
        );
      }

      const studentDevices = [...drmDevicesMap.values()].filter(
        (d) => d.studentId === input.studentId
      );
      const activeDevices = studentDevices.filter((d) => d.isActive);
      const matched = studentDevices.find(
        (d) => d.deviceFingerprint === input.deviceFingerprint
      );

      if (matched && matched.isActive) {
        matched.deviceLabel = input.deviceLabel;
        if (input.userAgentSummary !== undefined) {
          matched.userAgentSummary = input.userAgentSummary;
        }
        matched.lastSeenAt = input.now;
        return {
          device: {
            id: matched.id,
            studentId: matched.studentId,
            deviceIdMasked: maskDeviceFingerprint(matched.deviceFingerprint),
            deviceLabel: matched.deviceLabel,
            userAgentSummary: matched.userAgentSummary,
            registeredAt: matched.registeredAt.toISOString(),
            lastSeenAt: matched.lastSeenAt.toISOString(),
            isActive: matched.isActive,
          },
          activeDeviceCount: activeDevices.length,
          maxDevices,
          newlyRegistered: false,
        };
      }

      if (activeDevices.length >= maxDevices) {
        throw new LmsRepositoryError(
          403,
          'DEVICE_LIMIT_EXCEEDED',
          `Maximum ${maxDevices} registered devices allowed per account. Please contact Empower Educare admin to reset your device bindings for a genuine device change.`
        );
      }

      let saved: StoredDrmDevice;
      if (matched) {
        matched.deviceLabel = input.deviceLabel;
        matched.userAgentSummary = input.userAgentSummary ?? null;
        matched.registeredAt = input.now;
        matched.lastSeenAt = input.now;
        matched.isActive = true;
        matched.revokedAt = null;
        matched.revokedReason = null;
        saved = matched;
      } else {
        saved = {
          id: randomUUID(),
          studentId: input.studentId,
          deviceFingerprint: input.deviceFingerprint,
          deviceLabel: input.deviceLabel,
          userAgentSummary: input.userAgentSummary ?? null,
          registeredAt: input.now,
          lastSeenAt: input.now,
          isActive: true,
          revokedAt: null,
          revokedReason: null,
        };
        drmDevicesMap.set(saved.id, saved);
      }

      return {
        device: {
          id: saved.id,
          studentId: saved.studentId,
          deviceIdMasked: maskDeviceFingerprint(saved.deviceFingerprint),
          deviceLabel: saved.deviceLabel,
          userAgentSummary: saved.userAgentSummary,
          registeredAt: saved.registeredAt.toISOString(),
          lastSeenAt: saved.lastSeenAt.toISOString(),
          isActive: saved.isActive,
        },
        activeDeviceCount: activeDevices.length + 1,
        maxDevices,
        newlyRegistered: true,
      };
    },

    async listStudentDrmDevices(studentId) {
      const student = studentMap.get(studentId);
      if (!student) {
        throw new LmsRepositoryError(
          404,
          'STUDENT_NOT_FOUND',
          'Student profile not found.'
        );
      }
      const activeDevices = [...drmDevicesMap.values()]
        .filter((d) => d.studentId === studentId && d.isActive)
        .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime());

      return {
        studentId: student.id,
        studentCode: student.studentCode,
        studentName: student.fullName,
        maxDevices: DEFAULT_DRM_MAX_DEVICES,
        activeDeviceCount: activeDevices.length,
        devices: activeDevices.map((d) => ({
          id: d.id,
          studentId: d.studentId,
          deviceIdMasked: maskDeviceFingerprint(d.deviceFingerprint),
          deviceLabel: d.deviceLabel,
          userAgentSummary: d.userAgentSummary,
          registeredAt: d.registeredAt.toISOString(),
          lastSeenAt: d.lastSeenAt.toISOString(),
          isActive: d.isActive,
        })),
      };
    },

    async resetStudentDrmDevices(input) {
      const student = studentMap.get(input.studentId);
      if (!student) {
        throw new LmsRepositoryError(
          404,
          'STUDENT_NOT_FOUND',
          'Student profile not found.'
        );
      }

      const activeDevices = [...drmDevicesMap.values()].filter(
        (d) => d.studentId === input.studentId && d.isActive
      );
      const snapshots = activeDevices.map((d) => ({ ...d }));

      for (const dev of activeDevices) {
        dev.isActive = false;
        dev.revokedAt = input.now;
        dev.revokedReason = input.reason ?? 'Admin device binding reset';
      }

      const result: LmsDrmResetResultDto = {
        studentId: student.id,
        studentCode: student.studentCode,
        revokedCount: activeDevices.length,
        resetAt: input.now.toISOString(),
      };

      if (input.onAudit) {
        try {
          await input.onAudit(result);
        } catch (err) {
          activeDevices.forEach((d, idx) => {
            const snap = snapshots[idx];
            if (snap) Object.assign(d, snap);
          });
          throw err;
        }
      }
      return result;
    },

    async getAuthorizedMaterialForDrm(input) {
      const mat = materialsMap.get(input.materialId);
      if (!mat || !mat.isActive) {
        throw new LmsRepositoryError(
          404,
          'MATERIAL_NOT_FOUND',
          'Active study material not found.'
        );
      }

      const enrollment = assertActiveEnrollmentMem(
        input.studentId,
        mat.courseId,
        input.now
      );

      const deviceResult = await this.registerDrmDevice({
        studentId: input.studentId,
        deviceFingerprint: input.deviceFingerprint,
        deviceLabel: input.deviceLabel ?? 'Verified Learner Browser',
        userAgentSummary: input.userAgentSummary ?? null,
        maxDevices: mat.maxDevices,
        now: input.now,
      });

      const student = studentMap.get(input.studentId);
      const course = courseMap.get(mat.courseId);
      if (!student || !course) {
        throw new LmsRepositoryError(
          404,
          'STUDENT_OR_COURSE_NOT_FOUND',
          'Unable to resolve student or course for licensed material.'
        );
      }

      return {
        material: toMaterialDto(mat),
        courseTitle: course.title,
        studentId: student.id,
        studentCode: student.studentCode,
        studentName: student.fullName,
        mobile: student.mobile,
        enrollmentId: enrollment.id,
        enrollmentCode: enrollment.enrollmentCode,
        accessValidUntil: enrollment.accessValidUntil ?? null,
        activeDeviceCount: deviceResult.activeDeviceCount,
        maxDevices: mat.maxDevices,
      };
    },
  };
}

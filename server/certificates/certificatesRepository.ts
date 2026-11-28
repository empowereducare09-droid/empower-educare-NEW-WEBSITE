import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { MasterAdminDb } from '../db/client.js';
import {
  adminUsers,
  assessmentAttempts,
  assessments,
  certificates,
  courseEnrollments,
  courses,
  studentFeePlans,
  students,
  type AssessmentType,
  type CertificateGrade,
  type CertificateStatus,
} from '../db/schema/index.js';
import {
  computeCertificateGrade,
  MIN_PASSING_PERCENTAGE,
  roundPercentage,
} from '../exams/examsRepository.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 7.0 CERTIFICATE LIFECYCLE REPOSITORY
 *
 * Master Blueprint v3.0 Guarantees:
 * - Certificates MUST ONLY be issued after the student passes all mandatory
 *   published assessments (>= 33% in each stage and >= 33% overall aggregate)
 *   AND has zero unpaid fee dues (unless explicitly overridden by OWNER with an
 *   audit-logged reason).
 * - Public verification (`verifyPublicCertificate`) returns ONLY strictly
 *   sanitized fields: Certificate Number, Student Name, Course Name, Issue Date,
 *   Grade/Result, and Status (VALID | REVOKED | NOT_FOUND) — ZERO PII.
 */

export class CertificatesDomainError extends Error {
  readonly statusCode: 400 | 403 | 404 | 409;
  readonly code: string;

  constructor(
    statusCode: 400 | 403 | 404 | 409,
    code: string,
    message: string
  ) {
    super(message);
    this.name = 'CertificatesDomainError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function formatCertificateNumber(year: number, sequence: number): string {
  const padded = String(Math.max(1, sequence)).padStart(5, '0');
  return `EE-CERT-${year}-${padded}`;
}

export interface MarksheetStageScoreDto {
  readonly assessmentId: string;
  readonly title: string;
  readonly assessmentType: AssessmentType;
  readonly scoreObtained: number;
  readonly maxScore: number;
  readonly percentage: number;
  readonly passingPercentage: number;
  readonly passed: boolean;
}

export interface CertificateDetailDto {
  readonly id: string;
  readonly certificateNumber: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly grade: CertificateGrade;
  readonly percentage: number;
  readonly resultLabel: 'PASS';
  readonly issuedAt: string;
  readonly issuedBy: string | null;
  readonly issuedByLabel: string | null;
  readonly feeOverrideByOwner: boolean;
  readonly feeOverrideReason: string | null;
  readonly status: CertificateStatus;
  readonly revocationReason: string | null;
  readonly revokedAt: string | null;
  readonly stageScores: readonly MarksheetStageScoreDto[];
}

export interface CertificateEligibilityCandidateDto {
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly requiredAssessmentCount: number;
  readonly passedAssessmentCount: number;
  readonly allStagesPassed: boolean;
  readonly aggregatePercentage: number;
  readonly computedGrade: CertificateGrade | 'F';
  readonly balanceDueInr: number;
  readonly feesCleared: boolean;
  readonly isEligibleWithoutOverride: boolean;
  readonly canIssueWithOwnerOverride: boolean;
  readonly blockingReasons: readonly string[];
  readonly existingValidCertificateNumber: string | null;
  readonly stageScores: readonly MarksheetStageScoreDto[];
}

/**
 * STRICT ZERO-PII PUBLIC VERIFICATION PAYLOAD.
 * Never includes mobile, email, address, studentId, enrollmentId, or financial data.
 */
export interface PublicVerifiedCertificateDto {
  readonly certificateNumber: string;
  readonly studentName: string;
  readonly courseName: string;
  readonly issuedAt: string;
  readonly grade: CertificateGrade;
  readonly result: 'PASS';
  readonly status: CertificateStatus;
  readonly revokedAt: string | null;
  readonly revocationReason: string | null;
}

export interface PublicCertificateVerificationResult {
  readonly found: boolean;
  readonly status: 'VALID' | 'REVOKED' | 'NOT_FOUND';
  readonly certificate: PublicVerifiedCertificateDto | null;
}

export interface IssueCertificateInput {
  readonly studentId: string;
  readonly enrollmentId: string;
  readonly courseId?: string;
  readonly issuedByUserId: string;
  readonly isOwner: boolean;
  readonly ownerFeeOverride: boolean;
  readonly ownerFeeOverrideReason?: string;
  readonly now: Date;
}

export interface RevokeCertificateInput {
  readonly certificateId: string;
  readonly revocationReason: string;
  readonly revokedByUserId: string;
  readonly now: Date;
}

export interface CertificatesRepository {
  listCertificates(filters: {
    readonly courseId?: string;
    readonly studentId?: string;
    readonly status?: CertificateStatus;
    readonly search?: string;
  }): Promise<readonly CertificateDetailDto[]>;
  listEligibilityCandidates(filters: {
    readonly courseId?: string;
  }): Promise<readonly CertificateEligibilityCandidateDto[]>;
  issueCertificate(input: IssueCertificateInput): Promise<CertificateDetailDto>;
  revokeCertificate(input: RevokeCertificateInput): Promise<CertificateDetailDto>;
  listStudentCertificates(studentId: string): Promise<readonly CertificateDetailDto[]>;
  verifyPublicCertificate(
    certificateNumber: string
  ): Promise<PublicCertificateVerificationResult>;
}

export function evaluateAssessmentStages(
  courseAssessments: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly assessmentType: AssessmentType;
    readonly passingPercentage: number;
  }>,
  submittedAttempts: ReadonlyArray<{
    readonly assessmentId: string;
    readonly scoreObtained: number;
    readonly maxScore: number;
    readonly percentage: number;
    readonly passed: boolean;
  }>
): {
  readonly stageScores: readonly MarksheetStageScoreDto[];
  readonly allStagesPassed: boolean;
  readonly aggregatePercentage: number;
  readonly passedAssessmentCount: number;
} {
  if (courseAssessments.length === 0) {
    return {
      stageScores: [],
      allStagesPassed: false,
      aggregatePercentage: 0,
      passedAssessmentCount: 0,
    };
  }

  const stageScores: MarksheetStageScoreDto[] = [];
  let totalScoreObtained = 0;
  let totalMaxScore = 0;
  let passedAssessmentCount = 0;

  for (const assessment of courseAssessments) {
    const attemptsForStage = submittedAttempts.filter(
      (a) => a.assessmentId === assessment.id
    );
    const bestAttempt = attemptsForStage.sort(
      (a, b) => b.percentage - a.percentage
    )[0];

    const effectivePassing = Math.max(
      MIN_PASSING_PERCENTAGE,
      assessment.passingPercentage
    );

    if (!bestAttempt) {
      stageScores.push({
        assessmentId: assessment.id,
        title: assessment.title,
        assessmentType: assessment.assessmentType,
        scoreObtained: 0,
        maxScore: 0,
        percentage: 0,
        passingPercentage: effectivePassing,
        passed: false,
      });
      continue;
    }

    const stagePassed =
      bestAttempt.passed && bestAttempt.percentage >= effectivePassing;
    if (stagePassed) {
      passedAssessmentCount += 1;
    }
    totalScoreObtained += bestAttempt.scoreObtained;
    totalMaxScore += bestAttempt.maxScore;

    stageScores.push({
      assessmentId: assessment.id,
      title: assessment.title,
      assessmentType: assessment.assessmentType,
      scoreObtained: bestAttempt.scoreObtained,
      maxScore: bestAttempt.maxScore,
      percentage: bestAttempt.percentage,
      passingPercentage: effectivePassing,
      passed: stagePassed,
    });
  }

  const aggregatePercentage =
    totalMaxScore > 0
      ? roundPercentage(totalScoreObtained, totalMaxScore)
      : stageScores.length > 0
        ? Math.round(
            (stageScores.reduce((sum, s) => sum + s.percentage, 0) /
              stageScores.length) *
              100
          ) / 100
        : 0;

  const allStagesPassed =
    stageScores.length > 0 &&
    passedAssessmentCount === stageScores.length &&
    aggregatePercentage >= MIN_PASSING_PERCENTAGE;

  return {
    stageScores,
    allStagesPassed,
    aggregatePercentage,
    passedAssessmentCount,
  };
}

export function createDrizzleCertificatesRepository(
  db: MasterAdminDb
): CertificatesRepository {
  async function loadStageScoresForPair(
    studentId: string,
    courseId: string
  ): Promise<readonly MarksheetStageScoreDto[]> {
    const courseAssessments = await db
      .select()
      .from(assessments)
      .where(
        and(eq(assessments.courseId, courseId), eq(assessments.isPublished, true))
      );

    if (courseAssessments.length === 0) return [];

    const attempts = await db
      .select()
      .from(assessmentAttempts)
      .where(
        and(
          eq(assessmentAttempts.studentId, studentId),
          inArray(
            assessmentAttempts.assessmentId,
            courseAssessments.map((a) => a.id)
          )
        )
      );

    const submitted = attempts.filter((a) => a.submittedAt !== null);
    return evaluateAssessmentStages(courseAssessments, submitted).stageScores;
  }

  return {
    async listCertificates(filters) {
      const conditions = [];
      if (filters.courseId) {
        conditions.push(eq(certificates.courseId, filters.courseId));
      }
      if (filters.studentId) {
        conditions.push(eq(certificates.studentId, filters.studentId));
      }
      if (filters.status) {
        conditions.push(eq(certificates.status, filters.status));
      }

      const rows = await db
        .select({
          cert: certificates,
          studentCode: students.studentCode,
          studentName: students.fullName,
          enrollmentCode: courseEnrollments.enrollmentCode,
          courseTitle: courses.name,
          issuerName: adminUsers.displayName,
          issuerEmail: adminUsers.email,
        })
        .from(certificates)
        .innerJoin(students, eq(students.id, certificates.studentId))
        .innerJoin(
          courseEnrollments,
          eq(courseEnrollments.id, certificates.enrollmentId)
        )
        .innerJoin(courses, eq(courses.id, certificates.courseId))
        .leftJoin(adminUsers, eq(adminUsers.id, certificates.issuedBy))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(certificates.issuedAt));

      const searchLower = filters.search?.trim().toLowerCase() ?? '';
      const filtered = rows.filter((r) =>
        searchLower
          ? r.cert.certificateNumber.toLowerCase().includes(searchLower) ||
            r.studentName.toLowerCase().includes(searchLower) ||
            r.studentCode.toLowerCase().includes(searchLower) ||
            r.courseTitle.toLowerCase().includes(searchLower)
          : true
      );

      const results: CertificateDetailDto[] = [];
      for (const r of filtered) {
        const stageScores = await loadStageScoresForPair(
          r.cert.studentId,
          r.cert.courseId
        );
        results.push({
          id: r.cert.id,
          certificateNumber: r.cert.certificateNumber,
          studentId: r.cert.studentId,
          studentCode: r.studentCode,
          studentName: r.studentName,
          enrollmentId: r.cert.enrollmentId,
          enrollmentCode: r.enrollmentCode,
          courseId: r.cert.courseId,
          courseTitle: r.courseTitle,
          grade: r.cert.grade,
          percentage: r.cert.percentage,
          resultLabel: 'PASS',
          issuedAt: r.cert.issuedAt.toISOString(),
          issuedBy: r.cert.issuedBy ?? null,
          issuedByLabel: r.issuerName ?? r.issuerEmail ?? null,
          feeOverrideByOwner: r.cert.feeOverrideByOwner,
          feeOverrideReason: r.cert.feeOverrideReason ?? null,
          status: r.cert.status,
          revocationReason: r.cert.revocationReason ?? null,
          revokedAt: r.cert.revokedAt?.toISOString() ?? null,
          stageScores,
        });
      }

      return results;
    },

    async listEligibilityCandidates(filters) {
      const enrollmentRows = await db
        .select({
          enrollmentId: courseEnrollments.id,
          enrollmentCode: courseEnrollments.enrollmentCode,
          studentId: students.id,
          studentCode: students.studentCode,
          studentName: students.fullName,
          courseId: courses.id,
          courseTitle: courses.name,
          balanceDueInr: studentFeePlans.balanceDueInr,
        })
        .from(courseEnrollments)
        .innerJoin(students, eq(students.id, courseEnrollments.studentId))
        .innerJoin(courses, eq(courses.id, courseEnrollments.courseId))
        .leftJoin(
          studentFeePlans,
          eq(studentFeePlans.enrollmentId, courseEnrollments.id)
        )
        .where(
          filters.courseId
            ? eq(courseEnrollments.courseId, filters.courseId)
            : undefined
        )
        .orderBy(desc(courseEnrollments.createdAt));

      if (enrollmentRows.length === 0) {
        return [];
      }

      const publishedAssessments = await db
        .select()
        .from(assessments)
        .where(eq(assessments.isPublished, true));

      const allSubmittedAttempts = await db
        .select()
        .from(assessmentAttempts)
        .where(sql`${assessmentAttempts.submittedAt} IS NOT NULL`);

      const validCertificates = await db
        .select()
        .from(certificates)
        .where(eq(certificates.status, 'VALID'));

      return enrollmentRows.map((row) => {
        const courseAssessments = publishedAssessments.filter(
          (a) => a.courseId === row.courseId
        );
        const studentAttempts = allSubmittedAttempts.filter(
          (a) => a.studentId === row.studentId
        );
        const evaluation = evaluateAssessmentStages(
          courseAssessments,
          studentAttempts
        );

        const balanceDueInr = Math.max(0, row.balanceDueInr ?? 0);
        const feesCleared = balanceDueInr === 0;
        const existingValid = validCertificates.find(
          (c) => c.enrollmentId === row.enrollmentId
        );

        const blockingReasons: string[] = [];
        if (courseAssessments.length === 0) {
          blockingReasons.push('No published mandatory assessment configured for this course.');
        } else if (!evaluation.allStagesPassed) {
          blockingReasons.push(
            `Required assessments not yet passed (${evaluation.passedAssessmentCount}/${courseAssessments.length} passed, minimum 33% per stage).`
          );
        }
        if (!feesCleared) {
          blockingReasons.push(
            `Unpaid fee dues of ₹${balanceDueInr.toLocaleString('en-IN')} remaining (Owner override with reason required).`
          );
        }
        if (existingValid) {
          blockingReasons.push(
            `Valid certificate ${existingValid.certificateNumber} is already issued.`
          );
        }

        const isEligibleWithoutOverride =
          evaluation.allStagesPassed && feesCleared && !existingValid;
        const canIssueWithOwnerOverride =
          evaluation.allStagesPassed && !feesCleared && !existingValid;

        return {
          studentId: row.studentId,
          studentCode: row.studentCode,
          studentName: row.studentName,
          enrollmentId: row.enrollmentId,
          enrollmentCode: row.enrollmentCode,
          courseId: row.courseId,
          courseTitle: row.courseTitle,
          requiredAssessmentCount: courseAssessments.length,
          passedAssessmentCount: evaluation.passedAssessmentCount,
          allStagesPassed: evaluation.allStagesPassed,
          aggregatePercentage: evaluation.aggregatePercentage,
          computedGrade: evaluation.allStagesPassed
            ? computeCertificateGrade(evaluation.aggregatePercentage)
            : 'F',
          balanceDueInr,
          feesCleared,
          isEligibleWithoutOverride,
          canIssueWithOwnerOverride,
          blockingReasons,
          existingValidCertificateNumber: existingValid?.certificateNumber ?? null,
          stageScores: evaluation.stageScores,
        };
      });
    },

    async issueCertificate(input) {
      const [enrollmentRow] = await db
        .select({
          enrollmentId: courseEnrollments.id,
          enrollmentCode: courseEnrollments.enrollmentCode,
          studentId: students.id,
          studentCode: students.studentCode,
          studentName: students.fullName,
          courseId: courses.id,
          courseTitle: courses.name,
          balanceDueInr: studentFeePlans.balanceDueInr,
        })
        .from(courseEnrollments)
        .innerJoin(students, eq(students.id, courseEnrollments.studentId))
        .innerJoin(courses, eq(courses.id, courseEnrollments.courseId))
        .leftJoin(
          studentFeePlans,
          eq(studentFeePlans.enrollmentId, courseEnrollments.id)
        )
        .where(
          and(
            eq(courseEnrollments.id, input.enrollmentId),
            eq(courseEnrollments.studentId, input.studentId)
          )
        )
        .limit(1);

      if (!enrollmentRow) {
        throw new CertificatesDomainError(
          404,
          'ENROLLMENT_NOT_FOUND',
          'Course enrollment was not found for this student.'
        );
      }

      if (input.courseId && input.courseId !== enrollmentRow.courseId) {
        throw new CertificatesDomainError(
          400,
          'COURSE_ENROLLMENT_MISMATCH',
          'Course ID does not match the specified enrollment.'
        );
      }

      const [existingValid] = await db
        .select()
        .from(certificates)
        .where(
          and(
            eq(certificates.enrollmentId, enrollmentRow.enrollmentId),
            eq(certificates.status, 'VALID')
          )
        )
        .limit(1);

      if (existingValid) {
        throw new CertificatesDomainError(
          409,
          'CERTIFICATE_ALREADY_ISSUED',
          `A valid certificate (${existingValid.certificateNumber}) has already been issued for this enrollment.`
        );
      }

      const courseAssessments = await db
        .select()
        .from(assessments)
        .where(
          and(
            eq(assessments.courseId, enrollmentRow.courseId),
            eq(assessments.isPublished, true)
          )
        );

      if (courseAssessments.length === 0) {
        throw new CertificatesDomainError(
          409,
          'NO_PUBLISHED_ASSESSMENTS',
          'Cannot issue certificate: no published assessments exist for this course.'
        );
      }

      const submittedAttempts = await db
        .select()
        .from(assessmentAttempts)
        .where(
          and(
            eq(assessmentAttempts.studentId, enrollmentRow.studentId),
            inArray(
              assessmentAttempts.assessmentId,
              courseAssessments.map((a) => a.id)
            ),
            sql`${assessmentAttempts.submittedAt} IS NOT NULL`
          )
        );

      const evaluation = evaluateAssessmentStages(
        courseAssessments,
        submittedAttempts
      );

      if (!evaluation.allStagesPassed) {
        throw new CertificatesDomainError(
          409,
          'EXAM_CRITERIA_NOT_MET',
          `Certificate blocked: student must achieve at least 33% in every mandatory assessment stage and >=33% overall (${evaluation.passedAssessmentCount}/${courseAssessments.length} passed).`
        );
      }

      const balanceDueInr = Math.max(0, enrollmentRow.balanceDueInr ?? 0);
      let usedOwnerOverride = false;
      let overrideReason: string | null = null;

      if (balanceDueInr > 0) {
        if (!input.ownerFeeOverride) {
          throw new CertificatesDomainError(
            409,
            'UNPAID_DUES_BLOCKED',
            `Certificate blocked: student has ₹${balanceDueInr.toLocaleString('en-IN')} unpaid fee dues. Clear dues or request an OWNER override with audit reason.`
          );
        }
        if (!input.isOwner) {
          throw new CertificatesDomainError(
            403,
            'OWNER_OVERRIDE_REQUIRED',
            'Only an OWNER role administrator may override unpaid fee clearance for certificate issuance.'
          );
        }
        const trimmedReason = input.ownerFeeOverrideReason?.trim() ?? '';
        if (trimmedReason.length < 8) {
          throw new CertificatesDomainError(
            400,
            'OVERRIDE_REASON_REQUIRED',
            'An explicit audit reason (at least 8 characters) is required for OWNER fee override.'
          );
        }
        usedOwnerOverride = true;
        overrideReason = trimmedReason;
      }

      const year = input.now.getUTCFullYear();
      const [countRow] = await db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(certificates);
      const nextSeq = (countRow?.cnt ?? 0) + 1;
      const certificateNumber = formatCertificateNumber(year, nextSeq);
      const grade = computeCertificateGrade(evaluation.aggregatePercentage);

      const [created] = await db
        .insert(certificates)
        .values({
          certificateNumber,
          studentId: enrollmentRow.studentId,
          enrollmentId: enrollmentRow.enrollmentId,
          courseId: enrollmentRow.courseId,
          grade,
          percentage: evaluation.aggregatePercentage,
          issuedAt: input.now,
          issuedBy: input.issuedByUserId,
          feeOverrideByOwner: usedOwnerOverride,
          feeOverrideReason: overrideReason,
          status: 'VALID',
        })
        .returning();

      if (!created) {
        throw new CertificatesDomainError(
          409,
          'INSERT_FAILED',
          'Failed to persist certificate record.'
        );
      }

      const [issuer] = await db
        .select({
          displayName: adminUsers.displayName,
          email: adminUsers.email,
        })
        .from(adminUsers)
        .where(eq(adminUsers.id, input.issuedByUserId))
        .limit(1);

      return {
        id: created.id,
        certificateNumber: created.certificateNumber,
        studentId: created.studentId,
        studentCode: enrollmentRow.studentCode,
        studentName: enrollmentRow.studentName,
        enrollmentId: created.enrollmentId,
        enrollmentCode: enrollmentRow.enrollmentCode,
        courseId: created.courseId,
        courseTitle: enrollmentRow.courseTitle,
        grade: created.grade,
        percentage: created.percentage,
        resultLabel: 'PASS',
        issuedAt: created.issuedAt.toISOString(),
        issuedBy: created.issuedBy ?? null,
        issuedByLabel: issuer?.displayName ?? issuer?.email ?? null,
        feeOverrideByOwner: created.feeOverrideByOwner,
        feeOverrideReason: created.feeOverrideReason ?? null,
        status: created.status,
        revocationReason: null,
        revokedAt: null,
        stageScores: evaluation.stageScores,
      };
    },

    async revokeCertificate(input) {
      const [existing] = await db
        .select({
          cert: certificates,
          studentCode: students.studentCode,
          studentName: students.fullName,
          enrollmentCode: courseEnrollments.enrollmentCode,
          courseTitle: courses.name,
          issuerName: adminUsers.displayName,
          issuerEmail: adminUsers.email,
        })
        .from(certificates)
        .innerJoin(students, eq(students.id, certificates.studentId))
        .innerJoin(
          courseEnrollments,
          eq(courseEnrollments.id, certificates.enrollmentId)
        )
        .innerJoin(courses, eq(courses.id, certificates.courseId))
        .leftJoin(adminUsers, eq(adminUsers.id, certificates.issuedBy))
        .where(eq(certificates.id, input.certificateId))
        .limit(1);

      if (!existing) {
        throw new CertificatesDomainError(
          404,
          'CERTIFICATE_NOT_FOUND',
          'Certificate record was not found.'
        );
      }

      if (existing.cert.status === 'REVOKED') {
        throw new CertificatesDomainError(
          409,
          'CERTIFICATE_ALREADY_REVOKED',
          'This certificate has already been revoked.'
        );
      }

      const [updated] = await db
        .update(certificates)
        .set({
          status: 'REVOKED',
          revocationReason: input.revocationReason,
          revokedAt: input.now,
          revokedBy: input.revokedByUserId,
          updatedAt: input.now,
        })
        .where(eq(certificates.id, input.certificateId))
        .returning();

      if (!updated) {
        throw new CertificatesDomainError(
          404,
          'CERTIFICATE_NOT_FOUND',
          'Certificate record was not found.'
        );
      }

      const stageScores = await loadStageScoresForPair(
        updated.studentId,
        updated.courseId
      );

      return {
        id: updated.id,
        certificateNumber: updated.certificateNumber,
        studentId: updated.studentId,
        studentCode: existing.studentCode,
        studentName: existing.studentName,
        enrollmentId: updated.enrollmentId,
        enrollmentCode: existing.enrollmentCode,
        courseId: updated.courseId,
        courseTitle: existing.courseTitle,
        grade: updated.grade,
        percentage: updated.percentage,
        resultLabel: 'PASS',
        issuedAt: updated.issuedAt.toISOString(),
        issuedBy: updated.issuedBy ?? null,
        issuedByLabel: existing.issuerName ?? existing.issuerEmail ?? null,
        feeOverrideByOwner: updated.feeOverrideByOwner,
        feeOverrideReason: updated.feeOverrideReason ?? null,
        status: updated.status,
        revocationReason: updated.revocationReason ?? null,
        revokedAt: updated.revokedAt?.toISOString() ?? null,
        stageScores,
      };
    },

    async listStudentCertificates(studentId) {
      return this.listCertificates({ studentId });
    },

    async verifyPublicCertificate(certificateNumber) {
      const normalized = certificateNumber.trim().toUpperCase();
      const [row] = await db
        .select({
          certificateNumber: certificates.certificateNumber,
          studentName: students.fullName,
          courseName: courses.name,
          issuedAt: certificates.issuedAt,
          grade: certificates.grade,
          status: certificates.status,
          revokedAt: certificates.revokedAt,
          revocationReason: certificates.revocationReason,
        })
        .from(certificates)
        .innerJoin(students, eq(students.id, certificates.studentId))
        .innerJoin(courses, eq(courses.id, certificates.courseId))
        .where(eq(certificates.certificateNumber, normalized))
        .limit(1);

      if (!row) {
        return {
          found: false,
          status: 'NOT_FOUND',
          certificate: null,
        };
      }

      // STRICT ZERO-PII SANITIZED PROJECTION
      return {
        found: true,
        status: row.status,
        certificate: {
          certificateNumber: row.certificateNumber,
          studentName: row.studentName,
          courseName: row.courseName,
          issuedAt: row.issuedAt.toISOString(),
          grade: row.grade,
          result: 'PASS',
          status: row.status,
          revokedAt: row.revokedAt?.toISOString() ?? null,
          revocationReason:
            row.status === 'REVOKED' ? (row.revocationReason ?? null) : null,
        },
      };
    },
  };
}

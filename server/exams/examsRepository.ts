import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { MasterAdminDb } from '../db/client.js';
import {
  assessmentAttempts,
  assessments,
  courseEnrollments,
  courses,
  examQuestionBank,
  students,
  type AssessmentType,
  type CertificateGrade,
  type ExamDifficulty,
} from '../db/schema/index.js';
import {
  lmsAssignments,
  lmsAssignmentSubmissions,
  lmsCourseModules,
} from '../db/schema/lms.js';
import { evaluateCourseModuleProgression } from './moduleProgression.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 7.0 EXAMINATION ENGINE REPOSITORY
 *
 * - Enforces minimum 33% pass rule per Master Blueprint v3.0.
 * - Server-side auto-grading: never leaks `correctOptionIndex` or `explanation`
 *   when starting an exam attempt.
 * - Enforces active enrollment (`digital_access_status = 'ACTIVE'`), `maxAttempts`,
 *   and `durationMinutes` (+60s clock-skew grace window).
 */

export const MIN_PASSING_PERCENTAGE = 33;
export const EXAM_DURATION_GRACE_SECONDS = 60;

export class ExamsDomainError extends Error {
  readonly statusCode: 400 | 403 | 404 | 409;
  readonly code: string;

  constructor(
    statusCode: 400 | 403 | 404 | 409,
    code: string,
    message: string
  ) {
    super(message);
    this.name = 'ExamsDomainError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function computeCertificateGrade(percentage: number): CertificateGrade {
  if (percentage >= 85) return 'A';
  if (percentage >= 70) return 'B';
  if (percentage >= 55) return 'C';
  if (percentage >= 40) return 'D';
  return 'E';
}

export function roundPercentage(scoreObtained: number, maxScore: number): number {
  if (maxScore <= 0) return 0;
  return Math.round((scoreObtained / maxScore) * 10000) / 100;
}

export interface ExamQuestionDto {
  readonly id: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly moduleNumber: number;
  readonly questionText: string;
  readonly options: readonly string[];
  readonly correctOptionIndex: number;
  readonly marks: number;
  readonly explanation: string | null;
  readonly difficulty: ExamDifficulty;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Sanitized question delivered to a student taking an exam.
 * NEVER contains `correctOptionIndex` or `explanation`.
 */
export interface StudentExamQuestionItem {
  readonly id: string;
  readonly moduleNumber: number;
  readonly questionText: string;
  readonly options: readonly string[];
  readonly marks: number;
  readonly difficulty: ExamDifficulty;
}

export interface AssessmentDto {
  readonly id: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly title: string;
  readonly assessmentType: AssessmentType;
  readonly moduleNumber: number | null;
  readonly durationMinutes: number;
  readonly passingPercentage: number;
  readonly maxAttempts: number;
  readonly questionCount: number;
  readonly availableQuestionCount: number;
  readonly isPublished: boolean;
  readonly createdBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AdminExamResultDto {
  readonly attemptId: string;
  readonly assessmentId: string;
  readonly assessmentTitle: string;
  readonly assessmentType: AssessmentType;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly attemptNumber: number;
  readonly scoreObtained: number;
  readonly maxScore: number;
  readonly percentage: number;
  readonly passed: boolean;
  readonly startedAt: string;
  readonly submittedAt: string | null;
}

export interface StudentAttemptSummaryDto {
  readonly attemptId: string;
  readonly attemptNumber: number;
  readonly scoreObtained: number;
  readonly maxScore: number;
  readonly percentage: number;
  readonly passed: boolean;
  readonly startedAt: string;
  readonly submittedAt: string | null;
}

export interface StudentExamListItemDto {
  readonly assessmentId: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly title: string;
  readonly assessmentType: AssessmentType;
  readonly moduleNumber: number | null;
  readonly durationMinutes: number;
  readonly passingPercentage: number;
  readonly maxAttempts: number;
  readonly questionCount: number;
  readonly attemptsUsed: number;
  readonly attemptsRemaining: number;
  readonly bestPercentage: number | null;
  readonly passed: boolean;
  readonly locked?: boolean;
  readonly lockReason?: string | null;
  readonly prerequisitesMet?: boolean;
  readonly latestAttempt: StudentAttemptSummaryDto | null;
  readonly attempts: readonly StudentAttemptSummaryDto[];
}

export interface StartedStudentExamAttemptDto {
  readonly attemptId: string;
  readonly assessmentId: string;
  readonly assessmentTitle: string;
  readonly assessmentType: AssessmentType;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly enrollmentId: string;
  readonly attemptNumber: number;
  readonly durationMinutes: number;
  readonly passingPercentage: number;
  readonly startedAt: string;
  readonly expiresAt: string;
  readonly totalMarks: number;
  readonly questions: readonly StudentExamQuestionItem[];
}

export interface GradedQuestionBreakdownItem {
  readonly questionId: string;
  readonly questionText: string;
  readonly options: readonly string[];
  readonly selectedOptionIndex: number | null;
  readonly correctOptionIndex: number;
  readonly isCorrect: boolean;
  readonly marksAwarded: number;
  readonly maxMarks: number;
  readonly explanation: string | null;
}

export interface SubmittedStudentExamResultDto {
  readonly attemptId: string;
  readonly assessmentId: string;
  readonly assessmentTitle: string;
  readonly assessmentType: AssessmentType;
  readonly studentCode: string;
  readonly enrollmentCode: string;
  readonly attemptNumber: number;
  readonly scoreObtained: number;
  readonly maxScore: number;
  readonly percentage: number;
  readonly passingPercentage: number;
  readonly passed: boolean;
  readonly grade: CertificateGrade | 'F';
  readonly startedAt: string;
  readonly submittedAt: string;
  readonly questionBreakdown: readonly GradedQuestionBreakdownItem[];
}

export interface CreateExamQuestionInput {
  readonly courseId: string;
  readonly moduleNumber: number;
  readonly questionText: string;
  readonly options: readonly string[];
  readonly correctOptionIndex: number;
  readonly marks: number;
  readonly explanation?: string | null;
  readonly difficulty: ExamDifficulty;
  readonly isActive: boolean;
}

export interface UpdateExamQuestionInput {
  readonly moduleNumber?: number;
  readonly questionText?: string;
  readonly options?: readonly string[];
  readonly correctOptionIndex?: number;
  readonly marks?: number;
  readonly explanation?: string | null;
  readonly difficulty?: ExamDifficulty;
  readonly isActive?: boolean;
}

export interface CreateAssessmentInput {
  readonly courseId: string;
  readonly title: string;
  readonly assessmentType: AssessmentType;
  readonly moduleNumber?: number | null;
  readonly durationMinutes: number;
  readonly passingPercentage: number;
  readonly maxAttempts: number;
  readonly questionCount: number;
  readonly isPublished: boolean;
  readonly createdBy: string;
}

export interface UpdateAssessmentInput {
  readonly title?: string;
  readonly assessmentType?: AssessmentType;
  readonly moduleNumber?: number | null;
  readonly durationMinutes?: number;
  readonly passingPercentage?: number;
  readonly maxAttempts?: number;
  readonly questionCount?: number;
  readonly isPublished?: boolean;
}

export interface BulkImportQuestionInputRow {
  readonly rowNumber?: number;
  readonly courseId?: string | null;
  readonly courseCode?: string | null;
  readonly slug?: string | null;
  readonly moduleNumber: number;
  readonly questionText: string;
  readonly options: readonly string[];
  readonly correctOptionIndex: number;
  readonly marks: number;
  readonly explanation?: string | null;
  readonly difficulty: ExamDifficulty;
  readonly isActive: boolean;
}

export interface BulkImportQuestionError {
  readonly rowNumber: number;
  readonly message: string;
}

export interface BulkImportQuestionsResult {
  readonly importedCount: number;
  readonly skippedCount: number;
  readonly questions: readonly ExamQuestionDto[];
  readonly errors: readonly BulkImportQuestionError[];
}

export interface ExamsRepository {
  listQuestions(filters: {
    readonly courseId?: string;
    readonly moduleNumber?: number;
    readonly difficulty?: ExamDifficulty;
    readonly search?: string;
  }): Promise<readonly ExamQuestionDto[]>;
  createQuestion(input: CreateExamQuestionInput): Promise<ExamQuestionDto>;
  bulkImportQuestions(
    rows: readonly BulkImportQuestionInputRow[]
  ): Promise<BulkImportQuestionsResult>;
  updateQuestion(
    id: string,
    input: UpdateExamQuestionInput
  ): Promise<ExamQuestionDto>;
  listAssessments(filters: {
    readonly courseId?: string;
    readonly assessmentType?: AssessmentType;
    readonly publishedOnly?: boolean;
  }): Promise<readonly AssessmentDto[]>;
  createAssessment(input: CreateAssessmentInput): Promise<AssessmentDto>;
  updateAssessment(
    id: string,
    input: UpdateAssessmentInput
  ): Promise<AssessmentDto>;
  listExamResults(filters: {
    readonly courseId?: string;
    readonly assessmentId?: string;
    readonly studentId?: string;
    readonly passedOnly?: boolean;
  }): Promise<readonly AdminExamResultDto[]>;
  listStudentExams(input: {
    readonly studentId: string;
    readonly now: Date;
  }): Promise<readonly StudentExamListItemDto[]>;
  startStudentExamAttempt(input: {
    readonly studentId: string;
    readonly assessmentId: string;
    readonly enrollmentId?: string;
    readonly now: Date;
  }): Promise<StartedStudentExamAttemptDto>;
  submitStudentExamAttempt(input: {
    readonly studentId: string;
    readonly assessmentId: string;
    readonly attemptId: string;
    readonly answers: Readonly<Record<string, number>>;
    readonly now: Date;
  }): Promise<SubmittedStudentExamResultDto>;
}

export function createDrizzleExamsRepository(db: MasterAdminDb): ExamsRepository {
  return {
    async listQuestions(filters) {
      const conditions = [];
      if (filters.courseId) {
        conditions.push(eq(examQuestionBank.courseId, filters.courseId));
      }
      if (filters.moduleNumber !== undefined) {
        conditions.push(eq(examQuestionBank.moduleNumber, filters.moduleNumber));
      }
      if (filters.difficulty) {
        conditions.push(eq(examQuestionBank.difficulty, filters.difficulty));
      }

      const rows = await db
        .select({
          question: examQuestionBank,
          courseTitle: courses.name,
        })
        .from(examQuestionBank)
        .innerJoin(courses, eq(courses.id, examQuestionBank.courseId))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(
          asc(examQuestionBank.moduleNumber),
          desc(examQuestionBank.createdAt)
        );

      const searchLower = filters.search?.trim().toLowerCase() ?? '';
      return rows
        .filter((row) =>
          searchLower
            ? row.question.questionText.toLowerCase().includes(searchLower) ||
              row.courseTitle.toLowerCase().includes(searchLower)
            : true
        )
        .map(({ question, courseTitle }) => ({
          id: question.id,
          courseId: question.courseId,
          courseTitle,
          moduleNumber: question.moduleNumber,
          questionText: question.questionText,
          options: question.optionsJson,
          correctOptionIndex: question.correctOptionIndex,
          marks: question.marks,
          explanation: question.explanation ?? null,
          difficulty: question.difficulty,
          isActive: question.isActive,
          createdAt: question.createdAt.toISOString(),
          updatedAt: question.updatedAt.toISOString(),
        }));
    },

    async createQuestion(input) {
      const [courseRow] = await db
        .select({ id: courses.id, title: courses.name })
        .from(courses)
        .where(eq(courses.id, input.courseId))
        .limit(1);

      if (!courseRow) {
        throw new ExamsDomainError(404, 'COURSE_NOT_FOUND', 'Course not found.');
      }

      const [created] = await db
        .insert(examQuestionBank)
        .values({
          courseId: input.courseId,
          moduleNumber: input.moduleNumber,
          questionText: input.questionText,
          optionsJson: [...input.options],
          correctOptionIndex: input.correctOptionIndex,
          marks: input.marks,
          explanation: input.explanation ?? null,
          difficulty: input.difficulty,
          isActive: input.isActive,
        })
        .returning();

      if (!created) {
        throw new ExamsDomainError(409, 'INSERT_FAILED', 'Failed to create question.');
      }

      return {
        id: created.id,
        courseId: created.courseId,
        courseTitle: courseRow.title,
        moduleNumber: created.moduleNumber,
        questionText: created.questionText,
        options: created.optionsJson,
        correctOptionIndex: created.correctOptionIndex,
        marks: created.marks,
        explanation: created.explanation ?? null,
        difficulty: created.difficulty,
        isActive: created.isActive,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      };
    },

    async bulkImportQuestions(rows) {
      const courseRows = await db
        .select({
          id: courses.id,
          courseCode: courses.courseCode,
          slug: courses.slug,
          name: courses.name,
        })
        .from(courses);

      const byId = new Map<string, { id: string; name: string }>();
      const byCode = new Map<string, { id: string; name: string }>();
      const bySlug = new Map<string, { id: string; name: string }>();
      for (const c of courseRows) {
        const entry = { id: c.id, name: c.name };
        byId.set(c.id.toLowerCase(), entry);
        byCode.set(c.courseCode.trim().toUpperCase(), entry);
        bySlug.set(c.slug.trim().toLowerCase(), entry);
      }

      const resolveCourse = (row: BulkImportQuestionInputRow) => {
        if (row.courseId) {
          const hit = byId.get(row.courseId.trim().toLowerCase());
          if (hit) return hit;
        }
        if (row.courseCode) {
          const upper = row.courseCode.trim().toUpperCase();
          const hit = byCode.get(upper);
          if (hit) return hit;
          const lower = row.courseCode.trim().toLowerCase();
          const slugHit = bySlug.get(lower);
          if (slugHit) return slugHit;
          const acronymMatch = courseRows.find((c) =>
            c.name.toUpperCase().includes(` ${upper} `) ||
            c.name.toUpperCase().startsWith(`AI POWERED ${upper}`) ||
            c.slug.toLowerCase().includes(lower)
          );
          if (acronymMatch) return { id: acronymMatch.id, name: acronymMatch.name };
        }
        if (row.slug) {
          const hit = bySlug.get(row.slug.trim().toLowerCase());
          if (hit) return hit;
        }
        return null;
      };

      const errors: BulkImportQuestionError[] = [];
      const toInsert: Array<{
        courseId: string;
        courseTitle: string;
        moduleNumber: number;
        questionText: string;
        optionsJson: string[];
        correctOptionIndex: number;
        marks: number;
        explanation: string | null;
        difficulty: ExamDifficulty;
        isActive: boolean;
      }> = [];

      rows.forEach((row, idx) => {
        const rowNumber = row.rowNumber ?? idx + 1;
        const target = resolveCourse(row);
        if (!target) {
          errors.push({
            rowNumber,
            message: `Unknown course reference (${row.courseCode ?? row.slug ?? row.courseId ?? 'missing'}).`,
          });
          return;
        }
        toInsert.push({
          courseId: target.id,
          courseTitle: target.name,
          moduleNumber: row.moduleNumber,
          questionText: row.questionText,
          optionsJson: [...row.options],
          correctOptionIndex: row.correctOptionIndex,
          marks: row.marks,
          explanation: row.explanation ?? null,
          difficulty: row.difficulty,
          isActive: row.isActive,
        });
      });

      if (toInsert.length === 0) {
        return {
          importedCount: 0,
          skippedCount: errors.length,
          questions: [],
          errors,
        };
      }

      const inserted = await db
        .insert(examQuestionBank)
        .values(
          toInsert.map((item) => ({
            courseId: item.courseId,
            moduleNumber: item.moduleNumber,
            questionText: item.questionText,
            optionsJson: item.optionsJson,
            correctOptionIndex: item.correctOptionIndex,
            marks: item.marks,
            explanation: item.explanation,
            difficulty: item.difficulty,
            isActive: item.isActive,
          }))
        )
        .returning();

      const courseTitleById = new Map(toInsert.map((i) => [i.courseId, i.courseTitle]));
      const questions: ExamQuestionDto[] = inserted.map((created) => ({
        id: created.id,
        courseId: created.courseId,
        courseTitle: courseTitleById.get(created.courseId) ?? 'Course',
        moduleNumber: created.moduleNumber,
        questionText: created.questionText,
        options: created.optionsJson,
        correctOptionIndex: created.correctOptionIndex,
        marks: created.marks,
        explanation: created.explanation ?? null,
        difficulty: created.difficulty,
        isActive: created.isActive,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      }));

      return {
        importedCount: questions.length,
        skippedCount: errors.length,
        questions,
        errors,
      };
    },

    async updateQuestion(id, input) {
      const [existing] = await db
        .select({
          question: examQuestionBank,
          courseTitle: courses.name,
        })
        .from(examQuestionBank)
        .innerJoin(courses, eq(courses.id, examQuestionBank.courseId))
        .where(eq(examQuestionBank.id, id))
        .limit(1);

      if (!existing) {
        throw new ExamsDomainError(
          404,
          'QUESTION_NOT_FOUND',
          'Question bank item was not found.'
        );
      }

      const [updated] = await db
        .update(examQuestionBank)
        .set({
          ...(input.moduleNumber !== undefined
            ? { moduleNumber: input.moduleNumber }
            : {}),
          ...(input.questionText !== undefined
            ? { questionText: input.questionText }
            : {}),
          ...(input.options !== undefined
            ? { optionsJson: [...input.options] }
            : {}),
          ...(input.correctOptionIndex !== undefined
            ? { correctOptionIndex: input.correctOptionIndex }
            : {}),
          ...(input.marks !== undefined ? { marks: input.marks } : {}),
          ...(input.explanation !== undefined
            ? { explanation: input.explanation }
            : {}),
          ...(input.difficulty !== undefined
            ? { difficulty: input.difficulty }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(eq(examQuestionBank.id, id))
        .returning();

      if (!updated) {
        throw new ExamsDomainError(
          404,
          'QUESTION_NOT_FOUND',
          'Question bank item was not found.'
        );
      }

      return {
        id: updated.id,
        courseId: updated.courseId,
        courseTitle: existing.courseTitle,
        moduleNumber: updated.moduleNumber,
        questionText: updated.questionText,
        options: updated.optionsJson,
        correctOptionIndex: updated.correctOptionIndex,
        marks: updated.marks,
        explanation: updated.explanation ?? null,
        difficulty: updated.difficulty,
        isActive: updated.isActive,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    },

    async listAssessments(filters) {
      const conditions = [];
      if (filters.courseId) {
        conditions.push(eq(assessments.courseId, filters.courseId));
      }
      if (filters.assessmentType) {
        conditions.push(eq(assessments.assessmentType, filters.assessmentType));
      }
      if (filters.publishedOnly !== undefined) {
        conditions.push(eq(assessments.isPublished, filters.publishedOnly));
      }

      const rows = await db
        .select({
          assessment: assessments,
          courseTitle: courses.name,
        })
        .from(assessments)
        .innerJoin(courses, eq(courses.id, assessments.courseId))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(assessments.createdAt));

      const questionCounts = await db
        .select({
          courseId: examQuestionBank.courseId,
          moduleNumber: examQuestionBank.moduleNumber,
          cnt: sql<number>`count(*)::int`,
        })
        .from(examQuestionBank)
        .where(eq(examQuestionBank.isActive, true))
        .groupBy(examQuestionBank.courseId, examQuestionBank.moduleNumber);

      return rows.map(({ assessment, courseTitle }) => {
        const availableQuestionCount = questionCounts
          .filter(
            (q) =>
              q.courseId === assessment.courseId &&
              (assessment.moduleNumber === null ||
                q.moduleNumber === assessment.moduleNumber)
          )
          .reduce((acc, q) => acc + q.cnt, 0);

        return {
          id: assessment.id,
          courseId: assessment.courseId,
          courseTitle,
          title: assessment.title,
          assessmentType: assessment.assessmentType,
          moduleNumber: assessment.moduleNumber ?? null,
          durationMinutes: assessment.durationMinutes,
          passingPercentage: assessment.passingPercentage,
          maxAttempts: assessment.maxAttempts,
          questionCount: assessment.questionCount,
          availableQuestionCount,
          isPublished: assessment.isPublished,
          createdBy: assessment.createdBy ?? null,
          createdAt: assessment.createdAt.toISOString(),
          updatedAt: assessment.updatedAt.toISOString(),
        };
      });
    },

    async createAssessment(input) {
      const [courseRow] = await db
        .select({ id: courses.id, title: courses.name })
        .from(courses)
        .where(eq(courses.id, input.courseId))
        .limit(1);

      if (!courseRow) {
        throw new ExamsDomainError(404, 'COURSE_NOT_FOUND', 'Course not found.');
      }

      const passingPct = Math.max(
        MIN_PASSING_PERCENTAGE,
        input.passingPercentage
      );

      const [created] = await db
        .insert(assessments)
        .values({
          courseId: input.courseId,
          title: input.title,
          assessmentType: input.assessmentType,
          moduleNumber: input.moduleNumber ?? null,
          durationMinutes: input.durationMinutes,
          passingPercentage: passingPct,
          maxAttempts: input.maxAttempts,
          questionCount: input.questionCount,
          isPublished: input.isPublished,
          createdBy: input.createdBy,
        })
        .returning();

      if (!created) {
        throw new ExamsDomainError(409, 'INSERT_FAILED', 'Failed to create assessment.');
      }

      const matchingQuestions = await db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(examQuestionBank)
        .where(
          and(
            eq(examQuestionBank.courseId, input.courseId),
            eq(examQuestionBank.isActive, true),
            ...(input.moduleNumber
              ? [eq(examQuestionBank.moduleNumber, input.moduleNumber)]
              : [])
          )
        );

      return {
        id: created.id,
        courseId: created.courseId,
        courseTitle: courseRow.title,
        title: created.title,
        assessmentType: created.assessmentType,
        moduleNumber: created.moduleNumber ?? null,
        durationMinutes: created.durationMinutes,
        passingPercentage: created.passingPercentage,
        maxAttempts: created.maxAttempts,
        questionCount: created.questionCount,
        availableQuestionCount: matchingQuestions[0]?.cnt ?? 0,
        isPublished: created.isPublished,
        createdBy: created.createdBy ?? null,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      };
    },

    async updateAssessment(id, input) {
      const [existing] = await db
        .select({
          assessment: assessments,
          courseTitle: courses.name,
        })
        .from(assessments)
        .innerJoin(courses, eq(courses.id, assessments.courseId))
        .where(eq(assessments.id, id))
        .limit(1);

      if (!existing) {
        throw new ExamsDomainError(
          404,
          'ASSESSMENT_NOT_FOUND',
          'Assessment was not found.'
        );
      }

      const [updated] = await db
        .update(assessments)
        .set({
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.assessmentType !== undefined
            ? { assessmentType: input.assessmentType }
            : {}),
          ...(input.moduleNumber !== undefined
            ? { moduleNumber: input.moduleNumber }
            : {}),
          ...(input.durationMinutes !== undefined
            ? { durationMinutes: input.durationMinutes }
            : {}),
          ...(input.passingPercentage !== undefined
            ? {
                passingPercentage: Math.max(
                  MIN_PASSING_PERCENTAGE,
                  input.passingPercentage
                ),
              }
            : {}),
          ...(input.maxAttempts !== undefined
            ? { maxAttempts: input.maxAttempts }
            : {}),
          ...(input.questionCount !== undefined
            ? { questionCount: input.questionCount }
            : {}),
          ...(input.isPublished !== undefined
            ? { isPublished: input.isPublished }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(assessments.id, id))
        .returning();

      if (!updated) {
        throw new ExamsDomainError(
          404,
          'ASSESSMENT_NOT_FOUND',
          'Assessment was not found.'
        );
      }

      const matchingQuestions = await db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(examQuestionBank)
        .where(
          and(
            eq(examQuestionBank.courseId, updated.courseId),
            eq(examQuestionBank.isActive, true),
            ...(updated.moduleNumber
              ? [eq(examQuestionBank.moduleNumber, updated.moduleNumber)]
              : [])
          )
        );

      return {
        id: updated.id,
        courseId: updated.courseId,
        courseTitle: existing.courseTitle,
        title: updated.title,
        assessmentType: updated.assessmentType,
        moduleNumber: updated.moduleNumber ?? null,
        durationMinutes: updated.durationMinutes,
        passingPercentage: updated.passingPercentage,
        maxAttempts: updated.maxAttempts,
        questionCount: updated.questionCount,
        availableQuestionCount: matchingQuestions[0]?.cnt ?? 0,
        isPublished: updated.isPublished,
        createdBy: updated.createdBy ?? null,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    },

    async listExamResults(filters) {
      const conditions = [];
      if (filters.courseId) {
        conditions.push(eq(assessments.courseId, filters.courseId));
      }
      if (filters.assessmentId) {
        conditions.push(eq(assessmentAttempts.assessmentId, filters.assessmentId));
      }
      if (filters.studentId) {
        conditions.push(eq(assessmentAttempts.studentId, filters.studentId));
      }
      if (filters.passedOnly !== undefined) {
        conditions.push(eq(assessmentAttempts.passed, filters.passedOnly));
      }

      const rows = await db
        .select({
          attempt: assessmentAttempts,
          assessmentTitle: assessments.title,
          assessmentType: assessments.assessmentType,
          courseId: assessments.courseId,
          courseTitle: courses.name,
          studentCode: students.studentCode,
          studentName: students.fullName,
          enrollmentCode: courseEnrollments.enrollmentCode,
        })
        .from(assessmentAttempts)
        .innerJoin(assessments, eq(assessments.id, assessmentAttempts.assessmentId))
        .innerJoin(courses, eq(courses.id, assessments.courseId))
        .innerJoin(students, eq(students.id, assessmentAttempts.studentId))
        .innerJoin(
          courseEnrollments,
          eq(courseEnrollments.id, assessmentAttempts.enrollmentId)
        )
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(assessmentAttempts.startedAt));

      return rows.map((row) => ({
        attemptId: row.attempt.id,
        assessmentId: row.attempt.assessmentId,
        assessmentTitle: row.assessmentTitle,
        assessmentType: row.assessmentType,
        courseId: row.courseId,
        courseTitle: row.courseTitle,
        studentId: row.attempt.studentId,
        studentCode: row.studentCode,
        studentName: row.studentName,
        enrollmentId: row.attempt.enrollmentId,
        enrollmentCode: row.enrollmentCode,
        attemptNumber: row.attempt.attemptNumber,
        scoreObtained: row.attempt.scoreObtained,
        maxScore: row.attempt.maxScore,
        percentage: row.attempt.percentage,
        passed: row.attempt.passed,
        startedAt: row.attempt.startedAt.toISOString(),
        submittedAt: row.attempt.submittedAt?.toISOString() ?? null,
      }));
    },

    async listStudentExams({ studentId }) {
      const activeEnrollments = await db
        .select({
          enrollmentId: courseEnrollments.id,
          enrollmentCode: courseEnrollments.enrollmentCode,
          courseId: courseEnrollments.courseId,
          courseTitle: courses.name,
        })
        .from(courseEnrollments)
        .innerJoin(courses, eq(courses.id, courseEnrollments.courseId))
        .where(
          and(
            eq(courseEnrollments.studentId, studentId),
            eq(courseEnrollments.digitalAccessStatus, 'ACTIVE')
          )
        );

      if (activeEnrollments.length === 0) {
        return [];
      }

      const courseIds = activeEnrollments
        .map((e) => e.courseId)
        .filter((cid): cid is string => Boolean(cid));

      if (courseIds.length === 0) {
        return [];
      }

      const publishedAssessments = await db
        .select()
        .from(assessments)
        .where(
          and(
            inArray(assessments.courseId, courseIds),
            eq(assessments.isPublished, true)
          )
        )
        .orderBy(asc(assessments.assessmentType), asc(assessments.createdAt));

      if (publishedAssessments.length === 0) {
        return [];
      }

      const [attempts, courseModules, courseAssignments, studentSubmissions] =
        await Promise.all([
          db
            .select()
            .from(assessmentAttempts)
            .where(
              and(
                eq(assessmentAttempts.studentId, studentId),
                inArray(
                  assessmentAttempts.assessmentId,
                  publishedAssessments.map((a) => a.id)
                )
              )
            )
            .orderBy(desc(assessmentAttempts.attemptNumber)),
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
        ]);

      const progressionByCourse = new Map<
        string,
        ReturnType<typeof evaluateCourseModuleProgression>
      >();
      for (const cid of courseIds) {
        const cAssms = publishedAssessments.filter((a) => a.courseId === cid);
        const cAssmIds = new Set(cAssms.map((a) => a.id));
        progressionByCourse.set(
          cid,
          evaluateCourseModuleProgression({
            modules: courseModules.filter((m) => m.courseId === cid),
            assignments: courseAssignments.filter((a) => a.courseId === cid),
            submissions: studentSubmissions,
            assessments: cAssms,
            attempts: attempts.filter((att) => cAssmIds.has(att.assessmentId)),
          })
        );
      }

      const enrollmentByCourse = new Map(
        activeEnrollments.map((e) => [e.courseId, e])
      );

      return publishedAssessments.map((assessment) => {
        const enrollment = enrollmentByCourse.get(assessment.courseId)!;
        const myAttempts = attempts
          .filter((a) => a.assessmentId === assessment.id)
          .map((a) => ({
            attemptId: a.id,
            attemptNumber: a.attemptNumber,
            scoreObtained: a.scoreObtained,
            maxScore: a.maxScore,
            percentage: a.percentage,
            passed: a.passed,
            startedAt: a.startedAt.toISOString(),
            submittedAt: a.submittedAt?.toISOString() ?? null,
          }));

        const submitted = myAttempts.filter((a) => a.submittedAt !== null);
        const bestPercentage =
          submitted.length > 0
            ? Math.max(...submitted.map((a) => a.percentage))
            : null;
        const passed = submitted.some((a) => a.passed);
        const progression = progressionByCourse.get(assessment.courseId);
        const lockInfo = progression
          ? progression.isAssessmentLocked({
              assessmentType: assessment.assessmentType,
              moduleNumber: assessment.moduleNumber ?? null,
            })
          : { locked: false, lockReason: null, prerequisitesMet: true };

        return {
          assessmentId: assessment.id,
          courseId: assessment.courseId,
          courseTitle: enrollment.courseTitle,
          enrollmentId: enrollment.enrollmentId,
          enrollmentCode: enrollment.enrollmentCode,
          title: assessment.title,
          assessmentType: assessment.assessmentType,
          moduleNumber: assessment.moduleNumber ?? null,
          durationMinutes: assessment.durationMinutes,
          passingPercentage: assessment.passingPercentage,
          maxAttempts: assessment.maxAttempts,
          questionCount: assessment.questionCount,
          attemptsUsed: myAttempts.length,
          attemptsRemaining: Math.max(0, assessment.maxAttempts - myAttempts.length),
          bestPercentage,
          passed,
          locked: lockInfo.locked,
          lockReason: lockInfo.lockReason,
          prerequisitesMet: lockInfo.prerequisitesMet,
          latestAttempt: myAttempts[0] ?? null,
          attempts: myAttempts,
        };
      });
    },

    async startStudentExamAttempt({ studentId, assessmentId, enrollmentId, now }) {
      const [assessmentRow] = await db
        .select({
          assessment: assessments,
          courseTitle: courses.name,
        })
        .from(assessments)
        .innerJoin(courses, eq(courses.id, assessments.courseId))
        .where(eq(assessments.id, assessmentId))
        .limit(1);

      if (!assessmentRow || !assessmentRow.assessment.isPublished) {
        throw new ExamsDomainError(
          404,
          'ASSESSMENT_NOT_FOUND',
          'Published assessment was not found.'
        );
      }

      const enrollmentConditions = [
        eq(courseEnrollments.studentId, studentId),
        eq(courseEnrollments.courseId, assessmentRow.assessment.courseId),
        eq(courseEnrollments.digitalAccessStatus, 'ACTIVE'),
      ];
      if (enrollmentId) {
        enrollmentConditions.push(eq(courseEnrollments.id, enrollmentId));
      }

      const [enrollment] = await db
        .select()
        .from(courseEnrollments)
        .where(and(...enrollmentConditions))
        .limit(1);

      if (!enrollment) {
        throw new ExamsDomainError(
          403,
          'DIGITAL_ACCESS_LOCKED',
          'Active course enrollment is required to start this examination.'
        );
      }

      const [
        courseModules,
        courseAssignments,
        studentSubmissions,
        courseAssessments,
      ] = await Promise.all([
        db
          .select()
          .from(lmsCourseModules)
          .where(
            and(
              eq(lmsCourseModules.courseId, assessmentRow.assessment.courseId),
              eq(lmsCourseModules.isPublished, true)
            )
          )
          .orderBy(asc(lmsCourseModules.moduleNumber)),
        db
          .select()
          .from(lmsAssignments)
          .where(
            and(
              eq(lmsAssignments.courseId, assessmentRow.assessment.courseId),
              eq(lmsAssignments.isPublished, true)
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
              eq(assessments.courseId, assessmentRow.assessment.courseId),
              eq(assessments.isPublished, true)
            )
          ),
      ]);

      const courseAssessmentIds = courseAssessments.map((a) => a.id);
      const studentCourseAttempts =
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
        modules: courseModules,
        assignments: courseAssignments,
        submissions: studentSubmissions,
        assessments: courseAssessments,
        attempts: studentCourseAttempts,
      });

      const lockCheck = progression.isAssessmentLocked({
        assessmentType: assessmentRow.assessment.assessmentType,
        moduleNumber: assessmentRow.assessment.moduleNumber ?? null,
      });
      if (lockCheck.locked) {
        throw new ExamsDomainError(
          403,
          'MODULE_PROGRESSION_LOCKED',
          lockCheck.lockReason ??
            'Complete earlier module practical assignments and module MCQ tests (>=33%) before starting this assessment.'
        );
      }

      const existingAttempts = await db
        .select()
        .from(assessmentAttempts)
        .where(
          and(
            eq(assessmentAttempts.studentId, studentId),
            eq(assessmentAttempts.assessmentId, assessmentId)
          )
        )
        .orderBy(desc(assessmentAttempts.attemptNumber));

      if (existingAttempts.length >= assessmentRow.assessment.maxAttempts) {
        throw new ExamsDomainError(
          409,
          'MAX_ATTEMPTS_EXCEEDED',
          `Maximum allowed attempts (${assessmentRow.assessment.maxAttempts}) have been exhausted for this assessment.`
        );
      }

      const bankQuestions = await db
        .select()
        .from(examQuestionBank)
        .where(
          and(
            eq(examQuestionBank.courseId, assessmentRow.assessment.courseId),
            eq(examQuestionBank.isActive, true),
            ...(assessmentRow.assessment.moduleNumber !== null
              ? [
                  eq(
                    examQuestionBank.moduleNumber,
                    assessmentRow.assessment.moduleNumber
                  ),
                ]
              : [])
          )
        )
        .orderBy(asc(examQuestionBank.moduleNumber), asc(examQuestionBank.createdAt));

      if (bankQuestions.length === 0) {
        throw new ExamsDomainError(
          409,
          'QUESTION_BANK_EMPTY',
          'No active questions are configured in the Question Bank for this assessment.'
        );
      }

      const selected = bankQuestions.slice(
        0,
        Math.min(assessmentRow.assessment.questionCount, bankQuestions.length)
      );
      const maxScore = selected.reduce((sum, q) => sum + q.marks, 0);
      const nextAttemptNumber = (existingAttempts[0]?.attemptNumber ?? 0) + 1;

      const [createdAttempt] = await db
        .insert(assessmentAttempts)
        .values({
          studentId,
          enrollmentId: enrollment.id,
          assessmentId,
          attemptNumber: nextAttemptNumber,
          questionIdsJson: selected.map((q) => q.id),
          answersJson: {},
          scoreObtained: 0,
          maxScore,
          percentage: 0,
          passed: false,
          startedAt: now,
          submittedAt: null,
        })
        .returning();

      if (!createdAttempt) {
        throw new ExamsDomainError(
          409,
          'INSERT_FAILED',
          'Failed to initialize exam attempt.'
        );
      }

      const expiresAt = new Date(
        now.getTime() + assessmentRow.assessment.durationMinutes * 60_000
      );

      // SECURITY: Never include `correctOptionIndex` or `explanation` in start response.
      return {
        attemptId: createdAttempt.id,
        assessmentId,
        assessmentTitle: assessmentRow.assessment.title,
        assessmentType: assessmentRow.assessment.assessmentType,
        courseId: assessmentRow.assessment.courseId,
        courseTitle: assessmentRow.courseTitle,
        enrollmentId: enrollment.id,
        attemptNumber: createdAttempt.attemptNumber,
        durationMinutes: assessmentRow.assessment.durationMinutes,
        passingPercentage: assessmentRow.assessment.passingPercentage,
        startedAt: createdAttempt.startedAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        totalMarks: maxScore,
        questions: selected.map((q) => ({
          id: q.id,
          moduleNumber: q.moduleNumber,
          questionText: q.questionText,
          options: q.optionsJson,
          marks: q.marks,
          difficulty: q.difficulty,
        })),
      };
    },

    async submitStudentExamAttempt({
      studentId,
      assessmentId,
      attemptId,
      answers,
      now,
    }) {
      const [row] = await db
        .select({
          attempt: assessmentAttempts,
          assessment: assessments,
          studentCode: students.studentCode,
          enrollmentCode: courseEnrollments.enrollmentCode,
        })
        .from(assessmentAttempts)
        .innerJoin(assessments, eq(assessments.id, assessmentAttempts.assessmentId))
        .innerJoin(students, eq(students.id, assessmentAttempts.studentId))
        .innerJoin(
          courseEnrollments,
          eq(courseEnrollments.id, assessmentAttempts.enrollmentId)
        )
        .where(
          and(
            eq(assessmentAttempts.id, attemptId),
            eq(assessmentAttempts.assessmentId, assessmentId),
            eq(assessmentAttempts.studentId, studentId)
          )
        )
        .limit(1);

      if (!row) {
        throw new ExamsDomainError(
          404,
          'ATTEMPT_NOT_FOUND',
          'Exam attempt was not found for this student.'
        );
      }

      if (row.attempt.submittedAt !== null) {
        throw new ExamsDomainError(
          409,
          'ATTEMPT_ALREADY_SUBMITTED',
          'This exam attempt has already been submitted and graded.'
        );
      }

      const allowedEndMs =
        row.attempt.startedAt.getTime() +
        row.assessment.durationMinutes * 60_000 +
        EXAM_DURATION_GRACE_SECONDS * 1000;

      if (now.getTime() > allowedEndMs) {
        throw new ExamsDomainError(
          409,
          'EXAM_DURATION_EXPIRED',
          `The ${row.assessment.durationMinutes}-minute examination window has expired.`
        );
      }

      const questionIds = row.attempt.questionIdsJson;
      const bankRows =
        questionIds.length > 0
          ? await db
              .select()
              .from(examQuestionBank)
              .where(inArray(examQuestionBank.id, questionIds))
          : [];
      const bankMap = new Map(bankRows.map((q) => [q.id, q]));

      let scoreObtained = 0;
      let maxScore = 0;
      const sanitizedAnswers: Record<string, number> = {};
      const breakdown: GradedQuestionBreakdownItem[] = [];

      for (const qId of questionIds) {
        const q = bankMap.get(qId);
        if (!q) continue;
        maxScore += q.marks;
        const selectedRaw = answers[qId];
        const selectedOptionIndex =
          typeof selectedRaw === 'number' &&
          Number.isInteger(selectedRaw) &&
          selectedRaw >= 0 &&
          selectedRaw <= 3
            ? selectedRaw
            : null;
        if (selectedOptionIndex !== null) {
          sanitizedAnswers[qId] = selectedOptionIndex;
        }
        const isCorrect =
          selectedOptionIndex !== null &&
          selectedOptionIndex === q.correctOptionIndex;
        const marksAwarded = isCorrect ? q.marks : 0;
        scoreObtained += marksAwarded;

        breakdown.push({
          questionId: q.id,
          questionText: q.questionText,
          options: q.optionsJson,
          selectedOptionIndex,
          correctOptionIndex: q.correctOptionIndex,
          isCorrect,
          marksAwarded,
          maxMarks: q.marks,
          explanation: q.explanation ?? null,
        });
      }

      const effectivePassPct = Math.max(
        MIN_PASSING_PERCENTAGE,
        row.assessment.passingPercentage
      );
      const percentage = roundPercentage(scoreObtained, maxScore);
      const passed = maxScore > 0 && percentage >= effectivePassPct;

      const [updated] = await db
        .update(assessmentAttempts)
        .set({
          answersJson: sanitizedAnswers,
          scoreObtained,
          maxScore,
          percentage,
          passed,
          submittedAt: now,
        })
        .where(eq(assessmentAttempts.id, attemptId))
        .returning();

      if (!updated) {
        throw new ExamsDomainError(
          404,
          'ATTEMPT_NOT_FOUND',
          'Exam attempt was not found.'
        );
      }

      return {
        attemptId: updated.id,
        assessmentId: row.assessment.id,
        assessmentTitle: row.assessment.title,
        assessmentType: row.assessment.assessmentType,
        studentCode: row.studentCode,
        enrollmentCode: row.enrollmentCode,
        attemptNumber: updated.attemptNumber,
        scoreObtained: updated.scoreObtained,
        maxScore: updated.maxScore,
        percentage: updated.percentage,
        passingPercentage: effectivePassPct,
        passed: updated.passed,
        grade: passed ? computeCertificateGrade(percentage) : 'F',
        startedAt: updated.startedAt.toISOString(),
        submittedAt: (updated.submittedAt ?? now).toISOString(),
        questionBreakdown: breakdown,
      };
    },
  };
}

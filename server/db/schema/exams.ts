import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { adminUsers } from './admin.js';
import { courses } from './courses.js';
import { courseEnrollments, students } from './crm.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 7.0 EXAMINATION & CERTIFICATE SCHEMA
 *
 * Normalized examination engine and QR-verifiable certificate lifecycle tables:
 * - `exam_question_bank`: Course & module MCQ bank (4 options, server-only correct index)
 * - `assessments`: Published/draft MODULE_MCQ and FINAL_EXAM schedules (min 33% pass rule)
 * - `assessment_attempts`: Student timed attempts with immutable question snapshot & auto-graded score
 * - `certificates`: Verifiable certificates (`EE-CERT-YYYY-XXXXX`) with lifecycle status & revocation audit
 */

export const examDifficultyEnum = pgEnum('exam_difficulty', [
  'EASY',
  'MEDIUM',
  'HARD',
]);

export const assessmentTypeEnum = pgEnum('assessment_type', [
  'MODULE_MCQ',
  'FINAL_EXAM',
]);

export const certificateStatusEnum = pgEnum('certificate_status', [
  'VALID',
  'REVOKED',
]);

export const certificateGradeEnum = pgEnum('certificate_grade', [
  'A',
  'B',
  'C',
  'D',
  'E',
]);

export type ExamDifficulty = (typeof examDifficultyEnum.enumValues)[number];
export type AssessmentType = (typeof assessmentTypeEnum.enumValues)[number];
export type CertificateStatus = (typeof certificateStatusEnum.enumValues)[number];
export type CertificateGrade = (typeof certificateGradeEnum.enumValues)[number];

export const examQuestionBank = pgTable(
  'exam_question_bank',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    moduleNumber: integer('module_number').default(1).notNull(),
    questionText: text('question_text').notNull(),
    optionsJson: jsonb('options_json').$type<string[]>().notNull(),
    correctOptionIndex: integer('correct_option_index').notNull(),
    marks: integer('marks').default(2).notNull(),
    explanation: text('explanation'),
    difficulty: examDifficultyEnum('difficulty').default('MEDIUM').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('exam_question_bank_course_idx').on(table.courseId),
    index('exam_question_bank_course_module_idx').on(
      table.courseId,
      table.moduleNumber
    ),
    index('exam_question_bank_difficulty_idx').on(table.difficulty),
    check(
      'exam_question_bank_module_positive_chk',
      sql`${table.moduleNumber} >= 1`
    ),
    check(
      'exam_question_bank_correct_index_range_chk',
      sql`${table.correctOptionIndex} >= 0 AND ${table.correctOptionIndex} <= 3`
    ),
    check('exam_question_bank_marks_positive_chk', sql`${table.marks} > 0`),
  ]
);

export const assessments = pgTable(
  'assessments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 220 }).notNull(),
    assessmentType: assessmentTypeEnum('assessment_type')
      .default('MODULE_MCQ')
      .notNull(),
    moduleNumber: integer('module_number'),
    durationMinutes: integer('duration_minutes').default(30).notNull(),
    passingPercentage: integer('passing_percentage').default(33).notNull(),
    maxAttempts: integer('max_attempts').default(3).notNull(),
    questionCount: integer('question_count').default(10).notNull(),
    isPublished: boolean('is_published').default(false).notNull(),
    createdBy: uuid('created_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('assessments_course_idx').on(table.courseId),
    index('assessments_type_idx').on(table.assessmentType),
    index('assessments_published_idx').on(table.isPublished),
    check(
      'assessments_duration_positive_chk',
      sql`${table.durationMinutes} > 0 AND ${table.durationMinutes} <= 300`
    ),
    check(
      'assessments_passing_percentage_range_chk',
      sql`${table.passingPercentage} >= 33 AND ${table.passingPercentage} <= 100`
    ),
    check(
      'assessments_max_attempts_positive_chk',
      sql`${table.maxAttempts} >= 1 AND ${table.maxAttempts} <= 20`
    ),
    check(
      'assessments_question_count_positive_chk',
      sql`${table.questionCount} >= 1 AND ${table.questionCount} <= 200`
    ),
  ]
);

export const assessmentAttempts = pgTable(
  'assessment_attempts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' }),
    enrollmentId: uuid('enrollment_id')
      .notNull()
      .references(() => courseEnrollments.id, { onDelete: 'restrict' }),
    assessmentId: uuid('assessment_id')
      .notNull()
      .references(() => assessments.id, { onDelete: 'restrict' }),
    attemptNumber: integer('attempt_number').notNull(),
    questionIdsJson: jsonb('question_ids_json').$type<string[]>().notNull(),
    answersJson: jsonb('answers_json')
      .$type<Record<string, number>>()
      .default({})
      .notNull(),
    scoreObtained: integer('score_obtained').default(0).notNull(),
    maxScore: integer('max_score').default(0).notNull(),
    percentage: doublePrecision('percentage').default(0).notNull(),
    passed: boolean('passed').default(false).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('assessment_attempts_student_assessment_num_uidx').on(
      table.studentId,
      table.assessmentId,
      table.attemptNumber
    ),
    index('assessment_attempts_student_idx').on(table.studentId),
    index('assessment_attempts_enrollment_idx').on(table.enrollmentId),
    index('assessment_attempts_assessment_idx').on(table.assessmentId),
    check(
      'assessment_attempts_number_positive_chk',
      sql`${table.attemptNumber} >= 1`
    ),
    check(
      'assessment_attempts_scores_non_negative_chk',
      sql`${table.scoreObtained} >= 0 AND ${table.maxScore} >= 0`
    ),
    check(
      'assessment_attempts_percentage_range_chk',
      sql`${table.percentage} >= 0 AND ${table.percentage} <= 100`
    ),
  ]
);

export const certificates = pgTable(
  'certificates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    certificateNumber: varchar('certificate_number', { length: 40 }).notNull(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' }),
    enrollmentId: uuid('enrollment_id')
      .notNull()
      .references(() => courseEnrollments.id, { onDelete: 'restrict' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
    grade: certificateGradeEnum('grade').notNull(),
    percentage: doublePrecision('percentage').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    issuedBy: uuid('issued_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    feeOverrideByOwner: boolean('fee_override_by_owner')
      .default(false)
      .notNull(),
    feeOverrideReason: text('fee_override_reason'),
    status: certificateStatusEnum('status').default('VALID').notNull(),
    revocationReason: text('revocation_reason'),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedBy: uuid('revoked_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('certificates_certificate_number_uidx').on(
      table.certificateNumber
    ),
    index('certificates_student_idx').on(table.studentId),
    index('certificates_enrollment_idx').on(table.enrollmentId),
    index('certificates_course_idx').on(table.courseId),
    index('certificates_status_idx').on(table.status),
    check(
      'certificates_percentage_range_chk',
      sql`${table.percentage} >= 33 AND ${table.percentage} <= 100`
    ),
  ]
);

export type ExamQuestionBankRecord = typeof examQuestionBank.$inferSelect;
export type AssessmentRecord = typeof assessments.$inferSelect;
export type AssessmentAttemptRecord = typeof assessmentAttempts.$inferSelect;
export type CertificateRecord = typeof certificates.$inferSelect;

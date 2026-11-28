import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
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
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 6.0 STUDENT LMS SCHEMA
 *
 * Normalized LMS delivery, view-only study materials, progress tracking, and assignment grading tables:
 * - `lms_course_modules`: Ordered curriculum modules linked to Central Course Master (`courses`)
 * - `lms_lessons`: Structured lessons (VIDEO, READING, PDF_NOTE, PRESENTATION, PRACTICE) within modules
 * - `lms_study_materials`: View-only controlled study material references (never raw public master Drive links)
 * - `lms_lesson_progress`: Per-student, per-lesson progress & watch time validated against active enrollment
 * - `lms_assignments`: Course/module practical assignments with positive max marks & passing thresholds
 * - `lms_assignment_submissions`: Student submissions & faculty grading outcomes (unique per student & assignment)
 */

export const lmsLessonContentTypeEnum = pgEnum('lms_lesson_content_type', [
  'VIDEO',
  'READING',
  'PDF_NOTE',
  'PRESENTATION',
  'PRACTICE',
]);

export const lmsStudyMaterialResourceTypeEnum = pgEnum(
  'lms_study_material_resource_type',
  ['EBOOK', 'PDF_NOTES', 'WORKBOOK', 'SLIDES', 'AUDIO']
);

export const lmsLessonProgressStatusEnum = pgEnum(
  'lms_lesson_progress_status',
  ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED']
);

export const lmsAssignmentSubmissionStatusEnum = pgEnum(
  'lms_assignment_submission_status',
  ['SUBMITTED', 'UNDER_REVIEW', 'GRADED', 'RESUBMIT_REQUIRED']
);

export const lmsLicenseTierEnum = pgEnum('lms_license_tier', [
  'STUDENT_INDIVIDUAL',
  'FRANCHISEE_PARTNER',
]);

export type LmsLessonContentType =
  (typeof lmsLessonContentTypeEnum.enumValues)[number];
export type LmsStudyMaterialResourceType =
  (typeof lmsStudyMaterialResourceTypeEnum.enumValues)[number];
export type LmsLessonProgressStatus =
  (typeof lmsLessonProgressStatusEnum.enumValues)[number];
export type LmsAssignmentSubmissionStatus =
  (typeof lmsAssignmentSubmissionStatusEnum.enumValues)[number];
export type LmsLicenseTier = (typeof lmsLicenseTierEnum.enumValues)[number];

export const lmsCourseModules = pgTable(
  'lms_course_modules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    moduleNumber: integer('module_number').notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    description: text('description'),
    isPublished: boolean('is_published').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('lms_course_modules_course_number_uidx').on(
      table.courseId,
      table.moduleNumber
    ),
    index('lms_course_modules_course_idx').on(table.courseId),
    index('lms_course_modules_published_idx').on(table.isPublished),
    check(
      'lms_course_modules_module_number_positive_chk',
      sql`${table.moduleNumber} > 0`
    ),
  ]
);

export const lmsLessons = pgTable(
  'lms_lessons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    moduleId: uuid('module_id')
      .notNull()
      .references(() => lmsCourseModules.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    lessonNumber: integer('lesson_number').notNull(),
    title: varchar('title', { length: 220 }).notNull(),
    contentType: lmsLessonContentTypeEnum('content_type')
      .default('VIDEO')
      .notNull(),
    summary: text('summary'),
    bodyMarkdown: text('body_markdown'),
    videoEmbedUrl: text('video_embed_url'),
    durationMinutes: integer('duration_minutes').default(0).notNull(),
    isPreview: boolean('is_preview').default(false).notNull(),
    isPublished: boolean('is_published').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('lms_lessons_module_number_uidx').on(
      table.moduleId,
      table.lessonNumber
    ),
    index('lms_lessons_module_idx').on(table.moduleId),
    index('lms_lessons_course_idx').on(table.courseId),
    index('lms_lessons_published_idx').on(table.isPublished),
    index('lms_lessons_content_type_idx').on(table.contentType),
    check(
      'lms_lessons_lesson_number_positive_chk',
      sql`${table.lessonNumber} > 0`
    ),
    check(
      'lms_lessons_duration_non_negative_chk',
      sql`${table.durationMinutes} >= 0`
    ),
  ]
);

export const lmsStudyMaterials = pgTable(
  'lms_study_materials',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    materialCode: varchar('material_code', { length: 48 }).notNull(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    moduleId: uuid('module_id').references(() => lmsCourseModules.id, {
      onDelete: 'set null',
    }),
    title: varchar('title', { length: 220 }).notNull(),
    resourceType: lmsStudyMaterialResourceTypeEnum('resource_type')
      .default('PDF_NOTES')
      .notNull(),
    viewOnlyUrl: text('view_only_url').notNull(),
    versionLabel: varchar('version_label', { length: 48 })
      .default('v1.0')
      .notNull(),
    licenseTier: lmsLicenseTierEnum('license_tier')
      .default('STUDENT_INDIVIDUAL')
      .notNull(),
    allowOfflineVault: boolean('allow_offline_vault').default(true).notNull(),
    allowAuthorizedPrint: boolean('allow_authorized_print')
      .default(false)
      .notNull(),
    maxDevices: integer('max_devices').default(2).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('lms_study_materials_material_code_uidx').on(
      table.materialCode
    ),
    index('lms_study_materials_course_idx').on(table.courseId),
    index('lms_study_materials_module_idx').on(table.moduleId),
    index('lms_study_materials_resource_type_idx').on(table.resourceType),
    index('lms_study_materials_license_tier_idx').on(table.licenseTier),
    index('lms_study_materials_active_idx').on(table.isActive),
    check(
      'lms_study_materials_view_only_url_safe_chk',
      sql`${table.viewOnlyUrl} !~* '^(javascript|data):' AND ${table.viewOnlyUrl} !~* 'drive\\.google\\.com/(drive/folders|uc\\?|open\\?)'`
    ),
    check(
      'lms_study_materials_max_devices_range_chk',
      sql`${table.maxDevices} >= 1 AND ${table.maxDevices} <= 10`
    ),
    check(
      'lms_study_materials_student_no_print_chk',
      sql`${table.licenseTier} <> 'STUDENT_INDIVIDUAL' OR ${table.allowAuthorizedPrint} = false`
    ),
  ]
);

export const lmsDrmDeviceBindings = pgTable(
  'lms_drm_device_bindings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    deviceFingerprint: varchar('device_fingerprint', { length: 128 }).notNull(),
    deviceLabel: varchar('device_label', { length: 120 }).notNull(),
    userAgentSummary: varchar('user_agent_summary', { length: 180 }),
    registeredAt: timestamp('registered_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedReason: varchar('revoked_reason', { length: 240 }),
  },
  (table) => [
    uniqueIndex('lms_drm_device_bindings_student_fp_uidx').on(
      table.studentId,
      table.deviceFingerprint
    ),
    index('lms_drm_device_bindings_student_active_idx').on(
      table.studentId,
      table.isActive
    ),
  ]
);

export const lmsLessonProgress = pgTable(
  'lms_lesson_progress',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' }),
    enrollmentId: uuid('enrollment_id')
      .notNull()
      .references(() => courseEnrollments.id, { onDelete: 'restrict' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lmsLessons.id, { onDelete: 'cascade' }),
    status: lmsLessonProgressStatusEnum('status')
      .default('NOT_STARTED')
      .notNull(),
    watchSeconds: integer('watch_seconds').default(0).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('lms_lesson_progress_student_lesson_uidx').on(
      table.studentId,
      table.lessonId
    ),
    index('lms_lesson_progress_student_course_idx').on(
      table.studentId,
      table.courseId
    ),
    index('lms_lesson_progress_enrollment_idx').on(table.enrollmentId),
    index('lms_lesson_progress_lesson_idx').on(table.lessonId),
    index('lms_lesson_progress_status_idx').on(table.status),
    check(
      'lms_lesson_progress_watch_seconds_non_negative_chk',
      sql`${table.watchSeconds} >= 0`
    ),
  ]
);

export const lmsAssignments = pgTable(
  'lms_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assignmentCode: varchar('assignment_code', { length: 48 }).notNull(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    moduleId: uuid('module_id').references(() => lmsCourseModules.id, {
      onDelete: 'set null',
    }),
    title: varchar('title', { length: 220 }).notNull(),
    instructions: text('instructions').notNull(),
    maxMarks: integer('max_marks').notNull(),
    passingMarks: integer('passing_marks').notNull(),
    dueDaysFromEnrolment: integer('due_days_from_enrolment'),
    isPublished: boolean('is_published').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('lms_assignments_assignment_code_uidx').on(
      table.assignmentCode
    ),
    index('lms_assignments_course_idx').on(table.courseId),
    index('lms_assignments_module_idx').on(table.moduleId),
    index('lms_assignments_published_idx').on(table.isPublished),
    check(
      'lms_assignments_max_marks_positive_chk',
      sql`${table.maxMarks} > 0`
    ),
    check(
      'lms_assignments_passing_marks_non_negative_chk',
      sql`${table.passingMarks} >= 0`
    ),
    check(
      'lms_assignments_passing_lte_max_chk',
      sql`${table.passingMarks} <= ${table.maxMarks}`
    ),
    check(
      'lms_assignments_due_days_positive_chk',
      sql`${table.dueDaysFromEnrolment} IS NULL OR ${table.dueDaysFromEnrolment} > 0`
    ),
  ]
);

export const lmsAssignmentSubmissions = pgTable(
  'lms_assignment_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assignmentId: uuid('assignment_id')
      .notNull()
      .references(() => lmsAssignments.id, { onDelete: 'restrict' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' }),
    enrollmentId: uuid('enrollment_id')
      .notNull()
      .references(() => courseEnrollments.id, { onDelete: 'restrict' }),
    submissionText: text('submission_text').notNull(),
    attachmentRef: text('attachment_ref'),
    status: lmsAssignmentSubmissionStatusEnum('status')
      .default('SUBMITTED')
      .notNull(),
    marksAwarded: integer('marks_awarded'),
    facultyFeedback: text('faculty_feedback'),
    gradedBy: uuid('graded_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    submittedAt: timestamp('submitted_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    gradedAt: timestamp('graded_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('lms_assignment_submissions_assignment_student_uidx').on(
      table.assignmentId,
      table.studentId
    ),
    index('lms_assignment_submissions_assignment_idx').on(table.assignmentId),
    index('lms_assignment_submissions_student_idx').on(table.studentId),
    index('lms_assignment_submissions_enrollment_idx').on(table.enrollmentId),
    index('lms_assignment_submissions_status_idx').on(table.status),
    check(
      'lms_assignment_submissions_marks_non_negative_chk',
      sql`${table.marksAwarded} IS NULL OR ${table.marksAwarded} >= 0`
    ),
  ]
);

export type LmsCourseModuleRecord = typeof lmsCourseModules.$inferSelect;
export type LmsLessonRecord = typeof lmsLessons.$inferSelect;
export type LmsStudyMaterialRecord = typeof lmsStudyMaterials.$inferSelect;
export type LmsLessonProgressRecord = typeof lmsLessonProgress.$inferSelect;
export type LmsAssignmentRecord = typeof lmsAssignments.$inferSelect;
export type LmsAssignmentSubmissionRecord =
  typeof lmsAssignmentSubmissions.$inferSelect;

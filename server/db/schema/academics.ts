import { sql } from 'drizzle-orm';
import {
  check,
  date,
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
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 5.0 ACADEMIC OPERATIONS SCHEMA
 *
 * Normalized academic delivery tables inside `empower_master_admin`:
 * - `academic_batches`: Structured classroom, online, and hybrid training cohorts with capacity bounds
 * - `batch_timetable_slots`: Weekly timetable slots per batch (day, time window, room/topic, faculty)
 * - `batch_student_assignments`: Student cohort assignments with transfer/drop history & active uniqueness guards
 * - `student_attendance_records`: Daily per-batch attendance ledger with unique `(batch_id, student_id, attendance_date)`
 * - `academic_notices`: Targeted institutional & batch-specific academic announcements
 */

export const academicBatchModeEnum = pgEnum('academic_batch_mode', [
  'CLASSROOM',
  'ONLINE',
  'HYBRID',
]);

export const academicBatchStatusEnum = pgEnum('academic_batch_status', [
  'UPCOMING',
  'ACTIVE',
  'COMPLETED',
  'CANCELLED',
]);

export const timetableDayOfWeekEnum = pgEnum('timetable_day_of_week', [
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
  'SUN',
]);

export const batchStudentAssignmentStatusEnum = pgEnum(
  'batch_student_assignment_status',
  ['ACTIVE', 'TRANSFERRED', 'DROPPED']
);

export const attendanceStatusEnum = pgEnum('attendance_status', [
  'PRESENT',
  'ABSENT',
  'LATE',
  'EXCUSED',
]);

export const noticeAudienceEnum = pgEnum('notice_audience', [
  'ALL',
  'STUDENTS',
  'FACULTY',
  'BATCH_SPECIFIC',
]);

export const noticePriorityEnum = pgEnum('notice_priority', [
  'NORMAL',
  'IMPORTANT',
  'URGENT',
]);

export type AcademicBatchMode = (typeof academicBatchModeEnum.enumValues)[number];
export type AcademicBatchStatus = (typeof academicBatchStatusEnum.enumValues)[number];
export type TimetableDayOfWeek = (typeof timetableDayOfWeekEnum.enumValues)[number];
export type BatchStudentAssignmentStatus =
  (typeof batchStudentAssignmentStatusEnum.enumValues)[number];
export type AttendanceStatus = (typeof attendanceStatusEnum.enumValues)[number];
export type NoticeAudience = (typeof noticeAudienceEnum.enumValues)[number];
export type NoticePriority = (typeof noticePriorityEnum.enumValues)[number];

export const academicBatches = pgTable(
  'academic_batches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    batchCode: varchar('batch_code', { length: 48 }).notNull(),
    batchName: varchar('batch_name', { length: 160 }).notNull(),
    courseId: uuid('course_id').references(() => courses.id, {
      onDelete: 'set null',
    }),
    mode: academicBatchModeEnum('mode').default('CLASSROOM').notNull(),
    classroomLabel: varchar('classroom_label', { length: 120 }),
    facultyName: varchar('faculty_name', { length: 120 }).notNull(),
    maxCapacity: integer('max_capacity').notNull(),
    enrolledCount: integer('enrolled_count').default(0).notNull(),
    startDate: date('start_date').notNull(),
    endDate: date('end_date'),
    scheduleSummary: varchar('schedule_summary', { length: 240 }),
    status: academicBatchStatusEnum('status').default('UPCOMING').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('academic_batches_batch_code_uidx').on(table.batchCode),
    index('academic_batches_course_idx').on(table.courseId),
    index('academic_batches_mode_idx').on(table.mode),
    index('academic_batches_status_idx').on(table.status),
    index('academic_batches_start_date_idx').on(table.startDate),
    check(
      'academic_batches_max_capacity_positive_chk',
      sql`${table.maxCapacity} > 0`
    ),
    check(
      'academic_batches_enrolled_count_non_negative_chk',
      sql`${table.enrolledCount} >= 0`
    ),
    check(
      'academic_batches_enrolled_lte_capacity_chk',
      sql`${table.enrolledCount} <= ${table.maxCapacity}`
    ),
  ]
);

export const batchTimetableSlots = pgTable(
  'batch_timetable_slots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => academicBatches.id, { onDelete: 'cascade' }),
    dayOfWeek: timetableDayOfWeekEnum('day_of_week').notNull(),
    startTime: varchar('start_time', { length: 16 }).notNull(),
    endTime: varchar('end_time', { length: 16 }).notNull(),
    topicOrRoom: varchar('topic_or_room', { length: 160 }).notNull(),
    facultyName: varchar('faculty_name', { length: 120 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('batch_timetable_slots_batch_day_start_uidx').on(
      table.batchId,
      table.dayOfWeek,
      table.startTime
    ),
    index('batch_timetable_slots_batch_idx').on(table.batchId),
    index('batch_timetable_slots_day_idx').on(table.dayOfWeek),
  ]
);

export const batchStudentAssignments = pgTable(
  'batch_student_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => academicBatches.id, { onDelete: 'restrict' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' }),
    enrollmentId: uuid('enrollment_id')
      .notNull()
      .references(() => courseEnrollments.id, { onDelete: 'restrict' }),
    assignedDate: date('assigned_date').notNull(),
    status: batchStudentAssignmentStatusEnum('status')
      .default('ACTIVE')
      .notNull(),
    transferNote: text('transfer_note'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('batch_student_assignments_active_batch_student_uidx')
      .on(table.batchId, table.studentId)
      .where(sql`${table.status} = 'ACTIVE'`),
    uniqueIndex('batch_student_assignments_active_enrollment_uidx')
      .on(table.enrollmentId)
      .where(sql`${table.status} = 'ACTIVE'`),
    index('batch_student_assignments_batch_idx').on(table.batchId),
    index('batch_student_assignments_student_idx').on(table.studentId),
    index('batch_student_assignments_enrollment_idx').on(table.enrollmentId),
    index('batch_student_assignments_status_idx').on(table.status),
  ]
);

export const studentAttendanceRecords = pgTable(
  'student_attendance_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => academicBatches.id, { onDelete: 'restrict' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' }),
    attendanceDate: date('attendance_date').notNull(),
    status: attendanceStatusEnum('status').notNull(),
    remarks: text('remarks'),
    markedBy: uuid('marked_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    markedAt: timestamp('marked_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('student_attendance_batch_student_date_uidx').on(
      table.batchId,
      table.studentId,
      table.attendanceDate
    ),
    index('student_attendance_batch_date_idx').on(
      table.batchId,
      table.attendanceDate
    ),
    index('student_attendance_student_idx').on(table.studentId),
    index('student_attendance_status_idx').on(table.status),
  ]
);

export const academicNotices = pgTable(
  'academic_notices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    noticeCode: varchar('notice_code', { length: 48 }).notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    body: text('body').notNull(),
    audience: noticeAudienceEnum('audience').default('ALL').notNull(),
    batchId: uuid('batch_id').references(() => academicBatches.id, {
      onDelete: 'set null',
    }),
    priority: noticePriorityEnum('priority').default('NORMAL').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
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
    uniqueIndex('academic_notices_notice_code_uidx').on(table.noticeCode),
    index('academic_notices_audience_idx').on(table.audience),
    index('academic_notices_batch_idx').on(table.batchId),
    index('academic_notices_priority_idx').on(table.priority),
    index('academic_notices_published_at_idx').on(table.publishedAt),
    check(
      'academic_notices_batch_specific_chk',
      sql`${table.audience} <> 'BATCH_SPECIFIC' OR ${table.batchId} IS NOT NULL`
    ),
  ]
);

export type AcademicBatchRecord = typeof academicBatches.$inferSelect;
export type BatchTimetableSlotRecord = typeof batchTimetableSlots.$inferSelect;
export type BatchStudentAssignmentRecord =
  typeof batchStudentAssignments.$inferSelect;
export type StudentAttendanceRecord =
  typeof studentAttendanceRecords.$inferSelect;
export type AcademicNoticeRecord = typeof academicNotices.$inferSelect;

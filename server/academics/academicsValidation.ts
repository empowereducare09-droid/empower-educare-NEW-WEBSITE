import { z } from 'zod';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 5.0 ACADEMIC OPERATIONS VALIDATION
 *
 * Strict Zod request/query schemas and deterministic institutional code
 * generators for Academic Batches (`BCH-YYYY-XXXX`) and Notices (`NTC-YYYY-XXXX`).
 */

export const ACADEMIC_BATCH_MODES = ['CLASSROOM', 'ONLINE', 'HYBRID'] as const;
export const ACADEMIC_BATCH_STATUSES = [
  'UPCOMING',
  'ACTIVE',
  'COMPLETED',
  'CANCELLED',
] as const;
export const TIMETABLE_DAYS_OF_WEEK = [
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
  'SUN',
] as const;
export const BATCH_ASSIGNMENT_STATUSES = [
  'ACTIVE',
  'TRANSFERRED',
  'DROPPED',
] as const;
export const ATTENDANCE_STATUSES = [
  'PRESENT',
  'ABSENT',
  'LATE',
  'EXCUSED',
] as const;
export const NOTICE_AUDIENCES = [
  'ALL',
  'STUDENTS',
  'FACULTY',
  'BATCH_SPECIFIC',
] as const;
export const NOTICE_PRIORITIES = ['NORMAL', 'IMPORTANT', 'URGENT'] as const;

export const academicBatchModeSchema = z.enum(ACADEMIC_BATCH_MODES);
export const academicBatchStatusSchema = z.enum(ACADEMIC_BATCH_STATUSES);
export const timetableDayOfWeekSchema = z.enum(TIMETABLE_DAYS_OF_WEEK);
export const batchAssignmentStatusSchema = z.enum(BATCH_ASSIGNMENT_STATUSES);
export const attendanceStatusSchema = z.enum(ATTENDANCE_STATUSES);
export const noticeAudienceSchema = z.enum(NOTICE_AUDIENCES);
export const noticePrioritySchema = z.enum(NOTICE_PRIORITIES);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export const isoDateSchema = z
  .string()
  .trim()
  .refine(isValidIsoCalendarDate, 'Date must be a valid YYYY-MM-DD calendar date.');

export const hhmmTimeSchema = z
  .string()
  .trim()
  .regex(HHMM_TIME_RE, 'Time must be in 24-hour HH:MM format (e.g. 09:30).');

export function generateBatchCode(year: number, sequenceNumber: number): string {
  const safeYear = Math.trunc(year);
  const safeSeq = Math.max(1, Math.trunc(sequenceNumber));
  return `BCH-${safeYear}-${String(safeSeq).padStart(4, '0')}`;
}

export function generateNoticeCode(year: number, sequenceNumber: number): string {
  const safeYear = Math.trunc(year);
  const safeSeq = Math.max(1, Math.trunc(sequenceNumber));
  return `NTC-${safeYear}-${String(safeSeq).padStart(4, '0')}`;
}

export const academicsUuidParamSchema = z
  .object({
    id: z.string().uuid(),
  })
  .strict();

export const academicsOverviewQuerySchema = z.object({
  date: isoDateSchema.optional(),
});

export const timetableSlotInputSchema = z
  .object({
    dayOfWeek: timetableDayOfWeekSchema,
    startTime: hhmmTimeSchema,
    endTime: hhmmTimeSchema,
    topicOrRoom: z.string().trim().min(2).max(160),
    facultyName: z.string().trim().min(2).max(120),
  })
  .strict()
  .refine((slot) => slot.endTime > slot.startTime, {
    message: 'Timetable slot endTime must be later than startTime.',
    path: ['endTime'],
  });

export type TimetableSlotInput = z.infer<typeof timetableSlotInputSchema>;

function validateUniqueTimetableSlots(
  slots: readonly TimetableSlotInput[],
  ctx: z.RefinementCtx
): void {
  const seen = new Set<string>();
  slots.forEach((slot, index) => {
    const key = `${slot.dayOfWeek}:${slot.startTime}`;
    if (seen.has(key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['timetableSlots', index, 'startTime'],
        message: `Duplicate timetable slot for ${slot.dayOfWeek} at ${slot.startTime}.`,
      });
    }
    seen.add(key);
  });
}

export const listBatchesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  status: academicBatchStatusSchema.optional(),
  mode: academicBatchModeSchema.optional(),
  courseId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
});

export const createBatchSchema = z
  .object({
    batchCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[A-Z0-9-]{4,48}$/,
        'Batch code must contain 4–48 uppercase letters, digits, or hyphens.'
      )
      .optional(),
    batchName: z.string().trim().min(3).max(160),
    courseId: z.string().uuid().nullable().optional(),
    mode: academicBatchModeSchema.default('CLASSROOM'),
    classroomLabel: z.string().trim().max(120).nullable().optional(),
    facultyName: z.string().trim().min(2).max(120),
    maxCapacity: z.coerce.number().int().min(1).max(500),
    startDate: isoDateSchema,
    endDate: isoDateSchema.nullable().optional(),
    scheduleSummary: z.string().trim().max(240).nullable().optional(),
    status: academicBatchStatusSchema.default('UPCOMING'),
    timetableSlots: z.array(timetableSlotInputSchema).max(35).default([]),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.endDate && val.endDate < val.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'Batch end date cannot be earlier than start date.',
      });
    }
    if (val.timetableSlots.length > 0) {
      validateUniqueTimetableSlots(val.timetableSlots, ctx);
    }
  });

export const updateBatchSchema = z
  .object({
    batchName: z.string().trim().min(3).max(160).optional(),
    courseId: z.string().uuid().nullable().optional(),
    mode: academicBatchModeSchema.optional(),
    classroomLabel: z.string().trim().max(120).nullable().optional(),
    facultyName: z.string().trim().min(2).max(120).optional(),
    maxCapacity: z.coerce.number().int().min(1).max(500).optional(),
    startDate: isoDateSchema.optional(),
    endDate: isoDateSchema.nullable().optional(),
    scheduleSummary: z.string().trim().max(240).nullable().optional(),
    status: academicBatchStatusSchema.optional(),
    timetableSlots: z.array(timetableSlotInputSchema).max(35).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (Object.keys(val).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one batch field must be provided for update.',
      });
    }
    if (val.startDate && val.endDate && val.endDate < val.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'Batch end date cannot be earlier than start date.',
      });
    }
    if (val.timetableSlots && val.timetableSlots.length > 0) {
      validateUniqueTimetableSlots(val.timetableSlots, ctx);
    }
  });

export const assignBatchStudentSchema = z
  .object({
    studentId: z.string().uuid(),
    enrollmentId: z.string().uuid(),
    assignedDate: isoDateSchema.optional(),
    transferNote: z.string().trim().max(400).nullable().optional(),
  })
  .strict();

export const getBatchAttendanceQuerySchema = z.object({
  date: isoDateSchema.optional(),
});

export const markBatchAttendanceEntrySchema = z
  .object({
    studentId: z.string().uuid(),
    status: attendanceStatusSchema,
    remarks: z.string().trim().max(300).nullable().optional(),
  })
  .strict();

export const markBatchAttendanceSchema = z
  .object({
    attendanceDate: isoDateSchema,
    entries: z.array(markBatchAttendanceEntrySchema).min(1).max(500),
  })
  .strict()
  .superRefine((val, ctx) => {
    const seen = new Set<string>();
    val.entries.forEach((entry, index) => {
      if (seen.has(entry.studentId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['entries', index, 'studentId'],
          message: 'Duplicate studentId in attendance submission.',
        });
      }
      seen.add(entry.studentId);
    });
  });

export const listNoticesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  audience: noticeAudienceSchema.optional(),
  priority: noticePrioritySchema.optional(),
  batchId: z.string().uuid().optional(),
  activeOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .optional(),
  search: z.string().trim().max(120).optional(),
});

export const createNoticeSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    body: z.string().trim().min(5).max(5000),
    audience: noticeAudienceSchema.default('ALL'),
    batchId: z.string().uuid().nullable().optional(),
    priority: noticePrioritySchema.default('NORMAL'),
    publishedAt: z.string().datetime({ offset: true }).optional(),
    expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.audience === 'BATCH_SPECIFIC' && !val.batchId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['batchId'],
        message: 'batchId is required when notice audience is BATCH_SPECIFIC.',
      });
    }
    if (val.publishedAt && val.expiresAt) {
      if (new Date(val.expiresAt).getTime() <= new Date(val.publishedAt).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expiresAt'],
          message: 'Notice expiresAt must be after publishedAt.',
        });
      }
    }
  });

export const updateNoticeSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    body: z.string().trim().min(5).max(5000).optional(),
    audience: noticeAudienceSchema.optional(),
    batchId: z.string().uuid().nullable().optional(),
    priority: noticePrioritySchema.optional(),
    publishedAt: z.string().datetime({ offset: true }).optional(),
    expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (Object.keys(val).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one notice field must be provided for update.',
      });
    }
    if (val.audience === 'BATCH_SPECIFIC' && val.batchId === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['batchId'],
        message: 'batchId is required when notice audience is BATCH_SPECIFIC.',
      });
    }
    if (val.publishedAt && val.expiresAt) {
      if (new Date(val.expiresAt).getTime() <= new Date(val.publishedAt).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expiresAt'],
          message: 'Notice expiresAt must be after publishedAt.',
        });
      }
    }
  });

export type CreateBatchInput = z.infer<typeof createBatchSchema>;
export type UpdateBatchInput = z.infer<typeof updateBatchSchema>;
export type AssignBatchStudentInput = z.infer<typeof assignBatchStudentSchema>;
export type MarkBatchAttendanceInput = z.infer<typeof markBatchAttendanceSchema>;
export type CreateNoticeInput = z.infer<typeof createNoticeSchema>;
export type UpdateNoticeInput = z.infer<typeof updateNoticeSchema>;

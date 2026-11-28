import { z } from 'zod';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 7.0 VALIDATION SCHEMAS
 * Strict Zod input validation for question bank, assessments, student exam attempts,
 * certificate issuance/revocation, and public QR verification lookup.
 */

export const examUuidParamSchema = z.object({
  id: z.string().uuid('Must be a valid UUID.'),
});

export const assessmentIdParamSchema = z.object({
  assessmentId: z.string().uuid('Must be a valid assessment UUID.'),
});

export const examDifficultySchema = z.enum(['EASY', 'MEDIUM', 'HARD']);
export const assessmentTypeSchema = z.enum(['MODULE_MCQ', 'FINAL_EXAM']);
export const certificateStatusSchema = z.enum(['VALID', 'REVOKED']);

export const listQuestionsQuerySchema = z.object({
  courseId: z.string().uuid().optional(),
  moduleNumber: z.coerce.number().int().min(1).max(100).optional(),
  difficulty: examDifficultySchema.optional(),
  search: z.string().trim().max(120).optional(),
});

export const createExamQuestionSchema = z.object({
  courseId: z.string().uuid('Valid courseId is required.'),
  moduleNumber: z.coerce.number().int().min(1).max(100).default(1),
  questionText: z.string().trim().min(5, 'Question text is too short.').max(2000),
  options: z
    .array(z.string().trim().min(1, 'Each option must be non-empty.').max(500))
    .length(4, 'Exactly 4 answer options are required.'),
  correctOptionIndex: z.coerce
    .number()
    .int()
    .min(0, 'Correct option index must be between 0 and 3.')
    .max(3, 'Correct option index must be between 0 and 3.'),
  marks: z.coerce.number().int().min(1).max(20).default(2),
  explanation: z.string().trim().max(1500).optional().nullable(),
  difficulty: examDifficultySchema.default('MEDIUM'),
  isActive: z.boolean().default(true),
});

export const updateExamQuestionSchema = z
  .object({
    moduleNumber: z.coerce.number().int().min(1).max(100).optional(),
    questionText: z.string().trim().min(5).max(2000).optional(),
    options: z
      .array(z.string().trim().min(1).max(500))
      .length(4, 'Exactly 4 answer options are required.')
      .optional(),
    correctOptionIndex: z.coerce.number().int().min(0).max(3).optional(),
    marks: z.coerce.number().int().min(1).max(20).optional(),
    explanation: z.string().trim().max(1500).optional().nullable(),
    difficulty: examDifficultySchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided for update.',
  });

function normalizeCorrectOptionInput(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isInteger(val)) {
    if (val >= 0 && val <= 3) return val;
    if (val >= 1 && val <= 4) return val - 1;
    return undefined;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim().toUpperCase();
    if (trimmed === 'A' || trimmed === 'OPTION_A' || trimmed === 'OPTION A' || trimmed === '1') return 0;
    if (trimmed === 'B' || trimmed === 'OPTION_B' || trimmed === 'OPTION B' || trimmed === '2') return 1;
    if (trimmed === 'C' || trimmed === 'OPTION_C' || trimmed === 'OPTION C' || trimmed === '3') return 2;
    if (trimmed === 'D' || trimmed === 'OPTION_D' || trimmed === 'OPTION D' || trimmed === '4') return 3;
    if (trimmed === '0') return 0;
  }
  return undefined;
}

const rawBulkImportQuestionRowSchema = z.object({
  rowNumber: z.coerce.number().int().min(1).optional(),
  courseId: z.string().uuid().optional().nullable(),
  courseCode: z.string().trim().min(1).max(80).optional().nullable(),
  slug: z.string().trim().min(1).max(140).optional().nullable(),
  moduleNumber: z.coerce.number().int().min(1).max(100).default(1),
  questionText: z.string().trim().min(5, 'Question text is too short.').max(2000),
  options: z
    .array(z.string().trim().min(1, 'Each option must be non-empty.').max(500))
    .length(4)
    .optional(),
  optionA: z.string().trim().min(1).max(500).optional(),
  optionB: z.string().trim().min(1).max(500).optional(),
  optionC: z.string().trim().min(1).max(500).optional(),
  optionD: z.string().trim().min(1).max(500).optional(),
  correctOptionIndex: z.coerce.number().int().min(0).max(3).optional(),
  correctOption: z.union([z.string(), z.number()]).optional(),
  marks: z.coerce.number().int().min(1).max(20).default(2),
  explanation: z.string().trim().max(1500).optional().nullable(),
  difficulty: z
    .preprocess(
      (v) => (typeof v === 'string' && v.trim() ? v.trim().toUpperCase() : 'MEDIUM'),
      examDifficultySchema
    )
    .default('MEDIUM'),
  isActive: z.boolean().default(true),
});

export const bulkImportQuestionRowSchema = rawBulkImportQuestionRowSchema.superRefine(
  (row, ctx) => {
    const hasCourseRef = Boolean(row.courseId || row.courseCode || row.slug);
    if (!hasCourseRef) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Each row must provide courseId, courseCode, or slug.',
        path: ['courseCode'],
      });
    }
    const resolvedOptions = row.options ?? [
      row.optionA ?? '',
      row.optionB ?? '',
      row.optionC ?? '',
      row.optionD ?? '',
    ];
    if (
      resolvedOptions.length !== 4 ||
      resolvedOptions.some((opt) => !opt || opt.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'All 4 options (A, B, C, D) must be non-empty.',
        path: ['options'],
      });
    }
    const resolvedIdx =
      row.correctOptionIndex !== undefined
        ? row.correctOptionIndex
        : normalizeCorrectOptionInput(row.correctOption);
    if (resolvedIdx === undefined || resolvedIdx < 0 || resolvedIdx > 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'correctOption must be A, B, C, or D (or index 0–3).',
        path: ['correctOption'],
      });
    }
  }
).transform((row) => {
  const options = row.options ?? [
    row.optionA!.trim(),
    row.optionB!.trim(),
    row.optionC!.trim(),
    row.optionD!.trim(),
  ];
  const correctOptionIndex =
    row.correctOptionIndex !== undefined
      ? row.correctOptionIndex
      : normalizeCorrectOptionInput(row.correctOption)!;
  return {
    rowNumber: row.rowNumber,
    courseId: row.courseId ?? null,
    courseCode: row.courseCode ?? null,
    slug: row.slug ?? null,
    moduleNumber: row.moduleNumber,
    questionText: row.questionText,
    options,
    correctOptionIndex,
    marks: row.marks,
    explanation: row.explanation ?? null,
    difficulty: row.difficulty,
    isActive: row.isActive,
  };
});

export const bulkImportQuestionsSchema = z.object({
  sourceFileType: z.enum(['xlsx', 'xls', 'csv', 'manual']).default('xlsx'),
  rows: z
    .array(bulkImportQuestionRowSchema)
    .min(1, 'At least 1 question row is required for bulk import.')
    .max(500, 'Maximum 500 questions can be imported per batch.')
    .transform((rows) =>
      rows.map((row, index) => ({
        ...row,
        rowNumber: row.rowNumber ?? index + 1,
      }))
    ),
});

export const listAssessmentsQuerySchema = z.object({
  courseId: z.string().uuid().optional(),
  assessmentType: assessmentTypeSchema.optional(),
  publishedOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) =>
      v === undefined ? undefined : v === true || v === 'true'
    ),
});

export const createAssessmentSchema = z.object({
  courseId: z.string().uuid('Valid courseId is required.'),
  title: z.string().trim().min(3, 'Assessment title is required.').max(220),
  assessmentType: assessmentTypeSchema.default('MODULE_MCQ'),
  moduleNumber: z.coerce.number().int().min(1).max(100).optional().nullable(),
  durationMinutes: z.coerce.number().int().min(5).max(300).default(30),
  passingPercentage: z.coerce
    .number()
    .int()
    .min(33, 'Master Blueprint mandates minimum 33% passing threshold.')
    .max(100)
    .default(33),
  maxAttempts: z.coerce.number().int().min(1).max(20).default(3),
  questionCount: z.coerce.number().int().min(1).max(200).default(10),
  isPublished: z.boolean().default(false),
});

export const updateAssessmentSchema = z
  .object({
    title: z.string().trim().min(3).max(220).optional(),
    assessmentType: assessmentTypeSchema.optional(),
    moduleNumber: z.coerce.number().int().min(1).max(100).optional().nullable(),
    durationMinutes: z.coerce.number().int().min(5).max(300).optional(),
    passingPercentage: z.coerce
      .number()
      .int()
      .min(33, 'Master Blueprint mandates minimum 33% passing threshold.')
      .max(100)
      .optional(),
    maxAttempts: z.coerce.number().int().min(1).max(20).optional(),
    questionCount: z.coerce.number().int().min(1).max(200).optional(),
    isPublished: z.boolean().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided for update.',
  });

export const listExamResultsQuerySchema = z.object({
  courseId: z.string().uuid().optional(),
  assessmentId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
  passedOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) =>
      v === undefined ? undefined : v === true || v === 'true'
    ),
});

export const startStudentExamSchema = z.object({
  enrollmentId: z.string().uuid().optional(),
});

export const submitStudentExamSchema = z.object({
  attemptId: z.string().uuid('Valid attemptId is required.'),
  answers: z.record(
    z.string().uuid('Question ID must be a valid UUID.'),
    z.coerce.number().int().min(0).max(3)
  ),
});

export const listCertificatesQuerySchema = z.object({
  courseId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
  status: certificateStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
});

export const issueCertificateSchema = z.object({
  studentId: z.string().uuid('Valid studentId is required.'),
  enrollmentId: z.string().uuid('Valid enrollmentId is required.'),
  courseId: z.string().uuid().optional(),
  ownerFeeOverride: z.boolean().default(false),
  ownerFeeOverrideReason: z.string().trim().min(8).max(500).optional(),
});

export const revokeCertificateSchema = z.object({
  revocationReason: z
    .string()
    .trim()
    .min(8, 'Revocation reason must be at least 8 characters.')
    .max(500),
});

export const publicCertificateNumberParamSchema = z.object({
  certificateNumber: z
    .string()
    .trim()
    .min(6, 'Certificate number is required.')
    .max(40)
    .regex(
      /^[A-Z0-9-]+$/i,
      'Certificate number may contain only letters, digits, and hyphens.'
    ),
});

const SENSITIVE_GOVT_ID_REGEX =
  /\b(?:\d{4}[\s-]?\d{4}[\s-]?\d{4}|[A-Z]{5}\d{4}[A-Z])\b/i;

export const listWorkshopCertificatesQuerySchema = z.object({
  institution: z.string().trim().max(160).optional(),
  batchId: z.string().trim().max(80).optional(),
  status: certificateStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
});

export const bulkWorkshopCertificateRowSchema = z.object({
  participantName: z
    .string()
    .trim()
    .min(2, 'Participant name must be at least 2 characters.')
    .max(160),
  workshopTitle: z
    .string()
    .trim()
    .min(3, 'Workshop title must be at least 3 characters.')
    .max(240),
  institutionName: z
    .string()
    .trim()
    .min(2, 'Institution name must be at least 2 characters.')
    .max(200),
  workshopDate: z
    .string()
    .trim()
    .min(4, 'Workshop date is required.')
    .max(60),
  durationOrCredits: z
    .string()
    .trim()
    .max(100)
    .optional()
    .default('1 Day Workshop'),
  remarks: z
    .string()
    .trim()
    .max(240)
    .optional()
    .default('')
    .refine(
      (val) => !SENSITIVE_GOVT_ID_REGEX.test(val),
      'Remarks must not contain sensitive government ID numbers.'
    ),
});

export const bulkGenerateWorkshopCertificatesSchema = z.object({
  batchLabel: z.string().trim().max(120).optional(),
  rows: z
    .array(bulkWorkshopCertificateRowSchema)
    .min(1, 'Provide at least one workshop participant row.')
    .max(500, 'Maximum 500 workshop certificates can be generated per batch.'),
});

export const workshopCertificateIdParamSchema = z.object({
  id: z.string().trim().min(4).max(120),
});


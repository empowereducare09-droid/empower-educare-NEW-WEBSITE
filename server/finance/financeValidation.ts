import { z } from 'zod';
import { sanitizeNullableText, sanitizePlainText } from '../courses/sanitization.js';
import { normalizeMobile } from '../crm/crmValidation.js';
import { PLACEMENT_STATUSES, reconciledRegisterPatchShape } from '../crm/reconciledRegister.js';

/**
 * EMPOWER EDUCARE — PHASE 4.0 STUDENT MANAGEMENT, FEES & FINANCE VALIDATION
 *
 * Strict Zod request/query schemas and deterministic document code generators
 * for Receipt Numbers (`RCP-YYYY-XXXXX`), Refund Numbers (`RFD-YYYY-XXXXX`),
 * and Expense Numbers (`EXP-YYYY-XXXXX`).
 */

export const STUDENT_STATUSES = [
  'ACTIVE',
  'ON_HOLD',
  'PAUSED',
  'COMPLETED',
  'DROPPED',
  'ALUMNI',
] as const;

export const FEE_PLAN_TYPES = ['FULL', 'INSTALLMENT'] as const;

export const FEE_PLAN_STATUSES = [
  'PENDING',
  'PARTIAL',
  'PAID',
  'OVERDUE',
  'REFUNDED',
] as const;

export const FEE_INSTALLMENT_STATUSES = [
  'UPCOMING',
  'DUE',
  'OVERDUE',
  'PAID',
  'WAIVED',
] as const;

export const PAYMENT_MODES = [
  'CASH',
  'UPI',
  'BANK_TRANSFER',
  'CARD',
  'RAZORPAY',
  'CHEQUE',
] as const;

export const FEE_COMPONENTS = [
  'ONLINE_FEE',
  'OPTIONAL_CLASSROOM_FEE',
  'COMBINED',
] as const;

export type FeeComponent = (typeof FEE_COMPONENTS)[number];

export const EXPENSE_CATEGORIES = [
  'RENT',
  'UTILITIES',
  'SALARIES',
  'MARKETING',
  'SOFTWARE',
  'EQUIPMENT',
  'PRINTING',
  'MAINTENANCE',
  'TRAVEL',
  'MISCELLANEOUS',
] as const;

export const EXPENSE_APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;

export const EXPENSE_DECISIONS = ['APPROVED', 'REJECTED'] as const;

export type ExpenseDecision = (typeof EXPENSE_DECISIONS)[number];

const MAX_FEE_INR = 10_000_000;
const MAX_EXPENSE_INR = 50_000_000;
const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

function formatDocumentNumber(
  prefix: 'RCP' | 'RFD' | 'EXP' | 'DEP',
  sequence: number,
  date: Date
): string {
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999_999) {
    throw new RangeError(`${prefix} sequence must be an integer between 1 and 999999.`);
  }
  const year = date.getUTCFullYear();
  const padded = String(sequence).padStart(5, '0');
  return `${prefix}-${year}-${padded}`;
}

export function generateReceiptNumber(sequence: number, date: Date = new Date()): string {
  return formatDocumentNumber('RCP', sequence, date);
}

export function generateRefundNumber(sequence: number, date: Date = new Date()): string {
  return formatDocumentNumber('RFD', sequence, date);
}

export function generateExpenseNumber(sequence: number, date: Date = new Date()): string {
  return formatDocumentNumber('EXP', sequence, date);
}

export function generateDepositCode(sequence: number, date: Date = new Date()): string {
  return formatDocumentNumber('DEP', sequence, date);
}

const optionalCleanText = (maxLen: number) =>
  z
    .string()
    .max(maxLen)
    .nullish()
    .transform((v) => sanitizeNullableText(v));

const optionalIndianMobileSchema = z
  .string()
  .trim()
  .max(20)
  .nullish()
  .transform((v) => {
    if (!v) return null;
    const normalized = normalizeMobile(v);
    return normalized.length > 0 ? normalized : null;
  })
  .refine((v) => v === null || /^[6-9]\d{9}$/.test(v), {
    message: 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
  });

function parseIsoDateValue(value: string, ctx: z.RefinementCtx): Date | typeof z.NEVER {
  const normalized = ISO_DATE_ONLY.test(value) ? `${value}T00:00:00.000Z` : value;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid date/time format.' });
    return z.NEVER;
  }
  return parsed;
}

const requiredIsoDateTime = z
  .string()
  .trim()
  .min(8, 'Valid ISO date is required.')
  .max(64)
  .transform((value, ctx) => parseIsoDateValue(value, ctx));

const optionalIsoDateTime = z
  .string()
  .trim()
  .max(64)
  .nullish()
  .transform((value, ctx) => {
    if (!value) return null;
    return parseIsoDateValue(value, ctx);
  });

function isValidIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_ONLY.test(value)) return false;
  const [yStr, mStr, dStr] = value.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const requiredDateOnlySchema = z
  .string()
  .trim()
  .refine(isValidIsoCalendarDate, 'Date must be a valid YYYY-MM-DD calendar date.');

const optionalDateOnlySchema = z
  .string()
  .trim()
  .max(10)
  .nullish()
  .transform((v, ctx) => {
    if (!v) return null;
    if (!isValidIsoCalendarDate(v)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Date must be a valid YYYY-MM-DD calendar date.',
      });
      return z.NEVER;
    }
    return v;
  });

const requiredIndianMobileSchema = z
  .string()
  .trim()
  .min(10, 'Enter a valid 10-digit Indian mobile number.')
  .max(20)
  .transform((v) => normalizeMobile(v))
  .refine((v) => /^[6-9]\d{9}$/.test(v), {
    message: 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
  });

const optionalEmailSchema = z
  .string()
  .trim()
  .max(160)
  .nullish()
  .transform((v) => {
    if (!v) return null;
    const cleaned = sanitizePlainText(v).toLowerCase();
    return cleaned.length > 0 ? cleaned : null;
  })
  .refine((v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), {
    message: 'Enter a valid email address.',
  });

export const financeUuidParamSchema = z.object({
  id: z.string().uuid('Invalid record identifier.'),
});

export const idempotencyKeyHeaderSchema = z
  .string({ error: 'Idempotency-Key header is required for payment recording.' })
  .trim()
  .regex(
    IDEMPOTENCY_KEY_PATTERN,
    'Idempotency-Key must be 8–128 characters using letters, numbers, dots, underscores, colons, or hyphens.'
  );

export const listStudentsQuerySchema = z.object({
  status: z.enum(STUDENT_STATUSES).optional(),
  placementStatus: z.enum(PLACEMENT_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const updateStudentProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Student full name must be at least 2 characters.')
      .max(120)
      .transform((v) => sanitizePlainText(v))
      .optional(),
    mobile: requiredIndianMobileSchema.optional(),
    email: optionalEmailSchema.optional(),
    dateOfBirth: optionalDateOnlySchema.optional(),
    qualification: optionalCleanText(120).optional(),
    cityOrArea: optionalCleanText(140).optional(),
    guardianMobile: optionalIndianMobileSchema.optional(),
    guardianRelation: optionalCleanText(64).optional(),
    address: optionalCleanText(600).optional(),
    status: z.enum(STUDENT_STATUSES).optional(),
    remarks: optionalCleanText(1000).optional(),
    ...reconciledRegisterPatchShape,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one student profile field to update.',
  });

const feeInstallmentInputSchema = z
  .object({
    installmentNumber: z.number().int().min(1).max(60).optional(),
    dueDate: requiredIsoDateTime,
    amountInr: z
      .number()
      .int('Installment amount must be a whole INR integer.')
      .min(1, 'Installment amount must be greater than zero.')
      .max(MAX_FEE_INR),
    remarks: optionalCleanText(300),
  })
  .strict();

export const createFeePlanSchema = z
  .object({
    enrollmentId: z.string().uuid('Valid enrollmentId is required.'),
    studentId: z.string().uuid('Valid studentId is required.').optional(),
    courseId: z.union([z.string().uuid(), z.null()]).optional(),
    onlineFeeInr: z.number().int().min(0).max(MAX_FEE_INR),
    optionalClassroomOpted: z.boolean().default(false),
    optionalClassroomFeeInr: z.number().int().min(0).max(MAX_FEE_INR).default(0),
    discountInr: z.number().int().min(0).max(MAX_FEE_INR).default(0),
    planType: z.enum(FEE_PLAN_TYPES).default('FULL'),
    notes: optionalCleanText(1000),
    installments: z.array(feeInstallmentInputSchema).max(36).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.optionalClassroomOpted && data.optionalClassroomFeeInr > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['optionalClassroomFeeInr'],
        message: 'Optional classroom fee must be 0 when optionalClassroomOpted is false.',
      });
    }

    const grossFeeInr =
      data.onlineFeeInr + (data.optionalClassroomOpted ? data.optionalClassroomFeeInr : 0);

    if (data.discountInr > grossFeeInr) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountInr'],
        message: 'Discount cannot exceed the gross fee.',
      });
      return;
    }

    const netPayableInr = grossFeeInr - data.discountInr;
    const installments = data.installments ?? [];

    if (data.planType === 'INSTALLMENT') {
      if (netPayableInr <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['planType'],
          message: 'Installment plans require a positive net payable fee.',
        });
        return;
      }
      if (installments.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['installments'],
          message: 'Installment fee plans must include at least one scheduled installment.',
        });
        return;
      }
      const sumInr = installments.reduce((acc, item) => acc + item.amountInr, 0);
      if (sumInr !== netPayableInr) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['installments'],
          message: `Installment schedule total (INR ${sumInr}) must exactly equal net payable fee (INR ${netPayableInr}).`,
        });
      }
    } else if (installments.length > 0) {
      if (installments.length !== 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['installments'],
          message: 'FULL payment plans can have at most one single due schedule entry.',
        });
      } else if (installments[0] && installments[0].amountInr !== netPayableInr) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['installments'],
          message: `FULL plan schedule amount (INR ${installments[0].amountInr}) must equal net payable fee (INR ${netPayableInr}).`,
        });
      }
    }

    const seenNumbers = new Set<number>();
    installments.forEach((inst, idx) => {
      const num = inst.installmentNumber ?? idx + 1;
      if (seenNumbers.has(num)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['installments', idx, 'installmentNumber'],
          message: `Duplicate installment number ${num}.`,
        });
      }
      seenNumbers.add(num);
    });
  });

export const updateFeePlanSchema = z
  .object({
    onlineFeeInr: z.number().int().min(0).max(MAX_FEE_INR).optional(),
    optionalClassroomOpted: z.boolean().optional(),
    optionalClassroomFeeInr: z.number().int().min(0).max(MAX_FEE_INR).optional(),
    discountInr: z.number().int().min(0).max(MAX_FEE_INR).optional(),
    planType: z.enum(FEE_PLAN_TYPES).optional(),
    notes: optionalCleanText(1000).optional(),
    installments: z.array(feeInstallmentInputSchema).max(36).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one fee plan field to update.',
  });

export const listFeePlansQuerySchema = z.object({
  studentId: z.string().uuid().optional(),
  status: z.enum(FEE_PLAN_STATUSES).optional(),
  planType: z.enum(FEE_PLAN_TYPES).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const recordFeePaymentSchema = z
  .object({
    feePlanId: z.string().uuid('Valid feePlanId is required.'),
    installmentId: z.union([z.string().uuid(), z.null()]).optional(),
    feeComponent: z.enum(FEE_COMPONENTS).default('COMBINED'),
    amountInr: z
      .number()
      .int('Payment amount must be a whole INR integer.')
      .min(1, 'Payment amount must be greater than zero.')
      .max(MAX_FEE_INR),
    paymentMode: z.enum(PAYMENT_MODES),
    transactionRef: optionalCleanText(120),
    bankName: optionalCleanText(160),
    depositDate: optionalDateOnlySchema,
    paymentDate: optionalIsoDateTime,
    remarks: optionalCleanText(500),
  })
  .strict();

export const voidAndReissueReceiptSchema = z
  .object({
    correctionReason: z
      .string()
      .trim()
      .min(5, 'Correction reason (at least 5 characters) is mandatory.')
      .max(500)
      .transform((v) => sanitizePlainText(v)),
    installmentId: z.union([z.string().uuid(), z.null()]).optional(),
    feeComponent: z.enum(FEE_COMPONENTS).optional(),
    amountInr: z
      .number()
      .int('Replacement payment amount must be a whole INR integer.')
      .min(1, 'Replacement payment amount must be greater than zero.')
      .max(MAX_FEE_INR),
    paymentMode: z.enum(PAYMENT_MODES),
    transactionRef: optionalCleanText(120),
    bankName: optionalCleanText(160),
    depositDate: optionalDateOnlySchema,
    paymentDate: optionalIsoDateTime,
    remarks: optionalCleanText(500),
  })
  .strict();

export const listFeePaymentsQuerySchema = z.object({
  studentId: z.string().uuid().optional(),
  feePlanId: z.string().uuid().optional(),
  paymentMode: z.enum(PAYMENT_MODES).optional(),
  dateFrom: optionalIsoDateTime,
  dateTo: optionalIsoDateTime,
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const issueFeeRefundSchema = z
  .object({
    paymentId: z.string().uuid('Valid paymentId is required.'),
    amountInr: z
      .number()
      .int('Refund amount must be a whole INR integer.')
      .min(1, 'Refund amount must be greater than zero.')
      .max(MAX_FEE_INR),
    reason: z
      .string()
      .trim()
      .min(5, 'A clear refund reason (at least 5 characters) is mandatory.')
      .max(500)
      .transform((v) => sanitizePlainText(v)),
    refundMode: z.enum(PAYMENT_MODES),
    refundedAt: optionalIsoDateTime,
  })
  .strict();

export const listFeeRefundsQuerySchema = z.object({
  studentId: z.string().uuid().optional(),
  paymentId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const createOfficeExpenseSchema = z
  .object({
    category: z.enum(EXPENSE_CATEGORIES),
    vendorName: z
      .string()
      .trim()
      .min(2, 'Vendor name is required.')
      .max(160)
      .transform((v) => sanitizePlainText(v)),
    amountInr: z
      .number()
      .int('Expense amount must be a whole INR integer.')
      .min(1, 'Expense amount must be greater than zero.')
      .max(MAX_EXPENSE_INR),
    expenseDate: requiredIsoDateTime,
    paymentMode: z.enum(PAYMENT_MODES),
    description: z
      .string()
      .trim()
      .min(3, 'Expense description is required.')
      .max(1000)
      .transform((v) => sanitizePlainText(v)),
  })
  .strict();

export const updateOfficeExpenseSchema = z
  .object({
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    vendorName: z
      .string()
      .trim()
      .min(2, 'Vendor name is required.')
      .max(160)
      .transform((v) => sanitizePlainText(v))
      .optional(),
    amountInr: z
      .number()
      .int('Expense amount must be a whole INR integer.')
      .min(1, 'Expense amount must be greater than zero.')
      .max(MAX_EXPENSE_INR)
      .optional(),
    expenseDate: requiredIsoDateTime.optional(),
    paymentMode: z.enum(PAYMENT_MODES).optional(),
    description: z
      .string()
      .trim()
      .min(3, 'Expense description is required.')
      .max(1000)
      .transform((v) => sanitizePlainText(v))
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one office expense field to update.',
  });

export const approveOfficeExpenseSchema = z
  .object({
    decision: z.enum(EXPENSE_DECISIONS),
    remarks: optionalCleanText(500),
  })
  .strict();

export const listOfficeExpensesQuerySchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  approvalStatus: z.enum(EXPENSE_APPROVAL_STATUSES).optional(),
  paymentMode: z.enum(PAYMENT_MODES).optional(),
  dateFrom: optionalIsoDateTime,
  dateTo: optionalIsoDateTime,
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const bankDepositCreateSchema = z
  .object({
    amountInr: z
      .number()
      .int('Deposit amount must be a whole INR integer.')
      .min(1, 'Deposit amount must be greater than zero.')
      .max(MAX_EXPENSE_INR),
    bankAccountName: z
      .string()
      .trim()
      .min(2, 'Bank account name is required.')
      .max(160)
      .transform((v) => sanitizePlainText(v)),
    depositDate: requiredDateOnlySchema,
    slipOrUtrRef: optionalCleanText(120),
    depositedBy: optionalCleanText(120),
    notes: optionalCleanText(500),
  })
  .strict();

export const bankDepositUpdateSchema = z
  .object({
    amountInr: z
      .number()
      .int('Deposit amount must be a whole INR integer.')
      .min(1, 'Deposit amount must be greater than zero.')
      .max(MAX_EXPENSE_INR)
      .optional(),
    bankAccountName: z
      .string()
      .trim()
      .min(2, 'Bank account name is required.')
      .max(160)
      .transform((v) => sanitizePlainText(v))
      .optional(),
    depositDate: requiredDateOnlySchema.optional(),
    slipOrUtrRef: optionalCleanText(120).optional(),
    depositedBy: optionalCleanText(120).optional(),
    notes: optionalCleanText(500).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one bank deposit field to update.',
  });

export const listBankDepositsQuerySchema = z.object({
  dateFrom: optionalDateOnlySchema,
  dateTo: optionalDateOnlySchema,
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const financeSummaryQuerySchema = z.object({
  month: z
    .string()
    .trim()
    .regex(YEAR_MONTH_PATTERN, 'Month must use YYYY-MM format.')
    .optional(),
});

export const PUBLIC_PAYMENT_METHODS = ['UPI_QR', 'RAZORPAY'] as const;
export const PAYMENT_SUBMISSION_STATUSES = [
  'PENDING_VERIFICATION',
  'VERIFIED',
  'REJECTED',
] as const;

export const publicFeePaymentSubmissionSchema = z
  .object({
    paymentMethod: z.enum(PUBLIC_PAYMENT_METHODS).default('UPI_QR'),
    studentOrAdmissionId: optionalCleanText(64),
    studentName: z
      .string()
      .trim()
      .min(2, 'Student name is required.')
      .max(120)
      .transform((v) => sanitizePlainText(v)),
    mobile: requiredIndianMobileSchema,
    courseSlug: z
      .string()
      .trim()
      .min(2, 'Course selection is required.')
      .max(140)
      .transform((v) => sanitizePlainText(v)),
    courseTitle: z
      .string()
      .trim()
      .min(2, 'Course title is required.')
      .max(220)
      .transform((v) => sanitizePlainText(v)),
    amountInr: z.coerce
      .number()
      .int('Payment amount must be a whole INR integer.')
      .min(1, 'Payment amount must be greater than zero.')
      .max(MAX_FEE_INR),
    utrOrReference: z
      .string()
      .trim()
      .min(6, 'Valid UTR / Transaction Reference (at least 6 characters) is required.')
      .max(120)
      .transform((v) => sanitizePlainText(v)),
    gatewayOrderId: optionalCleanText(120),
    gatewayPaymentId: optionalCleanText(120),
    gatewaySignature: optionalCleanText(256),
    paymentDate: requiredDateOnlySchema,
    notes: optionalCleanText(600),
    websiteHoneypot: z.string().max(120).optional(),
  })
  .strict();

export const listFeePaymentSubmissionsQuerySchema = z.object({
  status: z.enum(PAYMENT_SUBMISSION_STATUSES).optional(),
  paymentMethod: z.enum(PUBLIC_PAYMENT_METHODS).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const verifyFeePaymentSubmissionSchema = z
  .object({
    decision: z.enum(['VERIFIED', 'REJECTED']),
    feePlanId: z.string().uuid('Valid feePlanId is required when linking to ledger.').nullish(),
    issueReceipt: z.boolean().optional().default(true),
    verificationRemark: optionalCleanText(500),
  })
  .strict()
  .refine(
    (data) =>
      data.decision === 'VERIFIED' ||
      Boolean(data.verificationRemark && data.verificationRemark.trim().length >= 5),
    {
      message: 'Provide a clear rejection remark (at least 5 characters) when rejecting a payment.',
      path: ['verificationRemark'],
    }
  );

import { z } from 'zod';
import { sanitizeNullableText, sanitizePlainText } from '../courses/sanitization.js';
import { normalizeMobile } from '../crm/crmValidation.js';
/**
 * EMPOWER EDUCARE — PHASE 4.0 STUDENT MANAGEMENT, FEES & FINANCE VALIDATION
 *
 * Strict Zod request/query schemas and deterministic document code generators
 * for Receipt Numbers (`RCP-YYYY-XXXXX`), Refund Numbers (`RFD-YYYY-XXXXX`),
 * and Expense Numbers (`EXP-YYYY-XXXXX`).
 */
export const STUDENT_STATUSES = [
    'ACTIVE',
    'PAUSED',
    'COMPLETED',
    'DROPPED',
    'ALUMNI',
];
export const FEE_PLAN_TYPES = ['FULL', 'INSTALLMENT'];
export const FEE_PLAN_STATUSES = [
    'PENDING',
    'PARTIAL',
    'PAID',
    'OVERDUE',
    'REFUNDED',
];
export const FEE_INSTALLMENT_STATUSES = [
    'UPCOMING',
    'DUE',
    'OVERDUE',
    'PAID',
    'WAIVED',
];
export const PAYMENT_MODES = [
    'CASH',
    'UPI',
    'BANK_TRANSFER',
    'CARD',
    'RAZORPAY',
    'CHEQUE',
];
export const FEE_COMPONENTS = [
    'ONLINE_FEE',
    'OPTIONAL_CLASSROOM_FEE',
    'COMBINED',
];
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
];
export const EXPENSE_APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'];
export const EXPENSE_DECISIONS = ['APPROVED', 'REJECTED'];
const MAX_FEE_INR = 10_000_000;
const MAX_EXPENSE_INR = 50_000_000;
const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;
function formatDocumentNumber(prefix, sequence, date) {
    if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999_999) {
        throw new RangeError(`${prefix} sequence must be an integer between 1 and 999999.`);
    }
    const year = date.getUTCFullYear();
    const padded = String(sequence).padStart(5, '0');
    return `${prefix}-${year}-${padded}`;
}
export function generateReceiptNumber(sequence, date = new Date()) {
    return formatDocumentNumber('RCP', sequence, date);
}
export function generateRefundNumber(sequence, date = new Date()) {
    return formatDocumentNumber('RFD', sequence, date);
}
export function generateExpenseNumber(sequence, date = new Date()) {
    return formatDocumentNumber('EXP', sequence, date);
}
const optionalCleanText = (maxLen) => z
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
    if (!v)
        return null;
    const normalized = normalizeMobile(v);
    return normalized.length > 0 ? normalized : null;
})
    .refine((v) => v === null || /^[6-9]\d{9}$/.test(v), {
    message: 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
});
function parseIsoDateValue(value, ctx) {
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
    if (!value)
        return null;
    return parseIsoDateValue(value, ctx);
});
export const financeUuidParamSchema = z.object({
    id: z.string().uuid('Invalid record identifier.'),
});
export const idempotencyKeyHeaderSchema = z
    .string({ error: 'Idempotency-Key header is required for payment recording.' })
    .trim()
    .regex(IDEMPOTENCY_KEY_PATTERN, 'Idempotency-Key must be 8–128 characters using letters, numbers, dots, underscores, colons, or hyphens.');
export const listStudentsQuerySchema = z.object({
    status: z.enum(STUDENT_STATUSES).optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export const updateStudentProfileSchema = z
    .object({
    guardianName: optionalCleanText(120).optional(),
    guardianMobile: optionalIndianMobileSchema.optional(),
    guardianRelation: optionalCleanText(64).optional(),
    address: optionalCleanText(600).optional(),
    status: z.enum(STUDENT_STATUSES).optional(),
    remarks: optionalCleanText(1000).optional(),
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
    const grossFeeInr = data.onlineFeeInr + (data.optionalClassroomOpted ? data.optionalClassroomFeeInr : 0);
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
    }
    else if (installments.length > 0) {
        if (installments.length !== 1) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['installments'],
                message: 'FULL payment plans can have at most one single due schedule entry.',
            });
        }
        else if (installments[0] && installments[0].amountInr !== netPayableInr) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['installments'],
                message: `FULL plan schedule amount (INR ${installments[0].amountInr}) must equal net payable fee (INR ${netPayableInr}).`,
            });
        }
    }
    const seenNumbers = new Set();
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
export const financeSummaryQuerySchema = z.object({
    month: z
        .string()
        .trim()
        .regex(YEAR_MONTH_PATTERN, 'Month must use YYYY-MM format.')
        .optional(),
});
//# sourceMappingURL=financeValidation.js.map
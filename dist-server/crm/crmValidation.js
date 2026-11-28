import { z } from 'zod';
import { sanitizeNullableText, sanitizePlainText } from '../courses/sanitization.js';
/**
 * EMPOWER EDUCARE — PHASE 3.0 CRM & ADMISSIONS VALIDATION & SANITIZATION
 */
export const CRM_LEAD_STATUSES = [
    'NEW',
    'CONTACTED',
    'INTERESTED',
    'FOLLOW_UP_REQUIRED',
    'COUNSELING_SCHEDULED',
    'ADMISSION_IN_PROGRESS',
    'CONVERTED',
    'NOT_INTERESTED',
    'LOST',
    'ARCHIVED',
];
export const CRM_LEAD_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'HOT'];
export const CRM_LEAD_SOURCES = [
    'WEBSITE_ADMISSION_FORM',
    'WEBSITE_CONTACT_FORM',
    'CAREER_QUIZ',
    'PHONE_CALL',
    'CAMPUS_WALKIN',
    'WHATSAPP',
    'REFERRAL',
    'PARTNER',
    'MANUAL_ADMIN',
];
export const CRM_FOLLOWUP_CHANNELS = [
    'CALL',
    'WHATSAPP',
    'EMAIL',
    'CAMPUS_VISIT',
    'ONLINE_COUNSELING',
    'NOTE',
];
export const ADMISSION_STATUSES = [
    'PROVISIONAL',
    'CONFIRMED',
    'ACTIVE',
    'COMPLETED',
    'ON_HOLD',
    'CANCELLED',
];
export const DIGITAL_ACCESS_STATUSES = [
    'PENDING_ACTIVATION',
    'ACTIVE',
    'EXPIRED',
    'REVOKED',
];
export const REASON_REQUIRED_STATUSES = new Set(['LOST', 'NOT_INTERESTED']);
const MOBILE_NORMALIZE_REGEX = /\D/g;
export function normalizeMobile(raw) {
    const digits = raw.replace(MOBILE_NORMALIZE_REGEX, '');
    if (digits.length === 12 && digits.startsWith('91')) {
        return digits.slice(2);
    }
    if (digits.length === 11 && digits.startsWith('0')) {
        return digits.slice(1);
    }
    return digits;
}
const indianMobileSchema = z
    .string()
    .trim()
    .min(10, 'Enter a valid 10-digit Indian mobile number.')
    .max(20)
    .transform((v) => normalizeMobile(v))
    .refine((v) => /^[6-9]\d{9}$/.test(v), {
    message: 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
});
const optionalCleanText = (maxLen) => z
    .string()
    .max(maxLen)
    .nullish()
    .transform((v) => sanitizeNullableText(v));
const optionalEmailSchema = z
    .string()
    .trim()
    .max(160)
    .nullish()
    .transform((v) => {
    if (!v)
        return null;
    const cleaned = sanitizePlainText(v).toLowerCase();
    return cleaned.length > 0 ? cleaned : null;
})
    .refine((v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), {
    message: 'Enter a valid email address.',
});
const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const optionalIsoDateTime = z
    .string()
    .trim()
    .nullish()
    .transform((value, ctx) => {
    if (!value)
        return null;
    if (ISO_DATE_ONLY.test(value)) {
        const normalized = `${value}T09:00:00.000Z`;
        const parsed = new Date(normalized);
        if (Number.isNaN(parsed.getTime())) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid date format.' });
            return z.NEVER;
        }
        return parsed;
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid date/time format.' });
        return z.NEVER;
    }
    return parsed;
});
export const publicContactEnquirySchema = z
    .object({
    fullName: z
        .string()
        .trim()
        .min(2, 'Full name is required.')
        .max(120)
        .transform((v) => sanitizePlainText(v)),
    mobile: indianMobileSchema,
    email: optionalEmailSchema,
    subjectCategory: z
        .string()
        .trim()
        .min(2)
        .max(120)
        .transform((v) => sanitizePlainText(v)),
    organizationName: optionalCleanText(160),
    message: z
        .string()
        .trim()
        .min(10, 'Message must be at least 10 characters.')
        .max(1200)
        .transform((v) => sanitizePlainText(v)),
    consentAccepted: z.literal(true, {
        error: 'Consent is required before submitting an enquiry.',
    }),
    websiteHoneypot: z.string().max(120).optional(),
    utmSource: optionalCleanText(120),
    utmMedium: optionalCleanText(120),
    utmCampaign: optionalCleanText(120),
})
    .strict();
export const publicCourseEnquirySchema = z
    .object({
    studentName: z
        .string()
        .trim()
        .min(2, 'Student full name is required.')
        .max(120)
        .transform((v) => sanitizePlainText(v)),
    mobile: indianMobileSchema,
    email: optionalEmailSchema,
    courseSlug: z
        .string()
        .trim()
        .min(2)
        .max(140)
        .transform((v) => sanitizePlainText(v)),
    courseTitle: z
        .string()
        .trim()
        .min(2)
        .max(220)
        .transform((v) => sanitizePlainText(v)),
    learningMode: z.enum(['Online', 'Classroom', 'Hybrid']).default('Online'),
    qualification: optionalCleanText(120),
    cityOrArea: optionalCleanText(140),
    message: optionalCleanText(1200),
    enquirySource: optionalCleanText(120),
    utmSource: optionalCleanText(120),
    utmMedium: optionalCleanText(120),
    utmCampaign: optionalCleanText(120),
    consentAccepted: z.literal(true, {
        error: 'Consent is required before submitting an enquiry.',
    }),
    websiteHoneypot: z.string().max(120).optional(),
})
    .strict();
export const publicCareerQuizLeadSchema = z
    .object({
    fullName: z
        .string()
        .trim()
        .min(2, 'Full name is required.')
        .max(120)
        .transform((v) => sanitizePlainText(v)),
    mobile: indianMobileSchema,
    email: optionalEmailSchema,
    recommendedCourseSlug: z
        .string()
        .trim()
        .min(2)
        .max(140)
        .transform((v) => sanitizePlainText(v)),
    recommendedCourseTitle: z
        .string()
        .trim()
        .min(2)
        .max(220)
        .transform((v) => sanitizePlainText(v)),
    learningMode: z.enum(['Online', 'Classroom', 'Hybrid']).default('Online'),
    answers: z
        .object({
        background: z.string().max(80).optional(),
        goal: z.string().max(80).optional(),
        mode: z.string().max(80).optional(),
        timeline: z.string().max(80).optional(),
    })
        .optional(),
    utmSource: optionalCleanText(120),
    utmMedium: optionalCleanText(120),
    utmCampaign: optionalCleanText(120),
    consentAccepted: z.literal(true, {
        error: 'Consent is required before saving your recommendation.',
    }),
    websiteHoneypot: z.string().max(120).optional(),
})
    .strict();
export const adminCreateLeadSchema = z
    .object({
    fullName: z
        .string()
        .trim()
        .min(2, 'Lead full name is required.')
        .max(120)
        .transform((v) => sanitizePlainText(v)),
    mobile: indianMobileSchema,
    email: optionalEmailSchema,
    cityOrArea: optionalCleanText(140),
    qualification: optionalCleanText(120),
    organizationName: optionalCleanText(160),
    courseSlug: optionalCleanText(140),
    courseTitle: optionalCleanText(220),
    learningMode: z.enum(['Online', 'Classroom', 'Hybrid']).default('Online'),
    source: z.enum(CRM_LEAD_SOURCES).default('MANUAL_ADMIN'),
    sourceDetail: optionalCleanText(160),
    priority: z.enum(CRM_LEAD_PRIORITIES).default('MEDIUM'),
    assignedCounselorId: z.union([z.string().uuid(), z.null()]).optional(),
    nextFollowUpAt: optionalIsoDateTime,
    message: optionalCleanText(1200),
})
    .strict();
export const adminUpdateLeadSchema = z
    .object({
    fullName: z
        .string()
        .trim()
        .min(2)
        .max(120)
        .transform((v) => sanitizePlainText(v))
        .optional(),
    email: optionalEmailSchema.optional(),
    cityOrArea: optionalCleanText(140).optional(),
    qualification: optionalCleanText(120).optional(),
    courseSlug: optionalCleanText(140).optional(),
    courseTitle: optionalCleanText(220).optional(),
    learningMode: z.enum(['Online', 'Classroom', 'Hybrid']).optional(),
    priority: z.enum(CRM_LEAD_PRIORITIES).optional(),
    nextFollowUpAt: optionalIsoDateTime.optional(),
    message: optionalCleanText(1200).optional(),
})
    .strict();
export const adminAssignLeadSchema = z
    .object({
    counselorUserId: z.union([z.string().uuid(), z.null()]),
    note: optionalCleanText(300),
})
    .strict();
export const adminLeadStatusTransitionSchema = z
    .object({
    nextStatus: z.enum(CRM_LEAD_STATUSES),
    reason: optionalCleanText(500),
    nextFollowUpAt: optionalIsoDateTime,
})
    .strict()
    .superRefine((data, ctx) => {
    if (REASON_REQUIRED_STATUSES.has(data.nextStatus)) {
        if (!data.reason || data.reason.trim().length < 5) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['reason'],
                message: `A clear reason (at least 5 characters) is mandatory when marking a lead as ${data.nextStatus}.`,
            });
        }
    }
});
export const adminLogFollowUpSchema = z
    .object({
    channel: z.enum(CRM_FOLLOWUP_CHANNELS).default('CALL'),
    summary: z
        .string()
        .trim()
        .min(3, 'Follow-up summary is required.')
        .max(1500)
        .transform((v) => sanitizePlainText(v)),
    outcome: optionalCleanText(160),
    nextFollowUpAt: optionalIsoDateTime,
})
    .strict();
export const adminConvertLeadSchema = z
    .object({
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
    learningMode: z.enum(['Online', 'Classroom', 'Hybrid']).default('Online'),
    batchCode: optionalCleanText(64),
    campusLocation: optionalCleanText(120),
    onlineFeeInr: z.union([z.number().int().min(0).max(1000000), z.null()]).default(null),
    optionalClassroomOpted: z.boolean().default(false),
    optionalClassroomFeeInr: z
        .union([z.number().int().min(0).max(1000000), z.null()])
        .default(null),
    discountInr: z.number().int().min(0).max(500000).default(0),
    paymentSummaryNote: optionalCleanText(300),
    digitalAccessMonths: z.union([z.number().int().min(1).max(60), z.null()]).default(null),
    digitalAccessStatus: z.enum(DIGITAL_ACCESS_STATUSES).default('PENDING_ACTIVATION'),
    remarks: optionalCleanText(1000),
})
    .strict();
export const adminUpdateAdmissionSchema = z
    .object({
    batchCode: optionalCleanText(64).optional(),
    campusLocation: optionalCleanText(120).optional(),
    onlineFeeInr: z.union([z.number().int().min(0).max(1000000), z.null()]).optional(),
    optionalClassroomOpted: z.boolean().optional(),
    optionalClassroomFeeInr: z.union([z.number().int().min(0).max(1000000), z.null()]).optional(),
    discountInr: z.number().int().min(0).max(500000).optional(),
    digitalAccessMonths: z.union([z.number().int().min(1).max(60), z.null()]).optional(),
    admissionStatus: z.enum(ADMISSION_STATUSES).optional(),
    digitalAccessStatus: z.enum(DIGITAL_ACCESS_STATUSES).optional(),
    paymentSummaryNote: optionalCleanText(300).optional(),
    remarks: optionalCleanText(1000).optional(),
})
    .strict();
export const listCrmLeadsQuerySchema = z.object({
    tab: z
        .enum(['all', 'my_leads', 'today_followups', 'overdue', 'hot_leads'])
        .default('all'),
    status: z.enum(CRM_LEAD_STATUSES).optional(),
    priority: z.enum(CRM_LEAD_PRIORITIES).optional(),
    source: z.enum(CRM_LEAD_SOURCES).optional(),
    assignedCounselorId: z.string().uuid().optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export const listAdmissionsQuerySchema = z.object({
    status: z.enum(ADMISSION_STATUSES).optional(),
    digitalAccessStatus: z.enum(DIGITAL_ACCESS_STATUSES).optional(),
    learningMode: z.enum(['Online', 'Classroom', 'Hybrid']).optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export const uuidParamSchema = z.object({
    id: z.string().uuid('Invalid record identifier.'),
});
//# sourceMappingURL=crmValidation.js.map
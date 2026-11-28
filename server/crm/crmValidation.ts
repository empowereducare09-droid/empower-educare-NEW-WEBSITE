import { z } from 'zod';
import { sanitizeNullableText, sanitizePlainText } from '../courses/sanitization.js';
import {
  containsSensitiveGovId,
  reconciledRegisterPatchShape,
  safeStudentPhotoUrlSchema,
  STUDENT_DOCUMENT_TYPES,
} from './reconciledRegister.js';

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
] as const;

export const CRM_LEAD_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'HOT'] as const;

export const CRM_LEAD_TEMPERATURES = ['HOT', 'WARM', 'COLD'] as const;
export type ValidatedCrmLeadTemperature = (typeof CRM_LEAD_TEMPERATURES)[number];

export function deriveDefaultLeadTemperature(
  priority?: string | null
): ValidatedCrmLeadTemperature {
  if (priority === 'HOT') return 'HOT';
  if (priority === 'LOW') return 'COLD';
  return 'WARM';
}

export const CRM_LEAD_SOURCES = [
  'CAMPUS_WALKIN',
  'WEBSITE',
  'WEBSITE_CONTACT_FORM',
  'COURSE_ENQUIRY',
  'WEBSITE_ADMISSION_FORM',
  'WHATSAPP',
  'AI_CAREER_COUNSELOR',
  'CAREER_QUIZ',
  'LANDING_PAGES',
  'CAMPAIGN_LINKS_UTM',
  'PARTNER',
  'SOCIAL_MEDIA',
  'FACEBOOK_ADS',
  'INSTAGRAM',
  'SEMINAR',
  'REFERRAL',
  'PHONE_CALL',
  'NEWSPAPER_AD',
  'CAREER_PLACEMENT_CELL',
  'MANUAL_ADMIN',
] as const;

export type ValidatedCrmLeadSource = (typeof CRM_LEAD_SOURCES)[number];

export function resolvePublicEnquirySource(params: {
  readonly channel: 'contact' | 'course_enquiry' | 'admission_form' | 'career_quiz';
  readonly enquirySource?: string | null;
  readonly subjectCategory?: string | null;
  readonly courseSlug?: string | null;
  readonly utmSource?: string | null;
  readonly utmMedium?: string | null;
  readonly utmCampaign?: string | null;
}): ValidatedCrmLeadSource {
  const srcHint = (params.enquirySource ?? '').trim().toLowerCase();
  const subject = (params.subjectCategory ?? '').trim().toLowerCase();
  const hasUtm = Boolean(
    (params.utmSource && params.utmSource.trim().length > 0) ||
      (params.utmMedium && params.utmMedium.trim().length > 0) ||
      (params.utmCampaign && params.utmCampaign.trim().length > 0)
  );

  if (params.channel === 'admission_form') {
    return 'WEBSITE_ADMISSION_FORM';
  }

  if (params.channel === 'career_quiz') {
    if (
      srcHint.includes('ai-career') ||
      srcHint.includes('ai_career') ||
      srcHint.includes('ai-counselor') ||
      srcHint.includes('ai_counselor')
    ) {
      return 'AI_CAREER_COUNSELOR';
    }
    return 'CAREER_QUIZ';
  }

  if (srcHint.includes('whatsapp')) {
    return 'WHATSAPP';
  }

  if (
    srcHint.includes('ai-career') ||
    srcHint.includes('ai_career') ||
    srcHint.includes('ai-counselor') ||
    srcHint.includes('ai_counselor')
  ) {
    return 'AI_CAREER_COUNSELOR';
  }

  if (
    srcHint.includes('partner') ||
    srcHint.includes('franchise') ||
    subject.includes('partner') ||
    subject.includes('franchise') ||
    subject.includes('white-label')
  ) {
    return 'PARTNER';
  }

  if (srcHint.includes('career-quiz') || srcHint.includes('career-assessment')) {
    return 'CAREER_QUIZ';
  }

  if (srcHint.includes('landing')) {
    return 'LANDING_PAGES';
  }

  if (srcHint.includes('utm') || srcHint.includes('campaign')) {
    return 'CAMPAIGN_LINKS_UTM';
  }

  if (params.channel === 'contact') {
    if (hasUtm) {
      return 'CAMPAIGN_LINKS_UTM';
    }
    return 'WEBSITE_CONTACT_FORM';
  }

  // course_enquiry channel
  if (srcHint.includes('admission-form') || srcHint.includes('admission_form')) {
    return 'WEBSITE_ADMISSION_FORM';
  }

  const isGenericHint =
    !srcHint || srcHint === 'direct' || srcHint === 'hero' || srcHint === 'navbar';
  if (hasUtm && isGenericHint) {
    return 'CAMPAIGN_LINKS_UTM';
  }

  if (
    (params.courseSlug &&
      params.courseSlug.trim().length > 0 &&
      params.courseSlug.trim() !== 'general-counselling') ||
    srcHint.includes('course')
  ) {
    return 'COURSE_ENQUIRY';
  }

  return 'WEBSITE_ADMISSION_FORM';
}

export const CRM_FOLLOWUP_CHANNELS = [
  'CALL',
  'WHATSAPP',
  'EMAIL',
  'CAMPUS_VISIT',
  'ONLINE_COUNSELING',
  'NOTE',
] as const;

export const ADMISSION_STATUSES = [
  'PROVISIONAL',
  'CONFIRMED',
  'ACTIVE',
  'COMPLETED',
  'ON_HOLD',
  'CANCELLED',
] as const;

export const DIGITAL_ACCESS_STATUSES = [
  'PENDING_ACTIVATION',
  'ACTIVE',
  'EXPIRED',
  'REVOKED',
] as const;

export const REASON_REQUIRED_STATUSES = new Set<string>(['LOST', 'NOT_INTERESTED']);

const MOBILE_NORMALIZE_REGEX = /\D/g;

export function normalizeMobile(raw: string): string {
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

const optionalCleanText = (maxLen: number) =>
  z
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
    if (!v) return null;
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
    if (!value) return null;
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
    enquirySource: optionalCleanText(120),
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
    enquirySource: optionalCleanText(120),
    utmSource: optionalCleanText(120),
    utmMedium: optionalCleanText(120),
    utmCampaign: optionalCleanText(120),
    consentAccepted: z.literal(true, {
      error: 'Consent is required before saving your recommendation.',
    }),
    websiteHoneypot: z.string().max(120).optional(),
  })
  .strict();

export const PLACEMENT_ASSISTANCE_TRACKS = [
  'Offline Classroom (Varanasi)',
  'Online Live / Recorded',
  'Hybrid',
] as const;

export const publicPlacementRequestSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name is required.')
      .max(120)
      .transform((v) => sanitizePlainText(v)),
    mobile: indianMobileSchema,
    email: optionalEmailSchema,
    studentOrAdmissionCode: optionalCleanText(64),
    learningTrack: z
      .enum(PLACEMENT_ASSISTANCE_TRACKS)
      .default('Offline Classroom (Varanasi)'),
    preferredRole: z
      .string()
      .trim()
      .min(2, 'Please specify your target job role.')
      .max(120)
      .transform((v) => sanitizePlainText(v)),
    cityOrArea: optionalCleanText(120),
    notes: optionalCleanText(800),
    utmSource: optionalCleanText(120),
    utmMedium: optionalCleanText(120),
    utmCampaign: optionalCleanText(120),
    consentAccepted: z.literal(true, {
      error: 'Consent is required before requesting placement assistance.',
    }),
    websiteHoneypot: z.string().max(120).optional(),
  })
  .strict();

export const ADMISSION_GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say'] as const;

export const PREFERRED_BATCH_TIMINGS = [
  'Morning (7:30 AM – 10:30 AM)',
  'Forenoon (10:30 AM – 1:30 PM)',
  'Afternoon (2:00 PM – 5:00 PM)',
  'Evening (5:00 PM – 8:00 PM)',
  'Online Self-Paced + Live Doubt',
] as const;

const publicAdmissionDocumentSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Document title is required.')
      .max(160)
      .transform((v) => sanitizePlainText(v))
      .refine((v) => !containsSensitiveGovId(v), {
        message:
          'Sensitive government ID documents (Aadhaar, PAN, Passport, Voter ID, Driving License) are strictly prohibited.',
      }),
    documentType: z
      .enum(STUDENT_DOCUMENT_TYPES)
      .default('MARKSHEET'),
    fileName: z
      .string()
      .trim()
      .min(1, 'Document file name is required.')
      .max(160)
      .transform((v) => sanitizePlainText(v))
      .refine((v) => !containsSensitiveGovId(v), {
        message:
          'Government ID files (Aadhaar, PAN, Passport, Voter ID, Driving License) cannot be uploaded.',
      }),
    mimeType: z
      .enum(['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'])
      .default('application/pdf'),
    dataUrl: z
      .string()
      .trim()
      .max(1_350_000)
      .refine(
        (v) =>
          /^data:(?:application\/pdf|image\/(?:png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=]{16,1300000}$/i.test(
            v
          ),
        {
          message:
            'Supporting document must be a valid PDF, PNG, JPEG, or WEBP file under 1 MB.',
        }
      ),
  })
  .strict();

const noGovIdText = (label: string, minLen: number, maxLen: number) =>
  z
    .string()
    .trim()
    .min(minLen, `${label} is required.`)
    .max(maxLen)
    .transform((v) => sanitizePlainText(v))
    .refine((v) => !containsSensitiveGovId(v), {
      message: `${label} must not contain sensitive government ID numbers (Aadhaar, PAN, Passport, Voter ID, Driving License).`,
    });

export const publicAdmissionApplicationSchema = z
  .object({
    studentName: noGovIdText('Student full name', 2, 120),
    dateOfBirth: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter Date of Birth in YYYY-MM-DD format.')
      .refine((v) => {
        const year = Number(v.slice(0, 4));
        const currentYear = new Date().getUTCFullYear();
        return year >= 1950 && year <= currentYear - 5;
      }, 'Please enter a valid Date of Birth.'),
    gender: z.enum(ADMISSION_GENDERS),
    mobile: indianMobileSchema,
    email: optionalEmailSchema,
    residentialAddress: noGovIdText('Residential address', 5, 320),
    academicQualification: noGovIdText('Academic qualification', 2, 120),
    guardianName: noGovIdText('Guardian full name', 2, 120),
    guardianContact: indianMobileSchema,
    courseSlug: z
      .string()
      .trim()
      .min(2, 'Please select a course.')
      .max(140)
      .transform((v) => sanitizePlainText(v)),
    courseTitle: z
      .string()
      .trim()
      .min(2, 'Course title is required.')
      .max(220)
      .transform((v) => sanitizePlainText(v)),
    learningMode: z.enum(['Online', 'Classroom', 'Hybrid']).default('Online'),
    preferredBatchTiming: z
      .string()
      .trim()
      .min(3, 'Please select a preferred batch timing.')
      .max(100)
      .transform((v) => sanitizePlainText(v)),
    studentPhotoUrl: safeStudentPhotoUrlSchema.default(null),
    supportingDocuments: z.array(publicAdmissionDocumentSchema).max(5).default([]),
    remarks: optionalCleanText(600).refine((v) => !containsSensitiveGovId(v), {
      message:
        'Additional notes must not include sensitive government ID numbers (Aadhaar, PAN, Passport, Voter ID).',
    }),
    utmSource: optionalCleanText(120),
    utmMedium: optionalCleanText(120),
    utmCampaign: optionalCleanText(120),
    consentAccepted: z.literal(true, {
      error: 'Declaration & privacy consent is required to submit your admission application.',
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
    temperature: z.enum(CRM_LEAD_TEMPERATURES).optional(),
    assignedCounselorId: z.union([z.string().uuid(), z.null()]).optional(),
    nextFollowUpAt: optionalIsoDateTime,
    nextAction: optionalCleanText(240),
    message: optionalCleanText(1200),
    remarks: optionalCleanText(1200),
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
    mobile: indianMobileSchema.optional(),
    email: optionalEmailSchema.optional(),
    cityOrArea: optionalCleanText(140).optional(),
    qualification: optionalCleanText(120).optional(),
    organizationName: optionalCleanText(160).optional(),
    courseSlug: optionalCleanText(140).optional(),
    courseTitle: optionalCleanText(220).optional(),
    learningMode: z.enum(['Online', 'Classroom', 'Hybrid']).optional(),
    source: z.enum(CRM_LEAD_SOURCES).optional(),
    sourceDetail: optionalCleanText(160).optional(),
    priority: z.enum(CRM_LEAD_PRIORITIES).optional(),
    temperature: z.enum(CRM_LEAD_TEMPERATURES).optional(),
    assignedCounselorId: z.union([z.string().uuid(), z.null()]).optional(),
    nextFollowUpAt: optionalIsoDateTime.optional(),
    nextAction: optionalCleanText(240).optional(),
    message: optionalCleanText(1200).optional(),
    remarks: optionalCleanText(1200).optional(),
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
    nextAction: optionalCleanText(240),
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
    learningMode: z
      .enum(['ONLINE', 'CLASSROOM', 'HYBRID', 'Online', 'Classroom', 'Hybrid'])
      .transform((v) => LEARNING_MODE_NORMALIZATION[v] ?? 'Online')
      .optional(),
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
    ...reconciledRegisterPatchShape,
  })
  .strict();

const LEARNING_MODE_NORMALIZATION: Record<string, 'Online' | 'Classroom' | 'Hybrid'> = {
  ONLINE: 'Online',
  Online: 'Online',
  CLASSROOM: 'Classroom',
  Classroom: 'Classroom',
  HYBRID: 'Hybrid',
  Hybrid: 'Hybrid',
};

export const adminEnrollExistingStudentSchema = z
  .object({
    studentId: z
      .string()
      .trim()
      .min(2, 'Existing student selection is required.')
      .max(80)
      .transform((v) => sanitizePlainText(v)),
    courseId: z
      .string()
      .trim()
      .min(2, 'Course selection is required.')
      .max(160)
      .transform((v) => sanitizePlainText(v)),
    courseTitle: optionalCleanText(220).default(null),
    learningMode: z
      .enum(['ONLINE', 'CLASSROOM', 'HYBRID', 'Online', 'Classroom', 'Hybrid'])
      .default('ONLINE')
      .transform((v) => LEARNING_MODE_NORMALIZATION[v] ?? 'Online'),
    onlineFeeInr: z.union([z.number().int().min(0).max(1000000), z.null()]).default(null),
    optionalClassroomOpted: z.boolean().default(false),
    optionalClassroomFeeInr: z
      .union([z.number().int().min(0).max(1000000), z.null()])
      .default(null),
    discountInr: z.number().int().min(0).max(500000).default(0),
    digitalAccessMonths: z.union([z.number().int().min(1).max(60), z.null()]).default(null),
    digitalAccessStatus: z.enum(DIGITAL_ACCESS_STATUSES).default('ACTIVE'),
    batchId: optionalCleanText(80).default(null),
    campusLocation: optionalCleanText(120).default(null),
    paymentSummaryNote: optionalCleanText(300).default(null),
    remarks: optionalCleanText(1000).default(null),
  })
  .strict();

export const listCrmLeadsQuerySchema = z.object({
  tab: z
    .enum(['all', 'my_leads', 'today_followups', 'overdue', 'hot_leads'])
    .default('all'),
  status: z.enum(CRM_LEAD_STATUSES).optional(),
  priority: z.enum(CRM_LEAD_PRIORITIES).optional(),
  temperature: z.enum(CRM_LEAD_TEMPERATURES).optional(),
  source: z.enum(CRM_LEAD_SOURCES).optional(),
  assignedCounselorId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const adminDuplicateLeadCheckQuerySchema = z.object({
  mobile: z.string().trim().max(24).optional(),
  email: z.string().trim().max(160).optional(),
  fullName: z.string().trim().max(120).optional(),
  excludeLeadId: z.string().uuid().optional(),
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

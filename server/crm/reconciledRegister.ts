import { z } from 'zod';

/**
 * EMPOWER EDUCARE — RECONCILED S. NO. 119 REGISTER + BLUEPRINT v3.0 SCHEMAS
 *
 * Security & Privacy Rules (Non-Negotiable):
 * - NEVER collect, store, or transmit sensitive government ID numbers (Aadhaar, PAN,
 *   Passport, Voter ID, Driving License).
 * - Student photos and academic documents are strictly Private Admin-Only records
 *   stored behind RBAC-enforced Admin routes and never exposed on public endpoints.
 * - All uploaded/linked URLs reject `javascript:`, `data:image/svg+xml`, and `text/html`.
 */

export const PLACEMENT_STATUSES = [
  'NOT_APPLICABLE',
  'SEEKING',
  'INTERVIEWING',
  'PLACED',
  'SELF_EMPLOYED',
] as const;
export type ReconciledPlacementStatus = (typeof PLACEMENT_STATUSES)[number];

export const STUDENT_DOCUMENT_TYPES = [
  'ADMISSION_FORM',
  'MARKSHEET',
  'ASSIGNMENT_PROJECT',
  'CERTIFICATE_COPY',
  'PLACEMENT_LETTER',
  'FEE_SLIP',
  'ACADEMIC_OTHER',
] as const;
export type ReconciledStudentDocumentType = (typeof STUDENT_DOCUMENT_TYPES)[number];

export interface ReconciledInstallmentEntry {
  readonly installmentNo: number;
  readonly amount: number;
  readonly paidDate: string | null;
  readonly receiptNo: string | null;
  readonly paymentMode: string | null;
  readonly transactionRef: string | null;
  readonly bankDetails: string | null;
}

export interface ReconciledModuleExamRecord {
  readonly moduleNo: number;
  readonly moduleTitle: string;
  readonly assignmentSubmitted: boolean;
  readonly maxMarks: number;
  readonly obtainedMarks: number;
  readonly examDate: string | null;
  readonly passed: boolean;
}

export interface ReconciledPlacementDetails {
  readonly companyName: string | null;
  readonly location: string | null;
  readonly jobRole: string | null;
  readonly salary: string | null;
  readonly placementDate: string | null;
  readonly status: ReconciledPlacementStatus;
}

export interface ReconciledStudentDocument {
  readonly id: string;
  readonly title: string;
  readonly documentType: ReconciledStudentDocumentType;
  readonly folderPath: string;
  readonly url: string | null;
  readonly fileName: string | null;
  readonly mimeType: string | null;
  readonly uploadedAt: string;
  readonly privateOnly: true;
}

export interface ReconciledRegisterFields {
  readonly registrationNo: string | null;
  readonly rollNo: string | null;
  readonly admissionDate: string | null;
  readonly guardianName: string | null;
  readonly guardianContact: string | null;
  readonly academicQualification: string | null;
  readonly batchTiming: string | null;
  readonly kitIssued: boolean;
  readonly kitIssuedDate: string | null;
  readonly studyMaterialIssued: boolean;
  readonly studyMaterialIssuedDate: string | null;
  readonly giftOffered: boolean;
  readonly giftNotes: string | null;
  readonly installmentsJson: readonly ReconciledInstallmentEntry[];
  readonly moduleExamRecordsJson: readonly ReconciledModuleExamRecord[];
  readonly overallPercentage: number | null;
  readonly finalGrade: string | null;
  readonly placementDetails: ReconciledPlacementDetails | null;
  readonly studentPhotoUrl: string | null;
  readonly documentsJson: readonly ReconciledStudentDocument[];
}

export const DEFAULT_RECONCILED_REGISTER_FIELDS: ReconciledRegisterFields = {
  registrationNo: null,
  rollNo: null,
  admissionDate: null,
  guardianName: null,
  guardianContact: null,
  academicQualification: null,
  batchTiming: null,
  kitIssued: false,
  kitIssuedDate: null,
  studyMaterialIssued: false,
  studyMaterialIssuedDate: null,
  giftOffered: false,
  giftNotes: null,
  installmentsJson: [],
  moduleExamRecordsJson: [],
  overallPercentage: null,
  finalGrade: null,
  placementDetails: null,
  studentPhotoUrl: null,
  documentsJson: [],
};

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F<>]/g;

function cleanText(raw: string): string {
  return raw.replace(CONTROL_CHARS_RE, '').trim();
}

export const DISALLOWED_GOV_ID_KEYWORDS_RE =
  /\b(aadhaar|aadhar|uidai|pan\s*card|pan\s*no|passport|voter\s*id|epic\s*no|driving\s*licen[cs]e|dl\s*no)\b/i;

export const SENSITIVE_GOV_ID_NUMBER_RE =
  /(?:\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b|\b[A-Z]{5}\d{4}[A-Z]\b)/;

export function containsSensitiveGovId(value: string | null | undefined): boolean {
  if (!value) return false;
  const normalizedForKeywords = value.replace(/[_-]+/g, ' ');
  return (
    DISALLOWED_GOV_ID_KEYWORDS_RE.test(normalizedForKeywords) ||
    SENSITIVE_GOV_ID_NUMBER_RE.test(value)
  );
}

function optionalTextSchema(maxLen: number) {
  return z
    .string()
    .trim()
    .max(maxLen)
    .nullish()
    .transform((v) => {
      if (!v) return null;
      const cleaned = cleanText(v);
      return cleaned.length > 0 ? cleaned : null;
    });
}

const optionalDateOnlySchema = z
  .string()
  .trim()
  .max(10)
  .nullish()
  .transform((v) => {
    if (!v) return null;
    const cleaned = cleanText(v);
    return cleaned.length > 0 ? cleaned : null;
  })
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), {
    message: 'Use YYYY-MM-DD date format.',
  });

const optionalMobileSchema = z
  .string()
  .trim()
  .max(20)
  .nullish()
  .transform((v) => {
    if (!v) return null;
    const digits = v.replace(/\D/g, '');
    if (!digits) return null;
    return digits.length >= 10 ? digits.slice(-10) : digits;
  })
  .refine((v) => v === null || /^[6-9]\d{9}$/.test(v), {
    message: 'Enter a valid 10-digit Indian mobile number.',
  });

export function normalizeGoogleDriveShareUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const fileMatch = trimmed.match(
    /^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/i
  );
  if (fileMatch?.[1]) {
    return `https://lh3.googleusercontent.com/d/${fileMatch[1]}`;
  }
  const openMatch = trimmed.match(
    /^https:\/\/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]{10,})/i
  );
  if (openMatch?.[1]) {
    return `https://lh3.googleusercontent.com/d/${openMatch[1]}`;
  }
  return trimmed;
}

function isSafePhotoUrl(val: string): boolean {
  if (/^\/(?:images|assets)\/[a-zA-Z0-9._/-]+$/i.test(val)) return true;
  if (
    /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]{16,650000}$/i.test(
      val
    )
  ) {
    return true;
  }
  if (/^https:\/\/[^\s<>"{}|\\^`]+$/i.test(val)) {
    return true;
  }
  return false;
}

function isSafeDocumentUrl(val: string): boolean {
  if (
    /^data:(?:application\/pdf|image\/(?:png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=]{16,1200000}$/i.test(
      val
    )
  ) {
    return true;
  }
  if (/^https:\/\/[^\s<>"{}|\\^`]+$/i.test(val)) {
    return true;
  }
  return false;
}

export const safeStudentPhotoUrlSchema = z
  .string()
  .trim()
  .max(700000)
  .nullish()
  .transform((v) => {
    if (!v) return null;
    const trimmed = v.replace(/[\u0000-\u001F\u007F<>]/g, '').trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('https://drive.google.com/')) {
      return normalizeGoogleDriveShareUrl(trimmed);
    }
    return trimmed;
  })
  .refine((v) => v === null || isSafePhotoUrl(v), {
    message:
      'Student photo must be a safe HTTPS URL, /images path, or uploaded PNG/JPEG/WEBP image under 450 KB.',
  });

export const reconciledInstallmentEntrySchema = z
  .object({
    installmentNo: z.number().int().min(1).max(10),
    amount: z.number().min(0).max(1000000),
    paidDate: optionalDateOnlySchema.default(null),
    receiptNo: optionalTextSchema(64).default(null),
    paymentMode: optionalTextSchema(40).default(null),
    transactionRef: optionalTextSchema(120).default(null),
    bankDetails: optionalTextSchema(180).default(null),
  })
  .strict();

export const reconciledModuleExamRecordSchema = z
  .object({
    moduleNo: z.number().int().min(1).max(60),
    moduleTitle: z
      .string()
      .trim()
      .min(1, 'Module title is required.')
      .max(180)
      .transform(cleanText),
    assignmentSubmitted: z.boolean().default(false),
    maxMarks: z.number().min(1).max(1000).default(100),
    obtainedMarks: z.number().min(0).max(1000).default(0),
    examDate: optionalDateOnlySchema.default(null),
    passed: z.boolean().default(false),
  })
  .strict()
  .refine((d) => d.obtainedMarks <= d.maxMarks, {
    message: 'Obtained marks cannot exceed maximum marks.',
  });

export const reconciledPlacementDetailsSchema = z
  .object({
    companyName: optionalTextSchema(160).default(null),
    location: optionalTextSchema(120).default(null),
    jobRole: optionalTextSchema(120).default(null),
    salary: optionalTextSchema(80).default(null),
    placementDate: optionalDateOnlySchema.default(null),
    status: z.enum(PLACEMENT_STATUSES).default('NOT_APPLICABLE'),
  })
  .strict();

export function buildPrivateStudentDocsFolderPath(
  studentCode: string,
  fullName: string
): string {
  const safeCode = cleanText(studentCode).replace(/[^A-Za-z0-9_-]/g, '') || 'STUDENT';
  const safeName =
    cleanText(fullName)
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'PROFILE';
  return `Empower-Private-Student-Docs/${safeCode}_${safeName}`;
}

export const reconciledStudentDocumentSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .transform(cleanText),
    title: z
      .string()
      .trim()
      .min(2, 'Document title is required.')
      .max(160)
      .transform(cleanText)
      .refine((v) => !containsSensitiveGovId(v), {
        message:
          'Government ID documents (Aadhaar, PAN, Passport, Voter ID) are strictly disallowed by privacy policy.',
      }),
    documentType: z.enum(STUDENT_DOCUMENT_TYPES),
    folderPath: z
      .string()
      .trim()
      .max(200)
      .transform((v) => {
        const cleaned = cleanText(v).replace(/\.\.+/g, '');
        return cleaned.startsWith('Empower-Private-Student-Docs/')
          ? cleaned
          : `Empower-Private-Student-Docs/${cleaned || 'GENERAL'}`;
      }),
    url: z
      .string()
      .trim()
      .max(1300000)
      .nullish()
      .transform((v) => {
        if (!v) return null;
        const cleaned = v.replace(/[\u0000-\u001F\u007F<>]/g, '').trim();
        return cleaned.length > 0 ? cleaned : null;
      })
      .refine((v) => v === null || isSafeDocumentUrl(v), {
        message:
          'Document URL must be a safe HTTPS link or an uploaded PDF/PNG/JPEG/WEBP file.',
      }),
    fileName: optionalTextSchema(160).default(null),
    mimeType: optionalTextSchema(80).default(null),
    uploadedAt: z
      .string()
      .trim()
      .max(40)
      .transform(cleanText),
    privateOnly: z.literal(true).default(true),
  })
  .strict();

export const reconciledRegisterPatchShape = {
  registrationNo: optionalTextSchema(64).optional(),
  rollNo: optionalTextSchema(64).optional(),
  admissionDate: optionalDateOnlySchema.optional(),
  guardianName: optionalTextSchema(120).optional(),
  guardianContact: optionalMobileSchema.optional(),
  academicQualification: optionalTextSchema(120).optional(),
  batchTiming: optionalTextSchema(100).optional(),
  kitIssued: z.boolean().optional(),
  kitIssuedDate: optionalDateOnlySchema.optional(),
  studyMaterialIssued: z.boolean().optional(),
  studyMaterialIssuedDate: optionalDateOnlySchema.optional(),
  giftOffered: z.boolean().optional(),
  giftNotes: optionalTextSchema(300).optional(),
  installmentsJson: z.array(reconciledInstallmentEntrySchema).max(10).optional(),
  moduleExamRecordsJson: z.array(reconciledModuleExamRecordSchema).max(40).optional(),
  overallPercentage: z.union([z.number().min(0).max(100), z.null()]).optional(),
  finalGrade: optionalTextSchema(24).optional(),
  placementDetails: z.union([reconciledPlacementDetailsSchema, z.null()]).optional(),
  studentPhotoUrl: safeStudentPhotoUrlSchema.optional(),
  documentsJson: z.array(reconciledStudentDocumentSchema).max(30).optional(),
};

export function extractReconciledRegisterFields(
  row: Partial<ReconciledRegisterFields> | null | undefined
): ReconciledRegisterFields {
  return {
    registrationNo: row?.registrationNo ?? null,
    rollNo: row?.rollNo ?? null,
    admissionDate: row?.admissionDate ?? null,
    guardianName: row?.guardianName ?? null,
    guardianContact: row?.guardianContact ?? null,
    academicQualification: row?.academicQualification ?? null,
    batchTiming: row?.batchTiming ?? null,
    kitIssued: row?.kitIssued ?? false,
    kitIssuedDate: row?.kitIssuedDate ?? null,
    studyMaterialIssued: row?.studyMaterialIssued ?? false,
    studyMaterialIssuedDate: row?.studyMaterialIssuedDate ?? null,
    giftOffered: row?.giftOffered ?? false,
    giftNotes: row?.giftNotes ?? null,
    installmentsJson: Array.isArray(row?.installmentsJson) ? row.installmentsJson : [],
    moduleExamRecordsJson: Array.isArray(row?.moduleExamRecordsJson)
      ? row.moduleExamRecordsJson
      : [],
    overallPercentage: row?.overallPercentage ?? null,
    finalGrade: row?.finalGrade ?? null,
    placementDetails: row?.placementDetails ?? null,
    studentPhotoUrl: row?.studentPhotoUrl ?? null,
    documentsJson: Array.isArray(row?.documentsJson) ? row.documentsJson : [],
  };
}

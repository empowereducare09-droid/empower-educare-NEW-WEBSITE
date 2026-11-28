import { z } from 'zod';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 6.0 STUDENT LMS VALIDATION
 *
 * Strict Zod request/query schemas, view-only URL safety validators, and
 * deterministic institutional code generators for:
 * - Study Materials (`MAT-YYYY-XXXX`)
 * - Assignments (`ASN-YYYY-XXXX`)
 */

export const LMS_LESSON_CONTENT_TYPES = [
  'VIDEO',
  'READING',
  'PDF_NOTE',
  'PRESENTATION',
  'PRACTICE',
] as const;

export const LMS_STUDY_MATERIAL_RESOURCE_TYPES = [
  'EBOOK',
  'PDF_NOTES',
  'WORKBOOK',
  'SLIDES',
  'AUDIO',
] as const;

export const LMS_LESSON_PROGRESS_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETED',
] as const;

export const LMS_ASSIGNMENT_SUBMISSION_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'GRADED',
  'RESUBMIT_REQUIRED',
] as const;

export const LMS_GRADING_STATUSES = ['GRADED', 'RESUBMIT_REQUIRED'] as const;

export const LMS_LICENSE_TIERS = [
  'STUDENT_INDIVIDUAL',
  'FRANCHISEE_PARTNER',
] as const;

export const lmsLessonContentTypeSchema = z.enum(LMS_LESSON_CONTENT_TYPES);
export const lmsStudyMaterialResourceTypeSchema = z.enum(
  LMS_STUDY_MATERIAL_RESOURCE_TYPES
);
export const lmsLessonProgressStatusSchema = z.enum(
  LMS_LESSON_PROGRESS_STATUSES
);
export const lmsAssignmentSubmissionStatusSchema = z.enum(
  LMS_ASSIGNMENT_SUBMISSION_STATUSES
);
export const lmsGradingStatusSchema = z.enum(LMS_GRADING_STATUSES);
export const lmsLicenseTierSchema = z.enum(LMS_LICENSE_TIERS);

export function generateMaterialCode(
  year: number,
  sequenceNumber: number
): string {
  const safeYear = Math.trunc(year);
  const safeSeq = Math.max(1, Math.trunc(sequenceNumber));
  return `MAT-${safeYear}-${String(safeSeq).padStart(4, '0')}`;
}

export function generateAssignmentCode(
  year: number,
  sequenceNumber: number
): string {
  const safeYear = Math.trunc(year);
  const safeSeq = Math.max(1, Math.trunc(sequenceNumber));
  return `ASN-${safeYear}-${String(safeSeq).padStart(4, '0')}`;
}

const UNSAFE_SCHEME_RE = /^\s*(javascript|data|vbscript|file):/i;
const PRIVATE_OR_LOOPBACK_HOST_RE =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|::1|172\.(1[6-9]|2\d|3[01])\.)/i;

const RAW_DRIVE_FOLDER_OR_DOWNLOAD_RE =
  /drive\.google\.com\/(drive\/folders|drive\/u\/\d+\/folders|uc\?|open\?)/i;

const DIRECT_DOWNLOAD_QUERY_RE =
  /([?&](export=download|dl=1|download=1|download=true)(&|$))|\/download(\/|\?|$)/i;

const ALLOWED_VIDEO_EMBED_HOSTS = new Set([
  'www.youtube.com',
  'youtube.com',
  'www.youtube-nocookie.com',
  'player.vimeo.com',
  'iframe.mediadelivery.net',
  'drive.google.com',
  'docs.google.com',
  'viewer.empowereducare.com',
  'lms.empowereducare.com',
  'cdn.empowereducare.com',
  'empowereducare.com',
]);

export interface UrlValidationResult {
  readonly valid: boolean;
  readonly reason?: string;
}

/**
 * Enforces Master Blueprint v3.0 view-only study material rules:
 * - Blocks unsafe schemes (`javascript:`, `data:`, `vbscript:`, `file:`)
 * - Blocks raw Google Drive master folder links and direct download URLs
 * - Blocks direct-download query flags (`export=download`, `dl=1`, `/download`)
 * - Blocks loopback/private network hosts
 * - Allows safe relative `/viewer/...` or `/materials/...` paths or `https://` preview/viewer URLs
 */
export function validateViewOnlyMaterialUrl(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    return {
      valid: false,
      reason: 'Study material URL must be between 1 and 2048 characters.',
    };
  }

  if (UNSAFE_SCHEME_RE.test(trimmed)) {
    return {
      valid: false,
      reason:
        'Unsafe URL scheme is forbidden for view-only study materials.',
    };
  }

  // Allow safe app-internal controlled viewer routes without path traversal
  if (trimmed.startsWith('/')) {
    if (
      trimmed.startsWith('//') ||
      trimmed.includes('..') ||
      trimmed.includes('\\')
    ) {
      return {
        valid: false,
        reason: 'Relative viewer path must not contain traversal or protocol-relative prefixes.',
      };
    }
    if (
      !trimmed.startsWith('/viewer/') &&
      !trimmed.startsWith('/materials/') &&
      !trimmed.startsWith('/audio/')
    ) {
      return {
        valid: false,
        reason:
          'Relative study material paths must start with /viewer/, /materials/, or /audio/.',
      };
    }
    if (DIRECT_DOWNLOAD_QUERY_RE.test(trimmed)) {
      return {
        valid: false,
        reason: 'Direct download links are prohibited for view-only study materials.',
      };
    }
    return { valid: true };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      reason: 'Study material URL must be a valid HTTPS URL or /viewer/ path.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      reason: 'External study material URLs must use HTTPS.',
    };
  }

  if (PRIVATE_OR_LOOPBACK_HOST_RE.test(parsed.hostname)) {
    return {
      valid: false,
      reason: 'Private or loopback hosts are not allowed for study material URLs.',
    };
  }

  if (RAW_DRIVE_FOLDER_OR_DOWNLOAD_RE.test(trimmed)) {
    return {
      valid: false,
      reason:
        'Raw Google Drive master folders or direct download links are prohibited. Use a controlled view-only preview URL.',
    };
  }

  if (DIRECT_DOWNLOAD_QUERY_RE.test(trimmed)) {
    return {
      valid: false,
      reason:
        'Direct download links are prohibited for view-only study materials.',
    };
  }

  // If hosting on drive.google.com, require `/file/d/<id>/preview`
  if (parsed.hostname.toLowerCase() === 'drive.google.com') {
    if (!/^\/file\/d\/[A-Za-z0-9_-]+\/preview$/i.test(parsed.pathname)) {
      return {
        valid: false,
        reason:
          'Google Drive study material links must use the controlled /file/d/<id>/preview format only.',
      };
    }
  }

  return { valid: true };
}

/**
 * Validates lesson video embed URLs to ensure safe HTTPS embed endpoints only.
 */
export function validateVideoEmbedUrl(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    return {
      valid: false,
      reason: 'Video embed URL must be between 1 and 2048 characters.',
    };
  }

  if (UNSAFE_SCHEME_RE.test(trimmed)) {
    return {
      valid: false,
      reason: 'Unsafe URL scheme is forbidden for video embed URLs.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      reason: 'Video embed URL must be a valid HTTPS URL.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      reason: 'Video embed URL must use HTTPS.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (PRIVATE_OR_LOOPBACK_HOST_RE.test(host)) {
    return {
      valid: false,
      reason: 'Private or loopback hosts are not allowed for video embeds.',
    };
  }

  if (RAW_DRIVE_FOLDER_OR_DOWNLOAD_RE.test(trimmed) || DIRECT_DOWNLOAD_QUERY_RE.test(trimmed)) {
    return {
      valid: false,
      reason: 'Raw Google Drive folder or download links are prohibited for video embeds.',
    };
  }

  const hostAllowed =
    ALLOWED_VIDEO_EMBED_HOSTS.has(host) || host.endsWith('.empowereducare.com');
  if (!hostAllowed) {
    return {
      valid: false,
      reason:
        'Video embed URL must point to an approved embed provider (YouTube, Vimeo, Bunny/MediaDelivery, Google Preview, or Empower Educare domain).',
    };
  }

  return { valid: true };
}

export function validateAttachmentRef(rawRef: string): UrlValidationResult {
  const trimmed = rawRef.trim();
  if (!trimmed || trimmed.length > 500) {
    return {
      valid: false,
      reason: 'Attachment reference must be between 1 and 500 characters.',
    };
  }
  if (UNSAFE_SCHEME_RE.test(trimmed) || trimmed.includes('..') || trimmed.includes('\\')) {
    return {
      valid: false,
      reason: 'Attachment reference contains disallowed URL schemes or traversal sequences.',
    };
  }
  if (trimmed.startsWith('http://')) {
    return {
      valid: false,
      reason: 'External attachment references must use HTTPS.',
    };
  }
  if (trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (PRIVATE_OR_LOOPBACK_HOST_RE.test(parsed.hostname)) {
        return {
          valid: false,
          reason: 'Private or loopback hosts are not allowed in attachment references.',
        };
      }
    } catch {
      return {
        valid: false,
        reason: 'Invalid HTTPS URL in attachment reference.',
      };
    }
  }
  return { valid: true };
}

export const viewOnlyMaterialUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .superRefine((val, ctx) => {
    const res = validateViewOnlyMaterialUrl(val);
    if (!res.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: res.reason ?? 'Invalid view-only study material URL.',
      });
    }
  });

export const videoEmbedUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .superRefine((val, ctx) => {
    const res = validateVideoEmbedUrl(val);
    if (!res.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: res.reason ?? 'Invalid video embed URL.',
      });
    }
  });

export const attachmentRefSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .superRefine((val, ctx) => {
    const res = validateAttachmentRef(val);
    if (!res.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: res.reason ?? 'Invalid attachment reference.',
      });
    }
  });

// --- Route Param Schemas ---

export const lmsUuidParamSchema = z
  .object({
    id: z.string().uuid(),
  })
  .strict();

export const lmsCourseIdParamSchema = z
  .object({
    courseId: z.string().uuid(),
  })
  .strict();

export const lmsLessonIdParamSchema = z
  .object({
    lessonId: z.string().uuid(),
  })
  .strict();

export const lmsAssignmentIdParamSchema = z
  .object({
    assignmentId: z.string().uuid(),
  })
  .strict();

// --- Admin LMS Query & Body Schemas ---

export const listAdminLmsCoursesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
});

export const createLmsModuleSchema = z
  .object({
    moduleNumber: z.coerce.number().int().min(1).max(500),
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(2000).nullable().optional(),
    isPublished: z.boolean().default(false),
  })
  .strict();

export const updateLmsModuleSchema = z
  .object({
    moduleNumber: z.coerce.number().int().min(1).max(500).optional(),
    title: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    isPublished: z.boolean().optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one module field must be provided for update.',
  });

export const createLmsLessonSchema = z
  .object({
    lessonNumber: z.coerce.number().int().min(1).max(500),
    title: z.string().trim().min(3).max(220),
    contentType: lmsLessonContentTypeSchema.default('VIDEO'),
    summary: z.string().trim().max(2000).nullable().optional(),
    bodyMarkdown: z.string().trim().max(50000).nullable().optional(),
    videoEmbedUrl: videoEmbedUrlSchema.nullable().optional(),
    durationMinutes: z.coerce.number().int().min(0).max(1440).default(0),
    isPreview: z.boolean().default(false),
    isPublished: z.boolean().default(false),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.contentType === 'VIDEO' && val.isPublished && !val.videoEmbedUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['videoEmbedUrl'],
        message: 'Published VIDEO lessons must provide a valid HTTPS videoEmbedUrl.',
      });
    }
  });

export const updateLmsLessonSchema = z
  .object({
    lessonNumber: z.coerce.number().int().min(1).max(500).optional(),
    title: z.string().trim().min(3).max(220).optional(),
    contentType: lmsLessonContentTypeSchema.optional(),
    summary: z.string().trim().max(2000).nullable().optional(),
    bodyMarkdown: z.string().trim().max(50000).nullable().optional(),
    videoEmbedUrl: videoEmbedUrlSchema.nullable().optional(),
    durationMinutes: z.coerce.number().int().min(0).max(1440).optional(),
    isPreview: z.boolean().optional(),
    isPublished: z.boolean().optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one lesson field must be provided for update.',
  });

export const createLmsStudyMaterialSchema = z
  .object({
    materialCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[A-Z0-9-]{4,48}$/,
        'Material code must contain 4–48 uppercase letters, digits, or hyphens.'
      )
      .optional(),
    moduleId: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(3).max(220),
    resourceType: lmsStudyMaterialResourceTypeSchema.default('PDF_NOTES'),
    viewOnlyUrl: viewOnlyMaterialUrlSchema,
    versionLabel: z.string().trim().min(1).max(48).default('v1.0'),
    durationMinutes: z.coerce.number().int().min(1).max(600).nullable().optional(),
    topicNotes: z.string().trim().max(1000).nullable().optional(),
    licenseTier: lmsLicenseTierSchema.default('STUDENT_INDIVIDUAL'),
    allowOfflineVault: z.boolean().default(true),
    allowAuthorizedPrint: z.boolean().default(false),
    maxDevices: z.coerce.number().int().min(1).max(10).default(2),
    isActive: z.boolean().default(true),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (
      val.licenseTier === 'STUDENT_INDIVIDUAL' &&
      val.allowAuthorizedPrint === true
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['allowAuthorizedPrint'],
        message:
          'Authorized print is only permitted for FRANCHISEE_PARTNER licenses.',
      });
    }
  });

export const updateLmsStudyMaterialSchema = z
  .object({
    moduleId: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(3).max(220).optional(),
    resourceType: lmsStudyMaterialResourceTypeSchema.optional(),
    viewOnlyUrl: viewOnlyMaterialUrlSchema.optional(),
    versionLabel: z.string().trim().min(1).max(48).optional(),
    durationMinutes: z.coerce.number().int().min(1).max(600).nullable().optional(),
    topicNotes: z.string().trim().max(1000).nullable().optional(),
    licenseTier: lmsLicenseTierSchema.optional(),
    allowOfflineVault: z.boolean().optional(),
    allowAuthorizedPrint: z.boolean().optional(),
    maxDevices: z.coerce.number().int().min(1).max(10).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (Object.keys(val).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'At least one study material field must be provided for update.',
      });
    }
    if (
      val.licenseTier === 'STUDENT_INDIVIDUAL' &&
      val.allowAuthorizedPrint === true
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['allowAuthorizedPrint'],
        message:
          'Authorized print is only permitted for FRANCHISEE_PARTNER licenses.',
      });
    }
  });

export const createLmsAssignmentSchema = z
  .object({
    assignmentCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[A-Z0-9-]{4,48}$/,
        'Assignment code must contain 4–48 uppercase letters, digits, or hyphens.'
      )
      .optional(),
    moduleId: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(3).max(220),
    instructions: z.string().trim().min(10).max(15000),
    maxMarks: z.coerce.number().int().min(1).max(1000),
    passingMarks: z.coerce.number().int().min(0).max(1000),
    dueDaysFromEnrolment: z.coerce.number().int().min(1).max(730).nullable().optional(),
    isPublished: z.boolean().default(false),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.passingMarks > val.maxMarks) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['passingMarks'],
        message: 'passingMarks cannot exceed maxMarks.',
      });
    }
  });

export const updateLmsAssignmentSchema = z
  .object({
    moduleId: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(3).max(220).optional(),
    instructions: z.string().trim().min(10).max(15000).optional(),
    maxMarks: z.coerce.number().int().min(1).max(1000).optional(),
    passingMarks: z.coerce.number().int().min(0).max(1000).optional(),
    dueDaysFromEnrolment: z.coerce.number().int().min(1).max(730).nullable().optional(),
    isPublished: z.boolean().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (Object.keys(val).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one assignment field must be provided for update.',
      });
    }
    if (
      val.maxMarks !== undefined &&
      val.passingMarks !== undefined &&
      val.passingMarks > val.maxMarks
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['passingMarks'],
        message: 'passingMarks cannot exceed maxMarks.',
      });
    }
  });

export const listAdminSubmissionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  courseId: z.string().uuid().optional(),
  assignmentId: z.string().uuid().optional(),
  status: lmsAssignmentSubmissionStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
});

export const gradeLmsSubmissionSchema = z
  .object({
    status: lmsGradingStatusSchema,
    marksAwarded: z.coerce.number().int().min(0).max(1000).nullable().optional(),
    facultyFeedback: z.string().trim().min(3).max(4000),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (
      val.status === 'GRADED' &&
      (val.marksAwarded === undefined || val.marksAwarded === null)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['marksAwarded'],
        message: 'marksAwarded is required when marking a submission as GRADED.',
      });
    }
  });

// --- Student Portal Schemas ---

export const updateStudentLessonProgressSchema = z
  .object({
    status: lmsLessonProgressStatusSchema,
    watchSeconds: z.coerce.number().int().min(0).max(86400).default(0),
  })
  .strict();

export const submitStudentAssignmentSchema = z
  .object({
    submissionText: z.string().trim().min(5).max(10000),
    attachmentRef: attachmentRefSchema.nullable().optional(),
  })
  .strict();

// --- Phase 8.0 Dual-Tier DRM & Device Binding Schemas ---

const drmDeviceFingerprintSchema = z
  .string()
  .trim()
  .min(8, 'Device fingerprint must be at least 8 characters.')
  .max(128, 'Device fingerprint must not exceed 128 characters.')
  .regex(
    /^[A-Za-z0-9:._-]+$/,
    'Device fingerprint may only contain alphanumeric characters, colons, dots, underscores, or hyphens.'
  );

export const drmMaterialIdParamSchema = z.object({
  materialId: z.string().uuid(),
});

export const lmsStudentIdParamSchema = z.object({
  studentId: z.string().uuid(),
});

export const registerDrmDeviceSchema = z
  .object({
    deviceFingerprint: drmDeviceFingerprintSchema,
    deviceLabel: z.string().trim().min(2).max(120),
    userAgentSummary: z.string().trim().max(180).optional(),
  })
  .strict();

export const drmContentTokenQuerySchema = z.object({
  deviceFingerprint: drmDeviceFingerprintSchema.optional(),
  deviceLabel: z.string().trim().min(2).max(120).optional(),
  partnerInstituteName: z.string().trim().min(2).max(160).optional(),
  licensedTerritory: z.string().trim().min(2).max(120).optional(),
});

export const drmOfflineVaultSyncSchema = z
  .object({
    deviceFingerprint: drmDeviceFingerprintSchema,
    deviceLabel: z.string().trim().min(2).max(120).optional(),
  })
  .strict();

export const adminResetDrmDevicesSchema = z
  .object({
    reason: z.string().trim().min(3).max(240).optional(),
  })
  .strict();

export type CreateLmsModuleInput = z.infer<typeof createLmsModuleSchema>;
export type UpdateLmsModuleInput = z.infer<typeof updateLmsModuleSchema>;
export type CreateLmsLessonInput = z.infer<typeof createLmsLessonSchema>;
export type UpdateLmsLessonInput = z.infer<typeof updateLmsLessonSchema>;
export type CreateLmsStudyMaterialInput = z.infer<
  typeof createLmsStudyMaterialSchema
>;
export type UpdateLmsStudyMaterialInput = z.infer<
  typeof updateLmsStudyMaterialSchema
>;
export type CreateLmsAssignmentInput = z.infer<typeof createLmsAssignmentSchema>;
export type UpdateLmsAssignmentInput = z.infer<typeof updateLmsAssignmentSchema>;
export type GradeLmsSubmissionInput = z.infer<typeof gradeLmsSubmissionSchema>;
export type UpdateStudentLessonProgressInput = z.infer<
  typeof updateStudentLessonProgressSchema
>;
export type SubmitStudentAssignmentInput = z.infer<
  typeof submitStudentAssignmentSchema
>;
export type RegisterDrmDeviceInput = z.infer<typeof registerDrmDeviceSchema>;
export type AdminResetDrmDevicesInput = z.infer<
  typeof adminResetDrmDevicesSchema
>;

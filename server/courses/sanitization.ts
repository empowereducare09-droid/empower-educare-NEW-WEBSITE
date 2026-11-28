import { z } from 'zod';

/**
 * EMPOWER EDUCARE — PHASE 2 SERVER-SIDE VALIDATION & SANITIZATION LAYER
 *
 * Enforces strict input validation, XSS/script/embed stripping, safe URL
 * allowlisting, and study-material / B2B white-label policy guardrails across
 * Course Management, Syllabus, Pricing, Media Metadata, and Website CMS APIs.
 */

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COURSE_CODE_REGEX = /^[A-Z0-9][A-Z0-9-]{2,39}$/;

const DANGEROUS_TAG_BLOCK_REGEX =
  /<\s*(script|iframe|object|embed|style|link|meta|base|form|svg|math)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const DANGEROUS_SINGLE_TAG_REGEX =
  /<\s*\/?\s*(script|iframe|object|embed|style|link|meta|base|form|svg|math|img|audio|video)[^>]*>/gi;
const ANY_HTML_TAG_REGEX = /<\/?[a-z][^>]*>/gi;
const EVENT_HANDLER_REGEX = /\bon[a-z]+\s*=/gi;
const DANGEROUS_SCHEME_REGEX = /\b(?:javascript|vbscript|data)\s*:/gi;
const GOOGLE_DRIVE_MASTER_REGEX = /(?:drive|docs)\.google\.com/i;

/**
 * Strips all HTML tags, script/embed elements, inline event handlers, and
 * dangerous URI schemes from user-supplied text fields so stored CMS and
 * course copy is strictly safe plain text.
 */
export function sanitizePlainText(input: string): string {
  return input
    .replace(/\u0000/g, '')
    .replace(DANGEROUS_TAG_BLOCK_REGEX, '')
    .replace(DANGEROUS_SINGLE_TAG_REGEX, '')
    .replace(ANY_HTML_TAG_REGEX, '')
    .replace(EVENT_HANDLER_REGEX, '')
    .replace(DANGEROUS_SCHEME_REGEX, '')
    .replace(/\s+\n/g, '\n')
    .trim();
}

export function sanitizeNullableText(
  input: string | null | undefined
): string | null {
  if (input === null || input === undefined) {
    return null;
  }
  const cleaned = sanitizePlainText(input);
  return cleaned.length > 0 ? cleaned : null;
}

export function sanitizeStringArray(
  values: readonly string[] | undefined,
  maxItems = 50
): string[] {
  if (!values) return [];
  const cleaned: string[] = [];
  for (const raw of values) {
    const item = sanitizePlainText(raw);
    if (item.length > 0) {
      cleaned.push(item);
    }
    if (cleaned.length >= maxItems) break;
  }
  return cleaned;
}

/**
 * Validates internal relative paths (e.g., `/courses`, `/admissions`) or safe
 * `https://` URLs. Rejects `javascript:`, `data:`, `vbscript:`, protocol-relative
 * `//evil.com`, and Google Drive master folder links.
 */
export function validateSafePublicUrlOrPath(
  raw: string | null | undefined,
  options: { readonly allowRelativePath?: boolean; readonly blockGoogleDrive?: boolean } = {}
): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (DANGEROUS_SCHEME_REGEX.test(trimmed)) {
    throw new Error('Unsafe URI scheme is not permitted.');
  }

  if (options.blockGoogleDrive !== false && GOOGLE_DRIVE_MASTER_REGEX.test(trimmed)) {
    throw new Error('Google Drive master links are prohibited in public URLs.');
  }

  if (trimmed.startsWith('/')) {
    if (!options.allowRelativePath) {
      throw new Error('An absolute HTTPS URL is required.');
    }
    if (trimmed.startsWith('//') || trimmed.includes('\\')) {
      throw new Error('Invalid relative path.');
    }
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS URLs are permitted.');
  }

  return parsed.toString();
}

const GOOGLE_DRIVE_FILE_ID_REGEX = /^[A-Za-z0-9_-]{4,128}$/;
const SAFE_SERVER_LOCAL_IMAGE_PATH_REGEX =
  /^\/(?:images|assets)\/[A-Za-z0-9._/-]+\.(?:png|jpe?g|webp|svg|avif)$/i;

/**
 * Validates and normalizes an optional course banner URL on the server.
 * Permits empty/null, safe local `/images/...` or `/assets/...` paths,
 * single-file Google Drive sharing URLs normalized to
 * `https://lh3.googleusercontent.com/d/<FILE_ID>`, and HTTPS image URLs.
 * Rejects Google Drive folders, Google Docs links, `javascript:`, `data:`, and HTTP URLs.
 */
export function validateCourseBannerImageUrlServer(
  raw: string | null | undefined
): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (DANGEROUS_SCHEME_REGEX.test(trimmed)) {
    throw new Error('Unsafe URI scheme is not permitted.');
  }

  if (trimmed.startsWith('/')) {
    if (trimmed.includes('..') || !SAFE_SERVER_LOCAL_IMAGE_PATH_REGEX.test(trimmed)) {
      throw new Error(
        'Local banner path must be under /images/... or /assets/... with a valid image extension.'
      );
    }
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid banner image URL format.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Banner image URL must use HTTPS.');
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'docs.google.com') {
    throw new Error('Google Docs links are prohibited in course banners.');
  }
  if (host === 'drive.google.com') {
    if (/^\/drive\/(?:u\/\d+\/)?folders\//i.test(parsed.pathname)) {
      throw new Error(
        'Google Drive folder links are prohibited in course banners.'
      );
    }
    let fileId: string | null = null;
    const match = parsed.pathname.match(/^\/(?:u\/\d+\/)?file\/d\/([^/]+)/i);
    if (match?.[1]) {
      fileId = match[1];
    } else if (
      parsed.pathname === '/open' ||
      parsed.pathname === '/uc' ||
      parsed.pathname === '/thumbnail'
    ) {
      fileId = parsed.searchParams.get('id');
    }
    if (!fileId || !GOOGLE_DRIVE_FILE_ID_REGEX.test(fileId)) {
      throw new Error('Invalid Google Drive file sharing URL.');
    }
    return `https://lh3.googleusercontent.com/d/${fileId}`;
  }

  return parsed.toString();
}

const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const ALLOWED_YOUTUBE_HOSTS = new Set<string>([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

/**
 * Validates an optional YouTube course overview URL and normalizes it to a
 * canonical HTTPS YouTube watch URL (`https://www.youtube.com/watch?v=<id>`).
 * Rejects non-YouTube domains, unsafe URI schemes, and malformed video IDs.
 */
export function validateOptionalYouTubePreviewUrl(
  raw: string | null | undefined
): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (DANGEROUS_SCHEME_REGEX.test(trimmed)) {
    throw new Error('Unsafe URI scheme is not permitted.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid YouTube preview URL format.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('YouTube preview URL must use HTTPS.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    throw new Error('Only official YouTube URLs are permitted for course preview videos.');
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  let videoId: string | null = null;
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    videoId = segments[0] ?? null;
  } else if (segments[0] === 'watch') {
    videoId = parsed.searchParams.get('v');
  } else if (
    segments[0] === 'embed' ||
    segments[0] === 'shorts' ||
    segments[0] === 'live'
  ) {
    videoId = segments[1] ?? null;
  }

  if (!videoId || !YOUTUBE_VIDEO_ID_REGEX.test(videoId)) {
    throw new Error('Could not extract a valid 11-character YouTube video ID.');
  }

  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

// -----------------------------------------------------------------------------
// ZOD SCHEMAS — COURSES, CATEGORIES, PRICING, SYLLABUS, MEDIA, CMS
// -----------------------------------------------------------------------------

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(160)
  .transform((val) => val.toLowerCase())
  .refine((val) => SLUG_REGEX.test(val), {
    message: 'Slug must use lowercase letters, numbers, and hyphens only.',
  });

export const courseCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((val) => COURSE_CODE_REGEX.test(val), {
    message: 'Course code must be 3–40 uppercase alphanumeric characters or hyphens.',
  });

const safeShortTextSchema = z
  .string()
  .max(240)
  .transform((v) => sanitizePlainText(v));

const safeLongTextSchema = z
  .string()
  .max(8000)
  .transform((v) => sanitizePlainText(v));

const optionalNullableShortText = z
  .union([z.string().max(320), z.null()])
  .optional()
  .transform((v) => (v === undefined ? undefined : sanitizeNullableText(v)));

const optionalNullableLongText = z
  .union([z.string().max(8000), z.null()])
  .optional()
  .transform((v) => (v === undefined ? undefined : sanitizeNullableText(v)));

export const courseCategoryInputSchema = z
  .object({
    slug: slugSchema,
    label: z
      .string()
      .trim()
      .min(2)
      .max(140)
      .transform((v) => sanitizePlainText(v)),
    description: optionalNullableLongText,
    displayOrder: z.number().int().min(0).max(9999).default(0),
    isApproved: z.boolean().default(false),
  })
  .strict();

export const courseCategoryUpdateSchema = z
  .object({
    slug: slugSchema.optional(),
    label: z
      .string()
      .trim()
      .min(2)
      .max(140)
      .transform((v) => sanitizePlainText(v))
      .optional(),
    description: optionalNullableLongText,
    displayOrder: z.number().int().min(0).max(9999).optional(),
    isApproved: z.boolean().optional(),
  })
  .strict();

export const topicGroupSchema = z
  .object({
    topicTitle: z
      .string()
      .trim()
      .min(1)
      .max(240)
      .transform((v) => sanitizePlainText(v)),
    subtopics: z
      .array(z.string().max(320))
      .max(40)
      .transform((arr) => sanitizeStringArray(arr, 40)),
  })
  .strict();

export const syllabusModuleSchema = z
  .object({
    moduleNumber: z.number().int().min(1).max(100),
    title: z
      .string()
      .trim()
      .min(2)
      .max(240)
      .transform((v) => sanitizePlainText(v)),
    description: z
      .union([z.string().max(2000), z.null()])
      .default(null)
      .transform((v) => sanitizeNullableText(v)),
    topics: z
      .array(z.string().max(320))
      .max(60)
      .default([])
      .transform((arr) => sanitizeStringArray(arr, 60)),
    topicGroups: z.array(topicGroupSchema).max(30).default([]),
    practicalFocus: z
      .union([z.string().max(1000), z.null()])
      .default(null)
      .transform((v) => sanitizeNullableText(v)),
    practicalTraining: z
      .array(z.string().max(320))
      .max(30)
      .default([])
      .transform((arr) => sanitizeStringArray(arr, 30)),
    projectsAndAssignments: z
      .array(z.string().max(320))
      .max(30)
      .default([])
      .transform((arr) => sanitizeStringArray(arr, 30)),
    aiIntegration: z
      .array(z.string().max(320))
      .max(30)
      .default([])
      .transform((arr) => sanitizeStringArray(arr, 30)),
    learningOutcomes: z
      .array(z.string().max(320))
      .max(30)
      .default([])
      .transform((arr) => sanitizeStringArray(arr, 30)),
    durationNote: z
      .union([z.string().max(120), z.null()])
      .default(null)
      .transform((v) => sanitizeNullableText(v)),
  })
  .strict();

export const updateCourseSyllabusSchema = z
  .object({
    expectedLockVersion: z.number().int().min(1).optional(),
    changeSummary: z
      .string()
      .trim()
      .min(3)
      .max(300)
      .transform((v) => sanitizePlainText(v)),
    durationMonths: z.union([z.number().int().min(1).max(60), z.null()]).optional(),
    durationLabel: optionalNullableShortText,
    modules: z.array(syllabusModuleSchema).max(50),
    practicalTraining: z
      .array(z.string().max(320))
      .max(40)
      .optional()
      .transform((arr) => (arr === undefined ? undefined : sanitizeStringArray(arr, 40))),
    projects: z
      .array(z.string().max(320))
      .max(40)
      .optional()
      .transform((arr) => (arr === undefined ? undefined : sanitizeStringArray(arr, 40))),
    aiIntegrationSummary: z
      .array(z.string().max(320))
      .max(40)
      .optional()
      .transform((arr) => (arr === undefined ? undefined : sanitizeStringArray(arr, 40))),
    finalCapstone: optionalNullableLongText,
    learningOutcomes: z
      .array(z.string().max(320))
      .max(40)
      .optional()
      .transform((arr) => (arr === undefined ? undefined : sanitizeStringArray(arr, 40))),
    syllabusSourceStatus: z
      .enum(['owner_verified', 'partial_verified', 'pending_owner_input'])
      .optional(),
  })
  .strict();

export const optionalClassroomInputSchema = z
  .object({
    available: z.union([z.boolean(), z.null()]),
    campusLocation: z
      .union([z.string().max(160), z.null()])
      .default(null)
      .transform((v) => sanitizeNullableText(v)),
    durationMonths: z.union([z.number().int().min(1).max(60), z.null()]).default(null),
    installmentAmountInr: z
      .union([z.number().int().min(0).max(500000), z.null()])
      .default(null),
    installmentCount: z.union([z.number().int().min(1).max(48), z.null()]).default(null),
    totalClassroomFeeInr: z
      .union([z.number().int().min(0).max(1000000), z.null()])
      .default(null),
    combinedTotalInr: z
      .union([z.number().int().min(0).max(2000000), z.null()])
      .default(null),
    paymentTermsNote: z
      .union([z.string().max(1000), z.null()])
      .default(null)
      .transform((v) => sanitizeNullableText(v)),
  })
  .strict();

const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const nullableIsoDateOrDateTimeSchema = z
  .union([z.string().trim(), z.null()])
  .default(null)
  .transform((value, ctx) => {
    if (value === null || value === '') {
      return null;
    }
    if (ISO_DATE_ONLY_REGEX.test(value)) {
      const normalized = `${value}T00:00:00.000Z`;
      const parsed = new Date(normalized);
      if (Number.isNaN(parsed.getTime()) || !parsed.toISOString().startsWith(value)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Invalid calendar date.',
        });
        return z.NEVER;
      }
      return normalized;
    }
    const isoCheck = z.string().datetime().safeParse(value);
    if (!isoCheck.success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Expected YYYY-MM-DD or ISO-8601 timestamp.',
      });
      return z.NEVER;
    }
    return isoCheck.data;
  });

export const updateCoursePricingSchema = z
  .object({
    expectedLockVersion: z.number().int().min(1).optional(),
    pricingType: z.enum(['paid', 'free', 'enquiry_only']),
    onlineCourseFeeInr: z.union([z.number().int().min(0).max(1000000), z.null()]),
    listFeeInr: z.union([z.number().int().min(0).max(1000000), z.null()]).default(null),
    promotionalFeeInr: z
      .union([z.number().int().min(0).max(1000000), z.null()])
      .default(null),
    discountLabel: z
      .union([z.string().max(120), z.null()])
      .default(null)
      .transform((v) => sanitizeNullableText(v)),
    discountValidFrom: nullableIsoDateOrDateTimeSchema,
    discountValidUntil: nullableIsoDateOrDateTimeSchema,
    effectiveFrom: nullableIsoDateOrDateTimeSchema,
    installmentNote: z
      .union([z.string().max(500), z.null()])
      .default(null)
      .transform((v) => sanitizeNullableText(v)),
    paymentTerms: z
      .union([z.string().max(1000), z.null()])
      .default(null)
      .transform((v) => sanitizeNullableText(v)),
    optionalClassroom: z.union([optionalClassroomInputSchema, z.null()]).default(null),
    feeVerificationStatus: z
      .enum(['owner_verified', 'partial_verified', 'pending_owner_input'])
      .optional(),
    reason: z
      .string()
      .trim()
      .min(5, 'A clear reason for pricing change is required for audit history.')
      .max(500)
      .transform((v) => sanitizePlainText(v)),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.promotionalFeeInr !== null &&
      data.onlineCourseFeeInr !== null &&
      data.promotionalFeeInr > data.onlineCourseFeeInr
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['promotionalFeeInr'],
        message: 'Promotional fee cannot exceed the online course fee.',
      });
    }
    if (
      data.discountValidFrom &&
      data.discountValidUntil &&
      new Date(data.discountValidUntil) <= new Date(data.discountValidFrom)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountValidUntil'],
        message: 'Discount end date must be after the start date.',
      });
    }
    if (data.pricingType === 'free' && data.onlineCourseFeeInr && data.onlineCourseFeeInr > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['onlineCourseFeeInr'],
        message: 'Free courses must have online fee set to 0 or null.',
      });
    }
  });

export const createCourseSchema = z
  .object({
    courseCode: courseCodeSchema,
    name: z
      .string()
      .trim()
      .min(2)
      .max(220)
      .transform((v) => sanitizePlainText(v)),
    fullForm: optionalNullableShortText,
    slug: slugSchema,
    courseType: optionalNullableShortText,
    categoryId: z.union([z.string().uuid(), z.null()]).optional(),
    level: optionalNullableShortText,
    aiPowered: z.union([z.boolean(), z.null()]).optional(),
    featured: z.boolean().default(false),
    displayOrder: z.number().int().min(1).max(9999).optional(),
    tagline: optionalNullableShortText,
    shortDescription: optionalNullableLongText,
    fullDescription: optionalNullableLongText,
    hasFreePreview: z.boolean().optional(),
    hasEbooksPdfs: z.boolean().optional(),
    hasRecordedVideos: z.boolean().optional(),
    freePreviewTitle: optionalNullableShortText,
    freePreviewContent: z
      .union([z.string().max(8000), z.null()])
      .optional()
      .transform((val) => {
        if (val === undefined) return undefined;
        if (val === null) return null;
        const cleaned = sanitizePlainText(val);
        return cleaned.length > 0 ? cleaned : null;
      }),
    bannerImageUrl: z.union([z.string().max(500), z.null()]).optional(),
    overviewYoutubeUrl: z.union([z.string().max(500), z.null()]).optional(),
    promoVideoUrl: z.union([z.string().max(500), z.null()]).optional(),
    youtubePreviewUrl: z.union([z.string().max(500), z.null()]).optional(),
    studentGuideYoutubeUrl: z.union([z.string().max(500), z.null()]).optional(),
    studentGuideVideoUrl: z.union([z.string().max(500), z.null()]).optional(),
  })
  .strict();

export const updateCourseSchema = z
  .object({
    expectedLockVersion: z.number().int().min(1).optional(),
    changeSummary: z
      .string()
      .trim()
      .min(3)
      .max(300)
      .transform((v) => sanitizePlainText(v))
      .optional(),
    name: z
      .string()
      .trim()
      .min(2)
      .max(220)
      .transform((v) => sanitizePlainText(v))
      .optional(),
    fullForm: optionalNullableShortText,
    slug: slugSchema.optional(),
    internalCode: optionalNullableShortText,
    courseType: optionalNullableShortText,
    categoryId: z.union([z.string().uuid(), z.null()]).optional(),
    level: optionalNullableShortText,
    aiPowered: z.union([z.boolean(), z.null()]).optional(),
    featured: z.boolean().optional(),
    displayOrder: z.number().int().min(1).max(9999).optional(),
    tagline: optionalNullableShortText,
    shortDescription: optionalNullableLongText,
    fullDescription: optionalNullableLongText,
    hasFreePreview: z.boolean().optional(),
    hasEbooksPdfs: z.boolean().optional(),
    hasRecordedVideos: z.boolean().optional(),
    freePreviewTitle: optionalNullableShortText,
    freePreviewContent: z
      .union([z.string().max(8000), z.null()])
      .optional()
      .transform((val) => {
        if (val === undefined) return undefined;
        if (val === null) return null;
        const cleaned = sanitizePlainText(val);
        return cleaned.length > 0 ? cleaned : null;
      }),
    bannerImageUrl: z.union([z.string().max(500), z.null()]).optional(),
    overviewYoutubeUrl: z.union([z.string().max(500), z.null()]).optional(),
    promoVideoUrl: z.union([z.string().max(500), z.null()]).optional(),
    youtubePreviewUrl: z.union([z.string().max(500), z.null()]).optional(),
    studentGuideYoutubeUrl: z.union([z.string().max(500), z.null()]).optional(),
    studentGuideVideoUrl: z.union([z.string().max(500), z.null()]).optional(),
    highlights: z
      .array(z.string().max(320))
      .max(30)
      .optional()
      .transform((arr) => (arr === undefined ? undefined : sanitizeStringArray(arr, 30))),
    durationMonths: z.union([z.number().int().min(1).max(60), z.null()]).optional(),
    durationLabel: optionalNullableShortText,
    digitalAccess: z
      .object({
        totalAccessMonths: z.union([z.number().int().min(1).max(120), z.null()]),
        additionalAccessMonths: z.union([z.number().int().min(0).max(60), z.null()]),
        accessPlatform: optionalNullableShortText,
        androidAppAvailable: z.union([z.boolean(), z.null()]).optional(),
        webAccessAvailable: z.union([z.boolean(), z.null()]).optional(),
        accessSummaryNote: optionalNullableLongText,
      })
      .strict()
      .optional(),
    policies: z
      .object({
        digitalAccessValidityPolicy: optionalNullableLongText,
        additionalAccessPolicy: optionalNullableLongText,
        classroomTrainingConditions: optionalNullableLongText,
        supportAndDoubtClearing: optionalNullableLongText,
        assessmentAndCertificationConditions: optionalNullableLongText,
        refundOrCancellationPolicy: optionalNullableLongText,
      })
      .strict()
      .optional(),
    career: z
      .object({
        targetAudience: z
          .array(z.string().max(240))
          .max(25)
          .transform((arr) => sanitizeStringArray(arr, 25)),
        eligibility: optionalNullableLongText,
        potentialCareerRoles: z
          .array(z.string().max(240))
          .max(25)
          .transform((arr) => sanitizeStringArray(arr, 25)),
        careerPreparation: z
          .array(z.string().max(240))
          .max(25)
          .transform((arr) => sanitizeStringArray(arr, 25)),
        placementDisclaimer: optionalNullableLongText,
      })
      .strict()
      .optional(),
    faqs: z
      .array(
        z
          .object({
            question: safeShortTextSchema.refine((v) => v.length >= 3, 'FAQ question is required.'),
            answer: safeLongTextSchema.refine((v) => v.length >= 3, 'FAQ answer is required.'),
          })
          .strict()
      )
      .max(30)
      .optional(),
    media: z
      .object({
        thumbnailMediaId: z.union([z.string().uuid(), z.null()]),
        bannerMediaId: z.union([z.string().uuid(), z.null()]),
        galleryMediaIds: z.array(z.string().uuid()).max(20),
        promoVideoUrl: z.union([z.string().max(500), z.null()]),
        bannerImageUrl: z.union([z.string().max(500), z.null()]).optional(),
        studentGuideVideoUrl: z.union([z.string().max(500), z.null()]).optional(),
      })
      .strict()
      .optional(),
    seo: z
      .object({
        title: optionalNullableShortText,
        description: optionalNullableLongText,
        canonicalUrl: z.union([z.string().max(500), z.null()]).optional(),
        ogImageUrl: z.union([z.string().max(500), z.null()]).optional(),
      })
      .strict()
      .optional(),
    contentCompleteness: z
      .enum(['owner_verified', 'partial_verified', 'pending_owner_input'])
      .optional(),
    sourceReference: optionalNullableLongText,
  })
  .strict();

export const ALLOWED_MEDIA_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'video/mp4',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

export const createMediaMetadataSchema = z
  .object({
    courseId: z.union([z.string().uuid(), z.null()]).default(null),
    moduleNumber: z.union([z.number().int().min(1).max(100), z.null()]).default(null),
    assetRole: z.enum([
      'thumbnail',
      'banner',
      'gallery',
      'module_resource',
      'pdf_reference',
      'ebook_reference',
      'video_reference',
      'assignment_attachment',
      'project_resource',
    ]),
    fileName: z
      .string()
      .trim()
      .min(3)
      .max(240)
      .transform((v) => sanitizePlainText(v))
      .refine((v) => !v.includes('..') && !v.includes('/') && !v.includes('\\'), {
        message: 'File name must not contain path traversal characters.',
      }),
    mimeType: z
      .string()
      .trim()
      .toLowerCase()
      .refine((v) => ALLOWED_MEDIA_MIME_TYPES.has(v), {
        message: 'Unsupported MIME type.',
      }),
    fileSizeBytes: z.number().int().min(1).max(500 * 1024 * 1024),
    storageObjectKey: z
      .string()
      .trim()
      .min(3)
      .max(512)
      .refine((v) => !v.includes('..') && !v.startsWith('/') && !GOOGLE_DRIVE_MASTER_REGEX.test(v), {
        message: 'Invalid storage object key.',
      }),
    publicUrl: z.union([z.string().max(500), z.null()]).default(null),
    accessClassification: z.enum([
      'public_marketing',
      'enrolled_student_readonly',
      'restricted_b2b_whitelabel',
    ]),
    altText: z
      .union([z.string().max(240), z.null()])
      .default(null)
      .transform((v) => sanitizeNullableText(v)),
  })
  .strict()
  .superRefine((data, ctx) => {
    const isMarketingRole =
      data.assetRole === 'thumbnail' ||
      data.assetRole === 'banner' ||
      data.assetRole === 'gallery';

    if (!isMarketingRole && data.accessClassification === 'public_marketing') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['accessClassification'],
        message:
          'Study materials, PDFs, e-books, assignments, and project resources cannot be classified as public_marketing.',
      });
    }

    if (data.accessClassification !== 'public_marketing' && data.publicUrl !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['publicUrl'],
        message:
          'Restricted student read-only and B2B white-label assets must never store a public URL.',
      });
    }

    if (data.publicUrl !== null) {
      try {
        validateSafePublicUrlOrPath(data.publicUrl, {
          allowRelativePath: true,
          blockGoogleDrive: true,
        });
      } catch (err) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['publicUrl'],
          message: err instanceof Error ? err.message : 'Invalid public URL.',
        });
      }
    }
  });

export const cmsSectionBlockSchema = z
  .object({
    sectionKey: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9_-]+$/, 'Section key must be lowercase alphanumeric/underscore/hyphen.'),
    heading: z
      .string()
      .trim()
      .min(1)
      .max(240)
      .transform((v) => sanitizePlainText(v)),
    subheading: z
      .union([z.string().max(320), z.null()])
      .default(null)
      .transform((v) => sanitizeNullableText(v)),
    body: z
      .string()
      .max(4000)
      .transform((v) => sanitizePlainText(v)),
    ctaLabel: z
      .union([z.string().max(100), z.null()])
      .default(null)
      .transform((v) => sanitizeNullableText(v)),
    ctaPath: z
      .union([z.string().max(300), z.null()])
      .default(null)
      .transform((v) => (v === null ? null : validateSafePublicUrlOrPath(v, { allowRelativePath: true }))),
    visible: z.boolean().default(true),
    items: z
      .array(
        z
          .object({
            title: z
              .string()
              .trim()
              .min(1)
              .max(180)
              .transform((v) => sanitizePlainText(v)),
            detail: z
              .string()
              .trim()
              .min(1)
              .max(600)
              .transform((v) => sanitizePlainText(v)),
            badge: z
              .union([z.string().max(80), z.null()])
              .optional()
              .transform((v) => (v === undefined ? null : sanitizeNullableText(v))),
          })
          .strict()
      )
      .max(20)
      .default([]),
  })
  .strict();

export const updateCmsPageSchema = z
  .object({
    expectedLockVersion: z.number().int().min(1).optional(),
    changeSummary: z
      .string()
      .trim()
      .min(3)
      .max(300)
      .transform((v) => sanitizePlainText(v)),
    title: z
      .string()
      .trim()
      .min(2)
      .max(160)
      .transform((v) => sanitizePlainText(v)),
    content: z
      .object({
        heroEyebrow: z
          .union([z.string().max(240), z.null()])
          .default(null)
          .transform((v) => sanitizeNullableText(v)),
        heroTitle: z
          .string()
          .trim()
          .min(2)
          .max(240)
          .transform((v) => sanitizePlainText(v)),
        heroSubtitle: z
          .union([z.string().max(1500), z.null()])
          .default(null)
          .transform((v) => sanitizeNullableText(v)),
        primaryCtaLabel: z
          .union([z.string().max(100), z.null()])
          .default(null)
          .transform((v) => sanitizeNullableText(v)),
        primaryCtaPath: z
          .union([z.string().max(300), z.null()])
          .default(null)
          .transform((v) =>
            v === null ? null : validateSafePublicUrlOrPath(v, { allowRelativePath: true })
          ),
        secondaryCtaLabel: z
          .union([z.string().max(100), z.null()])
          .default(null)
          .transform((v) => sanitizeNullableText(v)),
        secondaryCtaPath: z
          .union([z.string().max(300), z.null()])
          .default(null)
          .transform((v) =>
            v === null ? null : validateSafePublicUrlOrPath(v, { allowRelativePath: true })
          ),
        bannerNotice: z
          .union([z.string().max(500), z.null()])
          .default(null)
          .transform((v) => sanitizeNullableText(v)),
        seoTitle: z
          .union([z.string().max(180), z.null()])
          .default(null)
          .transform((v) => sanitizeNullableText(v)),
        seoDescription: z
          .union([z.string().max(400), z.null()])
          .default(null)
          .transform((v) => sanitizeNullableText(v)),
        sections: z.array(cmsSectionBlockSchema).max(20),
      })
      .strict(),
  })
  .strict();

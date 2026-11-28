import { isAdminDevPreviewEnabled } from '../admin/devPreview';
import {
  patchDevPreviewBundle,
  readDevPreviewBundle,
} from '../admin/services/devPreviewPersistence';
import type { CourseStructuredContent } from '../admin/types';
import {
  COURSE_MASTER_CATEGORIES,
  COURSE_MASTER_LIST,
  formatClassroomSummary,
  formatDuration,
  formatInr,
  getCourseById,
  resolveCourseBySlug,
} from '../data/courseMaster';
import {
  CourseMasterCategory,
  CourseMasterLevel,
  CourseMasterRecord,
} from '../types/courseMaster';

/**
 * EMPOWER EDUCARE — PUBLIC COURSE SERVICE (PHASE 3B + PHASE 2 LIVE API)
 *
 * Stable, UI-independent data boundary between public React pages and the
 * Central Course Master.
 *
 * - Synchronous helpers preserve immediate first-paint rendering and static
 *   preview compatibility from the verified 20-course registry.
 * - Phase 2 asynchronous helpers (`fetchPublishedPublicCourses`,
 *   `fetchPublishedPublicCourseBySlug`) consume the live PostgreSQL-backed
 *   published-only endpoints (`/api/v1/public/courses` and
 *   `/api/v1/public/courses/:slug`), resolve published slug aliases cleanly,
 *   and fall back safely to verified static data when no backend is active.
 */

export { formatClassroomSummary, formatDuration, formatInr };

export interface PublicCourseApiDto {
  readonly id: string;
  readonly courseCode: string;
  readonly slug: string;
  readonly canonicalSlug: string;
  readonly publishedVersionNumber: number | null;
  readonly publishedAt: string | null;
  readonly content: CourseStructuredContent;
}

export interface PublicCourseSlugResolution {
  readonly course: CourseMasterRecord;
  readonly matchedViaAlias: boolean;
  readonly canonicalSlug: string;
}

function getPublicApiBaseUrl(): string {
  const configured =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_ADMIN_API_BASE_URL === 'string'
      ? import.meta.env.VITE_ADMIN_API_BASE_URL.trim()
      : '';
  return configured.replace(/\/+$/, '');
}

function normalizeLevel(val: string | null): CourseMasterLevel | null {
  if (val === 'Beginner' || val === 'Intermediate' || val === 'Advanced') {
    return val;
  }
  return null;
}

/**
 * Maps a strictly published backend `PublicCourseApiDto` snapshot into the
 * established `CourseMasterRecord` contract used across public views.
 * Never fabricates missing fees, durations, or verification flags.
 */
export function mapPublicCourseDtoToMasterRecord(
  dto: PublicCourseApiDto
): CourseMasterRecord {
  const c = dto.content;
  return {
    id: c.courseCode || dto.courseCode,
    eduOsCourseId: c.eduOsCourseId ?? null,
    code: c.internalCode ?? null,
    catalogOrder: c.displayOrder,
    name: c.name,
    fullForm: c.fullForm ?? null,
    slug: dto.canonicalSlug || c.slug,
    legacySlugs: c.legacySlugs ?? [],
    category:
      c.categoryId && c.categoryLabel
        ? {
            id: c.categoryId,
            slug: c.categoryId,
            label: c.categoryLabel,
            approved: true,
          }
        : null,
    level: normalizeLevel(c.level),
    aiPowered: c.aiPowered ?? null,
    tagline: c.tagline ?? null,
    shortDescription: c.shortDescription ?? null,
    fullDescription: c.fullDescription ?? null,
    hasFreePreview: c.hasFreePreview ?? true,
    hasEbooksPdfs:
      c.hasEbooksPdfs ?? c.learningPackage.ebooksReadOnly === true,
    hasRecordedVideos:
      c.hasRecordedVideos ?? c.learningPackage.recordedVideos === true,
    freePreviewTitle: c.freePreviewTitle ?? null,
    freePreviewContent: c.freePreviewContent ?? null,
    bannerImageUrl: c.bannerImageUrl ?? c.media?.bannerImageUrl ?? null,
    overviewYoutubeUrl:
      c.overviewYoutubeUrl ??
      c.promoVideoUrl ??
      c.youtubePreviewUrl ??
      c.media?.promoVideoUrl ??
      null,
    promoVideoUrl:
      c.promoVideoUrl ??
      c.overviewYoutubeUrl ??
      c.youtubePreviewUrl ??
      c.media?.promoVideoUrl ??
      null,
    youtubePreviewUrl:
      c.youtubePreviewUrl ??
      c.overviewYoutubeUrl ??
      c.promoVideoUrl ??
      c.media?.promoVideoUrl ??
      null,
    studentGuideYoutubeUrl:
      c.studentGuideYoutubeUrl ??
      c.studentGuideVideoUrl ??
      c.media?.studentGuideVideoUrl ??
      null,
    studentGuideVideoUrl:
      c.studentGuideVideoUrl ??
      c.studentGuideYoutubeUrl ??
      c.media?.studentGuideVideoUrl ??
      null,
    featured: Boolean(c.featured),
    academic: {
      durationMonths: c.academic.durationMonths ?? null,
      durationLabel: c.academic.durationLabel ?? null,
      moduleCount: c.academic.moduleCount ?? null,
      modules: c.academic.modules.map((m) => ({
        moduleNumber: m.moduleNumber,
        title: m.title,
        description: m.description ?? null,
        topics: m.topics ?? [],
        topicGroups: m.topicGroups ?? [],
        practicalFocus: m.practicalFocus ?? null,
        practicalTraining: m.practicalTraining ?? [],
        projectsAndAssignments: m.projectsAndAssignments ?? [],
        aiIntegration: m.aiIntegration ?? [],
        learningOutcomes: m.learningOutcomes ?? [],
        durationNote: m.durationNote ?? null,
      })),
      practicalTraining: c.academic.practicalTraining ?? [],
      projects: c.academic.projects ?? [],
      aiIntegrationSummary: c.academic.aiIntegrationSummary ?? [],
      finalCapstone: c.academic.finalCapstone ?? null,
      learningOutcomes: c.academic.learningOutcomes ?? [],
    },
    commercial: {
      onlineCourseFeeInr: c.commercial.onlineCourseFeeInr ?? null,
      optionalClassroom: c.commercial.optionalClassroom
        ? {
            available: c.commercial.optionalClassroom.available ?? null,
            strictlyOptional: true,
            campusLocation: c.commercial.optionalClassroom.campusLocation ?? null,
            durationMonths: c.commercial.optionalClassroom.durationMonths ?? null,
            installmentAmountInr:
              c.commercial.optionalClassroom.installmentAmountInr ?? null,
            installmentCount:
              c.commercial.optionalClassroom.installmentCount ?? null,
            totalClassroomFeeInr:
              c.commercial.optionalClassroom.totalClassroomFeeInr ?? null,
            combinedTotalInr:
              c.commercial.optionalClassroom.combinedTotalInr ?? null,
            paymentTermsNote:
              c.commercial.optionalClassroom.paymentTermsNote ?? null,
          }
        : null,
      paymentTerms: c.commercial.paymentTerms ?? null,
    },
    digitalAccess: {
      totalAccessMonths: c.digitalAccess.totalAccessMonths ?? null,
      additionalAccessMonths: c.digitalAccess.additionalAccessMonths ?? null,
      accessPlatform: c.digitalAccess.accessPlatform ?? null,
      androidAppAvailable: c.digitalAccess.androidAppAvailable ?? null,
      webAccessAvailable: c.digitalAccess.webAccessAvailable ?? null,
      accessSummaryNote: c.digitalAccess.accessSummaryNote ?? null,
    },
    learningPackage: {
      learningMethodology: c.learningPackage.learningMethodology ?? [],
      practicalLearningStructure:
        c.learningPackage.practicalLearningStructure ?? null,
      recordedVideos: c.learningPackage.recordedVideos ?? null,
      ebooksReadOnly: c.learningPackage.ebooksReadOnly ?? null,
      pptsReadOnly: c.learningPackage.pptsReadOnly ?? null,
      assignments: c.learningPackage.assignments ?? null,
      assessments: c.learningPackage.assessments ?? null,
      practicalExercises: c.learningPackage.practicalExercises ?? null,
      finalPracticalExamination:
        c.learningPackage.finalPracticalExamination ?? null,
      certificationRequirements:
        c.learningPackage.certificationRequirements ?? [],
      certificateEligibility: c.learningPackage.certificateEligibility ?? null,
      studyMaterialPolicy: c.learningPackage.studyMaterialPolicy,
    },
    policies: {
      digitalAccessValidityPolicy: c.policies.digitalAccessValidityPolicy ?? null,
      additionalAccessPolicy: c.policies.additionalAccessPolicy ?? null,
      classroomTrainingConditions: c.policies.classroomTrainingConditions ?? null,
      supportAndDoubtClearing: c.policies.supportAndDoubtClearing ?? null,
      assessmentAndCertificationConditions:
        c.policies.assessmentAndCertificationConditions ?? null,
      refundOrCancellationPolicy: c.policies.refundOrCancellationPolicy ?? null,
    },
    career: {
      targetAudience: c.career.targetAudience ?? [],
      eligibility: c.career.eligibility ?? null,
      potentialCareerRoles: c.career.potentialCareerRoles ?? [],
      careerPreparation: c.career.careerPreparation ?? [],
      placementDisclaimer: c.career.placementDisclaimer ?? null,
    },
    faqs: c.faqs ?? [],
    seo: {
      title: c.seo.title ?? null,
      description: c.seo.description ?? null,
    },
    verification: {
      syllabusSourceStatus: c.verification.syllabusSourceStatus,
      feeVerificationStatus: c.verification.feeVerificationStatus,
      durationVerificationStatus: c.verification.durationVerificationStatus,
      contentApprovalStatus: c.verification.contentApprovalStatus,
      publicationStatus: c.verification.publicationMode,
      sourceReference: c.verification.sourceReference ?? null,
      lastUpdated: c.verification.lastUpdated,
    },
  };
}

/**
 * Fetches published courses from `GET /api/v1/public/courses`.
 * Returns `null` if the live backend is unavailable so callers can gracefully
 * retain the verified static catalogue.
 */
export async function fetchPublishedPublicCourses(options?: {
  readonly signal?: AbortSignal;
}): Promise<readonly CourseMasterRecord[] | null> {
  const base = getPublicApiBaseUrl();
  if (!base && isAdminDevPreviewEnabled()) {
    return null;
  }
  try {
    const res = await fetch(`${base}/api/v1/public/courses`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: options?.signal,
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      courses?: readonly PublicCourseApiDto[];
    };
    if (!Array.isArray(payload.courses)) return null;
    return payload.courses
      .map(mapPublicCourseDtoToMasterRecord)
      .filter(isCoursePubliclyVisible);
  } catch {
    return null;
  }
}

/**
 * Resolves a single published course by canonical slug or published alias from
 * `GET /api/v1/public/courses/:slug`.
 * Returns `null` when unavailable or not found so callers can handle fallback
 * or canonical redirects cleanly.
 */
export async function fetchPublishedPublicCourseBySlug(
  slug: string,
  options?: { readonly signal?: AbortSignal }
): Promise<PublicCourseSlugResolution | null> {
  const normalized = slug.trim().toLowerCase();
  if (!normalized || !/^[a-z0-9-]+$/.test(normalized)) {
    return null;
  }
  const base = getPublicApiBaseUrl();
  if (!base && isAdminDevPreviewEnabled()) {
    return null;
  }
  try {
    const res = await fetch(
      `${base}/api/v1/public/courses/${encodeURIComponent(normalized)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: options?.signal,
      }
    );
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      course?: PublicCourseApiDto;
      matchedViaAlias?: boolean;
      canonicalSlug?: string;
    };
    if (!payload.course) return null;
    const mapped = mapPublicCourseDtoToMasterRecord(payload.course);
    return {
      course: mapped,
      matchedViaAlias: Boolean(payload.matchedViaAlias),
      canonicalSlug: payload.canonicalSlug || mapped.slug,
    };
  } catch {
    return null;
  }
}

/**
 * Publication eligibility check for the public website.
 */
export function isCoursePubliclyVisible(
  course: CourseMasterRecord | null | undefined
): course is CourseMasterRecord {
  if (!course) return false;
  const status = course.verification.publicationStatus;
  return status === 'published_full' || status === 'published_catalogue_only';
}

export function hasVerifiedCommercialInfo(course: CourseMasterRecord): boolean {
  return (
    course.verification.feeVerificationStatus === 'owner_verified' &&
    course.commercial.onlineCourseFeeInr !== null
  );
}

export function hasVerifiedDuration(course: CourseMasterRecord): boolean {
  return (
    course.verification.durationVerificationStatus === 'owner_verified' &&
    course.academic.durationMonths !== null
  );
}

export function hasVerifiedModuleOutline(course: CourseMasterRecord): boolean {
  return (
    course.verification.syllabusSourceStatus !== 'pending_owner_input' &&
    course.academic.modules.length > 0
  );
}

export function hasVerifiedCombinedFee(course: CourseMasterRecord): boolean {
  const classroom = course.commercial.optionalClassroom;
  return (
    hasVerifiedCommercialInfo(course) &&
    Boolean(classroom) &&
    classroom?.available === true &&
    classroom.totalClassroomFeeInr !== null &&
    classroom.combinedTotalInr !== null
  );
}

interface DevPreviewCourseMediaOverride {
  readonly bannerImageUrl?: string | null;
  readonly overviewYoutubeUrl?: string | null;
  readonly promoVideoUrl?: string | null;
  readonly youtubePreviewUrl?: string | null;
  readonly studentGuideYoutubeUrl?: string | null;
  readonly studentGuideVideoUrl?: string | null;
  readonly hasFreePreview?: boolean;
  readonly hasEbooksPdfs?: boolean;
  readonly hasRecordedVideos?: boolean;
  readonly freePreviewTitle?: string | null;
  readonly freePreviewContent?: string | null;
}

const devPreviewMediaOverrides = new Map<string, DevPreviewCourseMediaOverride>();

function hydrateCourseMediaOverridesFromStorage(): void {
  const bundle = readDevPreviewBundle();
  const raw = bundle?.courseMediaOverrides;
  if (!raw || typeof raw !== 'object') return;
  devPreviewMediaOverrides.clear();
  for (const [slug, val] of Object.entries(raw)) {
    if (val && typeof val === 'object') {
      devPreviewMediaOverrides.set(slug, val as DevPreviewCourseMediaOverride);
    }
  }
}

hydrateCourseMediaOverridesFromStorage();

function persistCourseMediaOverrides(): void {
  patchDevPreviewBundle(
    'courseMediaOverrides',
    Object.fromEntries(devPreviewMediaOverrides.entries())
  );
}

export function clearDevPreviewCourseMediaOverrides(): void {
  devPreviewMediaOverrides.clear();
}

export function reloadDevPreviewCourseMediaOverridesForTest(): void {
  devPreviewMediaOverrides.clear();
  hydrateCourseMediaOverridesFromStorage();
}

export function setDevPreviewCourseYoutubeUrl(
  courseSlug: string,
  youtubePreviewUrl: string | null
): void {
  setDevPreviewCourseMedia(courseSlug, {
    overviewYoutubeUrl: youtubePreviewUrl,
    promoVideoUrl: youtubePreviewUrl,
    youtubePreviewUrl,
  });
}

export function setDevPreviewCourseMedia(
  courseSlug: string,
  media: DevPreviewCourseMediaOverride
): void {
  const key = courseSlug.trim().toLowerCase();
  if (!key) return;
  const existing = devPreviewMediaOverrides.get(key) ?? {};
  const resolvedOverview =
    media.overviewYoutubeUrl !== undefined
      ? (media.overviewYoutubeUrl?.trim() || null)
      : media.promoVideoUrl !== undefined
        ? (media.promoVideoUrl?.trim() || null)
        : media.youtubePreviewUrl !== undefined
          ? (media.youtubePreviewUrl?.trim() || null)
          : existing.overviewYoutubeUrl;
  const resolvedStudentGuide =
    media.studentGuideYoutubeUrl !== undefined
      ? (media.studentGuideYoutubeUrl?.trim() || null)
      : media.studentGuideVideoUrl !== undefined
        ? (media.studentGuideVideoUrl?.trim() || null)
        : existing.studentGuideYoutubeUrl;

  const next: DevPreviewCourseMediaOverride = {
    bannerImageUrl:
      media.bannerImageUrl !== undefined
        ? (media.bannerImageUrl?.trim() || null)
        : existing.bannerImageUrl,
    overviewYoutubeUrl: resolvedOverview,
    promoVideoUrl: resolvedOverview,
    youtubePreviewUrl: resolvedOverview,
    studentGuideYoutubeUrl: resolvedStudentGuide,
    studentGuideVideoUrl: resolvedStudentGuide,
    hasFreePreview:
      media.hasFreePreview !== undefined
        ? media.hasFreePreview
        : existing.hasFreePreview,
    hasEbooksPdfs:
      media.hasEbooksPdfs !== undefined
        ? media.hasEbooksPdfs
        : existing.hasEbooksPdfs,
    hasRecordedVideos:
      media.hasRecordedVideos !== undefined
        ? media.hasRecordedVideos
        : existing.hasRecordedVideos,
    freePreviewTitle:
      media.freePreviewTitle !== undefined
        ? (media.freePreviewTitle?.trim() || null)
        : existing.freePreviewTitle,
    freePreviewContent:
      media.freePreviewContent !== undefined
        ? (media.freePreviewContent?.trim() || null)
        : existing.freePreviewContent,
  };
  devPreviewMediaOverrides.set(key, next);
  persistCourseMediaOverrides();
}

function applyDevPreviewOverrides(
  course: CourseMasterRecord
): CourseMasterRecord {
  if (!isAdminDevPreviewEnabled()) return course;
  const override = devPreviewMediaOverrides.get(course.slug.toLowerCase());
  if (!override) return course;
  return {
    ...course,
    hasFreePreview:
      override.hasFreePreview !== undefined
        ? override.hasFreePreview
        : course.hasFreePreview,
    hasEbooksPdfs:
      override.hasEbooksPdfs !== undefined
        ? override.hasEbooksPdfs
        : course.hasEbooksPdfs,
    hasRecordedVideos:
      override.hasRecordedVideos !== undefined
        ? override.hasRecordedVideos
        : course.hasRecordedVideos,
    freePreviewTitle:
      override.freePreviewTitle !== undefined
        ? override.freePreviewTitle
        : (course.freePreviewTitle ?? null),
    freePreviewContent:
      override.freePreviewContent !== undefined
        ? override.freePreviewContent
        : (course.freePreviewContent ?? null),
    bannerImageUrl:
      override.bannerImageUrl !== undefined
        ? override.bannerImageUrl
        : (course.bannerImageUrl ?? null),
    overviewYoutubeUrl:
      override.overviewYoutubeUrl !== undefined
        ? override.overviewYoutubeUrl
        : (course.overviewYoutubeUrl ?? course.promoVideoUrl ?? course.youtubePreviewUrl ?? null),
    promoVideoUrl:
      override.promoVideoUrl !== undefined
        ? override.promoVideoUrl
        : (course.promoVideoUrl ?? course.overviewYoutubeUrl ?? course.youtubePreviewUrl ?? null),
    youtubePreviewUrl:
      override.youtubePreviewUrl !== undefined
        ? override.youtubePreviewUrl
        : (course.youtubePreviewUrl ?? course.overviewYoutubeUrl ?? course.promoVideoUrl ?? null),
    studentGuideYoutubeUrl:
      override.studentGuideYoutubeUrl !== undefined
        ? override.studentGuideYoutubeUrl
        : (course.studentGuideYoutubeUrl ?? course.studentGuideVideoUrl ?? null),
    studentGuideVideoUrl:
      override.studentGuideVideoUrl !== undefined
        ? override.studentGuideVideoUrl
        : (course.studentGuideVideoUrl ?? course.studentGuideYoutubeUrl ?? null),
  };
}

export function listPublicCourses(): readonly CourseMasterRecord[] {
  return COURSE_MASTER_LIST.filter(isCoursePubliclyVisible).map(
    applyDevPreviewOverrides
  );
}

export function getPublicCourseBySlug(
  slug: string | null | undefined
): CourseMasterRecord | undefined {
  const resolved = resolveCourseBySlug(slug);
  return isCoursePubliclyVisible(resolved)
    ? applyDevPreviewOverrides(resolved)
    : undefined;
}

export function getPublicCourseById(
  id: string | null | undefined
): CourseMasterRecord | undefined {
  const resolved = getCourseById(id);
  return isCoursePubliclyVisible(resolved)
    ? applyDevPreviewOverrides(resolved)
    : undefined;
}

export function listPublicCourseCategories(): readonly CourseMasterCategory[] {
  return COURSE_MASTER_CATEGORIES.filter((cat) => cat.approved);
}

export function listFeaturedPublicCourses(): readonly CourseMasterRecord[] {
  return listPublicCourses().filter((course) => course.featured === true);
}

export function getPublicCourseSeoMeta(course: CourseMasterRecord): {
  title: string;
  description: string;
} {
  const title = course.seo.title
    ? `${course.seo.title} (Staging)`
    : `${course.name} – Empower Educare (Staging)`;

  const description =
    course.seo.description ??
    (course.fullForm
      ? `${course.name} (${course.fullForm}) at Empower Educare. View verified course overview, fee separation policy, and admission enquiry details.`
      : `${course.name} — Official course listing at Empower Educare. Detailed course information is being updated; contact Empower Educare for current details.`);

  return { title, description };
}

/**
 * Builds clean Schema.org `Course` structured data strictly from verified
 * fields only. Never emits fabricated ratings, reviews, or unverified offers.
 */
export function buildCourseJsonLd(
  course: CourseMasterRecord
): Record<string, unknown> {
  const meta = getPublicCourseSeoMeta(course);
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.fullForm ? `${course.name} (${course.fullForm})` : course.name,
    description: course.shortDescription ?? meta.description,
    provider: {
      '@type': 'EducationalOrganization',
      name: 'Empower Educare',
    },
  };

  if (course.code) {
    schema.courseCode = course.code;
  }

  if (
    hasVerifiedCommercialInfo(course) &&
    course.commercial.onlineCourseFeeInr !== null
  ) {
    schema.offers = {
      '@type': 'Offer',
      category: 'Online Course',
      priceCurrency: 'INR',
      price: course.commercial.onlineCourseFeeInr,
      availability: 'https://schema.org/InStock',
    };
  }

  if (hasVerifiedDuration(course) && course.academic.durationMonths !== null) {
    schema.timeRequired = `P${course.academic.durationMonths}M`;
  }

  return schema;
}

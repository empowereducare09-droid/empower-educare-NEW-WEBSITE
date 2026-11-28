import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
import type { MasterAdminDb, MasterAdminTransaction } from '../db/client.js';
import {
  cmsPages,
  cmsPageVersions,
  courseCategories,
  courseMediaAssets,
  coursePriceHistory,
  courses,
  courseSlugAliases,
  courseVersions,
  type CmsPageContent,
  type CmsPageStatus,
  type CourseContentCompleteness,
  type CourseMediaRole,
  type CoursePricingType,
  type CourseStatus,
  type CourseStructuredContent,
  type MediaAccessClassification,
} from '../db/schema/courses.js';
import { adminUsers } from '../db/schema/admin.js';
import {
  EXISTING_STUDENT_PROTECTION_NOTE,
  STANDARD_STUDY_MATERIAL_POLICY,
} from './officialCourseSeedData.js';

/**
 * EMPOWER EDUCARE — PHASE 2 CENTRAL COURSE MASTER & CMS REPOSITORY
 *
 * Enforces:
 * - Strict Draft vs Published separation (`draftData` vs `publishedData`).
 * - Optimistic concurrency (`lockVersion`) to prevent silent lost overwrites.
 * - Published slug alias preservation (`course_slug_aliases`).
 * - Append-only commercial pricing ledger (`course_price_history`).
 * - Immutable version snapshots & safe restore-as-new-draft-version.
 * - Zero draft or private study-material exposure on public website queries.
 */

export class CourseRepositoryError extends Error {
  readonly code: string;
  readonly statusCode: 400 | 404 | 409;

  constructor(code: string, message: string, statusCode: 400 | 404 | 409 = 409) {
    super(message);
    this.name = 'CourseRepositoryError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface CourseOverviewMetrics {
  readonly totalCourses: number;
  readonly publishedCourses: number;
  readonly draftCourses: number;
  readonly unpublishedCourses: number;
  readonly archivedCourses: number;
  readonly discontinuedCourses: number;
  readonly verifiedCourses: number;
  readonly incompleteCourses: number;
  readonly categoriesCount: number;
  readonly mediaAssetsCount: number;
  readonly cmsPagesTotal: number;
  readonly cmsPagesPublished: number;
}

export interface AdminCourseCategorySummary {
  readonly id: string;
  readonly slug: string;
  readonly label: string;
  readonly description: string | null;
  readonly displayOrder: number;
  readonly isApproved: boolean;
  readonly courseCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AdminCourseListItem {
  readonly id: string;
  readonly courseCode: string;
  readonly slug: string;
  readonly name: string;
  readonly fullForm: string | null;
  readonly categoryId: string | null;
  readonly categoryLabel: string | null;
  readonly level: string | null;
  readonly aiPowered: boolean | null;
  readonly featured: boolean;
  readonly displayOrder: number;
  readonly status: CourseStatus;
  readonly contentCompleteness: CourseContentCompleteness;
  readonly pricingType: CoursePricingType;
  readonly onlineCourseFeeInr: number | null;
  readonly optionalClassroomTotalInr: number | null;
  readonly durationMonths: number | null;
  readonly moduleCount: number | null;
  readonly draftVersionNumber: number;
  readonly publishedVersionNumber: number | null;
  readonly hasUnpublishedDraftChanges: boolean;
  readonly lockVersion: number;
  readonly publishedAt: string | null;
  readonly updatedAt: string;
}

export interface AdminCourseDetail extends AdminCourseListItem {
  readonly eduOsCourseId: string | null;
  readonly legacySlugs: readonly string[];
  readonly slugAliases: readonly string[];
  readonly courseType: string | null;
  readonly draftData: CourseStructuredContent;
  readonly publishedData: CourseStructuredContent | null;
  readonly archivedAt: string | null;
  readonly createdAt: string;
}

export interface AdminPriceHistoryEntry {
  readonly id: string;
  readonly courseId: string;
  readonly pricingType: CoursePricingType;
  readonly currency: string;
  readonly previousOnlineFeeInr: number | null;
  readonly newOnlineFeeInr: number | null;
  readonly previousClassroomFeeInr: number | null;
  readonly newClassroomFeeInr: number | null;
  readonly previousPromotionalFeeInr: number | null;
  readonly newPromotionalFeeInr: number | null;
  readonly previousListFeeInr: number | null;
  readonly newListFeeInr: number | null;
  readonly discountLabel: string | null;
  readonly discountValidFrom: string | null;
  readonly discountValidUntil: string | null;
  readonly effectiveAt: string;
  readonly reason: string;
  readonly isPublishedSnapshot: boolean;
  readonly changedByUserId: string | null;
  readonly changedByEmail: string | null;
  readonly createdAt: string;
}

export interface AdminCourseVersionSummary {
  readonly id: string;
  readonly courseId: string;
  readonly versionNumber: number;
  readonly status: CourseStatus;
  readonly changeSummary: string;
  readonly createdByUserId: string | null;
  readonly createdByEmail: string | null;
  readonly createdAt: string;
  readonly publishedAt: string | null;
}

export interface AdminCourseVersionDetail extends AdminCourseVersionSummary {
  readonly snapshot: CourseStructuredContent;
}

export interface AdminMediaAssetSummary {
  readonly id: string;
  readonly courseId: string | null;
  readonly moduleNumber: number | null;
  readonly assetRole: CourseMediaRole;
  readonly fileName: string;
  readonly mimeType: string;
  readonly fileSizeBytes: number;
  readonly storageProvider: string;
  readonly storageObjectKey: string;
  readonly publicUrl: string | null;
  readonly accessClassification: MediaAccessClassification;
  readonly altText: string | null;
  readonly uploadedByUserId: string | null;
  readonly createdAt: string;
}

export interface AdminCmsPageSummary {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly status: CmsPageStatus;
  readonly publishedVersionNumber: number | null;
  readonly lockVersion: number;
  readonly publishedAt: string | null;
  readonly updatedAt: string;
  readonly draftContent: CmsPageContent;
  readonly publishedContent: CmsPageContent | null;
}

export interface AdminCmsPageVersionSummary {
  readonly id: string;
  readonly pageId: string;
  readonly versionNumber: number;
  readonly status: CmsPageStatus;
  readonly changeSummary: string;
  readonly contentSnapshot: CmsPageContent;
  readonly createdByUserId: string | null;
  readonly createdAt: string;
  readonly publishedAt: string | null;
}

export interface PublicCourseDto {
  readonly id: string;
  readonly courseCode: string;
  readonly slug: string;
  readonly canonicalSlug: string;
  readonly publishedVersionNumber: number | null;
  readonly publishedAt: string | null;
  readonly content: CourseStructuredContent;
}

export interface PublicCourseResolutionResult {
  readonly course: PublicCourseDto;
  readonly matchedViaAlias: boolean;
  readonly canonicalSlug: string;
}

export interface PublicCmsPageDto {
  readonly slug: string;
  readonly title: string;
  readonly publishedVersionNumber: number | null;
  readonly publishedAt: string | null;
  readonly content: CmsPageContent;
}

export interface ListAdminCoursesFilter {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly status?: CourseStatus;
  readonly categoryId?: string;
  readonly featured?: boolean;
  readonly aiPowered?: boolean;
  readonly completeness?: CourseContentCompleteness;
  readonly pricingType?: CoursePricingType;
  readonly sortBy?: 'displayOrder' | 'name' | 'updatedAt' | 'status';
  readonly sortDir?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface CourseManagementRepository {
  getOverviewMetrics(): Promise<CourseOverviewMetrics>;

  listCourses(
    filter: ListAdminCoursesFilter
  ): Promise<PaginatedResult<AdminCourseListItem>>;
  getCourseById(courseId: string): Promise<AdminCourseDetail | null>;
  createCourse(params: {
    readonly courseCode: string;
    readonly name: string;
    readonly fullForm: string | null;
    readonly slug: string;
    readonly courseType: string | null;
    readonly categoryId: string | null;
    readonly level: string | null;
    readonly aiPowered: boolean | null;
    readonly featured: boolean;
    readonly displayOrder: number;
    readonly tagline: string | null;
    readonly shortDescription: string | null;
    readonly fullDescription: string | null;
    readonly hasFreePreview?: boolean;
    readonly hasEbooksPdfs?: boolean;
    readonly hasRecordedVideos?: boolean;
    readonly freePreviewTitle?: string | null;
    readonly freePreviewContent?: string | null;
    readonly bannerImageUrl?: string | null;
    readonly overviewYoutubeUrl?: string | null;
    readonly promoVideoUrl?: string | null;
    readonly youtubePreviewUrl?: string | null;
    readonly studentGuideYoutubeUrl?: string | null;
    readonly studentGuideVideoUrl?: string | null;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (course: AdminCourseDetail, tx?: MasterAdminTransaction) => Promise<void>;
  }): Promise<AdminCourseDetail>;

  updateCourseDraft(params: {
    readonly courseId: string;
    readonly expectedLockVersion?: number;
    readonly changeSummary: string;
    readonly patch: Partial<{
      readonly name: string;
      readonly fullForm: string | null;
      readonly slug: string;
      readonly internalCode: string | null;
      readonly courseType: string | null;
      readonly categoryId: string | null;
      readonly level: string | null;
      readonly aiPowered: boolean | null;
      readonly featured: boolean;
      readonly displayOrder: number;
      readonly tagline: string | null;
      readonly shortDescription: string | null;
      readonly fullDescription: string | null;
      readonly hasFreePreview: boolean;
      readonly hasEbooksPdfs: boolean;
      readonly hasRecordedVideos: boolean;
      readonly freePreviewTitle: string | null;
      readonly freePreviewContent: string | null;
      readonly bannerImageUrl: string | null;
      readonly overviewYoutubeUrl: string | null;
      readonly promoVideoUrl: string | null;
      readonly youtubePreviewUrl: string | null;
      readonly studentGuideYoutubeUrl: string | null;
      readonly studentGuideVideoUrl: string | null;
      readonly highlights: readonly string[];
      readonly durationMonths: number | null;
      readonly durationLabel: string | null;
      readonly digitalAccess: CourseStructuredContent['digitalAccess'];
      readonly policies: CourseStructuredContent['policies'];
      readonly career: CourseStructuredContent['career'];
      readonly faqs: CourseStructuredContent['faqs'];
      readonly media: CourseStructuredContent['media'];
      readonly seo: CourseStructuredContent['seo'];
      readonly contentCompleteness: CourseContentCompleteness;
      readonly sourceReference: string | null;
    }>;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      course: AdminCourseDetail,
      meta: { readonly slugChanged: boolean },
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<AdminCourseDetail>;

  duplicateCourse(params: {
    readonly sourceCourseId: string;
    readonly newCourseCode: string;
    readonly newSlug: string;
    readonly newName: string;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (course: AdminCourseDetail, tx?: MasterAdminTransaction) => Promise<void>;
  }): Promise<AdminCourseDetail>;

  publishCourse(params: {
    readonly courseId: string;
    readonly changeSummary: string;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      course: AdminCourseDetail,
      previousStatus: CourseStatus,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<AdminCourseDetail>;

  unpublishCourse(params: {
    readonly courseId: string;
    readonly reason: string;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      course: AdminCourseDetail,
      previousStatus: CourseStatus,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<AdminCourseDetail>;

  archiveCourse(params: {
    readonly courseId: string;
    readonly nextStatus: 'archived' | 'discontinued';
    readonly reason: string;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      course: AdminCourseDetail,
      previousStatus: CourseStatus,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<AdminCourseDetail>;

  // Pricing
  updateCoursePricing(params: {
    readonly courseId: string;
    readonly expectedLockVersion?: number;
    readonly pricingType: CoursePricingType;
    readonly onlineCourseFeeInr: number | null;
    readonly listFeeInr: number | null;
    readonly promotionalFeeInr: number | null;
    readonly discountLabel: string | null;
    readonly discountValidFrom: string | null;
    readonly discountValidUntil: string | null;
    readonly effectiveFrom: string | null;
    readonly installmentNote: string | null;
    readonly paymentTerms: string | null;
    readonly optionalClassroom: CourseStructuredContent['commercial']['optionalClassroom'];
    readonly feeVerificationStatus?: CourseContentCompleteness;
    readonly reason: string;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      course: AdminCourseDetail,
      historyEntry: AdminPriceHistoryEntry,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<{
    readonly course: AdminCourseDetail;
    readonly priceHistoryEntry: AdminPriceHistoryEntry;
  }>;

  listCoursePriceHistory(courseId: string): Promise<readonly AdminPriceHistoryEntry[]>;

  // Syllabus
  updateCourseSyllabus(params: {
    readonly courseId: string;
    readonly expectedLockVersion?: number;
    readonly changeSummary: string;
    readonly durationMonths?: number | null;
    readonly durationLabel?: string | null;
    readonly modules: CourseStructuredContent['academic']['modules'];
    readonly practicalTraining?: readonly string[];
    readonly projects?: readonly string[];
    readonly aiIntegrationSummary?: readonly string[];
    readonly finalCapstone?: string | null;
    readonly learningOutcomes?: readonly string[];
    readonly syllabusSourceStatus?: CourseContentCompleteness;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (course: AdminCourseDetail, tx?: MasterAdminTransaction) => Promise<void>;
  }): Promise<AdminCourseDetail>;

  // Versions
  listCourseVersions(courseId: string): Promise<readonly AdminCourseVersionSummary[]>;
  getCourseVersionById(
    courseId: string,
    versionId: string
  ): Promise<AdminCourseVersionDetail | null>;
  restoreCourseVersion(params: {
    readonly courseId: string;
    readonly versionId: string;
    readonly changeSummary: string;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      course: AdminCourseDetail,
      restoredFromVersion: number,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<AdminCourseDetail>;

  // Categories
  listCategories(): Promise<readonly AdminCourseCategorySummary[]>;
  createCategory(params: {
    readonly slug: string;
    readonly label: string;
    readonly description: string | null;
    readonly displayOrder: number;
    readonly isApproved: boolean;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      category: AdminCourseCategorySummary,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<AdminCourseCategorySummary>;
  updateCategory(params: {
    readonly categoryId: string;
    readonly patch: Partial<{
      readonly slug: string;
      readonly label: string;
      readonly description: string | null;
      readonly displayOrder: number;
      readonly isApproved: boolean;
    }>;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      category: AdminCourseCategorySummary,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<AdminCourseCategorySummary>;

  // Media Metadata
  listMediaAssets(filter?: {
    readonly courseId?: string;
    readonly accessClassification?: MediaAccessClassification;
  }): Promise<readonly AdminMediaAssetSummary[]>;
  getMediaAssetById(mediaId: string): Promise<AdminMediaAssetSummary | null>;
  createMediaAssetMetadata(params: {
    readonly courseId: string | null;
    readonly moduleNumber: number | null;
    readonly assetRole: CourseMediaRole;
    readonly fileName: string;
    readonly mimeType: string;
    readonly fileSizeBytes: number;
    readonly storageProvider: string;
    readonly storageObjectKey: string;
    readonly publicUrl: string | null;
    readonly accessClassification: MediaAccessClassification;
    readonly altText: string | null;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (asset: AdminMediaAssetSummary, tx?: MasterAdminTransaction) => Promise<void>;
  }): Promise<AdminMediaAssetSummary>;

  // Website CMS
  listCmsPages(): Promise<readonly AdminCmsPageSummary[]>;
  getCmsPageById(pageId: string): Promise<AdminCmsPageSummary | null>;
  updateCmsPageDraft(params: {
    readonly pageId: string;
    readonly expectedLockVersion?: number;
    readonly title: string;
    readonly content: CmsPageContent;
    readonly changeSummary: string;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (page: AdminCmsPageSummary, tx?: MasterAdminTransaction) => Promise<void>;
  }): Promise<AdminCmsPageSummary>;
  publishCmsPage(params: {
    readonly pageId: string;
    readonly changeSummary: string;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      page: AdminCmsPageSummary,
      previousStatus: CmsPageStatus,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<AdminCmsPageSummary>;
  unpublishCmsPage(params: {
    readonly pageId: string;
    readonly reason: string;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      page: AdminCmsPageSummary,
      previousStatus: CmsPageStatus,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<AdminCmsPageSummary>;
  listCmsPageVersions(pageId: string): Promise<readonly AdminCmsPageVersionSummary[]>;

  // Public Website Published-Only Queries
  listPublishedPublicCourses(): Promise<readonly PublicCourseDto[]>;
  getPublishedPublicCourseBySlug(
    slug: string
  ): Promise<PublicCourseResolutionResult | null>;
  getPublishedPublicCmsPageBySlug(slug: string): Promise<PublicCmsPageDto | null>;
}

function buildDefaultDraftContent(params: {
  readonly courseCode: string;
  readonly name: string;
  readonly fullForm: string | null;
  readonly slug: string;
  readonly courseType: string | null;
  readonly categoryId: string | null;
  readonly categoryLabel: string | null;
  readonly level: string | null;
  readonly aiPowered: boolean | null;
  readonly featured: boolean;
  readonly displayOrder: number;
  readonly tagline: string | null;
  readonly shortDescription: string | null;
  readonly fullDescription: string | null;
  readonly hasFreePreview?: boolean;
  readonly hasEbooksPdfs?: boolean;
  readonly hasRecordedVideos?: boolean;
  readonly freePreviewTitle?: string | null;
  readonly freePreviewContent?: string | null;
  readonly bannerImageUrl?: string | null;
  readonly overviewYoutubeUrl?: string | null;
  readonly promoVideoUrl?: string | null;
  readonly youtubePreviewUrl?: string | null;
  readonly studentGuideYoutubeUrl?: string | null;
  readonly studentGuideVideoUrl?: string | null;
  readonly now: Date;
}): CourseStructuredContent {
  const effectivePromoVideo =
    params.overviewYoutubeUrl ??
    params.promoVideoUrl ??
    params.youtubePreviewUrl ??
    null;
  const effectiveGuideVideo =
    params.studentGuideYoutubeUrl ?? params.studentGuideVideoUrl ?? null;
  return {
    courseCode: params.courseCode,
    eduOsCourseId: null,
    internalCode: null,
    name: params.name,
    fullForm: params.fullForm,
    slug: params.slug,
    legacySlugs: [],
    courseType: params.courseType,
    categoryId: params.categoryId,
    categoryLabel: params.categoryLabel,
    level: params.level,
    aiPowered: params.aiPowered,
    featured: params.featured,
    displayOrder: params.displayOrder,
    tagline: params.tagline,
    shortDescription: params.shortDescription,
    fullDescription: params.fullDescription,
    hasFreePreview: params.hasFreePreview ?? true,
    hasEbooksPdfs: params.hasEbooksPdfs ?? true,
    hasRecordedVideos: params.hasRecordedVideos ?? false,
    freePreviewTitle: params.freePreviewTitle ?? null,
    freePreviewContent: params.freePreviewContent ?? null,
    bannerImageUrl: params.bannerImageUrl ?? null,
    overviewYoutubeUrl: effectivePromoVideo,
    promoVideoUrl: effectivePromoVideo,
    youtubePreviewUrl: effectivePromoVideo,
    studentGuideYoutubeUrl: effectiveGuideVideo,
    studentGuideVideoUrl: effectiveGuideVideo,
    highlights: [],
    academic: {
      durationMonths: null,
      durationLabel: null,
      moduleCount: null,
      modules: [],
      practicalTraining: [],
      projects: [],
      aiIntegrationSummary: [],
      finalCapstone: null,
      learningOutcomes: [],
    },
    commercial: {
      pricingType: 'enquiry_only',
      currency: 'INR',
      onlineCourseFeeInr: null,
      listFeeInr: null,
      promotionalFeeInr: null,
      discountLabel: null,
      discountValidFrom: null,
      discountValidUntil: null,
      effectiveFrom: null,
      installmentNote: null,
      existingStudentProtectionNote: EXISTING_STUDENT_PROTECTION_NOTE,
      optionalClassroom: null,
      paymentTerms: null,
    },
    digitalAccess: {
      totalAccessMonths: null,
      additionalAccessMonths: null,
      accessPlatform: null,
      androidAppAvailable: null,
      webAccessAvailable: null,
      accessSummaryNote: null,
    },
    learningPackage: {
      learningMethodology: [],
      practicalLearningStructure: null,
      recordedVideos: null,
      ebooksReadOnly: null,
      pptsReadOnly: null,
      assignments: null,
      assessments: null,
      practicalExercises: null,
      finalPracticalExamination: null,
      certificationRequirements: [],
      certificateEligibility: null,
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    },
    policies: {
      digitalAccessValidityPolicy: null,
      additionalAccessPolicy: null,
      classroomTrainingConditions: null,
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions: null,
      refundOrCancellationPolicy: null,
    },
    career: {
      targetAudience: [],
      eligibility: null,
      potentialCareerRoles: [],
      careerPreparation: [],
      placementDisclaimer: null,
    },
    faqs: [],
    media: {
      thumbnailMediaId: null,
      bannerMediaId: null,
      galleryMediaIds: [],
      promoVideoUrl: effectivePromoVideo,
      bannerImageUrl: params.bannerImageUrl ?? null,
      studentGuideVideoUrl: effectiveGuideVideo,
    },
    seo: {
      title: null,
      description: null,
      canonicalUrl: `/courses/${params.slug}`,
      ogImageUrl: null,
    },
    verification: {
      syllabusSourceStatus: 'pending_owner_input',
      feeVerificationStatus: 'pending_owner_input',
      durationVerificationStatus: 'pending_owner_input',
      contentApprovalStatus: 'pending_owner_input',
      publicationMode: 'draft_hidden',
      sourceReference: null,
      lastUpdated: params.now.toISOString().slice(0, 10),
    },
  };
}

function mapCourseRowToListItem(
  row: typeof courses.$inferSelect,
  categoryLabel: string | null
): AdminCourseListItem {
  const draft = row.draftData;
  const hasUnpublishedDraftChanges =
    row.status === 'published'
      ? row.publishedVersionNumber !== null &&
        row.draftVersionNumber > row.publishedVersionNumber
      : true;

  return {
    id: row.id,
    courseCode: row.courseCode,
    slug: row.slug,
    name: row.name,
    fullForm: row.fullForm,
    categoryId: row.categoryId,
    categoryLabel: categoryLabel ?? draft.categoryLabel ?? null,
    level: row.level,
    aiPowered: row.aiPowered,
    featured: row.featured,
    displayOrder: row.displayOrder,
    status: row.status,
    contentCompleteness: row.contentCompleteness,
    pricingType: draft.commercial.pricingType,
    onlineCourseFeeInr: draft.commercial.onlineCourseFeeInr,
    optionalClassroomTotalInr:
      draft.commercial.optionalClassroom?.totalClassroomFeeInr ?? null,
    durationMonths: draft.academic.durationMonths,
    moduleCount: draft.academic.moduleCount,
    draftVersionNumber: row.draftVersionNumber,
    publishedVersionNumber: row.publishedVersionNumber,
    hasUnpublishedDraftChanges,
    lockVersion: row.lockVersion,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapCourseRowToDetail(
  row: typeof courses.$inferSelect,
  categoryLabel: string | null,
  aliases: readonly string[]
): AdminCourseDetail {
  return {
    ...mapCourseRowToListItem(row, categoryLabel),
    eduOsCourseId: row.eduOsCourseId,
    legacySlugs: row.legacySlugs ?? [],
    slugAliases: aliases,
    courseType: row.courseType,
    draftData: row.draftData,
    publishedData: row.publishedData ?? null,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapCmsRowToSummary(
  row: typeof cmsPages.$inferSelect
): AdminCmsPageSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    status: row.status,
    publishedVersionNumber: row.publishedVersionNumber,
    lockVersion: row.lockVersion,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
    draftContent: row.draftContent,
    publishedContent: row.publishedContent ?? null,
  };
}

export function createDrizzleCourseRepository(
  db: MasterAdminDb
): CourseManagementRepository {
  async function loadCourseDetailTx(
    executor: MasterAdminDb | MasterAdminTransaction,
    courseId: string
  ): Promise<AdminCourseDetail | null> {
    const rows = await executor
      .select()
      .from(courses)
      .where(eq(courses.id, courseId))
      .limit(1);
    const row = rows[0];
    if (!row) return null;

    let categoryLabel: string | null = null;
    if (row.categoryId) {
      const catRows = await executor
        .select({ label: courseCategories.label })
        .from(courseCategories)
        .where(eq(courseCategories.id, row.categoryId))
        .limit(1);
      categoryLabel = catRows[0]?.label ?? null;
    }

    const aliasRows = await executor
      .select({ aliasSlug: courseSlugAliases.aliasSlug })
      .from(courseSlugAliases)
      .where(eq(courseSlugAliases.courseId, row.id));

    return mapCourseRowToDetail(
      row,
      categoryLabel,
      aliasRows.map((a) => a.aliasSlug)
    );
  }

  return {
    async getOverviewMetrics(): Promise<CourseOverviewMetrics> {
      const allCourses = await db.select().from(courses);
      const cats = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(courseCategories);
      const mediaCount = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(courseMediaAssets);
      const cmsRows = await db
        .select({ status: cmsPages.status })
        .from(cmsPages);

      let publishedCourses = 0;
      let draftCourses = 0;
      let unpublishedCourses = 0;
      let archivedCourses = 0;
      let discontinuedCourses = 0;
      let verifiedCourses = 0;

      for (const c of allCourses) {
        if (c.status === 'published') publishedCourses += 1;
        else if (c.status === 'draft') draftCourses += 1;
        else if (c.status === 'unpublished') unpublishedCourses += 1;
        else if (c.status === 'archived') archivedCourses += 1;
        else if (c.status === 'discontinued') discontinuedCourses += 1;

        if (c.contentCompleteness !== 'pending_owner_input') {
          verifiedCourses += 1;
        }
      }

      return {
        totalCourses: allCourses.length,
        publishedCourses,
        draftCourses,
        unpublishedCourses,
        archivedCourses,
        discontinuedCourses,
        verifiedCourses,
        incompleteCourses: allCourses.length - verifiedCourses,
        categoriesCount: cats[0]?.count ?? 0,
        mediaAssetsCount: mediaCount[0]?.count ?? 0,
        cmsPagesTotal: cmsRows.length,
        cmsPagesPublished: cmsRows.filter((p) => p.status === 'published').length,
      };
    },

    async listCourses(
      filter: ListAdminCoursesFilter
    ): Promise<PaginatedResult<AdminCourseListItem>> {
      const conditions = [];
      if (filter.status) conditions.push(eq(courses.status, filter.status));
      if (filter.categoryId) {
        conditions.push(eq(courses.categoryId, filter.categoryId));
      }
      if (filter.featured !== undefined) {
        conditions.push(eq(courses.featured, filter.featured));
      }
      if (filter.aiPowered !== undefined) {
        conditions.push(eq(courses.aiPowered, filter.aiPowered));
      }
      if (filter.completeness) {
        conditions.push(eq(courses.contentCompleteness, filter.completeness));
      }
      if (filter.search) {
        const pattern = `%${filter.search}%`;
        conditions.push(
          or(
            ilike(courses.name, pattern),
            ilike(courses.courseCode, pattern),
            ilike(courses.slug, pattern),
            ilike(courses.fullForm, pattern)
          )
        );
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      const orderColumn =
        filter.sortBy === 'name'
          ? courses.name
          : filter.sortBy === 'updatedAt'
            ? courses.updatedAt
            : filter.sortBy === 'status'
              ? courses.status
              : courses.displayOrder;
      const orderExpr =
        filter.sortDir === 'desc' ? desc(orderColumn) : asc(orderColumn);

      const allMatching = await db
        .select()
        .from(courses)
        .where(whereClause)
        .orderBy(orderExpr, asc(courses.displayOrder));

      const catRows = await db.select().from(courseCategories);
      const catLabelMap = new Map(catRows.map((c) => [c.id, c.label]));

      let mapped = allMatching.map((row) =>
        mapCourseRowToListItem(
          row,
          row.categoryId ? (catLabelMap.get(row.categoryId) ?? null) : null
        )
      );

      if (filter.pricingType) {
        mapped = mapped.filter((c) => c.pricingType === filter.pricingType);
      }

      const total = mapped.length;
      const totalPages = Math.max(1, Math.ceil(total / filter.pageSize));
      const offset = (filter.page - 1) * filter.pageSize;
      const items = mapped.slice(offset, offset + filter.pageSize);

      return {
        items,
        page: filter.page,
        pageSize: filter.pageSize,
        total,
        totalPages,
      };
    },

    async getCourseById(courseId: string): Promise<AdminCourseDetail | null> {
      return loadCourseDetailTx(db, courseId);
    },

    async createCourse(params) {
      return db.transaction(async (tx) => {
        const dupCode = await tx
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.courseCode, params.courseCode))
          .limit(1);
        if (dupCode.length > 0) {
          throw new CourseRepositoryError(
            'COURSE_CODE_EXISTS',
            `Course code ${params.courseCode} already exists.`,
            409
          );
        }

        const dupSlug = await tx
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.slug, params.slug))
          .limit(1);
        if (dupSlug.length > 0) {
          throw new CourseRepositoryError(
            'COURSE_SLUG_EXISTS',
            `Course slug "${params.slug}" is already in use.`,
            409
          );
        }

        const dupAlias = await tx
          .select({ id: courseSlugAliases.id })
          .from(courseSlugAliases)
          .where(eq(courseSlugAliases.aliasSlug, params.slug))
          .limit(1);
        if (dupAlias.length > 0) {
          throw new CourseRepositoryError(
            'COURSE_SLUG_RESERVED',
            `Course slug "${params.slug}" is reserved as an existing redirect alias.`,
            409
          );
        }

        let categoryLabel: string | null = null;
        if (params.categoryId) {
          const cat = await tx
            .select({ label: courseCategories.label })
            .from(courseCategories)
            .where(eq(courseCategories.id, params.categoryId))
            .limit(1);
          if (!cat[0]) {
            throw new CourseRepositoryError(
              'CATEGORY_NOT_FOUND',
              'Selected course category does not exist.',
              400
            );
          }
          categoryLabel = cat[0].label;
        }

        const draftData = buildDefaultDraftContent({
          ...params,
          categoryLabel,
        });

        const [inserted] = await tx
          .insert(courses)
          .values({
            courseCode: params.courseCode,
            slug: params.slug,
            legacySlugs: [],
            name: params.name,
            fullForm: params.fullForm,
            courseType: params.courseType,
            categoryId: params.categoryId,
            level: params.level,
            aiPowered: params.aiPowered,
            featured: params.featured,
            displayOrder: params.displayOrder,
            status: 'draft',
            contentCompleteness: 'pending_owner_input',
            draftVersionNumber: 1,
            publishedVersionNumber: null,
            draftData,
            publishedData: null,
            lockVersion: 1,
            createdByUserId: params.actorUserId,
            updatedByUserId: params.actorUserId,
            createdAt: params.now,
            updatedAt: params.now,
          })
          .returning();

        if (!inserted) {
          throw new CourseRepositoryError(
            'CREATE_FAILED',
            'Failed to create course record.',
            409
          );
        }

        await tx.insert(courseVersions).values({
          courseId: inserted.id,
          versionNumber: 1,
          status: 'draft',
          changeSummary: 'Created initial draft course record.',
          snapshot: draftData,
          createdByUserId: params.actorUserId,
          createdAt: params.now,
        });

        const detail = mapCourseRowToDetail(inserted, categoryLabel, []);
        if (params.onAudit) {
          await params.onAudit(detail, tx);
        }
        return detail;
      });
    },

    async updateCourseDraft(params) {
      return db.transaction(async (tx) => {
        const existingRows = await tx
          .select()
          .from(courses)
          .where(eq(courses.id, params.courseId))
          .limit(1);
        const existing = existingRows[0];
        if (!existing) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found.',
            404
          );
        }

        if (
          params.expectedLockVersion !== undefined &&
          existing.lockVersion !== params.expectedLockVersion
        ) {
          throw new CourseRepositoryError(
            'CONFLICT_STALE_VERSION',
            'This course was updated by another administrator. Reload the latest version before saving.',
            409
          );
        }

        let slugChanged = false;
        const nextSlug = params.patch.slug ?? existing.slug;
        if (nextSlug !== existing.slug) {
          const dupSlug = await tx
            .select({ id: courses.id })
            .from(courses)
            .where(eq(courses.slug, nextSlug))
            .limit(1);
          if (dupSlug.length > 0 && dupSlug[0]?.id !== existing.id) {
            throw new CourseRepositoryError(
              'COURSE_SLUG_EXISTS',
              `Course slug "${nextSlug}" is already assigned to another course.`,
              409
            );
          }
          slugChanged = true;
          // Preserve old published slug as a redirect alias so public links never break.
          if (existing.publishedData !== null) {
            await tx
              .insert(courseSlugAliases)
              .values({
                courseId: existing.id,
                aliasSlug: existing.slug,
                createdAt: params.now,
              })
              .onConflictDoNothing();
          }
        }

        let categoryLabel = existing.draftData.categoryLabel;
        const nextCategoryId =
          params.patch.categoryId !== undefined
            ? params.patch.categoryId
            : existing.categoryId;
        if (params.patch.categoryId !== undefined) {
          if (params.patch.categoryId === null) {
            categoryLabel = null;
          } else {
            const cat = await tx
              .select({ label: courseCategories.label })
              .from(courseCategories)
              .where(eq(courseCategories.id, params.patch.categoryId))
              .limit(1);
            if (!cat[0]) {
              throw new CourseRepositoryError(
                'CATEGORY_NOT_FOUND',
                'Selected category does not exist.',
                400
              );
            }
            categoryLabel = cat[0].label;
          }
        }

        const nextDraft: CourseStructuredContent = {
          ...existing.draftData,
          name: params.patch.name ?? existing.draftData.name,
          fullForm:
            params.patch.fullForm !== undefined
              ? params.patch.fullForm
              : existing.draftData.fullForm,
          slug: nextSlug,
          internalCode:
            params.patch.internalCode !== undefined
              ? params.patch.internalCode
              : existing.draftData.internalCode,
          courseType:
            params.patch.courseType !== undefined
              ? params.patch.courseType
              : existing.draftData.courseType,
          categoryId: nextCategoryId,
          categoryLabel,
          level:
            params.patch.level !== undefined
              ? params.patch.level
              : existing.draftData.level,
          aiPowered:
            params.patch.aiPowered !== undefined
              ? params.patch.aiPowered
              : existing.draftData.aiPowered,
          featured: params.patch.featured ?? existing.draftData.featured,
          displayOrder:
            params.patch.displayOrder ?? existing.draftData.displayOrder,
          tagline:
            params.patch.tagline !== undefined
              ? params.patch.tagline
              : existing.draftData.tagline,
          shortDescription:
            params.patch.shortDescription !== undefined
              ? params.patch.shortDescription
              : existing.draftData.shortDescription,
          fullDescription:
            params.patch.fullDescription !== undefined
              ? params.patch.fullDescription
              : existing.draftData.fullDescription,
          hasFreePreview:
            params.patch.hasFreePreview !== undefined
              ? params.patch.hasFreePreview
              : existing.draftData.hasFreePreview,
          hasEbooksPdfs:
            params.patch.hasEbooksPdfs !== undefined
              ? params.patch.hasEbooksPdfs
              : existing.draftData.hasEbooksPdfs,
          hasRecordedVideos:
            params.patch.hasRecordedVideos !== undefined
              ? params.patch.hasRecordedVideos
              : existing.draftData.hasRecordedVideos,
          freePreviewTitle:
            params.patch.freePreviewTitle !== undefined
              ? params.patch.freePreviewTitle
              : (existing.draftData.freePreviewTitle ?? null),
          freePreviewContent:
            params.patch.freePreviewContent !== undefined
              ? params.patch.freePreviewContent
              : (existing.draftData.freePreviewContent ?? null),
          bannerImageUrl:
            params.patch.bannerImageUrl !== undefined
              ? params.patch.bannerImageUrl
              : (existing.draftData.bannerImageUrl ??
                existing.draftData.media?.bannerImageUrl ??
                null),
          overviewYoutubeUrl:
            params.patch.overviewYoutubeUrl !== undefined
              ? params.patch.overviewYoutubeUrl
              : params.patch.promoVideoUrl !== undefined
                ? params.patch.promoVideoUrl
                : params.patch.youtubePreviewUrl !== undefined
                  ? params.patch.youtubePreviewUrl
                  : (existing.draftData.overviewYoutubeUrl ??
                    existing.draftData.promoVideoUrl ??
                    existing.draftData.youtubePreviewUrl ??
                    existing.draftData.media?.promoVideoUrl ??
                    null),
          promoVideoUrl:
            params.patch.overviewYoutubeUrl !== undefined
              ? params.patch.overviewYoutubeUrl
              : params.patch.promoVideoUrl !== undefined
                ? params.patch.promoVideoUrl
                : params.patch.youtubePreviewUrl !== undefined
                  ? params.patch.youtubePreviewUrl
                  : (existing.draftData.promoVideoUrl ??
                    existing.draftData.overviewYoutubeUrl ??
                    existing.draftData.youtubePreviewUrl ??
                    existing.draftData.media?.promoVideoUrl ??
                    null),
          youtubePreviewUrl:
            params.patch.youtubePreviewUrl !== undefined
              ? params.patch.youtubePreviewUrl
              : params.patch.overviewYoutubeUrl !== undefined
                ? params.patch.overviewYoutubeUrl
                : params.patch.promoVideoUrl !== undefined
                  ? params.patch.promoVideoUrl
                  : (existing.draftData.youtubePreviewUrl ??
                    existing.draftData.overviewYoutubeUrl ??
                    existing.draftData.promoVideoUrl ??
                    null),
          studentGuideYoutubeUrl:
            params.patch.studentGuideYoutubeUrl !== undefined
              ? params.patch.studentGuideYoutubeUrl
              : params.patch.studentGuideVideoUrl !== undefined
                ? params.patch.studentGuideVideoUrl
                : (existing.draftData.studentGuideYoutubeUrl ??
                  existing.draftData.studentGuideVideoUrl ??
                  existing.draftData.media?.studentGuideVideoUrl ??
                  null),
          studentGuideVideoUrl:
            params.patch.studentGuideVideoUrl !== undefined
              ? params.patch.studentGuideVideoUrl
              : params.patch.studentGuideYoutubeUrl !== undefined
                ? params.patch.studentGuideYoutubeUrl
                : (existing.draftData.studentGuideVideoUrl ??
                  existing.draftData.studentGuideYoutubeUrl ??
                  existing.draftData.media?.studentGuideVideoUrl ??
                  null),
          highlights: params.patch.highlights ?? existing.draftData.highlights,
          academic: {
            ...existing.draftData.academic,
            durationMonths:
              params.patch.durationMonths !== undefined
                ? params.patch.durationMonths
                : existing.draftData.academic.durationMonths,
            durationLabel:
              params.patch.durationLabel !== undefined
                ? params.patch.durationLabel
                : existing.draftData.academic.durationLabel,
          },
          digitalAccess:
            params.patch.digitalAccess ?? existing.draftData.digitalAccess,
          policies: params.patch.policies ?? existing.draftData.policies,
          career: params.patch.career ?? existing.draftData.career,
          faqs: params.patch.faqs ?? existing.draftData.faqs,
          media: params.patch.media
            ? params.patch.media
            : {
                ...existing.draftData.media,
                promoVideoUrl:
                  params.patch.overviewYoutubeUrl !== undefined
                    ? params.patch.overviewYoutubeUrl
                    : params.patch.promoVideoUrl !== undefined
                      ? params.patch.promoVideoUrl
                      : params.patch.youtubePreviewUrl !== undefined
                        ? params.patch.youtubePreviewUrl
                        : existing.draftData.media.promoVideoUrl,
                bannerImageUrl:
                  params.patch.bannerImageUrl !== undefined
                    ? params.patch.bannerImageUrl
                    : (existing.draftData.media.bannerImageUrl ?? null),
                studentGuideVideoUrl:
                  params.patch.studentGuideYoutubeUrl !== undefined
                    ? params.patch.studentGuideYoutubeUrl
                    : params.patch.studentGuideVideoUrl !== undefined
                      ? params.patch.studentGuideVideoUrl
                      : (existing.draftData.media.studentGuideVideoUrl ?? null),
              },
          seo: params.patch.seo
            ? {
                ...existing.draftData.seo,
                ...params.patch.seo,
              }
            : existing.draftData.seo,
          verification: {
            ...existing.draftData.verification,
            contentApprovalStatus:
              params.patch.contentCompleteness ??
              existing.draftData.verification.contentApprovalStatus,
            sourceReference:
              params.patch.sourceReference !== undefined
                ? params.patch.sourceReference
                : existing.draftData.verification.sourceReference,
            lastUpdated: params.now.toISOString().slice(0, 10),
          },
        };

        const nextDraftVersion = existing.draftVersionNumber + 1;
        const nextCompleteness =
          params.patch.contentCompleteness ?? existing.contentCompleteness;

        await tx
          .update(courses)
          .set({
            name: nextDraft.name,
            fullForm: nextDraft.fullForm,
            slug: nextSlug,
            courseType: nextDraft.courseType,
            categoryId: nextCategoryId,
            level: nextDraft.level,
            aiPowered: nextDraft.aiPowered,
            featured: nextDraft.featured,
            displayOrder: nextDraft.displayOrder,
            contentCompleteness: nextCompleteness,
            draftVersionNumber: nextDraftVersion,
            draftData: nextDraft,
            lockVersion: existing.lockVersion + 1,
            updatedByUserId: params.actorUserId,
            updatedAt: params.now,
          })
          .where(eq(courses.id, existing.id));

        await tx.insert(courseVersions).values({
          courseId: existing.id,
          versionNumber: nextDraftVersion,
          status: existing.status,
          changeSummary: params.changeSummary,
          snapshot: nextDraft,
          createdByUserId: params.actorUserId,
          createdAt: params.now,
        });

        const detail = await loadCourseDetailTx(tx, existing.id);
        if (!detail) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found after update.',
            404
          );
        }

        if (params.onAudit) {
          await params.onAudit(detail, { slugChanged }, tx);
        }
        return detail;
      });
    },

    async duplicateCourse(params) {
      return db.transaction(async (tx) => {
        const source = await loadCourseDetailTx(tx, params.sourceCourseId);
        if (!source) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Source course to duplicate was not found.',
            404
          );
        }

        const dupCode = await tx
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.courseCode, params.newCourseCode))
          .limit(1);
        if (dupCode.length > 0) {
          throw new CourseRepositoryError(
            'COURSE_CODE_EXISTS',
            `Course code ${params.newCourseCode} already exists.`,
            409
          );
        }

        const dupSlug = await tx
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.slug, params.newSlug))
          .limit(1);
        if (dupSlug.length > 0) {
          throw new CourseRepositoryError(
            'COURSE_SLUG_EXISTS',
            `Course slug "${params.newSlug}" already exists.`,
            409
          );
        }

        const clonedDraft: CourseStructuredContent = {
          ...source.draftData,
          courseCode: params.newCourseCode,
          name: params.newName,
          slug: params.newSlug,
          legacySlugs: [],
          featured: false,
          seo: {
            ...source.draftData.seo,
            canonicalUrl: `/courses/${params.newSlug}`,
          },
          verification: {
            ...source.draftData.verification,
            publicationMode: 'draft_hidden',
            lastUpdated: params.now.toISOString().slice(0, 10),
          },
        };

        const [inserted] = await tx
          .insert(courses)
          .values({
            courseCode: params.newCourseCode,
            slug: params.newSlug,
            legacySlugs: [],
            name: params.newName,
            fullForm: source.fullForm,
            courseType: source.courseType,
            categoryId: source.categoryId,
            level: source.level,
            aiPowered: source.aiPowered,
            featured: false,
            displayOrder: source.displayOrder + 1,
            status: 'draft',
            contentCompleteness: source.contentCompleteness,
            draftVersionNumber: 1,
            publishedVersionNumber: null,
            draftData: clonedDraft,
            publishedData: null,
            lockVersion: 1,
            createdByUserId: params.actorUserId,
            updatedByUserId: params.actorUserId,
            createdAt: params.now,
            updatedAt: params.now,
          })
          .returning();

        if (!inserted) {
          throw new CourseRepositoryError(
            'DUPLICATE_FAILED',
            'Could not duplicate course.',
            409
          );
        }

        await tx.insert(courseVersions).values({
          courseId: inserted.id,
          versionNumber: 1,
          status: 'draft',
          changeSummary: `Duplicated from ${source.courseCode} (${source.slug}) as draft.`,
          snapshot: clonedDraft,
          createdByUserId: params.actorUserId,
          createdAt: params.now,
        });

        const detail = mapCourseRowToDetail(inserted, source.categoryLabel, []);
        if (params.onAudit) {
          await params.onAudit(detail, tx);
        }
        return detail;
      });
    },

    async publishCourse(params) {
      return db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(courses)
          .where(eq(courses.id, params.courseId))
          .limit(1);
        const existing = rows[0];
        if (!existing) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found.',
            404
          );
        }

        if (existing.status === 'discontinued') {
          throw new CourseRepositoryError(
            'COURSE_DISCONTINUED',
            'Discontinued courses cannot be directly published without restoring a new draft.',
            409
          );
        }

        const previousStatus = existing.status;
        const nextVersion = existing.draftVersionNumber + 1;
        const publishedSnapshot: CourseStructuredContent = {
          ...existing.draftData,
          verification: {
            ...existing.draftData.verification,
            publicationMode:
              existing.contentCompleteness === 'owner_verified'
                ? 'published_full'
                : 'published_catalogue_only',
            lastUpdated: params.now.toISOString().slice(0, 10),
          },
        };

        await tx
          .update(courses)
          .set({
            status: 'published',
            draftVersionNumber: nextVersion,
            publishedVersionNumber: nextVersion,
            draftData: publishedSnapshot,
            publishedData: publishedSnapshot,
            lockVersion: existing.lockVersion + 1,
            publishedAt: params.now,
            archivedAt: null,
            updatedByUserId: params.actorUserId,
            updatedAt: params.now,
          })
          .where(eq(courses.id, existing.id));

        await tx.insert(courseVersions).values({
          courseId: existing.id,
          versionNumber: nextVersion,
          status: 'published',
          changeSummary: params.changeSummary,
          snapshot: publishedSnapshot,
          createdByUserId: params.actorUserId,
          publishedByUserId: params.actorUserId,
          createdAt: params.now,
          publishedAt: params.now,
        });

        const detail = await loadCourseDetailTx(tx, existing.id);
        if (!detail) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found after publish.',
            404
          );
        }

        if (params.onAudit) {
          await params.onAudit(detail, previousStatus, tx);
        }
        return detail;
      });
    },

    async unpublishCourse(params) {
      return db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(courses)
          .where(eq(courses.id, params.courseId))
          .limit(1);
        const existing = rows[0];
        if (!existing) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found.',
            404
          );
        }

        const previousStatus = existing.status;
        const nextVersion = existing.draftVersionNumber + 1;

        await tx
          .update(courses)
          .set({
            status: 'unpublished',
            draftVersionNumber: nextVersion,
            lockVersion: existing.lockVersion + 1,
            updatedByUserId: params.actorUserId,
            updatedAt: params.now,
          })
          .where(eq(courses.id, existing.id));

        await tx.insert(courseVersions).values({
          courseId: existing.id,
          versionNumber: nextVersion,
          status: 'unpublished',
          changeSummary: `Unpublished from public website: ${params.reason}`,
          snapshot: existing.draftData,
          createdByUserId: params.actorUserId,
          createdAt: params.now,
        });

        const detail = await loadCourseDetailTx(tx, existing.id);
        if (!detail) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found after unpublish.',
            404
          );
        }

        if (params.onAudit) {
          await params.onAudit(detail, previousStatus, tx);
        }
        return detail;
      });
    },

    async archiveCourse(params) {
      return db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(courses)
          .where(eq(courses.id, params.courseId))
          .limit(1);
        const existing = rows[0];
        if (!existing) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found.',
            404
          );
        }

        const previousStatus = existing.status;
        const nextVersion = existing.draftVersionNumber + 1;

        await tx
          .update(courses)
          .set({
            status: params.nextStatus,
            featured: false,
            draftVersionNumber: nextVersion,
            lockVersion: existing.lockVersion + 1,
            archivedAt: params.now,
            updatedByUserId: params.actorUserId,
            updatedAt: params.now,
          })
          .where(eq(courses.id, existing.id));

        await tx.insert(courseVersions).values({
          courseId: existing.id,
          versionNumber: nextVersion,
          status: params.nextStatus,
          changeSummary: `Status changed to ${params.nextStatus}: ${params.reason}`,
          snapshot: existing.draftData,
          createdByUserId: params.actorUserId,
          createdAt: params.now,
        });

        const detail = await loadCourseDetailTx(tx, existing.id);
        if (!detail) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found after archive.',
            404
          );
        }

        if (params.onAudit) {
          await params.onAudit(detail, previousStatus, tx);
        }
        return detail;
      });
    },

    async updateCoursePricing(params) {
      return db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(courses)
          .where(eq(courses.id, params.courseId))
          .limit(1);
        const existing = rows[0];
        if (!existing) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found.',
            404
          );
        }

        if (
          params.expectedLockVersion !== undefined &&
          existing.lockVersion !== params.expectedLockVersion
        ) {
          throw new CourseRepositoryError(
            'CONFLICT_STALE_VERSION',
            'Course pricing was modified by another administrator. Refresh before saving.',
            409
          );
        }

        const prevCommercial = existing.draftData.commercial;
        const nextCommercial = {
          pricingType: params.pricingType,
          currency: 'INR' as const,
          onlineCourseFeeInr: params.onlineCourseFeeInr,
          listFeeInr: params.listFeeInr,
          promotionalFeeInr: params.promotionalFeeInr,
          discountLabel: params.discountLabel,
          discountValidFrom: params.discountValidFrom,
          discountValidUntil: params.discountValidUntil,
          effectiveFrom: params.effectiveFrom ?? params.now.toISOString(),
          installmentNote: params.installmentNote,
          existingStudentProtectionNote: EXISTING_STUDENT_PROTECTION_NOTE,
          optionalClassroom: params.optionalClassroom,
          paymentTerms: params.paymentTerms,
        };

        const nextDraft: CourseStructuredContent = {
          ...existing.draftData,
          commercial: nextCommercial,
          verification: {
            ...existing.draftData.verification,
            feeVerificationStatus:
              params.feeVerificationStatus ??
              existing.draftData.verification.feeVerificationStatus,
            lastUpdated: params.now.toISOString().slice(0, 10),
          },
        };

        const nextVersion = existing.draftVersionNumber + 1;

        await tx
          .update(courses)
          .set({
            draftVersionNumber: nextVersion,
            draftData: nextDraft,
            lockVersion: existing.lockVersion + 1,
            updatedByUserId: params.actorUserId,
            updatedAt: params.now,
          })
          .where(eq(courses.id, existing.id));

        const [historyRow] = await tx
          .insert(coursePriceHistory)
          .values({
            courseId: existing.id,
            pricingType: params.pricingType,
            currency: 'INR',
            previousOnlineFeeInr: prevCommercial.onlineCourseFeeInr,
            newOnlineFeeInr: params.onlineCourseFeeInr,
            previousClassroomFeeInr:
              prevCommercial.optionalClassroom?.totalClassroomFeeInr ?? null,
            newClassroomFeeInr:
              params.optionalClassroom?.totalClassroomFeeInr ?? null,
            previousPromotionalFeeInr: prevCommercial.promotionalFeeInr,
            newPromotionalFeeInr: params.promotionalFeeInr,
            previousListFeeInr: prevCommercial.listFeeInr,
            newListFeeInr: params.listFeeInr,
            discountLabel: params.discountLabel,
            discountValidFrom: params.discountValidFrom
              ? new Date(params.discountValidFrom)
              : null,
            discountValidUntil: params.discountValidUntil
              ? new Date(params.discountValidUntil)
              : null,
            effectiveAt: params.effectiveFrom
              ? new Date(params.effectiveFrom)
              : params.now,
            reason: params.reason,
            isPublishedSnapshot: false,
            changedByUserId: params.actorUserId,
            createdAt: params.now,
          })
          .returning();

        if (!historyRow) {
          throw new CourseRepositoryError(
            'PRICE_HISTORY_FAILED',
            'Failed to append commercial price history entry.',
            409
          );
        }

        await tx.insert(courseVersions).values({
          courseId: existing.id,
          versionNumber: nextVersion,
          status: existing.status,
          changeSummary: `Pricing draft updated: ${params.reason}`,
          snapshot: nextDraft,
          createdByUserId: params.actorUserId,
          createdAt: params.now,
        });

        const detail = await loadCourseDetailTx(tx, existing.id);
        if (!detail) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found after pricing update.',
            404
          );
        }

        const actorRow = await tx
          .select({ email: adminUsers.email })
          .from(adminUsers)
          .where(eq(adminUsers.id, params.actorUserId))
          .limit(1);

        const priceHistoryEntry: AdminPriceHistoryEntry = {
          id: historyRow.id,
          courseId: historyRow.courseId,
          pricingType: historyRow.pricingType,
          currency: historyRow.currency,
          previousOnlineFeeInr: historyRow.previousOnlineFeeInr,
          newOnlineFeeInr: historyRow.newOnlineFeeInr,
          previousClassroomFeeInr: historyRow.previousClassroomFeeInr,
          newClassroomFeeInr: historyRow.newClassroomFeeInr,
          previousPromotionalFeeInr: historyRow.previousPromotionalFeeInr,
          newPromotionalFeeInr: historyRow.newPromotionalFeeInr,
          previousListFeeInr: historyRow.previousListFeeInr,
          newListFeeInr: historyRow.newListFeeInr,
          discountLabel: historyRow.discountLabel,
          discountValidFrom: historyRow.discountValidFrom
            ? historyRow.discountValidFrom.toISOString()
            : null,
          discountValidUntil: historyRow.discountValidUntil
            ? historyRow.discountValidUntil.toISOString()
            : null,
          effectiveAt: historyRow.effectiveAt.toISOString(),
          reason: historyRow.reason,
          isPublishedSnapshot: historyRow.isPublishedSnapshot,
          changedByUserId: historyRow.changedByUserId,
          changedByEmail: actorRow[0]?.email ?? null,
          createdAt: historyRow.createdAt.toISOString(),
        };

        if (params.onAudit) {
          await params.onAudit(detail, priceHistoryEntry, tx);
        }

        return { course: detail, priceHistoryEntry };
      });
    },

    async listCoursePriceHistory(
      courseId: string
    ): Promise<readonly AdminPriceHistoryEntry[]> {
      const rows = await db
        .select({
          history: coursePriceHistory,
          email: adminUsers.email,
        })
        .from(coursePriceHistory)
        .leftJoin(adminUsers, eq(coursePriceHistory.changedByUserId, adminUsers.id))
        .where(eq(coursePriceHistory.courseId, courseId))
        .orderBy(desc(coursePriceHistory.createdAt));

      return rows.map(({ history, email }) => ({
        id: history.id,
        courseId: history.courseId,
        pricingType: history.pricingType,
        currency: history.currency,
        previousOnlineFeeInr: history.previousOnlineFeeInr,
        newOnlineFeeInr: history.newOnlineFeeInr,
        previousClassroomFeeInr: history.previousClassroomFeeInr,
        newClassroomFeeInr: history.newClassroomFeeInr,
        previousPromotionalFeeInr: history.previousPromotionalFeeInr,
        newPromotionalFeeInr: history.newPromotionalFeeInr,
        previousListFeeInr: history.previousListFeeInr,
        newListFeeInr: history.newListFeeInr,
        discountLabel: history.discountLabel,
        discountValidFrom: history.discountValidFrom
          ? history.discountValidFrom.toISOString()
          : null,
        discountValidUntil: history.discountValidUntil
          ? history.discountValidUntil.toISOString()
          : null,
        effectiveAt: history.effectiveAt.toISOString(),
        reason: history.reason,
        isPublishedSnapshot: history.isPublishedSnapshot,
        changedByUserId: history.changedByUserId,
        changedByEmail: email ?? null,
        createdAt: history.createdAt.toISOString(),
      }));
    },

    async updateCourseSyllabus(params) {
      return db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(courses)
          .where(eq(courses.id, params.courseId))
          .limit(1);
        const existing = rows[0];
        if (!existing) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found.',
            404
          );
        }

        if (
          params.expectedLockVersion !== undefined &&
          existing.lockVersion !== params.expectedLockVersion
        ) {
          throw new CourseRepositoryError(
            'CONFLICT_STALE_VERSION',
            'Course syllabus was modified by another administrator. Reload before saving.',
            409
          );
        }

        const nextDraft: CourseStructuredContent = {
          ...existing.draftData,
          academic: {
            durationMonths:
              params.durationMonths !== undefined
                ? params.durationMonths
                : existing.draftData.academic.durationMonths,
            durationLabel:
              params.durationLabel !== undefined
                ? params.durationLabel
                : existing.draftData.academic.durationLabel,
            moduleCount: params.modules.length > 0 ? params.modules.length : null,
            modules: params.modules,
            practicalTraining:
              params.practicalTraining ??
              existing.draftData.academic.practicalTraining,
            projects: params.projects ?? existing.draftData.academic.projects,
            aiIntegrationSummary:
              params.aiIntegrationSummary ??
              existing.draftData.academic.aiIntegrationSummary,
            finalCapstone:
              params.finalCapstone !== undefined
                ? params.finalCapstone
                : existing.draftData.academic.finalCapstone,
            learningOutcomes:
              params.learningOutcomes ??
              existing.draftData.academic.learningOutcomes,
          },
          verification: {
            ...existing.draftData.verification,
            syllabusSourceStatus:
              params.syllabusSourceStatus ??
              existing.draftData.verification.syllabusSourceStatus,
            lastUpdated: params.now.toISOString().slice(0, 10),
          },
        };

        const nextVersion = existing.draftVersionNumber + 1;

        await tx
          .update(courses)
          .set({
            draftVersionNumber: nextVersion,
            draftData: nextDraft,
            lockVersion: existing.lockVersion + 1,
            updatedByUserId: params.actorUserId,
            updatedAt: params.now,
          })
          .where(eq(courses.id, existing.id));

        await tx.insert(courseVersions).values({
          courseId: existing.id,
          versionNumber: nextVersion,
          status: existing.status,
          changeSummary: params.changeSummary,
          snapshot: nextDraft,
          createdByUserId: params.actorUserId,
          createdAt: params.now,
        });

        const detail = await loadCourseDetailTx(tx, existing.id);
        if (!detail) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found after syllabus update.',
            404
          );
        }

        if (params.onAudit) {
          await params.onAudit(detail, tx);
        }
        return detail;
      });
    },

    async listCourseVersions(
      courseId: string
    ): Promise<readonly AdminCourseVersionSummary[]> {
      const rows = await db
        .select({
          version: courseVersions,
          email: adminUsers.email,
        })
        .from(courseVersions)
        .leftJoin(adminUsers, eq(courseVersions.createdByUserId, adminUsers.id))
        .where(eq(courseVersions.courseId, courseId))
        .orderBy(desc(courseVersions.versionNumber));

      return rows.map(({ version, email }) => ({
        id: version.id,
        courseId: version.courseId,
        versionNumber: version.versionNumber,
        status: version.status,
        changeSummary: version.changeSummary,
        createdByUserId: version.createdByUserId,
        createdByEmail: email ?? null,
        createdAt: version.createdAt.toISOString(),
        publishedAt: version.publishedAt ? version.publishedAt.toISOString() : null,
      }));
    },

    async getCourseVersionById(
      courseId: string,
      versionId: string
    ): Promise<AdminCourseVersionDetail | null> {
      const rows = await db
        .select({
          version: courseVersions,
          email: adminUsers.email,
        })
        .from(courseVersions)
        .leftJoin(adminUsers, eq(courseVersions.createdByUserId, adminUsers.id))
        .where(
          and(
            eq(courseVersions.courseId, courseId),
            eq(courseVersions.id, versionId)
          )
        )
        .limit(1);

      const hit = rows[0];
      if (!hit) return null;
      return {
        id: hit.version.id,
        courseId: hit.version.courseId,
        versionNumber: hit.version.versionNumber,
        status: hit.version.status,
        changeSummary: hit.version.changeSummary,
        createdByUserId: hit.version.createdByUserId,
        createdByEmail: hit.email ?? null,
        createdAt: hit.version.createdAt.toISOString(),
        publishedAt: hit.version.publishedAt
          ? hit.version.publishedAt.toISOString()
          : null,
        snapshot: hit.version.snapshot,
      };
    },

    async restoreCourseVersion(params) {
      return db.transaction(async (tx) => {
        const courseRows = await tx
          .select()
          .from(courses)
          .where(eq(courses.id, params.courseId))
          .limit(1);
        const existing = courseRows[0];
        if (!existing) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found.',
            404
          );
        }

        const versionRows = await tx
          .select()
          .from(courseVersions)
          .where(
            and(
              eq(courseVersions.courseId, params.courseId),
              eq(courseVersions.id, params.versionId)
            )
          )
          .limit(1);
        const targetVersion = versionRows[0];
        if (!targetVersion) {
          throw new CourseRepositoryError(
            'VERSION_NOT_FOUND',
            'Target version snapshot not found.',
            404
          );
        }

        const restoredSnapshot: CourseStructuredContent = {
          ...targetVersion.snapshot,
          courseCode: existing.courseCode,
          slug: existing.slug,
        };
        const nextVersion = existing.draftVersionNumber + 1;

        await tx
          .update(courses)
          .set({
            name: restoredSnapshot.name,
            fullForm: restoredSnapshot.fullForm,
            draftVersionNumber: nextVersion,
            draftData: restoredSnapshot,
            lockVersion: existing.lockVersion + 1,
            updatedByUserId: params.actorUserId,
            updatedAt: params.now,
          })
          .where(eq(courses.id, existing.id));

        await tx.insert(courseVersions).values({
          courseId: existing.id,
          versionNumber: nextVersion,
          status: existing.status,
          changeSummary: `Restored draft from v${targetVersion.versionNumber}: ${params.changeSummary}`,
          snapshot: restoredSnapshot,
          createdByUserId: params.actorUserId,
          createdAt: params.now,
        });

        const detail = await loadCourseDetailTx(tx, existing.id);
        if (!detail) {
          throw new CourseRepositoryError(
            'COURSE_NOT_FOUND',
            'Course not found after version restore.',
            404
          );
        }

        if (params.onAudit) {
          await params.onAudit(detail, targetVersion.versionNumber, tx);
        }
        return detail;
      });
    },

    async listCategories(): Promise<readonly AdminCourseCategorySummary[]> {
      const cats = await db
        .select()
        .from(courseCategories)
        .orderBy(asc(courseCategories.displayOrder), asc(courseCategories.label));
      const allCourses = await db
        .select({ categoryId: courses.categoryId })
        .from(courses);

      const counts = new Map<string, number>();
      for (const c of allCourses) {
        if (c.categoryId) {
          counts.set(c.categoryId, (counts.get(c.categoryId) ?? 0) + 1);
        }
      }

      return cats.map((cat) => ({
        id: cat.id,
        slug: cat.slug,
        label: cat.label,
        description: cat.description,
        displayOrder: cat.displayOrder,
        isApproved: cat.isApproved,
        courseCount: counts.get(cat.id) ?? 0,
        createdAt: cat.createdAt.toISOString(),
        updatedAt: cat.updatedAt.toISOString(),
      }));
    },

    async createCategory(params) {
      return db.transaction(async (tx) => {
        const dup = await tx
          .select({ id: courseCategories.id })
          .from(courseCategories)
          .where(eq(courseCategories.slug, params.slug))
          .limit(1);
        if (dup.length > 0) {
          throw new CourseRepositoryError(
            'CATEGORY_SLUG_EXISTS',
            `Category slug "${params.slug}" already exists.`,
            409
          );
        }

        const [inserted] = await tx
          .insert(courseCategories)
          .values({
            slug: params.slug,
            label: params.label,
            description: params.description,
            displayOrder: params.displayOrder,
            isApproved: params.isApproved,
            createdByUserId: params.actorUserId,
            updatedByUserId: params.actorUserId,
            createdAt: params.now,
            updatedAt: params.now,
          })
          .returning();

        if (!inserted) {
          throw new CourseRepositoryError(
            'CATEGORY_CREATE_FAILED',
            'Failed to create category.',
            409
          );
        }

        const summary: AdminCourseCategorySummary = {
          id: inserted.id,
          slug: inserted.slug,
          label: inserted.label,
          description: inserted.description,
          displayOrder: inserted.displayOrder,
          isApproved: inserted.isApproved,
          courseCount: 0,
          createdAt: inserted.createdAt.toISOString(),
          updatedAt: inserted.updatedAt.toISOString(),
        };

        if (params.onAudit) {
          await params.onAudit(summary, tx);
        }
        return summary;
      });
    },

    async updateCategory(params) {
      return db.transaction(async (tx) => {
        const existingRows = await tx
          .select()
          .from(courseCategories)
          .where(eq(courseCategories.id, params.categoryId))
          .limit(1);
        const existing = existingRows[0];
        if (!existing) {
          throw new CourseRepositoryError(
            'CATEGORY_NOT_FOUND',
            'Course category not found.',
            404
          );
        }

        if (params.patch.slug && params.patch.slug !== existing.slug) {
          const dup = await tx
            .select({ id: courseCategories.id })
            .from(courseCategories)
            .where(eq(courseCategories.slug, params.patch.slug))
            .limit(1);
          if (dup.length > 0) {
            throw new CourseRepositoryError(
              'CATEGORY_SLUG_EXISTS',
              `Category slug "${params.patch.slug}" already exists.`,
              409
            );
          }
        }

        const [updated] = await tx
          .update(courseCategories)
          .set({
            slug: params.patch.slug ?? existing.slug,
            label: params.patch.label ?? existing.label,
            description:
              params.patch.description !== undefined
                ? params.patch.description
                : existing.description,
            displayOrder: params.patch.displayOrder ?? existing.displayOrder,
            isApproved: params.patch.isApproved ?? existing.isApproved,
            updatedByUserId: params.actorUserId,
            updatedAt: params.now,
          })
          .where(eq(courseCategories.id, existing.id))
          .returning();

        if (!updated) {
          throw new CourseRepositoryError(
            'CATEGORY_NOT_FOUND',
            'Course category not found.',
            404
          );
        }

        const countRows = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(courses)
          .where(eq(courses.categoryId, updated.id));

        const summary: AdminCourseCategorySummary = {
          id: updated.id,
          slug: updated.slug,
          label: updated.label,
          description: updated.description,
          displayOrder: updated.displayOrder,
          isApproved: updated.isApproved,
          courseCount: countRows[0]?.count ?? 0,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        };

        if (params.onAudit) {
          await params.onAudit(summary, tx);
        }
        return summary;
      });
    },

    async listMediaAssets(filter) {
      const conditions = [];
      if (filter?.courseId) {
        conditions.push(eq(courseMediaAssets.courseId, filter.courseId));
      }
      if (filter?.accessClassification) {
        conditions.push(
          eq(courseMediaAssets.accessClassification, filter.accessClassification)
        );
      }
      const rows = await db
        .select()
        .from(courseMediaAssets)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(courseMediaAssets.createdAt));

      return rows.map((row) => ({
        id: row.id,
        courseId: row.courseId,
        moduleNumber: row.moduleNumber,
        assetRole: row.assetRole,
        fileName: row.fileName,
        mimeType: row.mimeType,
        fileSizeBytes: row.fileSizeBytes,
        storageProvider: row.storageProvider,
        storageObjectKey: row.storageObjectKey,
        publicUrl:
          row.accessClassification === 'public_marketing' ? row.publicUrl : null,
        accessClassification: row.accessClassification,
        altText: row.altText,
        uploadedByUserId: row.uploadedByUserId,
        createdAt: row.createdAt.toISOString(),
      }));
    },

    async getMediaAssetById(mediaId: string) {
      const rows = await db
        .select()
        .from(courseMediaAssets)
        .where(eq(courseMediaAssets.id, mediaId))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      return {
        id: row.id,
        courseId: row.courseId,
        moduleNumber: row.moduleNumber,
        assetRole: row.assetRole,
        fileName: row.fileName,
        mimeType: row.mimeType,
        fileSizeBytes: row.fileSizeBytes,
        storageProvider: row.storageProvider,
        storageObjectKey: row.storageObjectKey,
        publicUrl:
          row.accessClassification === 'public_marketing' ? row.publicUrl : null,
        accessClassification: row.accessClassification,
        altText: row.altText,
        uploadedByUserId: row.uploadedByUserId,
        createdAt: row.createdAt.toISOString(),
      };
    },

    async createMediaAssetMetadata(params) {
      return db.transaction(async (tx) => {
        const enforcedPublicUrl =
          params.accessClassification === 'public_marketing'
            ? params.publicUrl
            : null;

        const [inserted] = await tx
          .insert(courseMediaAssets)
          .values({
            courseId: params.courseId,
            moduleNumber: params.moduleNumber,
            assetRole: params.assetRole,
            fileName: params.fileName,
            mimeType: params.mimeType,
            fileSizeBytes: params.fileSizeBytes,
            storageProvider: params.storageProvider,
            storageObjectKey: params.storageObjectKey,
            publicUrl: enforcedPublicUrl,
            accessClassification: params.accessClassification,
            altText: params.altText,
            uploadedByUserId: params.actorUserId,
            createdAt: params.now,
          })
          .returning();

        if (!inserted) {
          throw new CourseRepositoryError(
            'MEDIA_CREATE_FAILED',
            'Failed to register media asset metadata.',
            409
          );
        }

        const summary: AdminMediaAssetSummary = {
          id: inserted.id,
          courseId: inserted.courseId,
          moduleNumber: inserted.moduleNumber,
          assetRole: inserted.assetRole,
          fileName: inserted.fileName,
          mimeType: inserted.mimeType,
          fileSizeBytes: inserted.fileSizeBytes,
          storageProvider: inserted.storageProvider,
          storageObjectKey: inserted.storageObjectKey,
          publicUrl: enforcedPublicUrl,
          accessClassification: inserted.accessClassification,
          altText: inserted.altText,
          uploadedByUserId: inserted.uploadedByUserId,
          createdAt: inserted.createdAt.toISOString(),
        };

        if (params.onAudit) {
          await params.onAudit(summary, tx);
        }
        return summary;
      });
    },

    async listCmsPages() {
      const rows = await db
        .select()
        .from(cmsPages)
        .orderBy(asc(cmsPages.slug));
      return rows.map(mapCmsRowToSummary);
    },

    async getCmsPageById(pageId: string) {
      const rows = await db
        .select()
        .from(cmsPages)
        .where(eq(cmsPages.id, pageId))
        .limit(1);
      return rows[0] ? mapCmsRowToSummary(rows[0]) : null;
    },

    async updateCmsPageDraft(params) {
      return db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(cmsPages)
          .where(eq(cmsPages.id, params.pageId))
          .limit(1);
        const existing = rows[0];
        if (!existing) {
          throw new CourseRepositoryError(
            'CMS_PAGE_NOT_FOUND',
            'CMS page not found.',
            404
          );
        }

        if (
          params.expectedLockVersion !== undefined &&
          existing.lockVersion !== params.expectedLockVersion
        ) {
          throw new CourseRepositoryError(
            'CONFLICT_STALE_VERSION',
            'This CMS page was modified by another administrator. Reload before saving.',
            409
          );
        }

        const versionRows = await tx
          .select({ maxV: sql<number>`coalesce(max(${cmsPageVersions.versionNumber}), 0)::int` })
          .from(cmsPageVersions)
          .where(eq(cmsPageVersions.pageId, existing.id));
        const nextVersion = (versionRows[0]?.maxV ?? 0) + 1;

        const [updated] = await tx
          .update(cmsPages)
          .set({
            title: params.title,
            draftContent: params.content,
            lockVersion: existing.lockVersion + 1,
            updatedByUserId: params.actorUserId,
            updatedAt: params.now,
          })
          .where(eq(cmsPages.id, existing.id))
          .returning();

        if (!updated) {
          throw new CourseRepositoryError(
            'CMS_PAGE_NOT_FOUND',
            'CMS page not found after update.',
            404
          );
        }

        await tx.insert(cmsPageVersions).values({
          pageId: existing.id,
          versionNumber: nextVersion,
          status: existing.status,
          changeSummary: params.changeSummary,
          contentSnapshot: params.content,
          createdByUserId: params.actorUserId,
          createdAt: params.now,
        });

        const summary = mapCmsRowToSummary(updated);
        if (params.onAudit) {
          await params.onAudit(summary, tx);
        }
        return summary;
      });
    },

    async publishCmsPage(params) {
      return db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(cmsPages)
          .where(eq(cmsPages.id, params.pageId))
          .limit(1);
        const existing = rows[0];
        if (!existing) {
          throw new CourseRepositoryError(
            'CMS_PAGE_NOT_FOUND',
            'CMS page not found.',
            404
          );
        }

        const previousStatus = existing.status;
        const versionRows = await tx
          .select({ maxV: sql<number>`coalesce(max(${cmsPageVersions.versionNumber}), 0)::int` })
          .from(cmsPageVersions)
          .where(eq(cmsPageVersions.pageId, existing.id));
        const nextVersion = (versionRows[0]?.maxV ?? 0) + 1;

        const [updated] = await tx
          .update(cmsPages)
          .set({
            status: 'published',
            publishedContent: existing.draftContent,
            publishedVersionNumber: nextVersion,
            lockVersion: existing.lockVersion + 1,
            publishedAt: params.now,
            publishedByUserId: params.actorUserId,
            updatedByUserId: params.actorUserId,
            updatedAt: params.now,
          })
          .where(eq(cmsPages.id, existing.id))
          .returning();

        if (!updated) {
          throw new CourseRepositoryError(
            'CMS_PAGE_NOT_FOUND',
            'CMS page not found after publish.',
            404
          );
        }

        await tx.insert(cmsPageVersions).values({
          pageId: existing.id,
          versionNumber: nextVersion,
          status: 'published',
          changeSummary: params.changeSummary,
          contentSnapshot: existing.draftContent,
          createdByUserId: params.actorUserId,
          createdAt: params.now,
          publishedAt: params.now,
        });

        const summary = mapCmsRowToSummary(updated);
        if (params.onAudit) {
          await params.onAudit(summary, previousStatus, tx);
        }
        return summary;
      });
    },

    async unpublishCmsPage(params) {
      return db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(cmsPages)
          .where(eq(cmsPages.id, params.pageId))
          .limit(1);
        const existing = rows[0];
        if (!existing) {
          throw new CourseRepositoryError(
            'CMS_PAGE_NOT_FOUND',
            'CMS page not found.',
            404
          );
        }

        const previousStatus = existing.status;
        const [updated] = await tx
          .update(cmsPages)
          .set({
            status: 'unpublished',
            lockVersion: existing.lockVersion + 1,
            updatedByUserId: params.actorUserId,
            updatedAt: params.now,
          })
          .where(eq(cmsPages.id, existing.id))
          .returning();

        if (!updated) {
          throw new CourseRepositoryError(
            'CMS_PAGE_NOT_FOUND',
            'CMS page not found after unpublish.',
            404
          );
        }

        const summary = mapCmsRowToSummary(updated);
        if (params.onAudit) {
          await params.onAudit(summary, previousStatus, tx);
        }
        return summary;
      });
    },

    async listCmsPageVersions(pageId: string) {
      const rows = await db
        .select()
        .from(cmsPageVersions)
        .where(eq(cmsPageVersions.pageId, pageId))
        .orderBy(desc(cmsPageVersions.versionNumber));

      return rows.map((row) => ({
        id: row.id,
        pageId: row.pageId,
        versionNumber: row.versionNumber,
        status: row.status,
        changeSummary: row.changeSummary,
        contentSnapshot: row.contentSnapshot,
        createdByUserId: row.createdByUserId,
        createdAt: row.createdAt.toISOString(),
        publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      }));
    },

    // PUBLIC WEBSITE READ-ONLY QUERIES — STRICTLY PUBLISHED SNAPSHOTS ONLY
    async listPublishedPublicCourses(): Promise<readonly PublicCourseDto[]> {
      const rows = await db
        .select()
        .from(courses)
        .where(
          and(
            eq(courses.status, 'published'),
            sql`${courses.publishedData} IS NOT NULL`
          )
        )
        .orderBy(asc(courses.displayOrder), asc(courses.name));

      return rows
        .filter((row) => row.publishedData !== null)
        .map((row) => ({
          id: row.id,
          courseCode: row.courseCode,
          slug: row.slug,
          canonicalSlug: row.slug,
          publishedVersionNumber: row.publishedVersionNumber,
          publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
          content: row.publishedData!,
        }));
    },

    async getPublishedPublicCourseBySlug(
      rawSlug: string
    ): Promise<PublicCourseResolutionResult | null> {
      const normalized = rawSlug.trim().toLowerCase();
      if (!normalized) return null;

      const direct = await db
        .select()
        .from(courses)
        .where(
          and(
            eq(courses.slug, normalized),
            eq(courses.status, 'published'),
            sql`${courses.publishedData} IS NOT NULL`
          )
        )
        .limit(1);

      if (direct[0] && direct[0].publishedData) {
        return {
          course: {
            id: direct[0].id,
            courseCode: direct[0].courseCode,
            slug: direct[0].slug,
            canonicalSlug: direct[0].slug,
            publishedVersionNumber: direct[0].publishedVersionNumber,
            publishedAt: direct[0].publishedAt
              ? direct[0].publishedAt.toISOString()
              : null,
            content: direct[0].publishedData,
          },
          matchedViaAlias: false,
          canonicalSlug: direct[0].slug,
        };
      }

      const aliasRows = await db
        .select({ courseId: courseSlugAliases.courseId })
        .from(courseSlugAliases)
        .where(eq(courseSlugAliases.aliasSlug, normalized))
        .limit(1);

      const aliasHit = aliasRows[0];
      if (!aliasHit) return null;

      const targetRows = await db
        .select()
        .from(courses)
        .where(
          and(
            eq(courses.id, aliasHit.courseId),
            eq(courses.status, 'published'),
            sql`${courses.publishedData} IS NOT NULL`
          )
        )
        .limit(1);

      const target = targetRows[0];
      if (!target || !target.publishedData) return null;

      return {
        course: {
          id: target.id,
          courseCode: target.courseCode,
          slug: target.slug,
          canonicalSlug: target.slug,
          publishedVersionNumber: target.publishedVersionNumber,
          publishedAt: target.publishedAt ? target.publishedAt.toISOString() : null,
          content: target.publishedData,
        },
        matchedViaAlias: true,
        canonicalSlug: target.slug,
      };
    },

    async getPublishedPublicCmsPageBySlug(
      rawSlug: string
    ): Promise<PublicCmsPageDto | null> {
      const normalized = rawSlug.trim().toLowerCase();
      if (!normalized) return null;

      const rows = await db
        .select()
        .from(cmsPages)
        .where(
          and(
            eq(cmsPages.slug, normalized),
            eq(cmsPages.status, 'published'),
            sql`${cmsPages.publishedContent} IS NOT NULL`
          )
        )
        .limit(1);

      const row = rows[0];
      if (!row || !row.publishedContent) return null;

      return {
        slug: row.slug,
        title: row.title,
        publishedVersionNumber: row.publishedVersionNumber,
        publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
        content: row.publishedContent,
      };
    },
  };
}

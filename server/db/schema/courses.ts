import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { adminUsers } from './admin.js';

/**
 * EMPOWER EDUCARE — PHASE 2 CENTRAL COURSE MASTER & CMS POSTGRESQL SCHEMA
 *
 * Independent tables inside `empower_master_admin` supporting:
 * - Course Categories (`course_categories`)
 * - Central Course Master (`courses`) with strict Draft vs Published separation
 *   and optimistic concurrency (`lock_version`)
 * - Published Slug Redirect Aliases (`course_slug_aliases`)
 * - Append-Only Price History (`course_price_history`)
 * - Immutable Version Snapshots (`course_versions`)
 * - Provider-Independent Media Metadata (`course_media_assets`) enforcing
 *   read-only student study-material and restricted B2B white-label policies
 * - Structured Website CMS Pages & Versions (`cms_pages`, `cms_page_versions`)
 */

export const courseStatusEnum = pgEnum('course_status', [
  'draft',
  'published',
  'unpublished',
  'archived',
  'discontinued',
]);

export const courseContentCompletenessEnum = pgEnum(
  'course_content_completeness',
  ['owner_verified', 'partial_verified', 'pending_owner_input']
);

export const coursePricingTypeEnum = pgEnum('course_pricing_type', [
  'paid',
  'free',
  'enquiry_only',
]);

export const courseMediaRoleEnum = pgEnum('course_media_role', [
  'thumbnail',
  'banner',
  'gallery',
  'module_resource',
  'pdf_reference',
  'ebook_reference',
  'video_reference',
  'assignment_attachment',
  'project_resource',
]);

export const mediaAccessClassificationEnum = pgEnum(
  'media_access_classification',
  ['public_marketing', 'enrolled_student_readonly', 'restricted_b2b_whitelabel']
);

export const cmsPageStatusEnum = pgEnum('cms_page_status', [
  'draft',
  'published',
  'unpublished',
]);

export type CourseStatus = (typeof courseStatusEnum.enumValues)[number];
export type CourseContentCompleteness =
  (typeof courseContentCompletenessEnum.enumValues)[number];
export type CoursePricingType = (typeof coursePricingTypeEnum.enumValues)[number];
export type CourseMediaRole = (typeof courseMediaRoleEnum.enumValues)[number];
export type MediaAccessClassification =
  (typeof mediaAccessClassificationEnum.enumValues)[number];
export type CmsPageStatus = (typeof cmsPageStatusEnum.enumValues)[number];

// -----------------------------------------------------------------------------
// STRUCTURED JSONB DOCUMENT CONTRACTS
// -----------------------------------------------------------------------------

export interface CourseTopicGroupDoc {
  readonly topicTitle: string;
  readonly subtopics: readonly string[];
}

export interface CourseModuleDoc {
  readonly moduleNumber: number;
  readonly title: string;
  readonly description: string | null;
  readonly topics: readonly string[];
  readonly topicGroups: readonly CourseTopicGroupDoc[];
  readonly practicalFocus: string | null;
  readonly practicalTraining: readonly string[];
  readonly projectsAndAssignments: readonly string[];
  readonly aiIntegration: readonly string[];
  readonly learningOutcomes: readonly string[];
  readonly durationNote: string | null;
}

export interface CourseClassroomFeeDoc {
  readonly available: boolean | null;
  readonly strictlyOptional: true;
  readonly campusLocation: string | null;
  readonly durationMonths: number | null;
  readonly installmentAmountInr: number | null;
  readonly installmentCount: number | null;
  readonly totalClassroomFeeInr: number | null;
  readonly combinedTotalInr: number | null;
  readonly paymentTermsNote: string | null;
}

export interface CourseCommercialDoc {
  readonly pricingType: CoursePricingType;
  readonly currency: 'INR';
  readonly onlineCourseFeeInr: number | null;
  readonly listFeeInr: number | null;
  readonly promotionalFeeInr: number | null;
  readonly discountLabel: string | null;
  readonly discountValidFrom: string | null;
  readonly discountValidUntil: string | null;
  readonly effectiveFrom: string | null;
  readonly installmentNote: string | null;
  readonly existingStudentProtectionNote: string;
  readonly optionalClassroom: CourseClassroomFeeDoc | null;
  readonly paymentTerms: string | null;
}

export interface CourseDigitalAccessDoc {
  readonly totalAccessMonths: number | null;
  readonly additionalAccessMonths: number | null;
  readonly accessPlatform: string | null;
  readonly androidAppAvailable: boolean | null;
  readonly webAccessAvailable: boolean | null;
  readonly accessSummaryNote: string | null;
}

export interface CourseStudyMaterialPolicyDoc {
  readonly eligibleEnrolledStudentsOnly: true;
  readonly entitlementAndValidityRestricted: true;
  readonly separateAuthenticatedStudentSystem: true;
  readonly deliveryMode: 'read_only_viewer';
  readonly publicDownloadAllowed: false;
  readonly exposeGoogleDriveMasterLinks: false;
  readonly whiteLabelIncludedForNormalStudents: false;
  readonly whiteLabelRestrictedToAuthorizedB2BPartners: true;
  readonly studentAccessPolicyNote: string;
  readonly whiteLabelPolicyNote: string;
}

export interface CourseLearningPackageDoc {
  readonly learningMethodology: readonly string[];
  readonly practicalLearningStructure: string | null;
  readonly recordedVideos: boolean | null;
  readonly ebooksReadOnly: boolean | null;
  readonly pptsReadOnly: boolean | null;
  readonly assignments: boolean | null;
  readonly assessments: string | null;
  readonly practicalExercises: string | null;
  readonly finalPracticalExamination: string | null;
  readonly certificationRequirements: readonly string[];
  readonly certificateEligibility: string | null;
  readonly studyMaterialPolicy: CourseStudyMaterialPolicyDoc;
}

export interface CoursePoliciesDoc {
  readonly digitalAccessValidityPolicy: string | null;
  readonly additionalAccessPolicy: string | null;
  readonly classroomTrainingConditions: string | null;
  readonly supportAndDoubtClearing: string | null;
  readonly assessmentAndCertificationConditions: string | null;
  readonly refundOrCancellationPolicy: string | null;
}

export interface CourseCareerDoc {
  readonly targetAudience: readonly string[];
  readonly eligibility: string | null;
  readonly potentialCareerRoles: readonly string[];
  readonly careerPreparation: readonly string[];
  readonly placementDisclaimer: string | null;
}

export interface CourseFaqDoc {
  readonly question: string;
  readonly answer: string;
}

export interface CourseMediaSelectionDoc {
  readonly thumbnailMediaId: string | null;
  readonly bannerMediaId: string | null;
  readonly galleryMediaIds: readonly string[];
  readonly promoVideoUrl: string | null;
  readonly bannerImageUrl?: string | null;
  readonly studentGuideVideoUrl?: string | null;
}

export interface CourseSeoDoc {
  readonly title: string | null;
  readonly description: string | null;
  readonly canonicalUrl: string | null;
  readonly ogImageUrl: string | null;
}

export interface CourseVerificationDoc {
  readonly syllabusSourceStatus: CourseContentCompleteness;
  readonly feeVerificationStatus: CourseContentCompleteness;
  readonly durationVerificationStatus: CourseContentCompleteness;
  readonly contentApprovalStatus: CourseContentCompleteness;
  readonly publicationMode:
    | 'published_full'
    | 'published_catalogue_only'
    | 'draft_hidden';
  readonly sourceReference: string | null;
  readonly lastUpdated: string;
}

/**
 * Full structured course content snapshot stored in `courses.draft_data`,
 * `courses.published_data`, and `course_versions.snapshot`.
 */
export interface CourseStructuredContent {
  readonly courseCode: string;
  readonly eduOsCourseId: string | null;
  readonly internalCode: string | null;
  readonly name: string;
  readonly fullForm: string | null;
  readonly slug: string;
  readonly legacySlugs: readonly string[];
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
  readonly highlights: readonly string[];
  readonly academic: {
    readonly durationMonths: number | null;
    readonly durationLabel: string | null;
    readonly moduleCount: number | null;
    readonly modules: readonly CourseModuleDoc[];
    readonly practicalTraining: readonly string[];
    readonly projects: readonly string[];
    readonly aiIntegrationSummary: readonly string[];
    readonly finalCapstone: string | null;
    readonly learningOutcomes: readonly string[];
  };
  readonly commercial: CourseCommercialDoc;
  readonly digitalAccess: CourseDigitalAccessDoc;
  readonly learningPackage: CourseLearningPackageDoc;
  readonly policies: CoursePoliciesDoc;
  readonly career: CourseCareerDoc;
  readonly faqs: readonly CourseFaqDoc[];
  readonly media: CourseMediaSelectionDoc;
  readonly seo: CourseSeoDoc;
  readonly verification: CourseVerificationDoc;
}

export interface CmsSectionBlock {
  readonly sectionKey: string;
  readonly heading: string;
  readonly subheading: string | null;
  readonly body: string;
  readonly ctaLabel: string | null;
  readonly ctaPath: string | null;
  readonly visible: boolean;
  readonly items: readonly {
    readonly title: string;
    readonly detail: string;
    readonly badge?: string | null;
  }[];
}

export interface CmsPageContent {
  readonly heroEyebrow: string | null;
  readonly heroTitle: string;
  readonly heroSubtitle: string | null;
  readonly primaryCtaLabel: string | null;
  readonly primaryCtaPath: string | null;
  readonly secondaryCtaLabel: string | null;
  readonly secondaryCtaPath: string | null;
  readonly bannerNotice: string | null;
  readonly seoTitle: string | null;
  readonly seoDescription: string | null;
  readonly sections: readonly CmsSectionBlock[];
}

// -----------------------------------------------------------------------------
// TABLE 1: `course_categories`
// -----------------------------------------------------------------------------

export const courseCategories = pgTable(
  'course_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: varchar('slug', { length: 120 }).notNull(),
    label: varchar('label', { length: 140 }).notNull(),
    description: text('description'),
    displayOrder: integer('display_order').notNull().default(0),
    isApproved: boolean('is_approved').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    updatedByUserId: uuid('updated_by_user_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    uniqueIndex('course_categories_slug_uidx').on(table.slug),
    index('course_categories_order_idx').on(table.displayOrder),
  ]
);

// -----------------------------------------------------------------------------
// TABLE 2: `courses`
// -----------------------------------------------------------------------------

export const courses = pgTable(
  'courses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    courseCode: varchar('course_code', { length: 40 }).notNull(),
    eduOsCourseId: varchar('edu_os_course_id', { length: 80 }),
    slug: varchar('slug', { length: 160 }).notNull(),
    legacySlugs: jsonb('legacy_slugs')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    name: varchar('name', { length: 220 }).notNull(),
    fullForm: varchar('full_form', { length: 320 }),
    courseType: varchar('course_type', { length: 64 }),
    categoryId: uuid('category_id').references(() => courseCategories.id, {
      onDelete: 'set null',
    }),
    level: varchar('level', { length: 64 }),
    aiPowered: boolean('ai_powered'),
    featured: boolean('featured').notNull().default(false),
    displayOrder: integer('display_order').notNull().default(999),
    status: courseStatusEnum('status').notNull().default('draft'),
    contentCompleteness: courseContentCompletenessEnum('content_completeness')
      .notNull()
      .default('pending_owner_input'),
    draftVersionNumber: integer('draft_version_number').notNull().default(1),
    publishedVersionNumber: integer('published_version_number'),
    draftData: jsonb('draft_data').$type<CourseStructuredContent>().notNull(),
    publishedData: jsonb('published_data').$type<CourseStructuredContent | null>(),
    lockVersion: integer('lock_version').notNull().default(1),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    updatedByUserId: uuid('updated_by_user_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    uniqueIndex('courses_course_code_uidx').on(table.courseCode),
    uniqueIndex('courses_slug_uidx').on(table.slug),
    index('courses_status_idx').on(table.status),
    index('courses_category_idx').on(table.categoryId),
    index('courses_display_order_idx').on(table.displayOrder),
    index('courses_featured_idx').on(table.featured),
    check('courses_lock_version_positive_chk', sql`${table.lockVersion} >= 1`),
    check(
      'courses_published_requires_snapshot_chk',
      sql`${table.status} <> 'published' OR ${table.publishedData} IS NOT NULL`
    ),
  ]
);

// -----------------------------------------------------------------------------
// TABLE 3: `course_slug_aliases`
// -----------------------------------------------------------------------------

export const courseSlugAliases = pgTable(
  'course_slug_aliases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    aliasSlug: varchar('alias_slug', { length: 160 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('course_slug_aliases_alias_slug_uidx').on(table.aliasSlug),
    index('course_slug_aliases_course_id_idx').on(table.courseId),
  ]
);

// -----------------------------------------------------------------------------
// TABLE 4: `course_price_history` (APPEND-ONLY COMMERCIAL LEDGER)
// -----------------------------------------------------------------------------

export const coursePriceHistory = pgTable(
  'course_price_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
    pricingType: coursePricingTypeEnum('pricing_type').notNull().default('enquiry_only'),
    currency: varchar('currency', { length: 8 }).notNull().default('INR'),
    previousOnlineFeeInr: integer('previous_online_fee_inr'),
    newOnlineFeeInr: integer('new_online_fee_inr'),
    previousClassroomFeeInr: integer('previous_classroom_fee_inr'),
    newClassroomFeeInr: integer('new_classroom_fee_inr'),
    previousPromotionalFeeInr: integer('previous_promotional_fee_inr'),
    newPromotionalFeeInr: integer('new_promotional_fee_inr'),
    previousListFeeInr: integer('previous_list_fee_inr'),
    newListFeeInr: integer('new_list_fee_inr'),
    discountLabel: varchar('discount_label', { length: 120 }),
    discountValidFrom: timestamp('discount_valid_from', { withTimezone: true }),
    discountValidUntil: timestamp('discount_valid_until', { withTimezone: true }),
    effectiveAt: timestamp('effective_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    reason: text('reason').notNull(),
    isPublishedSnapshot: boolean('is_published_snapshot').notNull().default(false),
    changedByUserId: uuid('changed_by_user_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('course_price_history_course_id_idx').on(table.courseId),
    index('course_price_history_effective_at_idx').on(table.effectiveAt),
    check(
      'course_price_history_fees_non_negative_chk',
      sql`(${table.newOnlineFeeInr} IS NULL OR ${table.newOnlineFeeInr} >= 0) AND (${table.newClassroomFeeInr} IS NULL OR ${table.newClassroomFeeInr} >= 0) AND (${table.newPromotionalFeeInr} IS NULL OR ${table.newPromotionalFeeInr} >= 0) AND (${table.newListFeeInr} IS NULL OR ${table.newListFeeInr} >= 0)`
    ),
  ]
);

// -----------------------------------------------------------------------------
// TABLE 5: `course_versions` (IMMUTABLE SNAPSHOT HISTORY)
// -----------------------------------------------------------------------------

export const courseVersions = pgTable(
  'course_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: courseStatusEnum('status').notNull(),
    changeSummary: text('change_summary').notNull(),
    snapshot: jsonb('snapshot').$type<CourseStructuredContent>().notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    publishedByUserId: uuid('published_by_user_id').references(
      () => adminUsers.id,
      { onDelete: 'set null' }
    ),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('course_versions_course_version_uidx').on(
      table.courseId,
      table.versionNumber
    ),
    index('course_versions_course_id_idx').on(table.courseId),
  ]
);

// -----------------------------------------------------------------------------
// TABLE 6: `course_media_assets` (PROVIDER-INDEPENDENT MEDIA METADATA)
// -----------------------------------------------------------------------------

export const courseMediaAssets = pgTable(
  'course_media_assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id').references(() => courses.id, {
      onDelete: 'set null',
    }),
    moduleNumber: integer('module_number'),
    assetRole: courseMediaRoleEnum('asset_role').notNull(),
    fileName: varchar('file_name', { length: 240 }).notNull(),
    mimeType: varchar('mime_type', { length: 120 }).notNull(),
    fileSizeBytes: bigint('file_size_bytes', { mode: 'number' }).notNull(),
    storageProvider: varchar('storage_provider', { length: 64 }).notNull(),
    storageObjectKey: varchar('storage_object_key', { length: 512 }).notNull(),
    /** MUST remain NULL for enrolled_student_readonly and restricted_b2b_whitelabel assets. */
    publicUrl: text('public_url'),
    accessClassification: mediaAccessClassificationEnum('access_classification')
      .notNull()
      .default('enrolled_student_readonly'),
    altText: varchar('alt_text', { length: 240 }),
    uploadedByUserId: uuid('uploaded_by_user_id').references(
      () => adminUsers.id,
      { onDelete: 'set null' }
    ),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('course_media_assets_storage_key_uidx').on(
      table.storageProvider,
      table.storageObjectKey
    ),
    index('course_media_assets_course_id_idx').on(table.courseId),
    index('course_media_assets_access_idx').on(table.accessClassification),
    check(
      'course_media_assets_size_positive_chk',
      sql`${table.fileSizeBytes} > 0`
    ),
    // Database-level protection: restricted study materials & B2B white-label files can NEVER have a public URL.
    check(
      'course_media_assets_private_no_public_url_chk',
      sql`${table.accessClassification} = 'public_marketing' OR ${table.publicUrl} IS NULL`
    ),
  ]
);

// -----------------------------------------------------------------------------
// TABLE 7: `cms_pages`
// -----------------------------------------------------------------------------

export const cmsPages = pgTable(
  'cms_pages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: varchar('slug', { length: 64 }).notNull(),
    title: varchar('title', { length: 160 }).notNull(),
    status: cmsPageStatusEnum('status').notNull().default('draft'),
    draftContent: jsonb('draft_content').$type<CmsPageContent>().notNull(),
    publishedContent: jsonb('published_content').$type<CmsPageContent | null>(),
    publishedVersionNumber: integer('published_version_number'),
    lockVersion: integer('lock_version').notNull().default(1),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    publishedByUserId: uuid('published_by_user_id').references(
      () => adminUsers.id,
      { onDelete: 'set null' }
    ),
  },
  (table) => [
    uniqueIndex('cms_pages_slug_uidx').on(table.slug),
    index('cms_pages_status_idx').on(table.status),
    check('cms_pages_lock_version_positive_chk', sql`${table.lockVersion} >= 1`),
    check(
      'cms_pages_published_requires_content_chk',
      sql`${table.status} <> 'published' OR ${table.publishedContent} IS NOT NULL`
    ),
  ]
);

// -----------------------------------------------------------------------------
// TABLE 8: `cms_page_versions`
// -----------------------------------------------------------------------------

export const cmsPageVersions = pgTable(
  'cms_page_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => cmsPages.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: cmsPageStatusEnum('status').notNull(),
    changeSummary: text('change_summary').notNull(),
    contentSnapshot: jsonb('content_snapshot').$type<CmsPageContent>().notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('cms_page_versions_page_version_uidx').on(
      table.pageId,
      table.versionNumber
    ),
    index('cms_page_versions_page_id_idx').on(table.pageId),
  ]
);

export type CourseCategoryRecord = typeof courseCategories.$inferSelect;
export type CourseRecord = typeof courses.$inferSelect;
export type CourseSlugAliasRecord = typeof courseSlugAliases.$inferSelect;
export type CoursePriceHistoryRecord = typeof coursePriceHistory.$inferSelect;
export type CourseVersionRecord = typeof courseVersions.$inferSelect;
export type CourseMediaAssetRecord = typeof courseMediaAssets.$inferSelect;
export type CmsPageRecord = typeof cmsPages.$inferSelect;
export type CmsPageVersionRecord = typeof cmsPageVersions.$inferSelect;

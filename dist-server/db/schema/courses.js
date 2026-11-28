import { sql } from 'drizzle-orm';
import { bigint, boolean, check, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, varchar, } from 'drizzle-orm/pg-core';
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
export const courseContentCompletenessEnum = pgEnum('course_content_completeness', ['owner_verified', 'partial_verified', 'pending_owner_input']);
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
export const mediaAccessClassificationEnum = pgEnum('media_access_classification', ['public_marketing', 'enrolled_student_readonly', 'restricted_b2b_whitelabel']);
export const cmsPageStatusEnum = pgEnum('cms_page_status', [
    'draft',
    'published',
    'unpublished',
]);
// -----------------------------------------------------------------------------
// TABLE 1: `course_categories`
// -----------------------------------------------------------------------------
export const courseCategories = pgTable('course_categories', {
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
}, (table) => [
    uniqueIndex('course_categories_slug_uidx').on(table.slug),
    index('course_categories_order_idx').on(table.displayOrder),
]);
// -----------------------------------------------------------------------------
// TABLE 2: `courses`
// -----------------------------------------------------------------------------
export const courses = pgTable('courses', {
    id: uuid('id').defaultRandom().primaryKey(),
    courseCode: varchar('course_code', { length: 40 }).notNull(),
    eduOsCourseId: varchar('edu_os_course_id', { length: 80 }),
    slug: varchar('slug', { length: 160 }).notNull(),
    legacySlugs: jsonb('legacy_slugs')
        .$type()
        .notNull()
        .default(sql `'[]'::jsonb`),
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
    draftData: jsonb('draft_data').$type().notNull(),
    publishedData: jsonb('published_data').$type(),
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
}, (table) => [
    uniqueIndex('courses_course_code_uidx').on(table.courseCode),
    uniqueIndex('courses_slug_uidx').on(table.slug),
    index('courses_status_idx').on(table.status),
    index('courses_category_idx').on(table.categoryId),
    index('courses_display_order_idx').on(table.displayOrder),
    index('courses_featured_idx').on(table.featured),
    check('courses_lock_version_positive_chk', sql `${table.lockVersion} >= 1`),
    check('courses_published_requires_snapshot_chk', sql `${table.status} <> 'published' OR ${table.publishedData} IS NOT NULL`),
]);
// -----------------------------------------------------------------------------
// TABLE 3: `course_slug_aliases`
// -----------------------------------------------------------------------------
export const courseSlugAliases = pgTable('course_slug_aliases', {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id')
        .notNull()
        .references(() => courses.id, { onDelete: 'cascade' }),
    aliasSlug: varchar('alias_slug', { length: 160 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
        .notNull()
        .defaultNow(),
}, (table) => [
    uniqueIndex('course_slug_aliases_alias_slug_uidx').on(table.aliasSlug),
    index('course_slug_aliases_course_id_idx').on(table.courseId),
]);
// -----------------------------------------------------------------------------
// TABLE 4: `course_price_history` (APPEND-ONLY COMMERCIAL LEDGER)
// -----------------------------------------------------------------------------
export const coursePriceHistory = pgTable('course_price_history', {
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
}, (table) => [
    index('course_price_history_course_id_idx').on(table.courseId),
    index('course_price_history_effective_at_idx').on(table.effectiveAt),
    check('course_price_history_fees_non_negative_chk', sql `(${table.newOnlineFeeInr} IS NULL OR ${table.newOnlineFeeInr} >= 0) AND (${table.newClassroomFeeInr} IS NULL OR ${table.newClassroomFeeInr} >= 0) AND (${table.newPromotionalFeeInr} IS NULL OR ${table.newPromotionalFeeInr} >= 0) AND (${table.newListFeeInr} IS NULL OR ${table.newListFeeInr} >= 0)`),
]);
// -----------------------------------------------------------------------------
// TABLE 5: `course_versions` (IMMUTABLE SNAPSHOT HISTORY)
// -----------------------------------------------------------------------------
export const courseVersions = pgTable('course_versions', {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id')
        .notNull()
        .references(() => courses.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: courseStatusEnum('status').notNull(),
    changeSummary: text('change_summary').notNull(),
    snapshot: jsonb('snapshot').$type().notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => adminUsers.id, {
        onDelete: 'set null',
    }),
    publishedByUserId: uuid('published_by_user_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true })
        .notNull()
        .defaultNow(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
}, (table) => [
    uniqueIndex('course_versions_course_version_uidx').on(table.courseId, table.versionNumber),
    index('course_versions_course_id_idx').on(table.courseId),
]);
// -----------------------------------------------------------------------------
// TABLE 6: `course_media_assets` (PROVIDER-INDEPENDENT MEDIA METADATA)
// -----------------------------------------------------------------------------
export const courseMediaAssets = pgTable('course_media_assets', {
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
    uploadedByUserId: uuid('uploaded_by_user_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true })
        .notNull()
        .defaultNow(),
}, (table) => [
    uniqueIndex('course_media_assets_storage_key_uidx').on(table.storageProvider, table.storageObjectKey),
    index('course_media_assets_course_id_idx').on(table.courseId),
    index('course_media_assets_access_idx').on(table.accessClassification),
    check('course_media_assets_size_positive_chk', sql `${table.fileSizeBytes} > 0`),
    // Database-level protection: restricted study materials & B2B white-label files can NEVER have a public URL.
    check('course_media_assets_private_no_public_url_chk', sql `${table.accessClassification} = 'public_marketing' OR ${table.publicUrl} IS NULL`),
]);
// -----------------------------------------------------------------------------
// TABLE 7: `cms_pages`
// -----------------------------------------------------------------------------
export const cmsPages = pgTable('cms_pages', {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: varchar('slug', { length: 64 }).notNull(),
    title: varchar('title', { length: 160 }).notNull(),
    status: cmsPageStatusEnum('status').notNull().default('draft'),
    draftContent: jsonb('draft_content').$type().notNull(),
    publishedContent: jsonb('published_content').$type(),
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
    publishedByUserId: uuid('published_by_user_id').references(() => adminUsers.id, { onDelete: 'set null' }),
}, (table) => [
    uniqueIndex('cms_pages_slug_uidx').on(table.slug),
    index('cms_pages_status_idx').on(table.status),
    check('cms_pages_lock_version_positive_chk', sql `${table.lockVersion} >= 1`),
    check('cms_pages_published_requires_content_chk', sql `${table.status} <> 'published' OR ${table.publishedContent} IS NOT NULL`),
]);
// -----------------------------------------------------------------------------
// TABLE 8: `cms_page_versions`
// -----------------------------------------------------------------------------
export const cmsPageVersions = pgTable('cms_page_versions', {
    id: uuid('id').defaultRandom().primaryKey(),
    pageId: uuid('page_id')
        .notNull()
        .references(() => cmsPages.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: cmsPageStatusEnum('status').notNull(),
    changeSummary: text('change_summary').notNull(),
    contentSnapshot: jsonb('content_snapshot').$type().notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => adminUsers.id, {
        onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
        .notNull()
        .defaultNow(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
}, (table) => [
    uniqueIndex('cms_page_versions_page_version_uidx').on(table.pageId, table.versionNumber),
    index('cms_page_versions_page_id_idx').on(table.pageId),
]);
//# sourceMappingURL=courses.js.map
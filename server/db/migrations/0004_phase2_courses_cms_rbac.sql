CREATE TYPE "public"."course_status" AS ENUM('draft', 'published', 'unpublished', 'archived', 'discontinued');--> statement-breakpoint
CREATE TYPE "public"."course_content_completeness" AS ENUM('owner_verified', 'partial_verified', 'pending_owner_input');--> statement-breakpoint
CREATE TYPE "public"."course_pricing_type" AS ENUM('paid', 'free', 'enquiry_only');--> statement-breakpoint
CREATE TYPE "public"."course_media_role" AS ENUM('thumbnail', 'banner', 'gallery', 'module_resource', 'pdf_reference', 'ebook_reference', 'video_reference', 'assignment_attachment', 'project_resource');--> statement-breakpoint
CREATE TYPE "public"."media_access_classification" AS ENUM('public_marketing', 'enrolled_student_readonly', 'restricted_b2b_whitelabel');--> statement-breakpoint
CREATE TYPE "public"."cms_page_status" AS ENUM('draft', 'published', 'unpublished');--> statement-breakpoint

CREATE TABLE "course_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(120) NOT NULL,
	"label" varchar(140) NOT NULL,
	"description" text,
	"display_order" integer DEFAULT 0 NOT NULL,
	"is_approved" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_by_user_id" uuid
);
--> statement-breakpoint

CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_code" varchar(40) NOT NULL,
	"edu_os_course_id" varchar(80),
	"slug" varchar(160) NOT NULL,
	"legacy_slugs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"name" varchar(220) NOT NULL,
	"full_form" varchar(320),
	"course_type" varchar(64),
	"category_id" uuid,
	"level" varchar(64),
	"ai_powered" boolean,
	"featured" boolean DEFAULT false NOT NULL,
	"display_order" integer DEFAULT 999 NOT NULL,
	"status" "course_status" DEFAULT 'draft' NOT NULL,
	"content_completeness" "course_content_completeness" DEFAULT 'pending_owner_input' NOT NULL,
	"draft_version_number" integer DEFAULT 1 NOT NULL,
	"published_version_number" integer,
	"draft_data" jsonb NOT NULL,
	"published_data" jsonb,
	"lock_version" integer DEFAULT 1 NOT NULL,
	"published_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_by_user_id" uuid,
	CONSTRAINT "courses_lock_version_positive_chk" CHECK ("lock_version" >= 1),
	CONSTRAINT "courses_published_requires_snapshot_chk" CHECK ("status" <> 'published' OR "published_data" IS NOT NULL)
);
--> statement-breakpoint

CREATE TABLE "course_slug_aliases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"alias_slug" varchar(160) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

CREATE TABLE "course_price_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"pricing_type" "course_pricing_type" DEFAULT 'enquiry_only' NOT NULL,
	"currency" varchar(8) DEFAULT 'INR' NOT NULL,
	"previous_online_fee_inr" integer,
	"new_online_fee_inr" integer,
	"previous_classroom_fee_inr" integer,
	"new_classroom_fee_inr" integer,
	"previous_promotional_fee_inr" integer,
	"new_promotional_fee_inr" integer,
	"previous_list_fee_inr" integer,
	"new_list_fee_inr" integer,
	"discount_label" varchar(120),
	"discount_valid_from" timestamp with time zone,
	"discount_valid_until" timestamp with time zone,
	"effective_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reason" text NOT NULL,
	"is_published_snapshot" boolean DEFAULT false NOT NULL,
	"changed_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_price_history_fees_non_negative_chk" CHECK (("new_online_fee_inr" IS NULL OR "new_online_fee_inr" >= 0) AND ("new_classroom_fee_inr" IS NULL OR "new_classroom_fee_inr" >= 0) AND ("new_promotional_fee_inr" IS NULL OR "new_promotional_fee_inr" >= 0) AND ("new_list_fee_inr" IS NULL OR "new_list_fee_inr" >= 0))
);
--> statement-breakpoint

CREATE TABLE "course_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"status" "course_status" NOT NULL,
	"change_summary" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_by_user_id" uuid,
	"published_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint

CREATE TABLE "course_media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid,
	"module_number" integer,
	"asset_role" "course_media_role" NOT NULL,
	"file_name" varchar(240) NOT NULL,
	"mime_type" varchar(120) NOT NULL,
	"file_size_bytes" bigint NOT NULL,
	"storage_provider" varchar(64) NOT NULL,
	"storage_object_key" varchar(512) NOT NULL,
	"public_url" text,
	"access_classification" "media_access_classification" DEFAULT 'enrolled_student_readonly' NOT NULL,
	"alt_text" varchar(240),
	"uploaded_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_media_assets_size_positive_chk" CHECK ("file_size_bytes" > 0),
	CONSTRAINT "course_media_assets_private_no_public_url_chk" CHECK ("access_classification" = 'public_marketing' OR "public_url" IS NULL)
);
--> statement-breakpoint

CREATE TABLE "cms_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(64) NOT NULL,
	"title" varchar(160) NOT NULL,
	"status" "cms_page_status" DEFAULT 'draft' NOT NULL,
	"draft_content" jsonb NOT NULL,
	"published_content" jsonb,
	"published_version_number" integer,
	"lock_version" integer DEFAULT 1 NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	"published_by_user_id" uuid,
	CONSTRAINT "cms_pages_lock_version_positive_chk" CHECK ("lock_version" >= 1),
	CONSTRAINT "cms_pages_published_requires_content_chk" CHECK ("status" <> 'published' OR "published_content" IS NOT NULL)
);
--> statement-breakpoint

CREATE TABLE "cms_page_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"page_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"status" "cms_page_status" NOT NULL,
	"change_summary" text NOT NULL,
	"content_snapshot" jsonb NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint

ALTER TABLE "course_categories" ADD CONSTRAINT "course_categories_created_by_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_categories" ADD CONSTRAINT "course_categories_updated_by_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."course_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_created_by_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_updated_by_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_slug_aliases" ADD CONSTRAINT "course_slug_aliases_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_price_history" ADD CONSTRAINT "course_price_history_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_price_history" ADD CONSTRAINT "course_price_history_changed_by_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_created_by_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_published_by_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_media_assets" ADD CONSTRAINT "course_media_assets_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_media_assets" ADD CONSTRAINT "course_media_assets_uploaded_by_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_pages" ADD CONSTRAINT "cms_pages_updated_by_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_pages" ADD CONSTRAINT "cms_pages_published_by_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_page_versions" ADD CONSTRAINT "cms_page_versions_page_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."cms_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_page_versions" ADD CONSTRAINT "cms_page_versions_created_by_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

CREATE UNIQUE INDEX "course_categories_slug_uidx" ON "course_categories" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "course_categories_order_idx" ON "course_categories" USING btree ("display_order");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_course_code_uidx" ON "courses" USING btree ("course_code");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_slug_uidx" ON "courses" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "courses_status_idx" ON "courses" USING btree ("status");--> statement-breakpoint
CREATE INDEX "courses_category_idx" ON "courses" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "courses_display_order_idx" ON "courses" USING btree ("display_order");--> statement-breakpoint
CREATE INDEX "courses_featured_idx" ON "courses" USING btree ("featured");--> statement-breakpoint
CREATE UNIQUE INDEX "course_slug_aliases_alias_slug_uidx" ON "course_slug_aliases" USING btree ("alias_slug");--> statement-breakpoint
CREATE INDEX "course_slug_aliases_course_id_idx" ON "course_slug_aliases" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "course_price_history_course_id_idx" ON "course_price_history" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "course_price_history_effective_at_idx" ON "course_price_history" USING btree ("effective_at");--> statement-breakpoint
CREATE UNIQUE INDEX "course_versions_course_version_uidx" ON "course_versions" USING btree ("course_id","version_number");--> statement-breakpoint
CREATE INDEX "course_versions_course_id_idx" ON "course_versions" USING btree ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "course_media_assets_storage_key_uidx" ON "course_media_assets" USING btree ("storage_provider","storage_object_key");--> statement-breakpoint
CREATE INDEX "course_media_assets_course_id_idx" ON "course_media_assets" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "course_media_assets_access_idx" ON "course_media_assets" USING btree ("access_classification");--> statement-breakpoint
CREATE UNIQUE INDEX "cms_pages_slug_uidx" ON "cms_pages" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "cms_pages_status_idx" ON "cms_pages" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "cms_page_versions_page_version_uidx" ON "cms_page_versions" USING btree ("page_id","version_number");--> statement-breakpoint
CREATE INDEX "cms_page_versions_page_id_idx" ON "cms_page_versions" USING btree ("page_id");--> statement-breakpoint

-- Append-only enforcement on `course_price_history` so historical commercial snapshots cannot be altered or purged.
CREATE OR REPLACE FUNCTION "public"."prevent_course_price_history_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'course_price_history is append-only; UPDATE and DELETE operations are prohibited.';
END;
$$;--> statement-breakpoint

CREATE TRIGGER "course_price_history_append_only_trg"
BEFORE UPDATE OR DELETE ON "course_price_history"
FOR EACH ROW
EXECUTE FUNCTION "public"."prevent_course_price_history_mutation"();--> statement-breakpoint

-- Deterministic Phase 2 RBAC permission additions (idempotent; preserves existing 15 permissions & 7 roles).
INSERT INTO "admin_permissions" ("permission_key", "resource", "action", "description", "is_system_managed")
VALUES
  ('courses.archive', 'courses', 'archive', 'Archive or discontinue courses safely without destructive hard deletion.', true),
  ('courses.pricing.view', 'courses', 'pricing.view', 'View course commercial fee structures and price change history.', true),
  ('courses.pricing.manage', 'courses', 'pricing.manage', 'Update course pricing, discounts, optional classroom fees, and record price history.', true),
  ('courses.syllabus.manage', 'courses', 'syllabus.manage', 'Manage structured course modules, topics, practicals, projects, and outcomes.', true),
  ('courses.media.manage', 'courses', 'media.manage', 'Manage provider-independent course media metadata and access classifications.', true),
  ('courses.history.view', 'courses', 'history.view', 'Inspect immutable course version history snapshots and publication lineage.', true),
  ('cms.view', 'cms', 'view', 'View Website CMS pages, sections, and draft/published content.', true),
  ('cms.update', 'cms', 'update', 'Edit Website CMS page drafts and structured section blocks.', true),
  ('cms.publish', 'cms', 'publish', 'Publish and unpublish Website CMS pages to the public website.', true),
  ('cms.history.view', 'cms', 'history.view', 'View Website CMS version history snapshots.', true)
ON CONFLICT ("permission_key") DO NOTHING;--> statement-breakpoint

-- Safe least-privilege default role mappings for newly introduced Phase 2 permissions.
-- High-risk permissions (`courses.pricing.manage`, `courses.archive`, `cms.publish`) are NOT blindly granted to non-privileged roles.
INSERT INTO "admin_role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "admin_roles" r
JOIN "admin_permissions" p ON (
  (r."role_key" IN ('OWNER', 'SUPER_ADMIN') AND p."permission_key" IN (
    'courses.archive', 'courses.pricing.view', 'courses.pricing.manage',
    'courses.syllabus.manage', 'courses.media.manage', 'courses.history.view',
    'cms.view', 'cms.update', 'cms.publish', 'cms.history.view'
  ))
  OR (r."role_key" = 'ADMIN' AND p."permission_key" IN (
    'courses.archive', 'courses.pricing.view', 'courses.pricing.manage',
    'courses.syllabus.manage', 'courses.media.manage', 'courses.history.view',
    'cms.view', 'cms.update', 'cms.publish', 'cms.history.view'
  ))
  OR (r."role_key" = 'COURSE_MANAGER' AND p."permission_key" IN (
    'courses.pricing.view', 'courses.syllabus.manage', 'courses.media.manage', 'courses.history.view'
  ))
  OR (r."role_key" = 'CONTENT_MANAGER' AND p."permission_key" IN (
    'courses.media.manage', 'courses.history.view',
    'cms.view', 'cms.update', 'cms.publish', 'cms.history.view'
  ))
  OR (r."role_key" = 'VIEWER' AND p."permission_key" IN (
    'courses.pricing.view', 'courses.history.view', 'cms.view', 'cms.history.view'
  ))
)
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

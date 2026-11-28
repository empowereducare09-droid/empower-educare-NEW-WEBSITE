-- =============================================================================
-- EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 8.0 DUAL-TIER DRM & OFFLINE VAULT
-- Forward-only PostgreSQL migration:
--   1. Adds `lms_license_tier` enum (`STUDENT_INDIVIDUAL`, `FRANCHISEE_PARTNER`)
--   2. Extends `lms_study_materials` with DRM licensing metadata & constraints
--   3. Creates `lms_drm_device_bindings` for strict 2-device learner/partner binding
-- =============================================================================

DO $$ BEGIN
  CREATE TYPE "public"."lms_license_tier" AS ENUM (
    'STUDENT_INDIVIDUAL',
    'FRANCHISEE_PARTNER'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "lms_study_materials"
  ADD COLUMN IF NOT EXISTS "license_tier" "public"."lms_license_tier" DEFAULT 'STUDENT_INDIVIDUAL' NOT NULL,
  ADD COLUMN IF NOT EXISTS "allow_offline_vault" boolean DEFAULT true NOT NULL,
  ADD COLUMN IF NOT EXISTS "allow_authorized_print" boolean DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS "max_devices" integer DEFAULT 2 NOT NULL;

CREATE INDEX IF NOT EXISTS "lms_study_materials_license_tier_idx"
  ON "lms_study_materials" USING btree ("license_tier");

DO $$ BEGIN
  ALTER TABLE "lms_study_materials"
    ADD CONSTRAINT "lms_study_materials_max_devices_range_chk"
    CHECK ("max_devices" >= 1 AND "max_devices" <= 10);
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "lms_study_materials"
    ADD CONSTRAINT "lms_study_materials_student_no_print_chk"
    CHECK ("license_tier" <> 'STUDENT_INDIVIDUAL' OR "allow_authorized_print" = false);
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "lms_drm_device_bindings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE cascade,
  "device_fingerprint" varchar(128) NOT NULL,
  "device_label" varchar(120) NOT NULL,
  "user_agent_summary" varchar(180),
  "registered_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "revoked_at" timestamp with time zone,
  "revoked_reason" varchar(240)
);

CREATE UNIQUE INDEX IF NOT EXISTS "lms_drm_device_bindings_student_fp_uidx"
  ON "lms_drm_device_bindings" USING btree ("student_id", "device_fingerprint");

CREATE INDEX IF NOT EXISTS "lms_drm_device_bindings_student_active_idx"
  ON "lms_drm_device_bindings" USING btree ("student_id", "is_active");

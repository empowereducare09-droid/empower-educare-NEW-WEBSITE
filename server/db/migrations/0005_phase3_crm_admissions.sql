-- Phase 3.0 — CRM Leads, Follow-Ups, Status History, Students, Admissions & Enrollments
-- Independent `empower_master_admin` PostgreSQL database migration.

DO $$ BEGIN
  CREATE TYPE "crm_lead_status" AS ENUM (
    'NEW',
    'CONTACTED',
    'INTERESTED',
    'FOLLOW_UP_REQUIRED',
    'COUNSELING_SCHEDULED',
    'ADMISSION_IN_PROGRESS',
    'CONVERTED',
    'NOT_INTERESTED',
    'LOST',
    'ARCHIVED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "crm_lead_priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'HOT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "crm_lead_source" AS ENUM (
    'WEBSITE_ADMISSION_FORM',
    'WEBSITE_CONTACT_FORM',
    'CAREER_QUIZ',
    'PHONE_CALL',
    'CAMPUS_WALKIN',
    'WHATSAPP',
    'REFERRAL',
    'PARTNER',
    'MANUAL_ADMIN'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "crm_followup_channel" AS ENUM (
    'CALL',
    'WHATSAPP',
    'EMAIL',
    'CAMPUS_VISIT',
    'ONLINE_COUNSELING',
    'NOTE'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "admission_status" AS ENUM (
    'PROVISIONAL',
    'CONFIRMED',
    'ACTIVE',
    'COMPLETED',
    'ON_HOLD',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "digital_access_status" AS ENUM (
    'PENDING_ACTIVATION',
    'ACTIVE',
    'EXPIRED',
    'REVOKED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "crm_leads" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "lead_ref" varchar(32) NOT NULL,
  "idempotency_key" varchar(128),
  "full_name" varchar(120) NOT NULL,
  "mobile" varchar(20) NOT NULL,
  "email" varchar(160),
  "city_or_area" varchar(140),
  "qualification" varchar(120),
  "organization_name" varchar(160),
  "course_id" uuid REFERENCES "courses"("id") ON DELETE SET NULL,
  "course_slug" varchar(140),
  "course_title" varchar(220),
  "learning_mode" varchar(32) NOT NULL DEFAULT 'Online',
  "source" "crm_lead_source" NOT NULL DEFAULT 'WEBSITE_ADMISSION_FORM',
  "source_detail" varchar(160),
  "utm_source" varchar(120),
  "utm_medium" varchar(120),
  "utm_campaign" varchar(120),
  "status" "crm_lead_status" NOT NULL DEFAULT 'NEW',
  "priority" "crm_lead_priority" NOT NULL DEFAULT 'MEDIUM',
  "assigned_counselor_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "next_follow_up_at" timestamp with time zone,
  "last_contacted_at" timestamp with time zone,
  "message" text,
  "quiz_payload" jsonb,
  "closure_reason" text,
  "converted_admission_id" uuid,
  "consent_accepted" boolean NOT NULL DEFAULT true,
  "created_by_user_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "crm_leads_lead_ref_uidx" ON "crm_leads" ("lead_ref");
CREATE UNIQUE INDEX IF NOT EXISTS "crm_leads_idempotency_key_uidx" ON "crm_leads" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "crm_leads_status_idx" ON "crm_leads" ("status");
CREATE INDEX IF NOT EXISTS "crm_leads_assigned_idx" ON "crm_leads" ("assigned_counselor_id");
CREATE INDEX IF NOT EXISTS "crm_leads_next_followup_idx" ON "crm_leads" ("next_follow_up_at");
CREATE INDEX IF NOT EXISTS "crm_leads_mobile_idx" ON "crm_leads" ("mobile");

CREATE TABLE IF NOT EXISTS "crm_lead_followups" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "lead_id" uuid NOT NULL REFERENCES "crm_leads"("id") ON DELETE CASCADE,
  "counselor_user_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "channel" "crm_followup_channel" NOT NULL DEFAULT 'CALL',
  "summary" text NOT NULL,
  "outcome" varchar(160),
  "next_follow_up_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "crm_lead_followups_lead_idx" ON "crm_lead_followups" ("lead_id");

CREATE TABLE IF NOT EXISTS "crm_lead_status_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "lead_id" uuid NOT NULL REFERENCES "crm_leads"("id") ON DELETE CASCADE,
  "previous_status" "crm_lead_status",
  "next_status" "crm_lead_status" NOT NULL,
  "reason" text,
  "changed_by_user_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "crm_lead_status_history_lead_idx" ON "crm_lead_status_history" ("lead_id");

CREATE TABLE IF NOT EXISTS "students" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "student_code" varchar(32) NOT NULL,
  "full_name" varchar(120) NOT NULL,
  "mobile" varchar(20) NOT NULL,
  "email" varchar(160),
  "city_or_area" varchar(140),
  "qualification" varchar(120),
  "source_lead_id" uuid REFERENCES "crm_leads"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "students_student_code_uidx" ON "students" ("student_code");
CREATE INDEX IF NOT EXISTS "students_mobile_idx" ON "students" ("mobile");

CREATE TABLE IF NOT EXISTS "admissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "admission_number" varchar(32) NOT NULL,
  "student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE RESTRICT,
  "source_lead_id" uuid REFERENCES "crm_leads"("id") ON DELETE SET NULL,
  "course_id" uuid REFERENCES "courses"("id") ON DELETE SET NULL,
  "course_slug" varchar(140) NOT NULL,
  "course_title" varchar(220) NOT NULL,
  "learning_mode" varchar(32) NOT NULL,
  "batch_code" varchar(64),
  "campus_location" varchar(120),
  "online_fee_inr" integer,
  "optional_classroom_opted" boolean NOT NULL DEFAULT false,
  "optional_classroom_fee_inr" integer,
  "discount_inr" integer NOT NULL DEFAULT 0,
  "net_payable_inr" integer,
  "payment_summary_note" varchar(300),
  "admission_status" "admission_status" NOT NULL DEFAULT 'CONFIRMED',
  "digital_access_status" "digital_access_status" NOT NULL DEFAULT 'PENDING_ACTIVATION',
  "digital_access_months" integer,
  "counselor_user_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "remarks" text,
  "admitted_at" timestamp with time zone NOT NULL DEFAULT now(),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "admissions_admission_number_uidx" ON "admissions" ("admission_number");
CREATE INDEX IF NOT EXISTS "admissions_student_idx" ON "admissions" ("student_id");
CREATE INDEX IF NOT EXISTS "admissions_status_idx" ON "admissions" ("admission_status");

CREATE TABLE IF NOT EXISTS "course_enrollments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "enrollment_code" varchar(32) NOT NULL,
  "admission_id" uuid NOT NULL REFERENCES "admissions"("id") ON DELETE CASCADE,
  "student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE RESTRICT,
  "course_id" uuid REFERENCES "courses"("id") ON DELETE SET NULL,
  "course_slug" varchar(140) NOT NULL,
  "course_title" varchar(220) NOT NULL,
  "learning_mode" varchar(32) NOT NULL,
  "batch_code" varchar(64),
  "digital_access_status" "digital_access_status" NOT NULL DEFAULT 'PENDING_ACTIVATION',
  "access_valid_until" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "course_enrollments_code_uidx" ON "course_enrollments" ("enrollment_code");
CREATE INDEX IF NOT EXISTS "course_enrollments_admission_idx" ON "course_enrollments" ("admission_id");
CREATE INDEX IF NOT EXISTS "course_enrollments_student_idx" ON "course_enrollments" ("student_id");

-- Seed 10 Phase 3.0 CRM & Admissions permissions idempotently
INSERT INTO "admin_permissions" ("permission_key", "resource", "action", "description", "is_system_managed")
VALUES
  ('crm.leads.view', 'crm', 'leads.view', 'View CRM leads, workspace queues, and lead history.', true),
  ('crm.leads.create', 'crm', 'leads.create', 'Create manual CRM leads from phone, walk-in, or partner channels.', true),
  ('crm.leads.update', 'crm', 'leads.update', 'Update CRM lead profile details, priority, and status transitions.', true),
  ('crm.leads.assign', 'crm', 'leads.assign', 'Assign or reassign CRM leads to admission counselors.', true),
  ('crm.followups.manage', 'crm', 'followups.manage', 'Log counselor follow-up activities and schedule next reminders.', true),
  ('crm.leads.convert', 'crm', 'leads.convert', 'Convert qualified CRM leads into confirmed student admissions.', true),
  ('admissions.view', 'admissions', 'view', 'View confirmed admissions register and course enrollments.', true),
  ('admissions.create', 'admissions', 'create', 'Create confirmed student admissions and course enrollments.', true),
  ('admissions.update', 'admissions', 'update', 'Update admission batch, fee notes, and digital access activation status.', true),
  ('students.view', 'students', 'view', 'View admitted student master profiles and enrollment records.', true)
ON CONFLICT ("permission_key") DO NOTHING;

-- Phase 5.0 — Academic Operations: Batches, Weekly Timetable, Student Cohort Assignments, Attendance & Notices
-- Independent `empower_master_admin` PostgreSQL database forward-only migration.

DO $$ BEGIN
  CREATE TYPE "academic_batch_mode" AS ENUM ('CLASSROOM', 'ONLINE', 'HYBRID');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "academic_batch_status" AS ENUM ('UPCOMING', 'ACTIVE', 'COMPLETED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "timetable_day_of_week" AS ENUM ('MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "batch_student_assignment_status" AS ENUM ('ACTIVE', 'TRANSFERRED', 'DROPPED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "attendance_status" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "notice_audience" AS ENUM ('ALL', 'STUDENTS', 'FACULTY', 'BATCH_SPECIFIC');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "notice_priority" AS ENUM ('NORMAL', 'IMPORTANT', 'URGENT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "academic_batches" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "batch_code" varchar(48) NOT NULL,
  "batch_name" varchar(160) NOT NULL,
  "course_id" uuid REFERENCES "courses"("id") ON DELETE SET NULL,
  "mode" "academic_batch_mode" NOT NULL DEFAULT 'CLASSROOM',
  "classroom_label" varchar(120),
  "faculty_name" varchar(120) NOT NULL,
  "max_capacity" integer NOT NULL,
  "enrolled_count" integer NOT NULL DEFAULT 0,
  "start_date" date NOT NULL,
  "end_date" date,
  "schedule_summary" varchar(240),
  "status" "academic_batch_status" NOT NULL DEFAULT 'UPCOMING',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "academic_batches_max_capacity_positive_chk" CHECK ("max_capacity" > 0),
  CONSTRAINT "academic_batches_enrolled_count_non_negative_chk" CHECK ("enrolled_count" >= 0),
  CONSTRAINT "academic_batches_enrolled_lte_capacity_chk" CHECK ("enrolled_count" <= "max_capacity")
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "academic_batches_batch_code_uidx" ON "academic_batches" ("batch_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "academic_batches_course_idx" ON "academic_batches" ("course_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "academic_batches_mode_idx" ON "academic_batches" ("mode");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "academic_batches_status_idx" ON "academic_batches" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "academic_batches_start_date_idx" ON "academic_batches" ("start_date");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "batch_timetable_slots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "batch_id" uuid NOT NULL REFERENCES "academic_batches"("id") ON DELETE CASCADE,
  "day_of_week" "timetable_day_of_week" NOT NULL,
  "start_time" varchar(16) NOT NULL,
  "end_time" varchar(16) NOT NULL,
  "topic_or_room" varchar(160) NOT NULL,
  "faculty_name" varchar(120) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "batch_timetable_slots_batch_day_start_uidx" ON "batch_timetable_slots" ("batch_id", "day_of_week", "start_time");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "batch_timetable_slots_batch_idx" ON "batch_timetable_slots" ("batch_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "batch_timetable_slots_day_idx" ON "batch_timetable_slots" ("day_of_week");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "batch_student_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "batch_id" uuid NOT NULL REFERENCES "academic_batches"("id") ON DELETE RESTRICT,
  "student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE RESTRICT,
  "enrollment_id" uuid NOT NULL REFERENCES "course_enrollments"("id") ON DELETE RESTRICT,
  "assigned_date" date NOT NULL,
  "status" "batch_student_assignment_status" NOT NULL DEFAULT 'ACTIVE',
  "transfer_note" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "batch_student_assignments_active_batch_student_uidx"
  ON "batch_student_assignments" ("batch_id", "student_id")
  WHERE ("status" = 'ACTIVE');--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "batch_student_assignments_active_enrollment_uidx"
  ON "batch_student_assignments" ("enrollment_id")
  WHERE ("status" = 'ACTIVE');--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "batch_student_assignments_batch_idx" ON "batch_student_assignments" ("batch_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "batch_student_assignments_student_idx" ON "batch_student_assignments" ("student_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "batch_student_assignments_enrollment_idx" ON "batch_student_assignments" ("enrollment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "batch_student_assignments_status_idx" ON "batch_student_assignments" ("status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "student_attendance_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "batch_id" uuid NOT NULL REFERENCES "academic_batches"("id") ON DELETE RESTRICT,
  "student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE RESTRICT,
  "attendance_date" date NOT NULL,
  "status" "attendance_status" NOT NULL,
  "remarks" text,
  "marked_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "marked_at" timestamp with time zone NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "student_attendance_batch_student_date_uidx"
  ON "student_attendance_records" ("batch_id", "student_id", "attendance_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "student_attendance_batch_date_idx"
  ON "student_attendance_records" ("batch_id", "attendance_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "student_attendance_student_idx"
  ON "student_attendance_records" ("student_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "student_attendance_status_idx"
  ON "student_attendance_records" ("status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "academic_notices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "notice_code" varchar(48) NOT NULL,
  "title" varchar(200) NOT NULL,
  "body" text NOT NULL,
  "audience" "notice_audience" NOT NULL DEFAULT 'ALL',
  "batch_id" uuid REFERENCES "academic_batches"("id") ON DELETE SET NULL,
  "priority" "notice_priority" NOT NULL DEFAULT 'NORMAL',
  "published_at" timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at" timestamp with time zone,
  "created_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "academic_notices_batch_specific_chk" CHECK ("audience" <> 'BATCH_SPECIFIC' OR "batch_id" IS NOT NULL)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "academic_notices_notice_code_uidx" ON "academic_notices" ("notice_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "academic_notices_audience_idx" ON "academic_notices" ("audience");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "academic_notices_batch_idx" ON "academic_notices" ("batch_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "academic_notices_priority_idx" ON "academic_notices" ("priority");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "academic_notices_published_at_idx" ON "academic_notices" ("published_at");--> statement-breakpoint

-- Seed 5 Phase 5.0 granular Academic Operations RBAC permissions idempotently
INSERT INTO "admin_permissions" ("permission_key", "resource", "action", "description", "is_system_managed")
VALUES
  ('academics.view', 'academics', 'view', 'View academic batches, weekly timetables, student batch rosters, and academic notices.', true),
  ('batches.manage', 'batches', 'manage', 'Create and update academic batches, configure timetable slots, and assign or transfer students.', true),
  ('attendance.mark', 'attendance', 'mark', 'Mark and update daily student attendance records for assigned academic batches.', true),
  ('attendance.view', 'attendance', 'view', 'View batch attendance registers and student attendance summary metrics.', true),
  ('notices.manage', 'notices', 'manage', 'Publish and manage institutional and batch-specific academic notices.', true)
ON CONFLICT ("permission_key") DO NOTHING;--> statement-breakpoint

-- Idempotent Phase 5.0 RBAC role grants matching `server/auth/rbac.ts` 1:1
INSERT INTO "admin_role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "admin_roles" r
JOIN "admin_permissions" p ON (
  (r."role_key" IN ('OWNER', 'SUPER_ADMIN', 'ADMIN') AND p."permission_key" IN (
    'academics.view',
    'batches.manage',
    'attendance.mark',
    'attendance.view',
    'notices.manage'
  ))
  OR (r."role_key" IN ('COURSE_MANAGER', 'VIEWER') AND p."permission_key" IN (
    'academics.view',
    'attendance.view'
  ))
)
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

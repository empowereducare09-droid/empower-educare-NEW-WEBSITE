-- Phase 6.0 — Student LMS: Course Modules, Lessons, View-Only Study Materials, Progress & Assignments
-- Independent `empower_master_admin` PostgreSQL database forward-only migration.

DO $$ BEGIN
  CREATE TYPE "lms_lesson_content_type" AS ENUM ('VIDEO', 'READING', 'PDF_NOTE', 'PRESENTATION', 'PRACTICE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "lms_study_material_resource_type" AS ENUM ('EBOOK', 'PDF_NOTES', 'WORKBOOK', 'SLIDES');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "lms_lesson_progress_status" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "lms_assignment_submission_status" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'GRADED', 'RESUBMIT_REQUIRED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "lms_course_modules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "course_id" uuid NOT NULL REFERENCES "courses"("id") ON DELETE CASCADE,
  "module_number" integer NOT NULL,
  "title" varchar(200) NOT NULL,
  "description" text,
  "is_published" boolean NOT NULL DEFAULT false,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "lms_course_modules_module_number_positive_chk" CHECK ("module_number" > 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "lms_course_modules_course_number_uidx"
  ON "lms_course_modules" ("course_id", "module_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_course_modules_course_idx"
  ON "lms_course_modules" ("course_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_course_modules_published_idx"
  ON "lms_course_modules" ("is_published");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "lms_lessons" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "module_id" uuid NOT NULL REFERENCES "lms_course_modules"("id") ON DELETE CASCADE,
  "course_id" uuid NOT NULL REFERENCES "courses"("id") ON DELETE CASCADE,
  "lesson_number" integer NOT NULL,
  "title" varchar(220) NOT NULL,
  "content_type" "lms_lesson_content_type" NOT NULL DEFAULT 'VIDEO',
  "summary" text,
  "body_markdown" text,
  "video_embed_url" text,
  "duration_minutes" integer NOT NULL DEFAULT 0,
  "is_preview" boolean NOT NULL DEFAULT false,
  "is_published" boolean NOT NULL DEFAULT false,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "lms_lessons_lesson_number_positive_chk" CHECK ("lesson_number" > 0),
  CONSTRAINT "lms_lessons_duration_non_negative_chk" CHECK ("duration_minutes" >= 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "lms_lessons_module_number_uidx"
  ON "lms_lessons" ("module_id", "lesson_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_lessons_module_idx"
  ON "lms_lessons" ("module_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_lessons_course_idx"
  ON "lms_lessons" ("course_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_lessons_published_idx"
  ON "lms_lessons" ("is_published");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_lessons_content_type_idx"
  ON "lms_lessons" ("content_type");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "lms_study_materials" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "material_code" varchar(48) NOT NULL,
  "course_id" uuid NOT NULL REFERENCES "courses"("id") ON DELETE CASCADE,
  "module_id" uuid REFERENCES "lms_course_modules"("id") ON DELETE SET NULL,
  "title" varchar(220) NOT NULL,
  "resource_type" "lms_study_material_resource_type" NOT NULL DEFAULT 'PDF_NOTES',
  "view_only_url" text NOT NULL,
  "version_label" varchar(48) NOT NULL DEFAULT 'v1.0',
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "lms_study_materials_view_only_url_safe_chk" CHECK (
    "view_only_url" !~* '^(javascript|data):'
    AND "view_only_url" !~* 'drive\.google\.com/(drive/folders|uc\?|open\?)'
  )
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "lms_study_materials_material_code_uidx"
  ON "lms_study_materials" ("material_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_study_materials_course_idx"
  ON "lms_study_materials" ("course_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_study_materials_module_idx"
  ON "lms_study_materials" ("module_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_study_materials_resource_type_idx"
  ON "lms_study_materials" ("resource_type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_study_materials_active_idx"
  ON "lms_study_materials" ("is_active");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "lms_lesson_progress" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE RESTRICT,
  "enrollment_id" uuid NOT NULL REFERENCES "course_enrollments"("id") ON DELETE RESTRICT,
  "course_id" uuid NOT NULL REFERENCES "courses"("id") ON DELETE CASCADE,
  "lesson_id" uuid NOT NULL REFERENCES "lms_lessons"("id") ON DELETE CASCADE,
  "status" "lms_lesson_progress_status" NOT NULL DEFAULT 'NOT_STARTED',
  "watch_seconds" integer NOT NULL DEFAULT 0,
  "completed_at" timestamp with time zone,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "lms_lesson_progress_watch_seconds_non_negative_chk" CHECK ("watch_seconds" >= 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "lms_lesson_progress_student_lesson_uidx"
  ON "lms_lesson_progress" ("student_id", "lesson_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_lesson_progress_student_course_idx"
  ON "lms_lesson_progress" ("student_id", "course_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_lesson_progress_enrollment_idx"
  ON "lms_lesson_progress" ("enrollment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_lesson_progress_lesson_idx"
  ON "lms_lesson_progress" ("lesson_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_lesson_progress_status_idx"
  ON "lms_lesson_progress" ("status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "lms_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "assignment_code" varchar(48) NOT NULL,
  "course_id" uuid NOT NULL REFERENCES "courses"("id") ON DELETE CASCADE,
  "module_id" uuid REFERENCES "lms_course_modules"("id") ON DELETE SET NULL,
  "title" varchar(220) NOT NULL,
  "instructions" text NOT NULL,
  "max_marks" integer NOT NULL,
  "passing_marks" integer NOT NULL,
  "due_days_from_enrolment" integer,
  "is_published" boolean NOT NULL DEFAULT false,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "lms_assignments_max_marks_positive_chk" CHECK ("max_marks" > 0),
  CONSTRAINT "lms_assignments_passing_marks_non_negative_chk" CHECK ("passing_marks" >= 0),
  CONSTRAINT "lms_assignments_passing_lte_max_chk" CHECK ("passing_marks" <= "max_marks"),
  CONSTRAINT "lms_assignments_due_days_positive_chk" CHECK ("due_days_from_enrolment" IS NULL OR "due_days_from_enrolment" > 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "lms_assignments_assignment_code_uidx"
  ON "lms_assignments" ("assignment_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_assignments_course_idx"
  ON "lms_assignments" ("course_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_assignments_module_idx"
  ON "lms_assignments" ("module_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_assignments_published_idx"
  ON "lms_assignments" ("is_published");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "lms_assignment_submissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "assignment_id" uuid NOT NULL REFERENCES "lms_assignments"("id") ON DELETE RESTRICT,
  "student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE RESTRICT,
  "enrollment_id" uuid NOT NULL REFERENCES "course_enrollments"("id") ON DELETE RESTRICT,
  "submission_text" text NOT NULL,
  "attachment_ref" text,
  "status" "lms_assignment_submission_status" NOT NULL DEFAULT 'SUBMITTED',
  "marks_awarded" integer,
  "faculty_feedback" text,
  "graded_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "submitted_at" timestamp with time zone NOT NULL DEFAULT now(),
  "graded_at" timestamp with time zone,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "lms_assignment_submissions_marks_non_negative_chk" CHECK ("marks_awarded" IS NULL OR "marks_awarded" >= 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "lms_assignment_submissions_assignment_student_uidx"
  ON "lms_assignment_submissions" ("assignment_id", "student_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_assignment_submissions_assignment_idx"
  ON "lms_assignment_submissions" ("assignment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_assignment_submissions_student_idx"
  ON "lms_assignment_submissions" ("student_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_assignment_submissions_enrollment_idx"
  ON "lms_assignment_submissions" ("enrollment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_assignment_submissions_status_idx"
  ON "lms_assignment_submissions" ("status");--> statement-breakpoint

-- Seed 4 Phase 6.0 granular Student LMS RBAC permissions idempotently
INSERT INTO "admin_permissions" ("permission_key", "resource", "action", "description", "is_system_managed")
VALUES
  ('lms.view', 'lms', 'view', 'View LMS course modules, lessons, view-only study materials, student progress, and assignment submissions.', true),
  ('lms.content.manage', 'lms', 'content.manage', 'Create, update, and publish LMS course modules, lessons, and practical assignments.', true),
  ('lms.assignments.grade', 'lms', 'assignments.grade', 'Review student assignment submissions, award marks, and publish faculty feedback.', true),
  ('materials.manage', 'materials', 'manage', 'Publish and manage view-only controlled study materials, workbooks, and slides.', true)
ON CONFLICT ("permission_key") DO NOTHING;--> statement-breakpoint

-- Idempotent Phase 6.0 RBAC role grants matching `server/auth/rbac.ts` 1:1
INSERT INTO "admin_role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "admin_roles" r
JOIN "admin_permissions" p ON (
  (r."role_key" IN ('OWNER', 'SUPER_ADMIN', 'ADMIN', 'COURSE_MANAGER') AND p."permission_key" IN (
    'lms.view',
    'lms.content.manage',
    'lms.assignments.grade',
    'materials.manage'
  ))
  OR (r."role_key" = 'VIEWER' AND p."permission_key" = 'lms.view')
)
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

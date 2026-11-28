-- Phase 4.0 — Student Management, Separated Fee Plans, Installments, Immutable Receipts/Refunds & Office Expenses
-- Independent `empower_master_admin` PostgreSQL database forward-only migration.

DO $$ BEGIN
  CREATE TYPE "student_status" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'DROPPED', 'ALUMNI');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "fee_plan_type" AS ENUM ('FULL', 'INSTALLMENT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "fee_plan_status" AS ENUM ('PENDING', 'PARTIAL', 'PAID', 'OVERDUE', 'REFUNDED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "fee_installment_status" AS ENUM ('UPCOMING', 'DUE', 'OVERDUE', 'PAID', 'WAIVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "payment_mode" AS ENUM ('CASH', 'UPI', 'BANK_TRANSFER', 'CARD', 'RAZORPAY', 'CHEQUE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "expense_category" AS ENUM (
    'RENT',
    'UTILITIES',
    'SALARIES',
    'MARKETING',
    'SOFTWARE',
    'EQUIPMENT',
    'PRINTING',
    'MAINTENANCE',
    'TRAVEL',
    'MISCELLANEOUS'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "expense_approval_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "student_profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE CASCADE,
  "guardian_name" varchar(120),
  "guardian_mobile" varchar(20),
  "guardian_relation" varchar(64),
  "address" text,
  "status" "student_status" NOT NULL DEFAULT 'ACTIVE',
  "remarks" text,
  "updated_by_user_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "student_profiles_student_id_uidx" ON "student_profiles" ("student_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "student_profiles_status_idx" ON "student_profiles" ("status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "student_fee_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "enrollment_id" uuid NOT NULL REFERENCES "course_enrollments"("id") ON DELETE RESTRICT,
  "student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE RESTRICT,
  "course_id" uuid REFERENCES "courses"("id") ON DELETE SET NULL,
  "online_fee_inr" integer NOT NULL DEFAULT 0,
  "optional_classroom_opted" boolean NOT NULL DEFAULT false,
  "optional_classroom_fee_inr" integer NOT NULL DEFAULT 0,
  "gross_fee_inr" integer NOT NULL,
  "discount_inr" integer NOT NULL DEFAULT 0,
  "net_payable_inr" integer NOT NULL,
  "paid_amount_inr" integer NOT NULL DEFAULT 0,
  "balance_due_inr" integer NOT NULL,
  "plan_type" "fee_plan_type" NOT NULL DEFAULT 'FULL',
  "status" "fee_plan_status" NOT NULL DEFAULT 'PENDING',
  "notes" text,
  "created_by_user_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "student_fee_plans_amounts_non_negative_chk" CHECK (
    "online_fee_inr" >= 0
    AND "optional_classroom_fee_inr" >= 0
    AND "gross_fee_inr" >= 0
    AND "discount_inr" >= 0
    AND "net_payable_inr" >= 0
    AND "paid_amount_inr" >= 0
  ),
  CONSTRAINT "student_fee_plans_balance_due_non_negative_chk" CHECK ("balance_due_inr" >= 0),
  CONSTRAINT "student_fee_plans_paid_lte_net_chk" CHECK ("paid_amount_inr" <= "net_payable_inr"),
  CONSTRAINT "student_fee_plans_balance_reconciled_chk" CHECK ("balance_due_inr" = "net_payable_inr" - "paid_amount_inr")
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "student_fee_plans_enrollment_uidx" ON "student_fee_plans" ("enrollment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "student_fee_plans_student_idx" ON "student_fee_plans" ("student_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "student_fee_plans_status_idx" ON "student_fee_plans" ("status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "fee_installments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "fee_plan_id" uuid NOT NULL REFERENCES "student_fee_plans"("id") ON DELETE CASCADE,
  "installment_number" integer NOT NULL,
  "due_date" timestamp with time zone NOT NULL,
  "amount_inr" integer NOT NULL,
  "paid_amount_inr" integer NOT NULL DEFAULT 0,
  "status" "fee_installment_status" NOT NULL DEFAULT 'UPCOMING',
  "remarks" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "fee_installments_number_positive_chk" CHECK ("installment_number" >= 1),
  CONSTRAINT "fee_installments_amount_positive_chk" CHECK ("amount_inr" > 0),
  CONSTRAINT "fee_installments_paid_bounds_chk" CHECK ("paid_amount_inr" >= 0 AND "paid_amount_inr" <= "amount_inr")
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "fee_installments_plan_number_uidx" ON "fee_installments" ("fee_plan_id", "installment_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fee_installments_due_date_idx" ON "fee_installments" ("due_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fee_installments_status_idx" ON "fee_installments" ("status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "fee_payments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "receipt_number" varchar(40) NOT NULL,
  "fee_plan_id" uuid NOT NULL REFERENCES "student_fee_plans"("id") ON DELETE RESTRICT,
  "installment_id" uuid REFERENCES "fee_installments"("id") ON DELETE RESTRICT,
  "student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE RESTRICT,
  "fee_component" varchar(32) NOT NULL DEFAULT 'COMBINED',
  "amount_inr" integer NOT NULL,
  "payment_mode" "payment_mode" NOT NULL,
  "transaction_ref" varchar(120),
  "payment_date" timestamp with time zone NOT NULL DEFAULT now(),
  "remarks" text,
  "recorded_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "fee_payments_amount_positive_chk" CHECK ("amount_inr" > 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "fee_payments_receipt_number_uidx" ON "fee_payments" ("receipt_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fee_payments_fee_plan_idx" ON "fee_payments" ("fee_plan_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fee_payments_student_idx" ON "fee_payments" ("student_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fee_payments_payment_date_idx" ON "fee_payments" ("payment_date");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "fee_refunds" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "refund_number" varchar(40) NOT NULL,
  "payment_id" uuid NOT NULL REFERENCES "fee_payments"("id") ON DELETE RESTRICT,
  "student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE RESTRICT,
  "amount_inr" integer NOT NULL,
  "reason" text NOT NULL,
  "refund_mode" "payment_mode" NOT NULL,
  "approved_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "refunded_at" timestamp with time zone NOT NULL DEFAULT now(),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "fee_refunds_amount_positive_chk" CHECK ("amount_inr" > 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "fee_refunds_refund_number_uidx" ON "fee_refunds" ("refund_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fee_refunds_payment_idx" ON "fee_refunds" ("payment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fee_refunds_student_idx" ON "fee_refunds" ("student_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "office_expenses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "expense_number" varchar(40) NOT NULL,
  "category" "expense_category" NOT NULL,
  "vendor_name" varchar(160) NOT NULL,
  "amount_inr" integer NOT NULL,
  "expense_date" timestamp with time zone NOT NULL,
  "payment_mode" "payment_mode" NOT NULL,
  "description" text NOT NULL,
  "approval_status" "expense_approval_status" NOT NULL DEFAULT 'PENDING',
  "recorded_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "approved_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "approved_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "office_expenses_amount_positive_chk" CHECK ("amount_inr" > 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "office_expenses_expense_number_uidx" ON "office_expenses" ("expense_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "office_expenses_category_idx" ON "office_expenses" ("category");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "office_expenses_date_idx" ON "office_expenses" ("expense_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "office_expenses_approval_status_idx" ON "office_expenses" ("approval_status");--> statement-breakpoint

-- Immutable append-only enforcement on `public.fee_payments` and `public.fee_refunds`
-- Financial receipts and refund entries may never be updated, deleted, or truncated.
CREATE OR REPLACE FUNCTION "public"."prevent_financial_ledger_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION '% is append-only; % operations are prohibited on immutable financial records', TG_TABLE_NAME, TG_OP
    USING ERRCODE = '55000';
END;
$$;--> statement-breakpoint

DROP TRIGGER IF EXISTS "fee_payments_no_update_delete" ON "public"."fee_payments";--> statement-breakpoint
CREATE TRIGGER "fee_payments_no_update_delete"
  BEFORE UPDATE OR DELETE ON "public"."fee_payments"
  FOR EACH ROW
  EXECUTE FUNCTION "public"."prevent_financial_ledger_mutation"();--> statement-breakpoint

DROP TRIGGER IF EXISTS "fee_payments_no_truncate" ON "public"."fee_payments";--> statement-breakpoint
CREATE TRIGGER "fee_payments_no_truncate"
  BEFORE TRUNCATE ON "public"."fee_payments"
  FOR EACH STATEMENT
  EXECUTE FUNCTION "public"."prevent_financial_ledger_mutation"();--> statement-breakpoint

REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "public"."fee_payments" FROM PUBLIC;--> statement-breakpoint

DROP TRIGGER IF EXISTS "fee_refunds_no_update_delete" ON "public"."fee_refunds";--> statement-breakpoint
CREATE TRIGGER "fee_refunds_no_update_delete"
  BEFORE UPDATE OR DELETE ON "public"."fee_refunds"
  FOR EACH ROW
  EXECUTE FUNCTION "public"."prevent_financial_ledger_mutation"();--> statement-breakpoint

DROP TRIGGER IF EXISTS "fee_refunds_no_truncate" ON "public"."fee_refunds";--> statement-breakpoint
CREATE TRIGGER "fee_refunds_no_truncate"
  BEFORE TRUNCATE ON "public"."fee_refunds"
  FOR EACH STATEMENT
  EXECUTE FUNCTION "public"."prevent_financial_ledger_mutation"();--> statement-breakpoint

REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "public"."fee_refunds" FROM PUBLIC;--> statement-breakpoint

-- Seed 7 Phase 4.0 granular RBAC permissions idempotently
INSERT INTO "admin_permissions" ("permission_key", "resource", "action", "description", "is_system_managed")
VALUES
  ('students.manage', 'students', 'manage', 'Update admitted student profile details, guardian information, address, and academic status.', true),
  ('fees.view', 'fees', 'view', 'View student fee plans, installment schedules, payment receipts, and refund records.', true),
  ('fees.collect', 'fees', 'collect', 'Create student fee plans and record immutable fee payment receipts.', true),
  ('fees.refund', 'fees', 'refund', 'Issue audited, immutable student fee refunds against recorded payments.', true),
  ('finance.view', 'finance', 'view', 'View institutional financial summaries, collections ledger, and office expense reports.', true),
  ('expenses.manage', 'expenses', 'manage', 'Record and manage operational office expense entries.', true),
  ('expenses.approve', 'expenses', 'approve', 'Approve or reject submitted office expense entries.', true)
ON CONFLICT ("permission_key") DO NOTHING;--> statement-breakpoint

-- Idempotent Phase 4.0 RBAC role grants matching `server/auth/rbac.ts` 1:1
INSERT INTO "admin_role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "admin_roles" r
JOIN "admin_permissions" p ON (
  (r."role_key" IN ('OWNER', 'SUPER_ADMIN', 'ADMIN') AND p."permission_key" IN (
    'students.manage',
    'fees.view',
    'fees.collect',
    'fees.refund',
    'finance.view',
    'expenses.manage',
    'expenses.approve'
  ))
  OR (r."role_key" = 'VIEWER' AND p."permission_key" IN (
    'fees.view',
    'students.view'
  ))
)
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

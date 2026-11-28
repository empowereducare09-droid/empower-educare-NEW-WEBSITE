-- Phase 7: Bank Deposit Ledger, Enhanced Bank Transfer Fields, Receipt Corrections & Student Profile Enhancements

ALTER TYPE "public"."student_status" ADD VALUE IF NOT EXISTS 'ON_HOLD';--> statement-breakpoint

ALTER TABLE "public"."students"
  ADD COLUMN IF NOT EXISTS "date_of_birth" varchar(10);--> statement-breakpoint

ALTER TABLE "public"."fee_payments"
  ADD COLUMN IF NOT EXISTS "bank_name" text,
  ADD COLUMN IF NOT EXISTS "deposit_date" varchar(10),
  ADD COLUMN IF NOT EXISTS "replaces_payment_id" uuid REFERENCES "public"."fee_payments"("id") ON DELETE RESTRICT;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "public"."bank_deposits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "deposit_code" varchar(40) NOT NULL,
  "amount_inr" integer NOT NULL,
  "bank_account_name" text NOT NULL,
  "deposit_date" varchar(10) NOT NULL,
  "slip_or_utr_ref" varchar(120),
  "deposited_by" varchar(120),
  "notes" text,
  "recorded_by" uuid REFERENCES "public"."admin_users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "bank_deposits_amount_positive_chk" CHECK ("amount_inr" > 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "bank_deposits_deposit_code_uidx" ON "public"."bank_deposits" ("deposit_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "bank_deposits_deposit_date_idx" ON "public"."bank_deposits" ("deposit_date");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "public"."fee_payment_corrections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "voided_payment_id" uuid NOT NULL REFERENCES "public"."fee_payments"("id") ON DELETE RESTRICT,
  "replacement_payment_id" uuid NOT NULL REFERENCES "public"."fee_payments"("id") ON DELETE RESTRICT,
  "correction_reason" text NOT NULL,
  "corrected_by" uuid REFERENCES "public"."admin_users"("id") ON DELETE SET NULL,
  "corrected_at" timestamp with time zone NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "fee_payment_corrections_voided_uidx" ON "public"."fee_payment_corrections" ("voided_payment_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "fee_payment_corrections_replacement_uidx" ON "public"."fee_payment_corrections" ("replacement_payment_id");--> statement-breakpoint

-- Append-only enforcement on `public.fee_payment_corrections`
DROP TRIGGER IF EXISTS "fee_payment_corrections_no_update_delete" ON "public"."fee_payment_corrections";--> statement-breakpoint
CREATE TRIGGER "fee_payment_corrections_no_update_delete"
  BEFORE UPDATE OR DELETE ON "public"."fee_payment_corrections"
  FOR EACH ROW
  EXECUTE FUNCTION "public"."prevent_financial_ledger_mutation"();--> statement-breakpoint

DROP TRIGGER IF EXISTS "fee_payment_corrections_no_truncate" ON "public"."fee_payment_corrections";--> statement-breakpoint
CREATE TRIGGER "fee_payment_corrections_no_truncate"
  BEFORE TRUNCATE ON "public"."fee_payment_corrections"
  FOR EACH STATEMENT
  EXECUTE FUNCTION "public"."prevent_financial_ledger_mutation"();--> statement-breakpoint

REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "public"."fee_payment_corrections" FROM PUBLIC;

-- Empower Educare Phase 10 Step 3B:
-- 1) Public Razorpay + Bank UPI QR Fee Payment Submissions (pending verification queue)
-- 2) Career Placement Cell CRM lead source for Offline/Online Job Assistance

ALTER TYPE crm_lead_source ADD VALUE IF NOT EXISTS 'CAREER_PLACEMENT_CELL';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fee_payment_submission_method') THEN
    CREATE TYPE fee_payment_submission_method AS ENUM ('UPI_QR', 'RAZORPAY');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fee_payment_submission_status') THEN
    CREATE TYPE fee_payment_submission_status AS ENUM ('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS fee_payment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_ref varchar(40) NOT NULL,
  idempotency_key varchar(128),
  payment_method fee_payment_submission_method NOT NULL DEFAULT 'UPI_QR',
  student_or_admission_id varchar(64),
  student_name varchar(120) NOT NULL,
  mobile varchar(20) NOT NULL,
  course_slug varchar(140) NOT NULL,
  course_title varchar(220) NOT NULL,
  amount_inr integer NOT NULL,
  utr_or_reference varchar(120) NOT NULL,
  gateway_order_id varchar(120),
  gateway_payment_id varchar(120),
  payment_date varchar(10) NOT NULL,
  notes text,
  status fee_payment_submission_status NOT NULL DEFAULT 'PENDING_VERIFICATION',
  gateway_signature_verified boolean NOT NULL DEFAULT false,
  submitted_at_ist varchar(64) NOT NULL,
  verified_by uuid REFERENCES admin_users(id) ON DELETE SET NULL,
  verified_at timestamp with time zone,
  verification_remark text,
  linked_fee_plan_id uuid REFERENCES student_fee_plans(id) ON DELETE SET NULL,
  linked_receipt_id uuid REFERENCES fee_payments(id) ON DELETE SET NULL,
  linked_receipt_number varchar(40),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT fee_payment_submissions_amount_positive_chk CHECK (amount_inr > 0 AND amount_inr <= 10000000)
);

CREATE UNIQUE INDEX IF NOT EXISTS fee_payment_submissions_ref_uidx
  ON fee_payment_submissions (submission_ref);
CREATE UNIQUE INDEX IF NOT EXISTS fee_payment_submissions_idempotency_uidx
  ON fee_payment_submissions (idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS fee_payment_submissions_status_idx
  ON fee_payment_submissions (status);
CREATE INDEX IF NOT EXISTS fee_payment_submissions_created_idx
  ON fee_payment_submissions (created_at);

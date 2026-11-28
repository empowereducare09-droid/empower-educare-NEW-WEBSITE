-- Empower Educare Phase 9: Reconciled S. No. 119 Register + Blueprint v3.0 Fields
-- Strictly excludes sensitive government ID numbers (Aadhaar, PAN, Passport, Voter ID).

ALTER TABLE admissions
  ADD COLUMN IF NOT EXISTS registration_no varchar(64),
  ADD COLUMN IF NOT EXISTS roll_no varchar(64),
  ADD COLUMN IF NOT EXISTS admission_date varchar(10),
  ADD COLUMN IF NOT EXISTS guardian_name varchar(120),
  ADD COLUMN IF NOT EXISTS guardian_contact varchar(20),
  ADD COLUMN IF NOT EXISTS academic_qualification varchar(120),
  ADD COLUMN IF NOT EXISTS batch_timing varchar(100),
  ADD COLUMN IF NOT EXISTS kit_issued boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kit_issued_date varchar(10),
  ADD COLUMN IF NOT EXISTS study_material_issued boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS study_material_issued_date varchar(10),
  ADD COLUMN IF NOT EXISTS gift_offered boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS gift_notes varchar(300),
  ADD COLUMN IF NOT EXISTS installments_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS module_exam_records_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS overall_percentage integer,
  ADD COLUMN IF NOT EXISTS final_grade varchar(24),
  ADD COLUMN IF NOT EXISTS placement_details jsonb,
  ADD COLUMN IF NOT EXISTS student_photo_url text,
  ADD COLUMN IF NOT EXISTS documents_json jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS registration_no varchar(64),
  ADD COLUMN IF NOT EXISTS roll_no varchar(64),
  ADD COLUMN IF NOT EXISTS admission_date varchar(10),
  ADD COLUMN IF NOT EXISTS academic_qualification varchar(120),
  ADD COLUMN IF NOT EXISTS batch_timing varchar(100),
  ADD COLUMN IF NOT EXISTS kit_issued boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kit_issued_date varchar(10),
  ADD COLUMN IF NOT EXISTS study_material_issued boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS study_material_issued_date varchar(10),
  ADD COLUMN IF NOT EXISTS gift_offered boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS gift_notes varchar(300),
  ADD COLUMN IF NOT EXISTS installments_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS module_exam_records_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS overall_percentage integer,
  ADD COLUMN IF NOT EXISTS final_grade varchar(24),
  ADD COLUMN IF NOT EXISTS placement_details jsonb,
  ADD COLUMN IF NOT EXISTS student_photo_url text,
  ADD COLUMN IF NOT EXISTS documents_json jsonb NOT NULL DEFAULT '[]'::jsonb;

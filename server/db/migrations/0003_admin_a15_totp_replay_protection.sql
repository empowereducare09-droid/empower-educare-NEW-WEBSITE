-- EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE A1.5 TOTP REPLAY PROTECTION
-- Deterministic, additive, non-destructive migration preserving all existing rows.
-- Stores ONLY the integer RFC 6238 30-second time-step counter (never plaintext TOTP codes).
-- Rollback note: ALTER TABLE "public"."admin_users" DROP COLUMN IF EXISTS "mfa_last_totp_step";

ALTER TABLE "public"."admin_users"
  ADD COLUMN IF NOT EXISTS "mfa_last_totp_step" bigint;

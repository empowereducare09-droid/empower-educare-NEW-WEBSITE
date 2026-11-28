-- EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE A1.4 APPEND-ONLY AUDIT PROTECTION
-- Enforces database-level rejection of UPDATE, DELETE, and TRUNCATE on `public.audit_logs`.
-- NOTE: A sufficiently privileged PostgreSQL database owner or superuser may alter or
-- disable triggers. Production deployments should run migrations with a privileged role
-- and run the Fastify backend with a least-privilege application role granted only
-- SELECT and INSERT on `public.audit_logs`.

CREATE OR REPLACE FUNCTION "public"."prevent_audit_logs_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; % operations are prohibited', TG_OP
    USING ERRCODE = '55000';
END;
$$;--> statement-breakpoint
CREATE TRIGGER "audit_logs_no_update_delete"
  BEFORE UPDATE OR DELETE ON "public"."audit_logs"
  FOR EACH ROW
  EXECUTE FUNCTION "public"."prevent_audit_logs_mutation"();--> statement-breakpoint
CREATE TRIGGER "audit_logs_no_truncate"
  BEFORE TRUNCATE ON "public"."audit_logs"
  FOR EACH STATEMENT
  EXECUTE FUNCTION "public"."prevent_audit_logs_mutation"();--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "public"."audit_logs" FROM PUBLIC;
-- Phase 3.0 — Idempotent RBAC role-to-permission grants for CRM & Admissions.
-- Aligns PostgreSQL `admin_role_permissions` 1:1 with `SYSTEM_ROLES` in `server/auth/rbac.ts`.
-- `CONTENT_MANAGER` and `COURSE_MANAGER` are intentionally excluded (least-privilege).

INSERT INTO "admin_role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "admin_roles" r
JOIN "admin_permissions" p ON (
  (r."role_key" IN ('OWNER', 'SUPER_ADMIN', 'ADMIN', 'ENQUIRY_MANAGER') AND p."permission_key" IN (
    'crm.leads.view',
    'crm.leads.create',
    'crm.leads.update',
    'crm.leads.assign',
    'crm.followups.manage',
    'crm.leads.convert',
    'admissions.view',
    'admissions.create',
    'admissions.update',
    'students.view'
  ))
  OR (r."role_key" = 'VIEWER' AND p."permission_key" IN (
    'crm.leads.view',
    'admissions.view',
    'students.view'
  ))
)
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

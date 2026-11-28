import { sql } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { adminUsers } from './admin.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — APPEND-ONLY AUDIT LOG SCHEMA (PHASE A1.4)
 *
 * Stores structured security and administrative audit events for the independent
 * `empower_master_admin` database.
 *
 * SECURITY & APPEND-ONLY GUARANTEES:
 * - Database-level PostgreSQL triggers (`audit_logs_no_update_delete` and
 *   `audit_logs_no_truncate`) reject UPDATE, DELETE, and TRUNCATE operations.
 * - Never stores passwords, Firebase ID tokens, session tokens/hashes, cookies,
 *   TOTP secrets, OTP codes, recovery codes, DB URLs, API keys, or raw request bodies.
 * - `metadata` accepts only explicitly allowlisted flat scalar fields per action.
 * - Limitation: a sufficiently privileged PostgreSQL superuser or table owner can
 *   alter or disable triggers; production deployments should separate migration-owner
 *   privileges from ordinary application database credentials.
 */

export const auditOutcomeEnum = pgEnum('audit_outcome', ['success', 'failure']);

export type AuditOutcome = (typeof auditOutcomeEnum.enumValues)[number];

export type AuditMetadataScalar = string | number | boolean | null;
export type AuditMetadataMap = Record<string, AuditMetadataScalar>;

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    actorUserId: uuid('actor_user_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    actorFirebaseUid: varchar('actor_firebase_uid', { length: 128 }),
    actorRoleSnapshot: jsonb('actor_role_snapshot')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    action: varchar('action', { length: 96 }).notNull(),
    resourceType: varchar('resource_type', { length: 64 }).notNull(),
    resourceId: varchar('resource_id', { length: 128 }),
    outcome: auditOutcomeEnum('outcome').notNull(),
    requestId: varchar('request_id', { length: 128 }),
    /** Populated only when explicitly enabled via AUDIT_LOG_CAPTURE_IP=true. */
    ipAddress: varchar('ip_address', { length: 64 }),
    /** Limited and sanitized user-agent summary (max 160 chars). */
    userAgent: varchar('user_agent', { length: 160 }),
    /** Restricted allowlisted scalar metadata only (never raw request bodies). */
    metadata: jsonb('metadata')
      .$type<AuditMetadataMap>()
      .notNull()
      .default(sql`'{}'::jsonb`),
  },
  (table) => [
    index('audit_logs_occurred_at_idx').on(table.occurredAt),
    index('audit_logs_actor_user_id_idx').on(table.actorUserId),
    index('audit_logs_action_idx').on(table.action),
    index('audit_logs_resource_idx').on(table.resourceType, table.resourceId),
    index('audit_logs_request_id_idx').on(table.requestId),
    index('audit_logs_outcome_idx').on(table.outcome),
  ]
);

export type AuditLogRecord = typeof auditLogs.$inferSelect;
export type NewAuditLogRecord = typeof auditLogs.$inferInsert;

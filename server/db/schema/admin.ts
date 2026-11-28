import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — IDENTITY & RBAC POSTGRESQL SCHEMA (PHASE A1.3 / A1.5)
 *
 * Strictly limited to the six approved Master Admin identity, RBAC, and session tables:
 * 1. `admin_users`
 * 2. `admin_roles`
 * 3. `admin_permissions`
 * 4. `admin_user_roles`
 * 5. `admin_role_permissions`
 * 6. `admin_sessions`
 *
 * SECURITY & GOVERNANCE INVARIANTS:
 * - Master Admin PostgreSQL (`empower_master_admin`) is the SOLE authorization authority.
 * - Never stores plaintext session tokens (SHA-256 hex hash only in `admin_sessions.token_hash`).
 * - Never stores plaintext TOTP secrets (AES-256-GCM ciphertext only).
 * - Never stores plaintext TOTP codes (stores only integer 30s time-step counter for replay prevention).
 * - Never stores plaintext recovery codes (salted SHA-256/HMAC hashes only).
 * - Enforces single initial Owner bootstrap at the database level via a partial unique index.
 */

export const adminUserStatusEnum = pgEnum('admin_user_status', [
  'pending',
  'active',
  'suspended',
  'disabled',
]);

export const adminSessionStateEnum = pgEnum('admin_session_state', [
  'mfa_enrollment_required',
  'mfa_required',
  'active',
]);

export type AdminUserStatus = (typeof adminUserStatusEnum.enumValues)[number];
export type AdminSessionState = (typeof adminSessionStateEnum.enumValues)[number];

export interface StoredRecoveryCodeHash {
  readonly hash: string;
  readonly usedAt: string | null;
}

/**
 * 1. `admin_users`
 * Authoritative Master Admin identity records bound to verified Firebase UIDs.
 */
export const adminUsers = pgTable(
  'admin_users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    firebaseUid: varchar('firebase_uid', { length: 128 }).notNull(),
    email: varchar('email', { length: 320 }).notNull(),
    displayName: varchar('display_name', { length: 160 }),
    status: adminUserStatusEnum('status').notNull().default('pending'),
    mfaEnrolled: boolean('mfa_enrolled').notNull().default(false),
    /** AES-256-GCM encrypted active TOTP secret (never plaintext). */
    mfaSecretEncrypted: text('mfa_secret_encrypted'),
    /** AES-256-GCM encrypted pending TOTP secret awaiting verification before activation. */
    mfaPendingSecretEncrypted: text('mfa_pending_secret_encrypted'),
    mfaEnrolledAt: timestamp('mfa_enrolled_at', { withTimezone: true }),
    /** Last accepted RFC 6238 30-second TOTP time-step counter for atomic replay prevention (never stores OTP code). */
    mfaLastTotpStep: bigint('mfa_last_totp_step', { mode: 'number' }),
    /** Single-use recovery code hashes only (never plaintext codes). */
    mfaRecoveryCodeHashes: jsonb('mfa_recovery_code_hashes')
      .$type<StoredRecoveryCodeHash[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    /** Database-level lock flag ensuring only one initial Owner bootstrap can ever occur. */
    isInitialOwnerBootstrap: boolean('is_initial_owner_bootstrap')
      .notNull()
      .default(false),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('admin_users_firebase_uid_uidx').on(table.firebaseUid),
    uniqueIndex('admin_users_email_uidx').on(table.email),
    index('admin_users_status_idx').on(table.status),
    // Database-level guarantee preventing a second initial Owner bootstrap operation.
    uniqueIndex('admin_users_single_initial_owner_bootstrap_uidx')
      .on(table.isInitialOwnerBootstrap)
      .where(sql`${table.isInitialOwnerBootstrap} = true`),
  ]
);

/**
 * 2. `admin_roles`
 * Authoritative RBAC role catalogue with system-managed protection.
 */
export const adminRoles = pgTable(
  'admin_roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roleKey: varchar('role_key', { length: 64 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description').notNull(),
    isSystemManaged: boolean('is_system_managed').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex('admin_roles_role_key_uidx').on(table.roleKey)]
);

/**
 * 3. `admin_permissions`
 * Granular `resource.action` permission catalogue with system-managed protection.
 */
export const adminPermissions = pgTable(
  'admin_permissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    permissionKey: varchar('permission_key', { length: 128 }).notNull(),
    resource: varchar('resource', { length: 64 }).notNull(),
    action: varchar('action', { length: 64 }).notNull(),
    description: text('description').notNull(),
    isSystemManaged: boolean('is_system_managed').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('admin_permissions_permission_key_uidx').on(table.permissionKey),
    uniqueIndex('admin_permissions_resource_action_uidx').on(
      table.resource,
      table.action
    ),
  ]
);

/**
 * 4. `admin_user_roles`
 * Many-to-many assignment between Master Admin users and roles.
 */
export const adminUserRoles = pgTable(
  'admin_user_roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    adminUserId: uuid('admin_user_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id')
      .notNull()
      .references(() => adminRoles.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('admin_user_roles_user_role_uidx').on(
      table.adminUserId,
      table.roleId
    ),
    index('admin_user_roles_admin_user_id_idx').on(table.adminUserId),
    index('admin_user_roles_role_id_idx').on(table.roleId),
  ]
);

/**
 * 5. `admin_role_permissions`
 * Many-to-many assignment between roles and granular permissions.
 */
export const adminRolePermissions = pgTable(
  'admin_role_permissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => adminRoles.id, { onDelete: 'cascade' }),
    permissionId: uuid('permission_id')
      .notNull()
      .references(() => adminPermissions.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('admin_role_permissions_role_permission_uidx').on(
      table.roleId,
      table.permissionId
    ),
    index('admin_role_permissions_role_id_idx').on(table.roleId),
    index('admin_role_permissions_permission_id_idx').on(table.permissionId),
  ]
);

/**
 * 6. `admin_sessions`
 * Opaque backend-managed sessions storing ONLY the SHA-256 hex digest of the
 * 256-bit session token, along with explicit idle/absolute expiry and revocation metadata.
 */
export const adminSessions = pgTable(
  'admin_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    adminUserId: uuid('admin_user_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    /** Lowercase 64-char SHA-256 hex hash of the raw opaque session token (never plaintext). */
    tokenHash: char('token_hash', { length: 64 }).notNull(),
    state: adminSessionStateEnum('state').notNull().default('active'),
    mfaVerifiedAt: timestamp('mfa_verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    idleExpiresAt: timestamp('idle_expires_at', { withTimezone: true }).notNull(),
    absoluteExpiresAt: timestamp('absolute_expires_at', {
      withTimezone: true,
    }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedReason: varchar('revoked_reason', { length: 120 }),
    userAgentSummary: varchar('user_agent_summary', { length: 160 }),
  },
  (table) => [
    uniqueIndex('admin_sessions_token_hash_uidx').on(table.tokenHash),
    index('admin_sessions_admin_user_id_idx').on(table.adminUserId),
    index('admin_sessions_user_active_idx').on(table.adminUserId, table.revokedAt),
    index('admin_sessions_idle_expires_at_idx').on(table.idleExpiresAt),
    index('admin_sessions_absolute_expires_at_idx').on(table.absoluteExpiresAt),
  ]
);

export type AdminUserRecord = typeof adminUsers.$inferSelect;
export type NewAdminUserRecord = typeof adminUsers.$inferInsert;
export type AdminRoleRecord = typeof adminRoles.$inferSelect;
export type AdminPermissionRecord = typeof adminPermissions.$inferSelect;
export type AdminSessionRecord = typeof adminSessions.$inferSelect;

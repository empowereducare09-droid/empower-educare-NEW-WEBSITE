import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import type { MasterAdminDb, MasterAdminTransaction } from '../db/client.js';
import {
  adminPermissions,
  adminRolePermissions,
  adminRoles,
  adminSessions,
  adminUserRoles,
  adminUsers,
  type AdminSessionState,
  type AdminUserStatus,
} from '../db/schema/admin.js';
import {
  auditLogs,
  type AuditMetadataMap,
  type AuditOutcome,
} from '../db/schema/audit.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — ADMIN MANAGEMENT REPOSITORY (PHASE A1.5)
 *
 * Provides strictly sanitized, parameterized PostgreSQL persistence for:
 * - Dashboard overview aggregates
 * - Admin Users (listing, filtering, details, provisioning, profile/status updates, role assignments)
 * - Roles & Permissions (listing, role details, permission matrix, transactional mapping updates)
 * - Active Sessions (listing, single revocation, revoke-all for user)
 * - Append-only Audit Logs (read-only listing, filtering, single event inspection)
 *
 * SECURITY GUARANTEES:
 * - Never selects or returns session token hashes, TOTP encrypted secrets,
 *   pending TOTP secrets, recovery-code hashes, or internal step counters.
 * - All mutations run inside explicit PostgreSQL transactions alongside caller-supplied
 *   `onAudit(tx)` callbacks so critical audit logs commit or roll back atomically.
 * - Never exposes UPDATE, DELETE, or TRUNCATE operations on `audit_logs`.
 */

export interface SafeAdminUserSummary {
  readonly id: string;
  readonly email: string;
  readonly displayName: string | null;
  readonly status: AdminUserStatus;
  readonly mfaEnrolled: boolean;
  readonly mfaEnrolledAt: string | null;
  readonly roles: readonly string[];
  readonly lastLoginAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SafeAdminUserDetail extends SafeAdminUserSummary {
  readonly firebaseUid: string;
  readonly activeSessionCount: number;
  readonly recentActivity: readonly SafeAuditLogSummary[];
}

export interface SafeAdminPermissionSummary {
  readonly id: string;
  readonly permissionKey: string;
  readonly resource: string;
  readonly action: string;
  readonly description: string;
  readonly isSystemManaged: boolean;
}

export interface SafeAdminRoleSummary {
  readonly id: string;
  readonly roleKey: string;
  readonly name: string;
  readonly description: string;
  readonly isSystemManaged: boolean;
  readonly assignedUserCount: number;
  readonly permissions: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type SessionLifecycleStatus = 'active' | 'expired' | 'revoked';

export interface SafeAdminSessionSummary {
  readonly id: string;
  readonly adminUserId: string;
  readonly adminEmail: string;
  readonly adminDisplayName: string | null;
  readonly adminRoles: readonly string[];
  readonly state: AdminSessionState;
  readonly status: SessionLifecycleStatus;
  readonly createdAt: string;
  readonly lastActivityAt: string;
  readonly idleExpiresAt: string;
  readonly absoluteExpiresAt: string;
  readonly mfaVerifiedAt: string | null;
  readonly revokedAt: string | null;
  readonly revokedReason: string | null;
  readonly userAgentSummary: string | null;
}

export interface SafeAuditLogSummary {
  readonly id: string;
  readonly occurredAt: string;
  readonly actorUserId: string | null;
  readonly actorEmail: string | null;
  readonly actorDisplayName: string | null;
  readonly actorRoleSnapshot: readonly string[];
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string | null;
  readonly outcome: AuditOutcome;
  readonly requestId: string | null;
  readonly userAgent: string | null;
  readonly metadata: AuditMetadataMap;
}

export interface AdminDashboardOverviewData {
  readonly counts: {
    readonly totalAdmins: number;
    readonly activeAdmins: number;
    readonly pendingAdmins: number;
    readonly suspendedAdmins: number;
    readonly disabledAdmins: number;
    readonly availableRoles: number;
    readonly activeSessions: number;
  };
  readonly recentSecurityEvents: readonly SafeAuditLogSummary[];
  readonly recentAdminActivities: readonly SafeAuditLogSummary[];
}

export interface PaginatedResult<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
}

export type AdminUserSortField =
  | 'createdAt'
  | 'lastLoginAt'
  | 'email'
  | 'displayName'
  | 'status';

export interface ListAdminUsersQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly role?: string;
  readonly status?: AdminUserStatus;
  readonly sortBy: AdminUserSortField;
  readonly sortDir: 'asc' | 'desc';
}

export interface ListAdminSessionsQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly userId?: string;
  readonly status: 'active' | 'expired' | 'revoked' | 'all';
  readonly now: Date;
}

export interface ListAuditLogsQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly action?: string;
  readonly resourceType?: string;
  readonly outcome?: AuditOutcome;
  readonly actorUserId?: string;
  readonly dateFrom?: Date;
  readonly dateTo?: Date;
  readonly search?: string;
}

export interface GovernanceSnapshot {
  readonly activeOwnerCount: number;
  readonly activeSystemManagerCount: number;
}

export interface TargetAdminGovernanceRecord {
  readonly user: SafeAdminUserSummary;
  readonly permissions: readonly string[];
  readonly activeOwnerCount: number;
  readonly activeSystemManagerCount: number;
}

export class AdminRepositoryConflictError extends Error {
  readonly code:
    | 'ADMIN_EMAIL_ALREADY_EXISTS'
    | 'ADMIN_FIREBASE_UID_ALREADY_EXISTS'
    | 'ROLE_NOT_FOUND'
    | 'PERMISSION_NOT_FOUND'
    | 'USER_NOT_FOUND'
    | 'SESSION_NOT_FOUND';

  constructor(
    code:
      | 'ADMIN_EMAIL_ALREADY_EXISTS'
      | 'ADMIN_FIREBASE_UID_ALREADY_EXISTS'
      | 'ROLE_NOT_FOUND'
      | 'PERMISSION_NOT_FOUND'
      | 'USER_NOT_FOUND'
      | 'SESSION_NOT_FOUND',
    message: string
  ) {
    super(message);
    this.name = 'AdminRepositoryConflictError';
    this.code = code;
  }
}

export interface AdminManagementRepository {
  getOverview(options: {
    readonly now: Date;
    readonly includeAuditStreams: boolean;
  }): Promise<AdminDashboardOverviewData>;

  listUsers(
    query: ListAdminUsersQuery
  ): Promise<PaginatedResult<SafeAdminUserSummary>>;

  getUserDetail(
    userId: string,
    options: { readonly now: Date; readonly includeRecentActivity: boolean }
  ): Promise<SafeAdminUserDetail | null>;

  getUserGovernanceRecord(
    userId: string
  ): Promise<TargetAdminGovernanceRecord | null>;

  createAdminUser(options: {
    readonly firebaseUid: string;
    readonly email: string;
    readonly displayName: string | null;
    readonly status: 'pending' | 'active';
    readonly roleKeys: readonly string[];
    readonly now: Date;
    readonly onAudit?: (
      createdUser: SafeAdminUserSummary,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<SafeAdminUserSummary>;

  updateAdminUser(options: {
    readonly userId: string;
    readonly displayName?: string | null;
    readonly status?: AdminUserStatus;
    readonly revokeActiveSessions: boolean;
    readonly revokeReason?: string;
    readonly now: Date;
    readonly onAudit?: (
      updatedUser: SafeAdminUserSummary,
      revokedSessionCount: number,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<{ readonly user: SafeAdminUserSummary; readonly revokedSessionCount: number }>;

  replaceAdminUserRoles(options: {
    readonly userId: string;
    readonly roleKeys: readonly string[];
    readonly revokeActiveSessions: boolean;
    readonly revokeReason?: string;
    readonly now: Date;
    readonly onAudit?: (
      updatedUser: SafeAdminUserSummary,
      revokedSessionCount: number,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<{ readonly user: SafeAdminUserSummary; readonly revokedSessionCount: number }>;

  listRoles(): Promise<readonly SafeAdminRoleSummary[]>;

  getRoleById(roleId: string): Promise<SafeAdminRoleSummary | null>;

  listPermissions(): Promise<readonly SafeAdminPermissionSummary[]>;

  replaceRolePermissions(options: {
    readonly roleId: string;
    readonly permissionKeys: readonly string[];
    readonly now: Date;
    readonly onAudit?: (
      updatedRole: SafeAdminRoleSummary,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<SafeAdminRoleSummary>;

  listSessions(
    query: ListAdminSessionsQuery
  ): Promise<PaginatedResult<SafeAdminSessionSummary>>;

  getSessionById(
    sessionId: string,
    now: Date
  ): Promise<SafeAdminSessionSummary | null>;

  revokeSessionById(options: {
    readonly sessionId: string;
    readonly reason: string;
    readonly now: Date;
    readonly onAudit?: (
      revokedSession: SafeAdminSessionSummary,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<SafeAdminSessionSummary | null>;

  revokeAllSessionsForUser(options: {
    readonly userId: string;
    readonly reason: string;
    readonly now: Date;
    readonly onAudit?: (
      revokedCount: number,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<{ readonly revokedCount: number }>;

  listAuditLogs(
    query: ListAuditLogsQuery
  ): Promise<PaginatedResult<SafeAuditLogSummary>>;

  getAuditLogById(auditId: string): Promise<SafeAuditLogSummary | null>;
}

const SECURITY_AUDIT_ACTIONS = [
  'auth.firebase_verified',
  'auth.login_success',
  'auth.login_failed',
  'auth.logout',
  'auth.session_revoked',
  'mfa.enrollment_started',
  'mfa.enrollment_completed',
  'mfa.verification_failed',
  'mfa.verification_success',
  'mfa.recovery_code_used',
  'rbac.authorization_denied',
] as const;

const ADMIN_ACTIVITY_ACTIONS = [
  'admin.account_created',
  'admin.account_updated',
  'admin.account_suspended',
  'admin.account_disabled',
  'rbac.role_assigned',
  'rbac.role_removed',
  'rbac.permission_changed',
  'auth.session_revoked',
] as const;

export function deriveSessionStatus(
  session: {
    readonly revokedAt: Date | null;
    readonly idleExpiresAt: Date;
    readonly absoluteExpiresAt: Date;
  },
  now: Date
): SessionLifecycleStatus {
  if (session.revokedAt !== null) {
    return 'revoked';
  }
  const nowMs = now.getTime();
  if (
    nowMs >= session.idleExpiresAt.getTime() ||
    nowMs >= session.absoluteExpiresAt.getTime()
  ) {
    return 'expired';
  }
  return 'active';
}

function mapUserSummary(
  row: {
    id: string;
    email: string;
    displayName: string | null;
    status: AdminUserStatus;
    mfaEnrolled: boolean;
    mfaEnrolledAt: Date | null;
    lastLoginAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
  roles: readonly string[]
): SafeAdminUserSummary {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    status: row.status,
    mfaEnrolled: row.mfaEnrolled,
    mfaEnrolledAt: row.mfaEnrolledAt ? row.mfaEnrolledAt.toISOString() : null,
    roles: [...new Set(roles)].sort(),
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapAuditRow(row: {
  id: string;
  occurredAt: Date;
  actorUserId: string | null;
  actorEmail: string | null;
  actorDisplayName: string | null;
  actorRoleSnapshot: string[];
  action: string;
  resourceType: string;
  resourceId: string | null;
  outcome: AuditOutcome;
  requestId: string | null;
  userAgent: string | null;
  metadata: AuditMetadataMap;
}): SafeAuditLogSummary {
  return {
    id: row.id,
    occurredAt: row.occurredAt.toISOString(),
    actorUserId: row.actorUserId,
    actorEmail: row.actorEmail,
    actorDisplayName: row.actorDisplayName,
    actorRoleSnapshot: [...row.actorRoleSnapshot],
    action: row.action,
    resourceType: row.resourceType,
    resourceId: row.resourceId,
    outcome: row.outcome,
    requestId: row.requestId,
    userAgent: row.userAgent,
    metadata: { ...row.metadata },
  };
}

export function createDrizzleAdminRepository(
  db: MasterAdminDb
): AdminManagementRepository {
  type DbExecutor = MasterAdminDb | MasterAdminTransaction;

  async function loadUserRolesMap(
    executor: DbExecutor,
    userIds: readonly string[]
  ): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (userIds.length === 0) return map;

    const rows = await executor
      .select({
        adminUserId: adminUserRoles.adminUserId,
        roleKey: adminRoles.roleKey,
      })
      .from(adminUserRoles)
      .innerJoin(adminRoles, eq(adminUserRoles.roleId, adminRoles.id))
      .where(inArray(adminUserRoles.adminUserId, [...userIds]));

    for (const row of rows) {
      const existing = map.get(row.adminUserId) ?? [];
      existing.push(row.roleKey);
      map.set(row.adminUserId, existing);
    }
    return map;
  }

  async function loadUserPermissions(
    executor: DbExecutor,
    userId: string
  ): Promise<string[]> {
    const rows = await executor
      .select({ permissionKey: adminPermissions.permissionKey })
      .from(adminUserRoles)
      .innerJoin(
        adminRolePermissions,
        eq(adminUserRoles.roleId, adminRolePermissions.roleId)
      )
      .innerJoin(
        adminPermissions,
        eq(adminRolePermissions.permissionId, adminPermissions.id)
      )
      .where(eq(adminUserRoles.adminUserId, userId));

    return [...new Set(rows.map((r) => r.permissionKey))].sort();
  }

  async function loadGovernanceSnapshot(
    executor: DbExecutor
  ): Promise<GovernanceSnapshot> {
    const activeOwners = await executor
      .select({ id: adminUsers.id })
      .from(adminUsers)
      .innerJoin(adminUserRoles, eq(adminUsers.id, adminUserRoles.adminUserId))
      .innerJoin(adminRoles, eq(adminUserRoles.roleId, adminRoles.id))
      .where(
        and(eq(adminUsers.status, 'active'), eq(adminRoles.roleKey, 'OWNER'))
      );

    const activeManagers = await executor
      .select({
        userId: adminUsers.id,
        permissionKey: adminPermissions.permissionKey,
      })
      .from(adminUsers)
      .innerJoin(adminUserRoles, eq(adminUsers.id, adminUserRoles.adminUserId))
      .innerJoin(
        adminRolePermissions,
        eq(adminUserRoles.roleId, adminRolePermissions.roleId)
      )
      .innerJoin(
        adminPermissions,
        eq(adminRolePermissions.permissionId, adminPermissions.id)
      )
      .where(
        and(
          eq(adminUsers.status, 'active'),
          inArray(adminPermissions.permissionKey, ['admins.manage', 'roles.manage'])
        )
      );

    const permsByUser = new Map<string, Set<string>>();
    for (const row of activeManagers) {
      const set = permsByUser.get(row.userId) ?? new Set<string>();
      set.add(row.permissionKey);
      permsByUser.set(row.userId, set);
    }

    let systemManagerCount = 0;
    for (const perms of permsByUser.values()) {
      if (perms.has('admins.manage') && perms.has('roles.manage')) {
        systemManagerCount += 1;
      }
    }

    return {
      activeOwnerCount: new Set(activeOwners.map((r) => r.id)).size,
      activeSystemManagerCount: systemManagerCount,
    };
  }

  async function loadRoleSummaryById(
    executor: DbExecutor,
    roleId: string
  ): Promise<SafeAdminRoleSummary | null> {
    const [role] = await executor
      .select()
      .from(adminRoles)
      .where(eq(adminRoles.id, roleId))
      .limit(1);

    if (!role) return null;

    const permRows = await executor
      .select({ permissionKey: adminPermissions.permissionKey })
      .from(adminRolePermissions)
      .innerJoin(
        adminPermissions,
        eq(adminRolePermissions.permissionId, adminPermissions.id)
      )
      .where(eq(adminRolePermissions.roleId, role.id));

    const [userCountRow] = await executor
      .select({ total: count() })
      .from(adminUserRoles)
      .where(eq(adminUserRoles.roleId, role.id));

    return {
      id: role.id,
      roleKey: role.roleKey,
      name: role.name,
      description: role.description,
      isSystemManaged: role.isSystemManaged,
      assignedUserCount: Number(userCountRow?.total ?? 0),
      permissions: [...new Set(permRows.map((p) => p.permissionKey))].sort(),
      createdAt: role.createdAt.toISOString(),
      updatedAt: role.updatedAt.toISOString(),
    };
  }

  async function loadRecentAuditRows(
    executor: DbExecutor,
    actions: readonly string[],
    limit: number
  ): Promise<SafeAuditLogSummary[]> {
    const rows = await executor
      .select({
        id: auditLogs.id,
        occurredAt: auditLogs.occurredAt,
        actorUserId: auditLogs.actorUserId,
        actorEmail: adminUsers.email,
        actorDisplayName: adminUsers.displayName,
        actorRoleSnapshot: auditLogs.actorRoleSnapshot,
        action: auditLogs.action,
        resourceType: auditLogs.resourceType,
        resourceId: auditLogs.resourceId,
        outcome: auditLogs.outcome,
        requestId: auditLogs.requestId,
        userAgent: auditLogs.userAgent,
        metadata: auditLogs.metadata,
      })
      .from(auditLogs)
      .leftJoin(adminUsers, eq(auditLogs.actorUserId, adminUsers.id))
      .where(inArray(auditLogs.action, [...actions]))
      .orderBy(desc(auditLogs.occurredAt))
      .limit(limit);

    return rows.map(mapAuditRow);
  }

  return {
    async getOverview({ now, includeAuditStreams }) {
      const statusCounts = await db
        .select({
          status: adminUsers.status,
          total: count(),
        })
        .from(adminUsers)
        .groupBy(adminUsers.status);

      let totalAdmins = 0;
      let activeAdmins = 0;
      let pendingAdmins = 0;
      let suspendedAdmins = 0;
      let disabledAdmins = 0;

      for (const row of statusCounts) {
        const n = Number(row.total ?? 0);
        totalAdmins += n;
        if (row.status === 'active') activeAdmins = n;
        else if (row.status === 'pending') pendingAdmins = n;
        else if (row.status === 'suspended') suspendedAdmins = n;
        else if (row.status === 'disabled') disabledAdmins = n;
      }

      const [roleCountRow] = await db.select({ total: count() }).from(adminRoles);
      const [activeSessionCountRow] = await db
        .select({ total: count() })
        .from(adminSessions)
        .where(
          and(
            isNull(adminSessions.revokedAt),
            gte(adminSessions.idleExpiresAt, now),
            gte(adminSessions.absoluteExpiresAt, now)
          )
        );

      const recentSecurityEvents = includeAuditStreams
        ? await loadRecentAuditRows(db, SECURITY_AUDIT_ACTIONS, 8)
        : [];
      const recentAdminActivities = includeAuditStreams
        ? await loadRecentAuditRows(db, ADMIN_ACTIVITY_ACTIONS, 8)
        : [];

      return {
        counts: {
          totalAdmins,
          activeAdmins,
          pendingAdmins,
          suspendedAdmins,
          disabledAdmins,
          availableRoles: Number(roleCountRow?.total ?? 0),
          activeSessions: Number(activeSessionCountRow?.total ?? 0),
        },
        recentSecurityEvents,
        recentAdminActivities,
      };
    },

    async listUsers(query) {
      const conditions = [];

      if (query.status) {
        conditions.push(eq(adminUsers.status, query.status));
      }

      if (query.search && query.search.trim().length > 0) {
        const pattern = `%${query.search.trim()}%`;
        conditions.push(
          or(
            ilike(adminUsers.email, pattern),
            ilike(adminUsers.displayName, pattern)
          )
        );
      }

      if (query.role && query.role.trim().length > 0) {
        const matchingRoleUsers = await db
          .select({ adminUserId: adminUserRoles.adminUserId })
          .from(adminUserRoles)
          .innerJoin(adminRoles, eq(adminUserRoles.roleId, adminRoles.id))
          .where(eq(adminRoles.roleKey, query.role.trim()));

        const matchedIds = matchingRoleUsers.map((r) => r.adminUserId);
        if (matchedIds.length === 0) {
          return {
            items: [],
            page: query.page,
            pageSize: query.pageSize,
            total: 0,
            totalPages: 0,
          };
        }
        conditions.push(inArray(adminUsers.id, matchedIds));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [totalRow] = await db
        .select({ total: count() })
        .from(adminUsers)
        .where(whereClause);

      const total = Number(totalRow?.total ?? 0);
      const totalPages = total === 0 ? 0 : Math.ceil(total / query.pageSize);

      const sortColumnMap = {
        createdAt: adminUsers.createdAt,
        lastLoginAt: adminUsers.lastLoginAt,
        email: adminUsers.email,
        displayName: adminUsers.displayName,
        status: adminUsers.status,
      } as const;

      const sortCol = sortColumnMap[query.sortBy];
      const orderExpr = query.sortDir === 'asc' ? asc(sortCol) : desc(sortCol);

      const rows = await db
        .select({
          id: adminUsers.id,
          email: adminUsers.email,
          displayName: adminUsers.displayName,
          status: adminUsers.status,
          mfaEnrolled: adminUsers.mfaEnrolled,
          mfaEnrolledAt: adminUsers.mfaEnrolledAt,
          lastLoginAt: adminUsers.lastLoginAt,
          createdAt: adminUsers.createdAt,
          updatedAt: adminUsers.updatedAt,
        })
        .from(adminUsers)
        .where(whereClause)
        .orderBy(orderExpr, asc(adminUsers.id))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);

      const rolesMap = await loadUserRolesMap(
        db,
        rows.map((r) => r.id)
      );

      return {
        items: rows.map((row) => mapUserSummary(row, rolesMap.get(row.id) ?? [])),
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages,
      };
    },

    async getUserDetail(userId, { now, includeRecentActivity }) {
      const [row] = await db
        .select({
          id: adminUsers.id,
          firebaseUid: adminUsers.firebaseUid,
          email: adminUsers.email,
          displayName: adminUsers.displayName,
          status: adminUsers.status,
          mfaEnrolled: adminUsers.mfaEnrolled,
          mfaEnrolledAt: adminUsers.mfaEnrolledAt,
          lastLoginAt: adminUsers.lastLoginAt,
          createdAt: adminUsers.createdAt,
          updatedAt: adminUsers.updatedAt,
        })
        .from(adminUsers)
        .where(eq(adminUsers.id, userId))
        .limit(1);

      if (!row) return null;

      const rolesMap = await loadUserRolesMap(db, [row.id]);
      const [sessionCountRow] = await db
        .select({ total: count() })
        .from(adminSessions)
        .where(
          and(
            eq(adminSessions.adminUserId, row.id),
            isNull(adminSessions.revokedAt),
            gte(adminSessions.idleExpiresAt, now),
            gte(adminSessions.absoluteExpiresAt, now)
          )
        );

      let recentActivity: SafeAuditLogSummary[] = [];
      if (includeRecentActivity) {
        const auditRows = await db
          .select({
            id: auditLogs.id,
            occurredAt: auditLogs.occurredAt,
            actorUserId: auditLogs.actorUserId,
            actorEmail: adminUsers.email,
            actorDisplayName: adminUsers.displayName,
            actorRoleSnapshot: auditLogs.actorRoleSnapshot,
            action: auditLogs.action,
            resourceType: auditLogs.resourceType,
            resourceId: auditLogs.resourceId,
            outcome: auditLogs.outcome,
            requestId: auditLogs.requestId,
            userAgent: auditLogs.userAgent,
            metadata: auditLogs.metadata,
          })
          .from(auditLogs)
          .leftJoin(adminUsers, eq(auditLogs.actorUserId, adminUsers.id))
          .where(
            or(
              eq(auditLogs.actorUserId, row.id),
              eq(auditLogs.resourceId, row.id)
            )
          )
          .orderBy(desc(auditLogs.occurredAt))
          .limit(10);

        recentActivity = auditRows.map(mapAuditRow);
      }

      return {
        ...mapUserSummary(row, rolesMap.get(row.id) ?? []),
        firebaseUid: row.firebaseUid,
        activeSessionCount: Number(sessionCountRow?.total ?? 0),
        recentActivity,
      };
    },

    async getUserGovernanceRecord(userId) {
      const [row] = await db
        .select({
          id: adminUsers.id,
          email: adminUsers.email,
          displayName: adminUsers.displayName,
          status: adminUsers.status,
          mfaEnrolled: adminUsers.mfaEnrolled,
          mfaEnrolledAt: adminUsers.mfaEnrolledAt,
          lastLoginAt: adminUsers.lastLoginAt,
          createdAt: adminUsers.createdAt,
          updatedAt: adminUsers.updatedAt,
        })
        .from(adminUsers)
        .where(eq(adminUsers.id, userId))
        .limit(1);

      if (!row) return null;

      const rolesMap = await loadUserRolesMap(db, [row.id]);
      const permissions = await loadUserPermissions(db, row.id);
      const snapshot = await loadGovernanceSnapshot(db);

      return {
        user: mapUserSummary(row, rolesMap.get(row.id) ?? []),
        permissions,
        activeOwnerCount: snapshot.activeOwnerCount,
        activeSystemManagerCount: snapshot.activeSystemManagerCount,
      };
    },

    async createAdminUser(options) {
      return db.transaction(async (tx) => {
        const normalizedEmail = options.email.trim().toLowerCase();
        const normalizedUid = options.firebaseUid.trim();

        const existingEmail = await tx
          .select({ id: adminUsers.id })
          .from(adminUsers)
          .where(eq(adminUsers.email, normalizedEmail))
          .limit(1);
        if (existingEmail.length > 0) {
          throw new AdminRepositoryConflictError(
            'ADMIN_EMAIL_ALREADY_EXISTS',
            'An administrator account with this email already exists.'
          );
        }

        const existingUid = await tx
          .select({ id: adminUsers.id })
          .from(adminUsers)
          .where(eq(adminUsers.firebaseUid, normalizedUid))
          .limit(1);
        if (existingUid.length > 0) {
          throw new AdminRepositoryConflictError(
            'ADMIN_FIREBASE_UID_ALREADY_EXISTS',
            'An administrator account with this Firebase UID already exists.'
          );
        }

        const uniqueRoleKeys = [...new Set(options.roleKeys)];
        const roleRows = await tx
          .select({ id: adminRoles.id, roleKey: adminRoles.roleKey })
          .from(adminRoles)
          .where(inArray(adminRoles.roleKey, uniqueRoleKeys));

        if (roleRows.length !== uniqueRoleKeys.length) {
          throw new AdminRepositoryConflictError(
            'ROLE_NOT_FOUND',
            'One or more specified roles do not exist.'
          );
        }

        const [insertedUser] = await tx
          .insert(adminUsers)
          .values({
            firebaseUid: normalizedUid,
            email: normalizedEmail,
            displayName: options.displayName?.trim() || null,
            status: options.status,
            mfaEnrolled: false,
            isInitialOwnerBootstrap: false,
            createdAt: options.now,
            updatedAt: options.now,
          })
          .returning({
            id: adminUsers.id,
            email: adminUsers.email,
            displayName: adminUsers.displayName,
            status: adminUsers.status,
            mfaEnrolled: adminUsers.mfaEnrolled,
            mfaEnrolledAt: adminUsers.mfaEnrolledAt,
            lastLoginAt: adminUsers.lastLoginAt,
            createdAt: adminUsers.createdAt,
            updatedAt: adminUsers.updatedAt,
          });

        if (!insertedUser) {
          throw new Error('Failed to create administrator record.');
        }

        await tx.insert(adminUserRoles).values(
          roleRows.map((role) => ({
            adminUserId: insertedUser.id,
            roleId: role.id,
            createdAt: options.now,
          }))
        );

        const summary = mapUserSummary(
          insertedUser,
          roleRows.map((r) => r.roleKey)
        );

        if (options.onAudit) {
          await options.onAudit(summary, tx);
        }

        return summary;
      });
    },

    async updateAdminUser(options) {
      return db.transaction(async (tx) => {
        const updateSet: {
          displayName?: string | null;
          status?: AdminUserStatus;
          updatedAt: Date;
        } = {
          updatedAt: options.now,
        };

        if (options.displayName !== undefined) {
          updateSet.displayName = options.displayName?.trim() || null;
        }
        if (options.status !== undefined) {
          updateSet.status = options.status;
        }

        const [updated] = await tx
          .update(adminUsers)
          .set(updateSet)
          .where(eq(adminUsers.id, options.userId))
          .returning({
            id: adminUsers.id,
            email: adminUsers.email,
            displayName: adminUsers.displayName,
            status: adminUsers.status,
            mfaEnrolled: adminUsers.mfaEnrolled,
            mfaEnrolledAt: adminUsers.mfaEnrolledAt,
            lastLoginAt: adminUsers.lastLoginAt,
            createdAt: adminUsers.createdAt,
            updatedAt: adminUsers.updatedAt,
          });

        if (!updated) {
          throw new AdminRepositoryConflictError(
            'USER_NOT_FOUND',
            'Administrator account was not found.'
          );
        }

        let revokedSessionCount = 0;
        if (options.revokeActiveSessions) {
          const revokedRows = await tx
            .update(adminSessions)
            .set({
              revokedAt: options.now,
              revokedReason: (options.revokeReason ?? 'account_status_changed').slice(
                0,
                120
              ),
            })
            .where(
              and(
                eq(adminSessions.adminUserId, options.userId),
                isNull(adminSessions.revokedAt)
              )
            )
            .returning({ id: adminSessions.id });
          revokedSessionCount = revokedRows.length;
        }

        const rolesMap = await loadUserRolesMap(tx, [updated.id]);
        const summary = mapUserSummary(updated, rolesMap.get(updated.id) ?? []);

        if (options.onAudit) {
          await options.onAudit(summary, revokedSessionCount, tx);
        }

        return { user: summary, revokedSessionCount };
      });
    },

    async replaceAdminUserRoles(options) {
      return db.transaction(async (tx) => {
        const [existingUser] = await tx
          .select({
            id: adminUsers.id,
            email: adminUsers.email,
            displayName: adminUsers.displayName,
            status: adminUsers.status,
            mfaEnrolled: adminUsers.mfaEnrolled,
            mfaEnrolledAt: adminUsers.mfaEnrolledAt,
            lastLoginAt: adminUsers.lastLoginAt,
            createdAt: adminUsers.createdAt,
            updatedAt: adminUsers.updatedAt,
          })
          .from(adminUsers)
          .where(eq(adminUsers.id, options.userId))
          .for('update');

        if (!existingUser) {
          throw new AdminRepositoryConflictError(
            'USER_NOT_FOUND',
            'Administrator account was not found.'
          );
        }

        const uniqueRoleKeys = [...new Set(options.roleKeys)];
        const roleRows = await tx
          .select({ id: adminRoles.id, roleKey: adminRoles.roleKey })
          .from(adminRoles)
          .where(inArray(adminRoles.roleKey, uniqueRoleKeys));

        if (roleRows.length !== uniqueRoleKeys.length) {
          throw new AdminRepositoryConflictError(
            'ROLE_NOT_FOUND',
            'One or more specified roles do not exist.'
          );
        }

        await tx
          .delete(adminUserRoles)
          .where(eq(adminUserRoles.adminUserId, options.userId));

        await tx.insert(adminUserRoles).values(
          roleRows.map((role) => ({
            adminUserId: options.userId,
            roleId: role.id,
            createdAt: options.now,
          }))
        );

        await tx
          .update(adminUsers)
          .set({ updatedAt: options.now })
          .where(eq(adminUsers.id, options.userId));

        let revokedSessionCount = 0;
        if (options.revokeActiveSessions) {
          const revokedRows = await tx
            .update(adminSessions)
            .set({
              revokedAt: options.now,
              revokedReason: (options.revokeReason ?? 'role_policy_changed').slice(
                0,
                120
              ),
            })
            .where(
              and(
                eq(adminSessions.adminUserId, options.userId),
                isNull(adminSessions.revokedAt)
              )
            )
            .returning({ id: adminSessions.id });
          revokedSessionCount = revokedRows.length;
        }

        const summary = mapUserSummary(
          { ...existingUser, updatedAt: options.now },
          roleRows.map((r) => r.roleKey)
        );

        if (options.onAudit) {
          await options.onAudit(summary, revokedSessionCount, tx);
        }

        return { user: summary, revokedSessionCount };
      });
    },

    async listRoles() {
      const roles = await db
        .select()
        .from(adminRoles)
        .orderBy(asc(adminRoles.createdAt), asc(adminRoles.roleKey));

      const rolePerms = await db
        .select({
          roleId: adminRolePermissions.roleId,
          permissionKey: adminPermissions.permissionKey,
        })
        .from(adminRolePermissions)
        .innerJoin(
          adminPermissions,
          eq(adminRolePermissions.permissionId, adminPermissions.id)
        );

      const userCounts = await db
        .select({
          roleId: adminUserRoles.roleId,
          total: count(),
        })
        .from(adminUserRoles)
        .groupBy(adminUserRoles.roleId);

      const permsMap = new Map<string, string[]>();
      for (const rp of rolePerms) {
        const list = permsMap.get(rp.roleId) ?? [];
        list.push(rp.permissionKey);
        permsMap.set(rp.roleId, list);
      }

      const countMap = new Map<string, number>();
      for (const uc of userCounts) {
        countMap.set(uc.roleId, Number(uc.total ?? 0));
      }

      return roles.map((role) => ({
        id: role.id,
        roleKey: role.roleKey,
        name: role.name,
        description: role.description,
        isSystemManaged: role.isSystemManaged,
        assignedUserCount: countMap.get(role.id) ?? 0,
        permissions: [...new Set(permsMap.get(role.id) ?? [])].sort(),
        createdAt: role.createdAt.toISOString(),
        updatedAt: role.updatedAt.toISOString(),
      }));
    },

    async getRoleById(roleId) {
      return loadRoleSummaryById(db, roleId);
    },

    async listPermissions() {
      const rows = await db
        .select()
        .from(adminPermissions)
        .orderBy(asc(adminPermissions.resource), asc(adminPermissions.action));

      return rows.map((p) => ({
        id: p.id,
        permissionKey: p.permissionKey,
        resource: p.resource,
        action: p.action,
        description: p.description,
        isSystemManaged: p.isSystemManaged,
      }));
    },

    async replaceRolePermissions(options) {
      return db.transaction(async (tx) => {
        const [role] = await tx
          .select()
          .from(adminRoles)
          .where(eq(adminRoles.id, options.roleId))
          .for('update');

        if (!role) {
          throw new AdminRepositoryConflictError(
            'ROLE_NOT_FOUND',
            'Role was not found.'
          );
        }

        const uniqueKeys = [...new Set(options.permissionKeys)];
        const permRows =
          uniqueKeys.length > 0
            ? await tx
                .select({
                  id: adminPermissions.id,
                  permissionKey: adminPermissions.permissionKey,
                })
                .from(adminPermissions)
                .where(inArray(adminPermissions.permissionKey, uniqueKeys))
            : [];

        if (permRows.length !== uniqueKeys.length) {
          throw new AdminRepositoryConflictError(
            'PERMISSION_NOT_FOUND',
            'One or more specified permission identifiers are invalid.'
          );
        }

        await tx
          .delete(adminRolePermissions)
          .where(eq(adminRolePermissions.roleId, role.id));

        if (permRows.length > 0) {
          await tx.insert(adminRolePermissions).values(
            permRows.map((p) => ({
              roleId: role.id,
              permissionId: p.id,
              createdAt: options.now,
            }))
          );
        }

        await tx
          .update(adminRoles)
          .set({ updatedAt: options.now })
          .where(eq(adminRoles.id, role.id));

        const updatedSummary = await loadRoleSummaryById(tx, role.id);
        if (!updatedSummary) {
          throw new Error('Failed to reload updated role.');
        }

        if (options.onAudit) {
          await options.onAudit(updatedSummary, tx);
        }

        return updatedSummary;
      });
    },

    async listSessions(query) {
      const conditions = [];

      if (query.userId) {
        conditions.push(eq(adminSessions.adminUserId, query.userId));
      }

      if (query.status === 'active') {
        conditions.push(
          and(
            isNull(adminSessions.revokedAt),
            gte(adminSessions.idleExpiresAt, query.now),
            gte(adminSessions.absoluteExpiresAt, query.now)
          )
        );
      } else if (query.status === 'revoked') {
        conditions.push(isNotNull(adminSessions.revokedAt));
      } else if (query.status === 'expired') {
        conditions.push(
          and(
            isNull(adminSessions.revokedAt),
            or(
              lte(adminSessions.idleExpiresAt, query.now),
              lte(adminSessions.absoluteExpiresAt, query.now)
            )
          )
        );
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [totalRow] = await db
        .select({ total: count() })
        .from(adminSessions)
        .where(whereClause);

      const total = Number(totalRow?.total ?? 0);
      const totalPages = total === 0 ? 0 : Math.ceil(total / query.pageSize);

      const rows = await db
        .select({
          id: adminSessions.id,
          adminUserId: adminSessions.adminUserId,
          adminEmail: adminUsers.email,
          adminDisplayName: adminUsers.displayName,
          state: adminSessions.state,
          createdAt: adminSessions.createdAt,
          lastActivityAt: adminSessions.lastActivityAt,
          idleExpiresAt: adminSessions.idleExpiresAt,
          absoluteExpiresAt: adminSessions.absoluteExpiresAt,
          mfaVerifiedAt: adminSessions.mfaVerifiedAt,
          revokedAt: adminSessions.revokedAt,
          revokedReason: adminSessions.revokedReason,
          userAgentSummary: adminSessions.userAgentSummary,
        })
        .from(adminSessions)
        .innerJoin(adminUsers, eq(adminSessions.adminUserId, adminUsers.id))
        .where(whereClause)
        .orderBy(desc(adminSessions.lastActivityAt), desc(adminSessions.createdAt))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);

      const rolesMap = await loadUserRolesMap(
        db,
        [...new Set(rows.map((r) => r.adminUserId))]
      );

      return {
        items: rows.map((row) => ({
          id: row.id,
          adminUserId: row.adminUserId,
          adminEmail: row.adminEmail,
          adminDisplayName: row.adminDisplayName,
          adminRoles: [...new Set(rolesMap.get(row.adminUserId) ?? [])].sort(),
          state: row.state,
          status: deriveSessionStatus(row, query.now),
          createdAt: row.createdAt.toISOString(),
          lastActivityAt: row.lastActivityAt.toISOString(),
          idleExpiresAt: row.idleExpiresAt.toISOString(),
          absoluteExpiresAt: row.absoluteExpiresAt.toISOString(),
          mfaVerifiedAt: row.mfaVerifiedAt
            ? row.mfaVerifiedAt.toISOString()
            : null,
          revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
          revokedReason: row.revokedReason,
          userAgentSummary: row.userAgentSummary,
        })),
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages,
      };
    },

    async getSessionById(sessionId, now) {
      const [row] = await db
        .select({
          id: adminSessions.id,
          adminUserId: adminSessions.adminUserId,
          adminEmail: adminUsers.email,
          adminDisplayName: adminUsers.displayName,
          state: adminSessions.state,
          createdAt: adminSessions.createdAt,
          lastActivityAt: adminSessions.lastActivityAt,
          idleExpiresAt: adminSessions.idleExpiresAt,
          absoluteExpiresAt: adminSessions.absoluteExpiresAt,
          mfaVerifiedAt: adminSessions.mfaVerifiedAt,
          revokedAt: adminSessions.revokedAt,
          revokedReason: adminSessions.revokedReason,
          userAgentSummary: adminSessions.userAgentSummary,
        })
        .from(adminSessions)
        .innerJoin(adminUsers, eq(adminSessions.adminUserId, adminUsers.id))
        .where(eq(adminSessions.id, sessionId))
        .limit(1);

      if (!row) return null;

      const rolesMap = await loadUserRolesMap(db, [row.adminUserId]);
      return {
        id: row.id,
        adminUserId: row.adminUserId,
        adminEmail: row.adminEmail,
        adminDisplayName: row.adminDisplayName,
        adminRoles: [...new Set(rolesMap.get(row.adminUserId) ?? [])].sort(),
        state: row.state,
        status: deriveSessionStatus(row, now),
        createdAt: row.createdAt.toISOString(),
        lastActivityAt: row.lastActivityAt.toISOString(),
        idleExpiresAt: row.idleExpiresAt.toISOString(),
        absoluteExpiresAt: row.absoluteExpiresAt.toISOString(),
        mfaVerifiedAt: row.mfaVerifiedAt
          ? row.mfaVerifiedAt.toISOString()
          : null,
        revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
        revokedReason: row.revokedReason,
        userAgentSummary: row.userAgentSummary,
      };
    },

    async revokeSessionById(options) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select({
            id: adminSessions.id,
            adminUserId: adminSessions.adminUserId,
            adminEmail: adminUsers.email,
            adminDisplayName: adminUsers.displayName,
            state: adminSessions.state,
            createdAt: adminSessions.createdAt,
            lastActivityAt: adminSessions.lastActivityAt,
            idleExpiresAt: adminSessions.idleExpiresAt,
            absoluteExpiresAt: adminSessions.absoluteExpiresAt,
            mfaVerifiedAt: adminSessions.mfaVerifiedAt,
            revokedAt: adminSessions.revokedAt,
            revokedReason: adminSessions.revokedReason,
            userAgentSummary: adminSessions.userAgentSummary,
          })
          .from(adminSessions)
          .innerJoin(adminUsers, eq(adminSessions.adminUserId, adminUsers.id))
          .where(eq(adminSessions.id, options.sessionId))
          .limit(1);

        if (!existing) return null;

        const effectiveRevokedAt = existing.revokedAt ?? options.now;
        const effectiveReason =
          existing.revokedReason ?? options.reason.slice(0, 120);

        if (existing.revokedAt === null) {
          await tx
            .update(adminSessions)
            .set({
              revokedAt: effectiveRevokedAt,
              revokedReason: effectiveReason,
            })
            .where(
              and(
                eq(adminSessions.id, options.sessionId),
                isNull(adminSessions.revokedAt)
              )
            );
        }

        const rolesMap = await loadUserRolesMap(tx, [existing.adminUserId]);
        const summary: SafeAdminSessionSummary = {
          id: existing.id,
          adminUserId: existing.adminUserId,
          adminEmail: existing.adminEmail,
          adminDisplayName: existing.adminDisplayName,
          adminRoles: [...new Set(rolesMap.get(existing.adminUserId) ?? [])].sort(),
          state: existing.state,
          status: 'revoked',
          createdAt: existing.createdAt.toISOString(),
          lastActivityAt: existing.lastActivityAt.toISOString(),
          idleExpiresAt: existing.idleExpiresAt.toISOString(),
          absoluteExpiresAt: existing.absoluteExpiresAt.toISOString(),
          mfaVerifiedAt: existing.mfaVerifiedAt
            ? existing.mfaVerifiedAt.toISOString()
            : null,
          revokedAt: effectiveRevokedAt.toISOString(),
          revokedReason: effectiveReason,
          userAgentSummary: existing.userAgentSummary,
        };

        if (options.onAudit) {
          await options.onAudit(summary, tx);
        }

        return summary;
      });
    },

    async revokeAllSessionsForUser(options) {
      return db.transaction(async (tx) => {
        const [userExists] = await tx
          .select({ id: adminUsers.id })
          .from(adminUsers)
          .where(eq(adminUsers.id, options.userId))
          .limit(1);

        if (!userExists) {
          throw new AdminRepositoryConflictError(
            'USER_NOT_FOUND',
            'Administrator account was not found.'
          );
        }

        const revokedRows = await tx
          .update(adminSessions)
          .set({
            revokedAt: options.now,
            revokedReason: options.reason.slice(0, 120),
          })
          .where(
            and(
              eq(adminSessions.adminUserId, options.userId),
              isNull(adminSessions.revokedAt)
            )
          )
          .returning({ id: adminSessions.id });

        const revokedCount = revokedRows.length;
        if (options.onAudit) {
          await options.onAudit(revokedCount, tx);
        }

        return { revokedCount };
      });
    },

    async listAuditLogs(query) {
      const conditions = [];

      if (query.action) {
        conditions.push(eq(auditLogs.action, query.action));
      }
      if (query.resourceType) {
        conditions.push(eq(auditLogs.resourceType, query.resourceType));
      }
      if (query.outcome) {
        conditions.push(eq(auditLogs.outcome, query.outcome));
      }
      if (query.actorUserId) {
        conditions.push(eq(auditLogs.actorUserId, query.actorUserId));
      }
      if (query.dateFrom) {
        conditions.push(gte(auditLogs.occurredAt, query.dateFrom));
      }
      if (query.dateTo) {
        conditions.push(lte(auditLogs.occurredAt, query.dateTo));
      }
      if (query.search && query.search.trim().length > 0) {
        const pattern = `%${query.search.trim()}%`;
        conditions.push(
          or(
            ilike(auditLogs.action, pattern),
            ilike(auditLogs.resourceId, pattern),
            ilike(auditLogs.requestId, pattern),
            ilike(adminUsers.email, pattern)
          )
        );
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [totalRow] = await db
        .select({ total: count() })
        .from(auditLogs)
        .leftJoin(adminUsers, eq(auditLogs.actorUserId, adminUsers.id))
        .where(whereClause);

      const total = Number(totalRow?.total ?? 0);
      const totalPages = total === 0 ? 0 : Math.ceil(total / query.pageSize);

      const rows = await db
        .select({
          id: auditLogs.id,
          occurredAt: auditLogs.occurredAt,
          actorUserId: auditLogs.actorUserId,
          actorEmail: adminUsers.email,
          actorDisplayName: adminUsers.displayName,
          actorRoleSnapshot: auditLogs.actorRoleSnapshot,
          action: auditLogs.action,
          resourceType: auditLogs.resourceType,
          resourceId: auditLogs.resourceId,
          outcome: auditLogs.outcome,
          requestId: auditLogs.requestId,
          userAgent: auditLogs.userAgent,
          metadata: auditLogs.metadata,
        })
        .from(auditLogs)
        .leftJoin(adminUsers, eq(auditLogs.actorUserId, adminUsers.id))
        .where(whereClause)
        .orderBy(desc(auditLogs.occurredAt), sql`${auditLogs.id} desc`)
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);

      return {
        items: rows.map(mapAuditRow),
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages,
      };
    },

    async getAuditLogById(auditId) {
      const [row] = await db
        .select({
          id: auditLogs.id,
          occurredAt: auditLogs.occurredAt,
          actorUserId: auditLogs.actorUserId,
          actorEmail: adminUsers.email,
          actorDisplayName: adminUsers.displayName,
          actorRoleSnapshot: auditLogs.actorRoleSnapshot,
          action: auditLogs.action,
          resourceType: auditLogs.resourceType,
          resourceId: auditLogs.resourceId,
          outcome: auditLogs.outcome,
          requestId: auditLogs.requestId,
          userAgent: auditLogs.userAgent,
          metadata: auditLogs.metadata,
        })
        .from(auditLogs)
        .leftJoin(adminUsers, eq(auditLogs.actorUserId, adminUsers.id))
        .where(eq(auditLogs.id, auditId))
        .limit(1);

      return row ? mapAuditRow(row) : null;
    },
  };
}

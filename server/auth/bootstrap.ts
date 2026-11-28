import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { AuditService } from '../audit/auditService.js';
import type { MasterAdminDb, MasterAdminTransaction } from '../db/client.js';
import {
  adminPermissions,
  adminRolePermissions,
  adminRoles,
  adminUserRoles,
  adminUsers,
} from '../db/schema/admin.js';
import type { FirebaseIdentityVerifier } from './firebase.js';
import { SYSTEM_PERMISSIONS, SYSTEM_ROLES } from './rbac.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — CONTROLLED OWNER BOOTSTRAP (PHASE A1.3 / A1.4)
 *
 * SECURITY INVARIANTS:
 * - No default Owner account, no hardcoded email/password, no auto-bootstrap on startup,
 *   and no public HTTP registration endpoint.
 * - Requires an explicit pre-existing, independently verified Firebase identity,
 *   explicit email match, explicit confirmation token, and a PostgreSQL transaction.
 * - Enforces single initial Owner bootstrap BOTH in application logic AND at the
 *   PostgreSQL database level via the partial unique index
 *   `admin_users_single_initial_owner_bootstrap_uidx`.
 * - Persists critical `admin.account_created` and `rbac.role_assigned` audit entries
 *   inside the same transaction so bootstrap rolls back if required audit persistence fails.
 */

export const REQUIRED_BOOTSTRAP_CONFIRMATION = 'BOOTSTRAP_INITIAL_OWNER';

export type BootstrapErrorCode =
  | 'INVALID_CONFIRMATION'
  | 'INVALID_IDENTITY_INPUT'
  | 'FIREBASE_VERIFICATION_REQUIRED'
  | 'FIREBASE_IDENTITY_NOT_FOUND'
  | 'FIREBASE_IDENTITY_INVALID'
  | 'ALREADY_BOOTSTRAPPED';

export class OwnerBootstrapError extends Error {
  readonly code: BootstrapErrorCode;

  constructor(code: BootstrapErrorCode, message: string) {
    super(message);
    this.name = 'OwnerBootstrapError';
    this.code = code;
  }
}

export interface BootstrapInitialOwnerInput {
  readonly firebaseUid: string;
  readonly email: string;
  readonly displayName?: string | null;
  readonly confirmation: string;
}

export interface BootstrapInitialOwnerResult {
  readonly adminUserId: string;
  readonly firebaseUid: string;
  readonly email: string;
  readonly roleKey: 'OWNER';
  readonly mfaEnrolled: false;
  readonly seededRoles: number;
  readonly seededPermissions: number;
}

/**
 * Idempotently seeds the initial 7 system roles, 15 granular system permissions,
 * and their authoritative role-permission mappings inside a database transaction.
 */
export async function seedSystemRolesAndPermissions(
  tx: MasterAdminTransaction | MasterAdminDb
): Promise<{
  readonly roleIdsByKey: Map<string, string>;
  readonly permissionIdsByKey: Map<string, string>;
}> {
  for (const perm of SYSTEM_PERMISSIONS) {
    await tx
      .insert(adminPermissions)
      .values({
        permissionKey: perm.permissionKey,
        resource: perm.resource,
        action: perm.action,
        description: perm.description,
        isSystemManaged: true,
      })
      .onConflictDoNothing({ target: adminPermissions.permissionKey });
  }

  for (const role of SYSTEM_ROLES) {
    await tx
      .insert(adminRoles)
      .values({
        roleKey: role.roleKey,
        name: role.name,
        description: role.description,
        isSystemManaged: true,
      })
      .onConflictDoNothing({ target: adminRoles.roleKey });
  }

  const allRoles = await tx.select().from(adminRoles);
  const allPerms = await tx.select().from(adminPermissions);

  const roleIdsByKey = new Map<string, string>(
    allRoles.map((r) => [r.roleKey, r.id])
  );
  const permissionIdsByKey = new Map<string, string>(
    allPerms.map((p) => [p.permissionKey, p.id])
  );

  for (const role of SYSTEM_ROLES) {
    const roleId = roleIdsByKey.get(role.roleKey);
    if (!roleId) continue;

    for (const permKey of role.permissions) {
      const permissionId = permissionIdsByKey.get(permKey);
      if (!permissionId) continue;

      await tx
        .insert(adminRolePermissions)
        .values({ roleId, permissionId })
        .onConflictDoNothing({
          target: [adminRolePermissions.roleId, adminRolePermissions.permissionId],
        });
    }
  }

  return { roleIdsByKey, permissionIdsByKey };
}

function isUniqueConstraintError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const code = 'code' in err ? (err as { code?: unknown }).code : undefined;
  if (code === '23505') return true;
  if ('cause' in err) {
    return isUniqueConstraintError((err as { cause?: unknown }).cause);
  }
  return false;
}

/**
 * Validates explicit inputs and binds a pre-existing, verified Firebase user to
 * the single initial Master Admin `OWNER` account inside a database transaction.
 */
export async function bootstrapInitialOwner(options: {
  readonly db: MasterAdminDb;
  readonly firebaseVerifier: FirebaseIdentityVerifier;
  readonly input: BootstrapInitialOwnerInput;
  readonly auditService?: AuditService;
  readonly requestId?: string;
}): Promise<BootstrapInitialOwnerResult> {
  const { db, firebaseVerifier, input, auditService } = options;
  const correlationId = options.requestId ?? `cli-bootstrap-${randomUUID()}`;

  if (input.confirmation !== REQUIRED_BOOTSTRAP_CONFIRMATION) {
    throw new OwnerBootstrapError(
      'INVALID_CONFIRMATION',
      `Explicit confirmation "${REQUIRED_BOOTSTRAP_CONFIRMATION}" is required.`
    );
  }

  const firebaseUid = input.firebaseUid.trim();
  const normalizedEmail = input.email.trim().toLowerCase();
  const requestedDisplayName = input.displayName?.trim() || null;

  if (
    !firebaseUid ||
    firebaseUid.length > 128 ||
    !normalizedEmail ||
    !normalizedEmail.includes('@') ||
    normalizedEmail.length > 320
  ) {
    throw new OwnerBootstrapError(
      'INVALID_IDENTITY_INPUT',
      'A valid pre-existing Firebase UID and verified email address are required.'
    );
  }

  if (!firebaseVerifier.isConfigured) {
    throw new OwnerBootstrapError(
      'FIREBASE_VERIFICATION_REQUIRED',
      'Firebase Admin verification must be configured before bootstrapping the initial Owner.'
    );
  }

  const firebaseUser = await firebaseVerifier.getUserByUid(firebaseUid);
  if (!firebaseUser) {
    throw new OwnerBootstrapError(
      'FIREBASE_IDENTITY_NOT_FOUND',
      'No existing Firebase user was found for the provided UID. Bootstrap never creates Firebase users.'
    );
  }

  if (firebaseUser.disabled) {
    throw new OwnerBootstrapError(
      'FIREBASE_IDENTITY_INVALID',
      'The target Firebase identity is disabled and cannot be bootstrapped as Owner.'
    );
  }

  if (!firebaseUser.emailVerified || firebaseUser.email !== normalizedEmail) {
    throw new OwnerBootstrapError(
      'FIREBASE_IDENTITY_INVALID',
      'The target Firebase identity must have a verified email strictly matching the provided email.'
    );
  }

  try {
    return await db.transaction(async (tx) => {
      // Serialize concurrent bootstrap attempts cleanly inside the transaction.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(728391042)`);

      // Programmatic guard (backed by the DB-level partial unique index below).
      const existingBootstrapped = await tx
        .select({ id: adminUsers.id })
        .from(adminUsers)
        .where(eq(adminUsers.isInitialOwnerBootstrap, true))
        .limit(1);

      if (existingBootstrapped.length > 0) {
        throw new OwnerBootstrapError(
          'ALREADY_BOOTSTRAPPED',
          'Initial Owner bootstrap has already been completed and cannot be repeated.'
        );
      }

      const { roleIdsByKey, permissionIdsByKey } =
        await seedSystemRolesAndPermissions(tx);

      const ownerRoleId = roleIdsByKey.get('OWNER');
      if (!ownerRoleId) {
        throw new Error('Failed to resolve OWNER system role.');
      }

      const existingOwnerAssignments = await tx
        .select({ id: adminUserRoles.id })
        .from(adminUserRoles)
        .where(eq(adminUserRoles.roleId, ownerRoleId))
        .limit(1);

      if (existingOwnerAssignments.length > 0) {
        throw new OwnerBootstrapError(
          'ALREADY_BOOTSTRAPPED',
          'An OWNER account already exists. Initial bootstrap is permanently disabled.'
        );
      }

      const now = new Date();
      const [createdUser] = await tx
        .insert(adminUsers)
        .values({
          firebaseUid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: requestedDisplayName ?? firebaseUser.displayName,
          status: 'active',
          mfaEnrolled: false,
          isInitialOwnerBootstrap: true,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      if (!createdUser) {
        throw new Error('Failed to create initial Owner admin user.');
      }

      await tx.insert(adminUserRoles).values({
        adminUserId: createdUser.id,
        roleId: ownerRoleId,
        createdAt: now,
      });

      // Transactionally consistent critical audit records: if persistence fails,
      // PostgreSQL rolls back the entire Owner bootstrap transaction.
      if (auditService) {
        await auditService.record(
          {
            action: 'admin.account_created',
            actor: {
              userId: createdUser.id,
              firebaseUid: createdUser.firebaseUid,
              roles: ['OWNER'],
            },
            resourceType: 'admin_user',
            resourceId: createdUser.id,
            outcome: 'success',
            requestId: correlationId,
            occurredAt: now,
            metadata: {
              bootstrapSource: 'cli_initial_owner',
              initialStatus: 'active',
              seededRoles: roleIdsByKey.size,
              seededPermissions: permissionIdsByKey.size,
            },
          },
          { tx, critical: true }
        );

        await auditService.record(
          {
            action: 'rbac.role_assigned',
            actor: {
              userId: createdUser.id,
              firebaseUid: createdUser.firebaseUid,
              roles: ['OWNER'],
            },
            resourceType: 'admin_user_role',
            resourceId: createdUser.id,
            outcome: 'success',
            requestId: correlationId,
            occurredAt: now,
            metadata: {
              roleKey: 'OWNER',
              bootstrapSource: 'cli_initial_owner',
            },
          },
          { tx, critical: true }
        );
      }

      return {
        adminUserId: createdUser.id,
        firebaseUid: createdUser.firebaseUid,
        email: createdUser.email,
        roleKey: 'OWNER',
        mfaEnrolled: false,
        seededRoles: roleIdsByKey.size,
        seededPermissions: permissionIdsByKey.size,
      };
    });
  } catch (err) {
    if (err instanceof OwnerBootstrapError) {
      throw err;
    }
    if (isUniqueConstraintError(err)) {
      throw new OwnerBootstrapError(
        'ALREADY_BOOTSTRAPPED',
        'Database unique constraint blocked repeated initial Owner bootstrap or duplicate identity.'
      );
    }
    throw err;
  }
}

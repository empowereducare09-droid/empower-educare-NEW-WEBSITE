import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AdminSessionState, AdminUserStatus } from '../db/schema/admin.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — RBAC CATALOGUE & AUTHORIZATION HOOKS (PHASE A1.3)
 *
 * SECURITY PRINCIPLES:
 * - Deny by default on all protected routes and privilege operations.
 * - Master Admin PostgreSQL is the sole authoritative RBAC source.
 * - Being authenticated NEVER implicitly grants permissions.
 * - Account status (`active`) and session state (`active`) are verified on every request.
 * - Protects against privilege self-escalation, unauthorized Owner assignment,
 *   deletion/demotion of the last active Owner, and tampering with system-managed roles/permissions.
 */

export const SYSTEM_ROLE_KEYS = [
  'OWNER',
  'SUPER_ADMIN',
  'ADMIN',
  'CONTENT_MANAGER',
  'COURSE_MANAGER',
  'ENQUIRY_MANAGER',
  'VIEWER',
] as const;

export type AdminRoleKey = (typeof SYSTEM_ROLE_KEYS)[number];

export const MANDATORY_MFA_ROLES: ReadonlySet<AdminRoleKey> = new Set<AdminRoleKey>([
  'OWNER',
  'SUPER_ADMIN',
  'ADMIN',
]);

export const SYSTEM_PERMISSION_KEYS = [
  'dashboard.view',
  'courses.view',
  'courses.create',
  'courses.update',
  'courses.publish',
  'courses.archive',
  'courses.pricing.view',
  'courses.pricing.manage',
  'courses.syllabus.manage',
  'courses.media.manage',
  'courses.history.view',
  'cms.view',
  'cms.update',
  'cms.publish',
  'cms.history.view',
  'website.view',
  'website.update',
  'enquiries.view',
  'enquiries.update',
  'crm.leads.view',
  'crm.leads.create',
  'crm.leads.update',
  'crm.leads.assign',
  'crm.followups.manage',
  'crm.leads.convert',
  'admissions.view',
  'admissions.create',
  'admissions.update',
  'students.view',
  'students.manage',
  'fees.view',
  'fees.collect',
  'fees.refund',
  'finance.view',
  'expenses.manage',
  'expenses.approve',
  'academics.view',
  'batches.manage',
  'attendance.mark',
  'attendance.view',
  'notices.manage',
  'lms.view',
  'lms.content.manage',
  'lms.assignments.grade',
  'materials.manage',
  'assessments.view',
  'assessments.manage',
  'certificates.view',
  'certificates.manage',
  'admins.view',
  'admins.manage',
  'roles.view',
  'roles.manage',
  'settings.view',
  'settings.manage',
] as const;

export type AdminPermissionKey = (typeof SYSTEM_PERMISSION_KEYS)[number];

export interface SystemRoleDefinition {
  readonly roleKey: AdminRoleKey;
  readonly name: string;
  readonly description: string;
  readonly isSystemManaged: true;
  readonly permissions: readonly AdminPermissionKey[];
}

export interface SystemPermissionDefinition {
  readonly permissionKey: AdminPermissionKey;
  readonly resource: string;
  readonly action: string;
  readonly description: string;
  readonly isSystemManaged: true;
}

export const SYSTEM_PERMISSIONS: readonly SystemPermissionDefinition[] = Object.freeze([
  {
    permissionKey: 'dashboard.view',
    resource: 'dashboard',
    action: 'view',
    description: 'View Master Admin dashboard overview.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'courses.view',
    resource: 'courses',
    action: 'view',
    description: 'View Central Course Master records.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'courses.create',
    resource: 'courses',
    action: 'create',
    description: 'Create draft course records.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'courses.update',
    resource: 'courses',
    action: 'update',
    description: 'Update existing course records and metadata.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'courses.publish',
    resource: 'courses',
    action: 'publish',
    description: 'Publish or unpublish course records on the Public Website.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'courses.archive',
    resource: 'courses',
    action: 'archive',
    description: 'Archive or discontinue courses safely without destructive hard deletion.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'courses.pricing.view',
    resource: 'courses',
    action: 'pricing.view',
    description: 'View course commercial fee structures and price change history.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'courses.pricing.manage',
    resource: 'courses',
    action: 'pricing.manage',
    description: 'Update course pricing, discounts, optional classroom fees, and record price history.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'courses.syllabus.manage',
    resource: 'courses',
    action: 'syllabus.manage',
    description: 'Manage structured course modules, topics, practicals, projects, and outcomes.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'courses.media.manage',
    resource: 'courses',
    action: 'media.manage',
    description: 'Manage provider-independent course media metadata and access classifications.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'courses.history.view',
    resource: 'courses',
    action: 'history.view',
    description: 'Inspect immutable course version history snapshots and publication lineage.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'cms.view',
    resource: 'cms',
    action: 'view',
    description: 'View Website CMS pages, sections, and draft/published content.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'cms.update',
    resource: 'cms',
    action: 'update',
    description: 'Edit Website CMS page drafts and structured section blocks.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'cms.publish',
    resource: 'cms',
    action: 'publish',
    description: 'Publish and unpublish Website CMS pages to the public website.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'cms.history.view',
    resource: 'cms',
    action: 'history.view',
    description: 'View Website CMS version history snapshots.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'website.view',
    resource: 'website',
    action: 'view',
    description: 'View Public Website CMS content and configuration.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'website.update',
    resource: 'website',
    action: 'update',
    description: 'Update Public Website CMS sections and banners.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'enquiries.view',
    resource: 'enquiries',
    action: 'view',
    description: 'View public admission and contact enquiries.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'enquiries.update',
    resource: 'enquiries',
    action: 'update',
    description: 'Update enquiry follow-up status and assignment.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'crm.leads.view',
    resource: 'crm',
    action: 'leads.view',
    description: 'View CRM leads, workspace queues, and lead history.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'crm.leads.create',
    resource: 'crm',
    action: 'leads.create',
    description: 'Create manual CRM leads from phone, walk-in, or partner channels.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'crm.leads.update',
    resource: 'crm',
    action: 'leads.update',
    description: 'Update CRM lead profile details, priority, and status transitions.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'crm.leads.assign',
    resource: 'crm',
    action: 'leads.assign',
    description: 'Assign or reassign CRM leads to admission counselors.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'crm.followups.manage',
    resource: 'crm',
    action: 'followups.manage',
    description: 'Log counselor follow-up activities and schedule next reminders.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'crm.leads.convert',
    resource: 'crm',
    action: 'leads.convert',
    description: 'Convert qualified CRM leads into confirmed student admissions.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'admissions.view',
    resource: 'admissions',
    action: 'view',
    description: 'View confirmed admissions register and course enrollments.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'admissions.create',
    resource: 'admissions',
    action: 'create',
    description: 'Create confirmed student admissions and course enrollments.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'admissions.update',
    resource: 'admissions',
    action: 'update',
    description: 'Update admission batch, fee notes, and digital access activation status.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'students.view',
    resource: 'students',
    action: 'view',
    description: 'View admitted student master profiles and enrollment records.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'students.manage',
    resource: 'students',
    action: 'manage',
    description: 'Update admitted student profile details, guardian information, address, and academic status.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'fees.view',
    resource: 'fees',
    action: 'view',
    description: 'View student fee plans, installment schedules, payment receipts, and refund records.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'fees.collect',
    resource: 'fees',
    action: 'collect',
    description: 'Create student fee plans and record immutable fee payment receipts.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'fees.refund',
    resource: 'fees',
    action: 'refund',
    description: 'Issue audited, immutable student fee refunds against recorded payments.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'finance.view',
    resource: 'finance',
    action: 'view',
    description: 'View institutional financial summaries, collections ledger, and office expense reports.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'expenses.manage',
    resource: 'expenses',
    action: 'manage',
    description: 'Record and manage operational office expense entries.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'expenses.approve',
    resource: 'expenses',
    action: 'approve',
    description: 'Approve or reject submitted office expense entries.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'academics.view',
    resource: 'academics',
    action: 'view',
    description: 'View academic batches, weekly timetables, student batch rosters, and academic notices.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'batches.manage',
    resource: 'batches',
    action: 'manage',
    description: 'Create and update academic batches, configure timetable slots, and assign or transfer students.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'attendance.mark',
    resource: 'attendance',
    action: 'mark',
    description: 'Mark and update daily student attendance records for assigned academic batches.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'attendance.view',
    resource: 'attendance',
    action: 'view',
    description: 'View batch attendance registers and student attendance summary metrics.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'notices.manage',
    resource: 'notices',
    action: 'manage',
    description: 'Publish and manage institutional and batch-specific academic notices.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'lms.view',
    resource: 'lms',
    action: 'view',
    description: 'View LMS course modules, lessons, view-only study materials, student progress, and assignment submissions.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'lms.content.manage',
    resource: 'lms',
    action: 'content.manage',
    description: 'Create, update, and publish LMS course modules, lessons, and practical assignments.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'lms.assignments.grade',
    resource: 'lms',
    action: 'assignments.grade',
    description: 'Review student assignment submissions, award marks, and publish faculty feedback.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'materials.manage',
    resource: 'materials',
    action: 'manage',
    description: 'Publish and manage view-only controlled study materials, workbooks, and slides.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'assessments.view',
    resource: 'assessments',
    action: 'view',
    description: 'View exam question banks, online assessments, and student results.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'assessments.manage',
    resource: 'assessments',
    action: 'manage',
    description: 'Create and manage MCQ question banks and online assessments.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'certificates.view',
    resource: 'certificates',
    action: 'view',
    description: 'View issued and revoked student certificates and eligibility status.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'certificates.manage',
    resource: 'certificates',
    action: 'manage',
    description: 'Issue verifiable QR-coded certificates and revoke certificates with audit reason.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'admins.view',
    resource: 'admins',
    action: 'view',
    description: 'View Master Admin accounts and status.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'admins.manage',
    resource: 'admins',
    action: 'manage',
    description: 'Invite, suspend, disable, or update Master Admin accounts.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'roles.view',
    resource: 'roles',
    action: 'view',
    description: 'View Master Admin roles and permissions.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'roles.manage',
    resource: 'roles',
    action: 'manage',
    description: 'Manage non-system roles and role assignments.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'settings.view',
    resource: 'settings',
    action: 'view',
    description: 'View Master Admin system settings.',
    isSystemManaged: true,
  },
  {
    permissionKey: 'settings.manage',
    resource: 'settings',
    action: 'manage',
    description: 'Modify Master Admin system settings.',
    isSystemManaged: true,
  },
]);

export const SYSTEM_ROLES: readonly SystemRoleDefinition[] = Object.freeze([
  {
    roleKey: 'OWNER',
    name: 'Owner',
    description: 'Highest governance authority with full Master Admin ownership.',
    isSystemManaged: true,
    permissions: [...SYSTEM_PERMISSION_KEYS],
  },
  {
    roleKey: 'SUPER_ADMIN',
    name: 'Super Admin',
    description: 'Platform-wide administrator without Owner-transfer authority.',
    isSystemManaged: true,
    permissions: [...SYSTEM_PERMISSION_KEYS],
  },
  {
    roleKey: 'ADMIN',
    name: 'Admin',
    description: 'Operational Master Admin managing website, courses, and enquiries.',
    isSystemManaged: true,
    permissions: [
      'dashboard.view',
      'courses.view',
      'courses.create',
      'courses.update',
      'courses.publish',
      'courses.archive',
      'courses.pricing.view',
      'courses.pricing.manage',
      'courses.syllabus.manage',
      'courses.media.manage',
      'courses.history.view',
      'cms.view',
      'cms.update',
      'cms.publish',
      'cms.history.view',
      'website.view',
      'website.update',
      'enquiries.view',
      'enquiries.update',
      'crm.leads.view',
      'crm.leads.create',
      'crm.leads.update',
      'crm.leads.assign',
      'crm.followups.manage',
      'crm.leads.convert',
      'admissions.view',
      'admissions.create',
      'admissions.update',
      'students.view',
      'students.manage',
      'fees.view',
      'fees.collect',
      'fees.refund',
      'finance.view',
      'expenses.manage',
      'expenses.approve',
      'academics.view',
      'batches.manage',
      'attendance.mark',
      'attendance.view',
      'notices.manage',
      'lms.view',
      'lms.content.manage',
      'lms.assignments.grade',
      'materials.manage',
      'assessments.view',
      'assessments.manage',
      'certificates.view',
      'certificates.manage',
      'admins.view',
      'roles.view',
      'settings.view',
    ],
  },
  {
    roleKey: 'CONTENT_MANAGER',
    name: 'Content Manager',
    description: 'Manages Public Website CMS pages and announcements.',
    isSystemManaged: true,
    permissions: [
      'dashboard.view',
      'website.view',
      'website.update',
      'cms.view',
      'cms.update',
      'cms.publish',
      'cms.history.view',
      'courses.view',
      'courses.media.manage',
      'courses.history.view',
    ],
  },
  {
    roleKey: 'COURSE_MANAGER',
    name: 'Course Manager',
    description: 'Manages Central Course Master records and syllabi.',
    isSystemManaged: true,
    permissions: [
      'dashboard.view',
      'courses.view',
      'courses.create',
      'courses.update',
      'courses.publish',
      'courses.pricing.view',
      'courses.syllabus.manage',
      'courses.media.manage',
      'courses.history.view',
      'academics.view',
      'attendance.view',
      'lms.view',
      'lms.content.manage',
      'lms.assignments.grade',
      'materials.manage',
      'assessments.view',
      'assessments.manage',
      'certificates.view',
      'certificates.manage',
    ],
  },
  {
    roleKey: 'ENQUIRY_MANAGER',
    name: 'Enquiry Manager',
    description: 'Reviews and updates public admissions and contact enquiries.',
    isSystemManaged: true,
    permissions: [
      'dashboard.view',
      'enquiries.view',
      'enquiries.update',
      'crm.leads.view',
      'crm.leads.create',
      'crm.leads.update',
      'crm.leads.assign',
      'crm.followups.manage',
      'crm.leads.convert',
      'admissions.view',
      'admissions.create',
      'admissions.update',
      'students.view',
      'courses.view',
    ],
  },
  {
    roleKey: 'VIEWER',
    name: 'Viewer',
    description: 'Read-only administrative visibility across approved modules.',
    isSystemManaged: true,
    permissions: [
      'dashboard.view',
      'courses.view',
      'courses.pricing.view',
      'courses.history.view',
      'cms.view',
      'cms.history.view',
      'website.view',
      'enquiries.view',
      'crm.leads.view',
      'admissions.view',
      'students.view',
      'fees.view',
      'academics.view',
      'attendance.view',
      'lms.view',
      'assessments.view',
      'certificates.view',
    ],
  },
]);

export interface AuthenticatedAdminContext {
  readonly sessionId: string;
  readonly sessionState: AdminSessionState;
  readonly sessionTokenHash: string;
  readonly mfaVerifiedAt: Date | null;
  readonly userId: string;
  readonly firebaseUid: string;
  readonly email: string;
  readonly displayName: string | null;
  readonly status: AdminUserStatus;
  readonly mfaEnrolled: boolean;
  readonly mfaRequired: boolean;
  readonly roles: readonly string[];
  readonly permissions: ReadonlySet<string>;
}

declare module 'fastify' {
  interface FastifyRequest {
    adminAuth: AuthenticatedAdminContext | null;
  }
}

export function requiresMandatoryMfa(roles: readonly string[]): boolean {
  return roles.some((role) => MANDATORY_MFA_ROLES.has(role as AdminRoleKey));
}

function sendAuthError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: 401 | 403,
  code: string,
  message: string
) {
  return reply.code(statusCode).send({
    error: {
      code,
      message,
      requestId: request.id,
    },
  });
}

function getSafeRoutePath(rawUrl: string): string {
  const qIdx = rawUrl.indexOf('?');
  return (qIdx === -1 ? rawUrl : rawUrl.slice(0, qIdx)).slice(0, 128);
}

async function recordAuthorizationDenied(
  request: FastifyRequest,
  auth: AuthenticatedAdminContext,
  metadata: Record<string, string>
): Promise<void> {
  if (!request.server.audit) return;
  await request.server.audit.record(
    {
      action: 'rbac.authorization_denied',
      actor: {
        userId: auth.userId,
        firebaseUid: auth.firebaseUid,
        roles: auth.roles,
      },
      resourceType: 'authorization',
      resourceId: null,
      outcome: 'failure',
      requestId: request.id,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      metadata: {
        ...metadata,
        sessionState: auth.sessionState,
        method: request.method,
        routePath: getSafeRoutePath(request.url),
      },
    },
    { critical: false }
  );
}

/**
 * Fastify preHandler hook enforcing a fully authenticated, active admin session
 * (active account status + active, non-expired, non-revoked, MFA-completed session).
 */
export async function requireAuthenticatedAdmin(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const auth = request.adminAuth;
  if (!auth) {
    await sendAuthError(
      request,
      reply,
      401,
      'UNAUTHENTICATED',
      'Authentication is required.'
    );
    return;
  }

  if (auth.status !== 'active') {
    await sendAuthError(
      request,
      reply,
      401,
      'UNAUTHENTICATED',
      'Authentication is required.'
    );
    return;
  }

  if (auth.sessionState === 'mfa_enrollment_required') {
    await recordAuthorizationDenied(request, auth, {
      reasonCode: 'MFA_ENROLLMENT_REQUIRED',
    });
    await sendAuthError(
      request,
      reply,
      403,
      'MFA_ENROLLMENT_REQUIRED',
      'Multi-factor authentication enrollment must be completed before accessing this resource.'
    );
    return;
  }

  if (auth.sessionState === 'mfa_required') {
    await recordAuthorizationDenied(request, auth, {
      reasonCode: 'MFA_REQUIRED',
    });
    await sendAuthError(
      request,
      reply,
      403,
      'MFA_REQUIRED',
      'Multi-factor authentication verification is required before accessing this resource.'
    );
    return;
  }

  if (auth.sessionState !== 'active') {
    await sendAuthError(
      request,
      reply,
      401,
      'UNAUTHENTICATED',
      'Authentication is required.'
    );
    return;
  }

  // Defense in depth: privileged accounts with mandatory MFA must have verified MFA in this session.
  if (auth.mfaRequired && (!auth.mfaEnrolled || auth.mfaVerifiedAt === null)) {
    await recordAuthorizationDenied(request, auth, {
      reasonCode: 'MFA_VERIFICATION_MISSING',
    });
    await sendAuthError(
      request,
      reply,
      403,
      'MFA_REQUIRED',
      'Multi-factor authentication verification is required before accessing this resource.'
    );
    return;
  }
}

/**
 * Fastify preHandler hook factory requiring one specific PostgreSQL-backed permission.
 * Deny-by-default.
 */
export function requirePermission(permissionKey: AdminPermissionKey | string) {
  return async function checkPermission(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    await requireAuthenticatedAdmin(request, reply);
    if (reply.sent) return;

    const auth = request.adminAuth;
    if (!auth || !permissionKey || !auth.permissions.has(permissionKey)) {
      if (auth) {
        await recordAuthorizationDenied(request, auth, {
          reasonCode: 'MISSING_PERMISSION',
          requiredPermission: permissionKey || 'none',
        });
      }
      await sendAuthError(
        request,
        reply,
        403,
        'FORBIDDEN',
        'You do not have permission to perform this action.'
      );
    }
  };
}

/**
 * Fastify preHandler hook factory requiring at least one permission from a non-empty list.
 * Empty lists always deny.
 */
export function requireAnyPermission(
  permissionKeys: readonly (AdminPermissionKey | string)[]
) {
  const required = [...new Set(permissionKeys.filter(Boolean))];
  return async function checkAnyPermission(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    await requireAuthenticatedAdmin(request, reply);
    if (reply.sent) return;

    const auth = request.adminAuth;
    const allowed =
      auth !== null &&
      required.length > 0 &&
      required.some((key) => auth.permissions.has(key));

    if (!allowed) {
      if (auth) {
        await recordAuthorizationDenied(request, auth, {
          reasonCode: 'MISSING_ANY_PERMISSION',
          requiredPermission: required.join(',').slice(0, 120) || 'none',
        });
      }
      await sendAuthError(
        request,
        reply,
        403,
        'FORBIDDEN',
        'You do not have permission to perform this action.'
      );
    }
  };
}

/**
 * Fastify preHandler hook factory requiring at least one specified role.
 * Empty lists always deny.
 */
export function requireRole(
  roleOrRoles: AdminRoleKey | readonly AdminRoleKey[]
) {
  const requiredRoles = new Set<string>(
    Array.isArray(roleOrRoles) ? roleOrRoles : [roleOrRoles]
  );

  return async function checkRole(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    await requireAuthenticatedAdmin(request, reply);
    if (reply.sent) return;

    const auth = request.adminAuth;
    const allowed =
      auth !== null &&
      requiredRoles.size > 0 &&
      auth.roles.some((role) => requiredRoles.has(role));

    if (!allowed) {
      if (auth) {
        await recordAuthorizationDenied(request, auth, {
          reasonCode: 'MISSING_ROLE',
          requiredRole: [...requiredRoles].join(',').slice(0, 120) || 'none',
        });
      }
      await sendAuthError(
        request,
        reply,
        403,
        'FORBIDDEN',
        'You do not have the required role to perform this action.'
      );
    }
  };
}

// -----------------------------------------------------------------------------
// PRIVILEGE GOVERNANCE & ANTI-ESCALATION GUARDS
// -----------------------------------------------------------------------------

export type RbacGovernanceErrorCode =
  | 'SELF_ESCALATION_DENIED'
  | 'OWNER_ROLE_ASSIGNMENT_DENIED'
  | 'PRIVILEGE_ESCALATION_DENIED'
  | 'LAST_OWNER_PROTECTED'
  | 'SYSTEM_ROLE_PROTECTED';

export class RbacGovernanceError extends Error {
  readonly code: RbacGovernanceErrorCode;

  constructor(code: RbacGovernanceErrorCode, message: string) {
    super(message);
    this.name = 'RbacGovernanceError';
    this.code = code;
  }
}

export interface GovernanceActor {
  readonly userId: string;
  readonly roles: readonly string[];
  readonly permissions: ReadonlySet<string>;
}

/**
 * Enforces anti-escalation rules before mutating a target user's role assignments:
 * - Blocks any self-modification/self-escalation of roles.
 * - Blocks unauthorized assignment of `OWNER` (Owner-only).
 * - Blocks assigning `SUPER_ADMIN` unless actor is `OWNER` or `SUPER_ADMIN`.
 * - Blocks assigning roles that grant permissions outside the actor's own permissions (except `OWNER`).
 */
export function assertCanAssignRoles(options: {
  readonly actor: GovernanceActor;
  readonly targetUserId: string;
  readonly currentTargetRoles: readonly string[];
  readonly nextTargetRoles: readonly string[];
  readonly rolePermissionsByKey?: ReadonlyMap<string, readonly string[]>;
}): void {
  const { actor, targetUserId, currentTargetRoles, nextTargetRoles } = options;
  const actorIsOwner = actor.roles.includes('OWNER');
  const actorIsSuperAdmin = actor.roles.includes('SUPER_ADMIN');

  if (!actorIsOwner && !actor.permissions.has('roles.manage')) {
    throw new RbacGovernanceError(
      'PRIVILEGE_ESCALATION_DENIED',
      'Actor does not hold permission to assign roles.'
    );
  }

  if (actor.userId === targetUserId) {
    throw new RbacGovernanceError(
      'SELF_ESCALATION_DENIED',
      'Administrators cannot modify or escalate their own role assignments.'
    );
  }

  const currentSet = new Set(currentTargetRoles);
  const nextSet = new Set(nextTargetRoles);

  const addingOwner = !currentSet.has('OWNER') && nextSet.has('OWNER');
  const removingOwner = currentSet.has('OWNER') && !nextSet.has('OWNER');
  if ((addingOwner || removingOwner) && !actorIsOwner) {
    throw new RbacGovernanceError(
      'OWNER_ROLE_ASSIGNMENT_DENIED',
      'Only an active Owner may assign or revoke the OWNER role.'
    );
  }

  const addingSuperAdmin =
    !currentSet.has('SUPER_ADMIN') && nextSet.has('SUPER_ADMIN');
  if (addingSuperAdmin && !actorIsOwner && !actorIsSuperAdmin) {
    throw new RbacGovernanceError(
      'PRIVILEGE_ESCALATION_DENIED',
      'Only an Owner or Super Admin may assign the SUPER_ADMIN role.'
    );
  }

  if (!actorIsOwner && options.rolePermissionsByKey) {
    for (const roleKey of nextSet) {
      if (currentSet.has(roleKey)) continue;
      const perms = options.rolePermissionsByKey.get(roleKey) ?? [];
      for (const perm of perms) {
        if (!actor.permissions.has(perm)) {
          throw new RbacGovernanceError(
            'PRIVILEGE_ESCALATION_DENIED',
            'Cannot assign a role containing permissions the acting administrator does not possess.'
          );
        }
      }
    }
  }
}

/**
 * Protects the last active Owner from deletion, suspension, disabling, or role demotion.
 */
export function assertLastOwnerProtected(options: {
  readonly targetIsActiveOwner: boolean;
  readonly activeOwnerCount: number;
  readonly nextStatus: AdminUserStatus | 'deleted';
  readonly nextRoles: readonly string[];
}): void {
  const { targetIsActiveOwner, activeOwnerCount, nextStatus, nextRoles } =
    options;

  if (!targetIsActiveOwner) {
    return;
  }

  const remainsActiveOwner =
    nextStatus === 'active' && nextRoles.includes('OWNER');

  if (!remainsActiveOwner && activeOwnerCount <= 1) {
    throw new RbacGovernanceError(
      'LAST_OWNER_PROTECTED',
      'Cannot delete, suspend, disable, or demote the last active Owner.'
    );
  }
}

/**
 * Prevents ordinary Admins (and non-Owners) from altering system-managed roles or permissions,
 * and prevents deleting core system-managed governance roles.
 */
export function assertCanModifyRoleDefinition(options: {
  readonly actor: GovernanceActor;
  readonly roleKey: string;
  readonly isSystemManaged: boolean;
  readonly operation: 'update_permissions' | 'delete';
}): void {
  const { actor, isSystemManaged, operation } = options;
  const actorIsOwner = actor.roles.includes('OWNER');

  if (isSystemManaged && operation === 'delete') {
    throw new RbacGovernanceError(
      'SYSTEM_ROLE_PROTECTED',
      'System-managed roles cannot be deleted.'
    );
  }

  if (isSystemManaged && !actorIsOwner) {
    throw new RbacGovernanceError(
      'SYSTEM_ROLE_PROTECTED',
      'Only an Owner may review or manage system-managed role definitions.'
    );
  }

  if (!actorIsOwner && !actor.permissions.has('roles.manage')) {
    throw new RbacGovernanceError(
      'PRIVILEGE_ESCALATION_DENIED',
      'Actor does not hold permission to manage roles.'
    );
  }
}

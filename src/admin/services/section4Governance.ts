/**
 * EMPOWER EDUCARE — SECTION 4 GOVERNANCE, SECURITY & OPERATIONS TYPES / HELPERS
 *
 * Pure TypeScript domain structures & validators for:
 * - Password Policy & Login Security History
 * - Fee Payment Links with strict Expiry Validation
 * - Duplicate-safe Course Transfer / Upgrade Records
 * - Student Support Tickets / Counselor Notes
 * - Faculty Attendance Tracking
 * - Safe Formula-Neutralized CSV Export & Permission Enforcement
 */

export interface AdminPasswordPolicyConfig {
  readonly minLength: number;
  readonly requireUppercase: boolean;
  readonly requireLowercase: boolean;
  readonly requireNumber: boolean;
  readonly requireSpecialChar: boolean;
  readonly rotationDays: number;
  readonly maxFailedLoginAttempts: number;
  readonly lockoutDurationMinutes: number;
  readonly sessionIdleTimeoutMinutes: number;
  readonly mandatoryMfaRoles: readonly string[];
  readonly updatedAt: string;
}

export const DEFAULT_ADMIN_PASSWORD_POLICY: AdminPasswordPolicyConfig = {
  minLength: 12,
  requireUppercase: true,
  requireLowercase: true,
  requireNumber: true,
  requireSpecialChar: true,
  rotationDays: 90,
  maxFailedLoginAttempts: 5,
  lockoutDurationMinutes: 30,
  sessionIdleTimeoutMinutes: 30,
  mandatoryMfaRoles: ['OWNER', 'SUPER_ADMIN', 'ADMIN'],
  updatedAt: '2026-11-27T04:00:00.000Z',
};

export interface PasswordValidationResult {
  readonly valid: boolean;
  readonly failedRules: readonly string[];
}

const WEAK_PASSWORD_FRAGMENTS = [
  'password',
  '123456',
  'qwerty',
  'admin123',
  'empower123',
];

export function validatePasswordAgainstPolicy(
  candidate: string,
  policy: AdminPasswordPolicyConfig = DEFAULT_ADMIN_PASSWORD_POLICY
): PasswordValidationResult {
  const failedRules: string[] = [];
  if (candidate.length < policy.minLength) {
    failedRules.push(`Minimum length of ${policy.minLength} characters required.`);
  }
  if (policy.requireUppercase && !/[A-Z]/.test(candidate)) {
    failedRules.push('At least one uppercase letter (A–Z) is required.');
  }
  if (policy.requireLowercase && !/[a-z]/.test(candidate)) {
    failedRules.push('At least one lowercase letter (a–z) is required.');
  }
  if (policy.requireNumber && !/[0-9]/.test(candidate)) {
    failedRules.push('At least one numeric digit (0–9) is required.');
  }
  if (policy.requireSpecialChar && !/[^A-Za-z0-9]/.test(candidate)) {
    failedRules.push('At least one special character (!@#$%^&*) is required.');
  }
  const lower = candidate.toLowerCase();
  if (WEAK_PASSWORD_FRAGMENTS.some((frag) => lower.includes(frag))) {
    failedRules.push('Avoid common or predictable dictionary words.');
  }
  return {
    valid: failedRules.length === 0,
    failedRules,
  };
}

export interface AdminLoginHistoryEntry {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly string[];
  readonly eventType:
    | 'LOGIN_SUCCESS'
    | 'MFA_VERIFIED'
    | 'LOGIN_FAILED'
    | 'SESSION_REVOKED'
    | 'PASSWORD_POLICY_UPDATED';
  readonly outcome: 'success' | 'failure';
  readonly deviceSummary: string;
  readonly ipLabel: string;
  readonly occurredAt: string;
}

export type FeePaymentLinkStatus = 'ACTIVE' | 'EXPIRED' | 'REDEEMED' | 'CANCELLED';

export interface FeePaymentLinkRecord {
  readonly id: string;
  readonly linkCode: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly feePlanId: string;
  readonly courseTitle: string;
  readonly amountInr: number;
  readonly installmentLabel: string;
  readonly discountOrScholarshipNote: string | null;
  readonly status: FeePaymentLinkStatus;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly redeemedAt: string | null;
  readonly receiptNumber: string | null;
  readonly createdBy: string;
}

export function resolveEffectivePaymentLinkStatus(
  link: FeePaymentLinkRecord,
  nowMs: number = Date.now()
): FeePaymentLinkStatus {
  if (link.status === 'REDEEMED' || link.status === 'CANCELLED') {
    return link.status;
  }
  const expiryMs = Date.parse(link.expiresAt);
  if (!Number.isFinite(expiryMs) || nowMs >= expiryMs) {
    return 'EXPIRED';
  }
  return 'ACTIVE';
}

export interface CourseTransferRecord {
  readonly id: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly admissionId: string;
  readonly fromCourseId: string;
  readonly fromCourseTitle: string;
  readonly toCourseId: string;
  readonly toCourseTitle: string;
  readonly transferType: 'UPGRADE' | 'TRANSFER';
  readonly priorOnlineFeeInr: number;
  readonly newOnlineFeeInr: number;
  readonly feeDeltaInr: number;
  readonly classroomSeparationPreserved: true;
  readonly reason: string;
  readonly approvedBy: string;
  readonly createdAt: string;
}

export type StudentSupportCategory =
  | 'ACADEMIC'
  | 'FEES'
  | 'TECHNICAL'
  | 'CERTIFICATE'
  | 'COUNSELOR_NOTE';

export type StudentSupportStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export interface StudentSupportNoteRecord {
  readonly id: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly category: StudentSupportCategory;
  readonly subject: string;
  readonly message: string;
  readonly priority: 'LOW' | 'MEDIUM' | 'HIGH';
  readonly status: StudentSupportStatus;
  readonly assignedTo: string;
  readonly resolutionNote: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type FacultyAttendanceStatus =
  | 'PRESENT'
  | 'LATE'
  | 'HALF_DAY'
  | 'ON_LEAVE'
  | 'ABSENT';

export interface FacultyAttendanceRecord {
  readonly id: string;
  readonly date: string;
  readonly staffId: string;
  readonly staffCode: string;
  readonly staffName: string;
  readonly department: string;
  readonly batchCode: string | null;
  readonly classroomName: string | null;
  readonly status: FacultyAttendanceStatus;
  readonly remarks: string | null;
  readonly markedBy: string;
  readonly updatedAt: string;
}

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel injection) and escapes quotes.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const cleaned = raw.replace(/\r?\n/g, ' ').trim();
  const neutralized = /^[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildSafeCsvContent(
  headers: readonly string[],
  rows: readonly (readonly unknown[])[]
): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(',');
  const dataLines = rows.map((row) =>
    row.map((cell) => sanitizeCsvCell(cell)).join(',')
  );
  return [headerLine, ...dataLines].join('\n');
}

/**
 * Action-level permission check used by privileged Admin mutations and controlled exports.
 */
export function assertRequiredPermission(
  grantedPermissions: readonly string[] | undefined,
  requiredPermission: string,
  actionLabel: string
): void {
  if (!grantedPermissions) return;
  if (!grantedPermissions.includes(requiredPermission)) {
    throw new Error(
      `Permission denied: "${requiredPermission}" is required to ${actionLabel}.`
    );
  }
}

/**
 * Validates optional expense voucher attachment URLs (safe http/https or internal /uploads path only).
 */
export function sanitizeAttachmentUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    return trimmed.replace(/[<>"']/g, '');
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Attachment URL must use http:// or https://.');
    }
    return parsed.toString();
  } catch {
    throw new Error('Attachment URL must be a valid https:// URL or internal / path.');
  }
}

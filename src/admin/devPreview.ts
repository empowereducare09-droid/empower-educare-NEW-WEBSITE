import type { AuthenticatedAdminUser, AuthMeResponse } from './types';

/**
 * EMPOWER EDUCARE MASTER ADMIN — SEAMLESS DEVELOPMENT PREVIEW GUARD
 *
 * SECURITY INVARIANT:
 * - Strictly disabled in production (`import.meta.env.PROD` or `NODE_ENV === 'production'`).
 * - Disabled by default under `MODE === 'test'` unless a test explicitly opts in
 *   via `setAdminDevPreviewTestOverride(true)`, preserving all production auth-guard tests.
 * - Auto-activates in local development / AI Studio Preview (`import.meta.env.DEV`)
 *   so evaluators and developers can explore the full Master Admin, Courses, CMS,
 *   CRM Leads, and Admissions workspaces without requiring live Firebase/PostgreSQL setup.
 */

export const DEV_PREVIEW_BANNER_TEXT =
  'Development Preview Mode — Production Security Unchanged';

export const DEV_PREVIEW_ALL_PERMISSIONS: readonly string[] = [
  'dashboard.view',
  'admins.view',
  'admins.manage',
  'roles.view',
  'roles.manage',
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
  'enquiries.manage',
  'settings.view',
  'settings.manage',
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
  'reports.view',
  'reports.export',
  'support.view',
  'support.manage',
];

export const DEV_PREVIEW_ADMIN_USER: AuthenticatedAdminUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'ashish.verma@empowereducare.dev',
  displayName: 'Ashish Verma (Preview Owner)',
  status: 'active',
  mfaEnrolled: true,
  roles: ['OWNER'],
  permissions: DEV_PREVIEW_ALL_PERMISSIONS,
};

export const DEV_PREVIEW_AUTH_ME: AuthMeResponse = {
  authenticated: true,
  sessionState: 'active',
  mfaRequired: false,
  sessionId: '00000000-0000-4000-8000-000000000099',
  mfaVerifiedAt: new Date().toISOString(),
  user: DEV_PREVIEW_ADMIN_USER,
};

let testOverride: boolean | null = null;

export function setAdminDevPreviewTestOverride(enabled: boolean | null): void {
  testOverride = enabled;
}

function isProductionRuntime(): boolean {
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    if (import.meta.env.PROD === true || import.meta.env.MODE === 'production') {
      return true;
    }
  }
  const nodeEnv =
    typeof globalThis !== 'undefined' &&
    'process' in globalThis &&
    (globalThis as { process?: { env?: Record<string, string | undefined> } })
      .process?.env?.NODE_ENV;
  if (nodeEnv === 'production') {
    return true;
  }
  return false;
}

export function isAdminDevPreviewEnabled(): boolean {
  // Hard invariant: NEVER allow dev preview bypass in production builds.
  if (isProductionRuntime()) {
    return false;
  }

  const mode =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.MODE
      : 'production';

  if (mode === 'test') {
    return testOverride === true;
  }

  if (typeof import.meta !== 'undefined' && import.meta.env) {
    if (import.meta.env.VITE_DISABLE_ADMIN_DEV_PREVIEW === 'true') {
      return false;
    }
    const firebaseKey =
      typeof import.meta.env.VITE_FIREBASE_API_KEY === 'string'
        ? import.meta.env.VITE_FIREBASE_API_KEY.trim()
        : '';
    if (import.meta.env.DEV === true || !firebaseKey) {
      return true;
    }
  }

  return false;
}

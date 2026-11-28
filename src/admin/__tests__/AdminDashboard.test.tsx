// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminApp } from '../AdminApp';
import { clearInMemoryCsrfToken } from '../services/adminApi';
import type {
  AdminOverviewResponse,
  AuditFilterMetaResponse,
  AuthMeResponse,
  PaginatedResponse,
  SafeAdminPermissionSummary,
  SafeAdminRoleSummary,
  SafeAdminSessionSummary,
  SafeAdminUserSummary,
  SafeAuditLogSummary,
} from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const OWNER_ME: AuthMeResponse = {
  authenticated: true,
  sessionState: 'active',
  mfaRequired: false,
  sessionId: '11111111-1111-4111-8111-111111111111',
  mfaVerifiedAt: '2026-11-23T12:00:00.000Z',
  user: {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    email: 'owner@empowereducare.example',
    displayName: 'Primary Owner',
    status: 'active',
    mfaEnrolled: true,
    roles: ['OWNER'],
    permissions: [
      'dashboard.view',
      'admins.view',
      'admins.manage',
      'roles.view',
      'roles.manage',
      'settings.view',
    ],
  },
};

const VIEWER_ME: AuthMeResponse = {
  authenticated: true,
  sessionState: 'active',
  mfaRequired: false,
  sessionId: '22222222-2222-4222-8222-222222222222',
  mfaVerifiedAt: null,
  user: {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    email: 'viewer@empowereducare.example',
    displayName: 'Read Only Viewer',
    status: 'active',
    mfaEnrolled: false,
    roles: ['VIEWER'],
    permissions: ['dashboard.view'],
  },
};

const SAMPLE_OVERVIEW: AdminOverviewResponse = {
  counts: {
    totalAdmins: 4,
    activeAdmins: 3,
    pendingAdmins: 1,
    suspendedAdmins: 0,
    disabledAdmins: 0,
    availableRoles: 7,
    activeSessions: 2,
  },
  access: {
    canViewAdmins: true,
    canManageAdmins: true,
    canViewRoles: true,
    canManageRoles: true,
    canViewAudit: true,
  },
  recentSecurityEvents: [
    {
      id: 'ev-1',
      occurredAt: '2026-11-23T12:05:00.000Z',
      actorUserId: OWNER_ME.user.id,
      actorEmail: OWNER_ME.user.email,
      actorDisplayName: OWNER_ME.user.displayName,
      actorRoleSnapshot: ['OWNER'],
      action: 'auth.login_success',
      resourceType: 'auth_session',
      resourceId: '11111111-1111-4111-8111-111111111111',
      outcome: 'success',
      requestId: 'req-1',
      userAgent: 'Vitest',
      metadata: { sessionState: 'active' },
    },
  ],
  recentAdminActivities: [],
};

const SAMPLE_USERS: PaginatedResponse<SafeAdminUserSummary> = {
  items: [
    {
      id: OWNER_ME.user.id,
      email: 'owner@empowereducare.example',
      displayName: 'Primary Owner',
      status: 'active',
      mfaEnrolled: true,
      mfaEnrolledAt: '2026-11-23T10:00:00.000Z',
      roles: ['OWNER'],
      lastLoginAt: '2026-11-23T12:00:00.000Z',
      createdAt: '2026-11-23T09:00:00.000Z',
      updatedAt: '2026-11-23T12:00:00.000Z',
    },
    {
      id: VIEWER_ME.user.id,
      email: 'viewer@empowereducare.example',
      displayName: 'Read Only Viewer',
      status: 'active',
      mfaEnrolled: false,
      mfaEnrolledAt: null,
      roles: ['VIEWER'],
      lastLoginAt: null,
      createdAt: '2026-11-23T09:30:00.000Z',
      updatedAt: '2026-11-23T09:30:00.000Z',
    },
  ],
  page: 1,
  pageSize: 15,
  total: 2,
  totalPages: 1,
};

const SAMPLE_ROLES: SafeAdminRoleSummary[] = [
  {
    id: 'role-owner-id',
    roleKey: 'OWNER',
    name: 'Owner',
    description: 'Full institutional governance authority.',
    isSystemManaged: true,
    assignedUserCount: 1,
    permissions: ['dashboard.view', 'admins.view', 'admins.manage', 'roles.view', 'roles.manage'],
    createdAt: '2026-11-23T09:00:00.000Z',
    updatedAt: '2026-11-23T09:00:00.000Z',
  },
  {
    id: 'role-viewer-id',
    roleKey: 'VIEWER',
    name: 'Viewer',
    description: 'Read-only dashboard access.',
    isSystemManaged: true,
    assignedUserCount: 1,
    permissions: ['dashboard.view'],
    createdAt: '2026-11-23T09:00:00.000Z',
    updatedAt: '2026-11-23T09:00:00.000Z',
  },
];

const SAMPLE_PERMISSIONS: SafeAdminPermissionSummary[] = [
  {
    id: 'p-1',
    permissionKey: 'dashboard.view',
    resource: 'dashboard',
    action: 'view',
    description: 'Access Master Admin dashboard shell',
    isSystemManaged: true,
  },
  {
    id: 'p-2',
    permissionKey: 'admins.manage',
    resource: 'admins',
    action: 'manage',
    description: 'Manage administrator accounts and sessions',
    isSystemManaged: true,
  },
];

const SAMPLE_SESSIONS: PaginatedResponse<SafeAdminSessionSummary> = {
  items: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      adminUserId: OWNER_ME.user.id,
      adminEmail: 'owner@empowereducare.example',
      adminDisplayName: 'Primary Owner',
      adminRoles: ['OWNER'],
      state: 'active',
      status: 'active',
      isCurrentSession: true,
      createdAt: '2026-11-23T11:00:00.000Z',
      lastActivityAt: '2026-11-23T12:00:00.000Z',
      idleExpiresAt: '2026-11-23T12:30:00.000Z',
      absoluteExpiresAt: '2026-11-23T19:00:00.000Z',
      mfaVerifiedAt: '2026-11-23T11:01:00.000Z',
      revokedAt: null,
      revokedReason: null,
      userAgentSummary: 'Chrome/130',
    },
    {
      id: '33333333-3333-4333-8333-333333333333',
      adminUserId: VIEWER_ME.user.id,
      adminEmail: 'viewer@empowereducare.example',
      adminDisplayName: 'Read Only Viewer',
      adminRoles: ['VIEWER'],
      state: 'active',
      status: 'active',
      isCurrentSession: false,
      createdAt: '2026-11-23T11:15:00.000Z',
      lastActivityAt: '2026-11-23T11:45:00.000Z',
      idleExpiresAt: '2026-11-23T12:15:00.000Z',
      absoluteExpiresAt: '2026-11-23T19:15:00.000Z',
      mfaVerifiedAt: null,
      revokedAt: null,
      revokedReason: null,
      userAgentSummary: 'Firefox/131',
    },
  ],
  page: 1,
  pageSize: 20,
  total: 2,
  totalPages: 1,
};

const SAMPLE_AUDIT_META: AuditFilterMetaResponse = {
  actions: ['auth.login_success', 'auth.session_revoked', 'rbac.permission_changed'],
  resourceTypes: ['auth_session', 'admin_user', 'admin_role'],
  outcomes: ['success', 'failure', 'denied'],
  immutable: true,
};

const SAMPLE_AUDIT_LOGS: PaginatedResponse<SafeAuditLogSummary> & {
  immutable: boolean;
} = {
  items: [
    {
      id: '44444444-4444-4444-8444-444444444444',
      occurredAt: '2026-11-23T12:05:00.000Z',
      actorUserId: OWNER_ME.user.id,
      actorEmail: 'owner@empowereducare.example',
      actorDisplayName: 'Primary Owner',
      actorRoleSnapshot: ['OWNER'],
      action: 'auth.session_revoked',
      resourceType: 'auth_session',
      resourceId: '33333333-3333-4333-8333-333333333333',
      outcome: 'success',
      requestId: 'req-audit-44',
      userAgent: 'Vitest',
      metadata: { scope: 'single', revocationReason: 'admin_revoked_session' },
    },
  ],
  page: 1,
  pageSize: 25,
  total: 1,
  totalPages: 1,
  immutable: true,
};

describe('Admin A1.5 Protected Master Admin Dashboard Frontend', () => {
  beforeEach(() => {
    clearInMemoryCsrfToken();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated visitors on /admin to /admin/login and renders the Sign-In screen', async () => {
    const navigate = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/auth/me')) {
        return jsonResponse(
          { error: { code: 'UNAUTHENTICATED', message: 'Sign in required.' } },
          401
        );
      }
      return jsonResponse({}, 404);
    });

    render(<AdminApp currentPath="/admin" navigate={navigate} />);

    await waitFor(() => {
      expect(screen.getByText('Administrator Sign-In')).toBeTruthy();
      expect(navigate).toHaveBeenCalledWith('/admin/login');
    });
  });

  it('renders Access Denied when an authenticated user lacks module permission (e.g. VIEWER visiting /admin/users)', async () => {
    const navigate = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/auth/me')) {
        return jsonResponse(VIEWER_ME, 200);
      }
      return jsonResponse({}, 404);
    });

    render(<AdminApp currentPath="/admin/users" navigate={navigate} />);

    await waitFor(() => {
      expect(screen.getByText('Access Denied')).toBeTruthy();
    });
    expect(screen.getByText('admins.view')).toBeTruthy();
  });

  it('renders Dashboard Overview with real backend metrics, plus clean error state on API failure', async () => {
    const navigate = vi.fn();
    let failOverview = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/auth/me')) {
        return jsonResponse(OWNER_ME, 200);
      }
      if (url.includes('/api/v1/admin/overview')) {
        if (failOverview) {
          return jsonResponse(
            {
              error: {
                code: 'SERVICE_UNAVAILABLE',
                message: 'Database temporarily unavailable.',
              },
            },
            503
          );
        }
        return jsonResponse(SAMPLE_OVERVIEW, 200);
      }
      return jsonResponse({}, 404);
    });

    const { unmount } = render(<AdminApp currentPath="/admin" navigate={navigate} />);

    await waitFor(() => {
      expect(screen.getByText('Admissions & Leads Funnel')).toBeTruthy();
    });
    expect(screen.getByText('Financial Snapshot')).toBeTruthy();
    expect(screen.getByText('Academic & Batches')).toBeTruthy();
    expect(screen.getByText('+ New Enquiry')).toBeTruthy();
    expect(screen.getByText('Governance Status')).toBeTruthy();

    unmount();
    failOverview = true;

    render(<AdminApp currentPath="/admin" navigate={navigate} />);
    await waitFor(() => {
      expect(screen.getByText('Unable to Load Dashboard Overview')).toBeTruthy();
    });
    expect(screen.getByText('Database temporarily unavailable.')).toBeTruthy();
  });

  it('renders Admin Users directory from backend response without any hardcoded dummy rows', async () => {
    const navigate = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/auth/me')) return jsonResponse(OWNER_ME, 200);
      if (url.includes('/api/v1/admin/users')) return jsonResponse(SAMPLE_USERS, 200);
      if (url.includes('/api/v1/admin/roles')) {
        return jsonResponse({ roles: SAMPLE_ROLES, customRolesSupported: false }, 200);
      }
      return jsonResponse({}, 404);
    });

    render(<AdminApp currentPath="/admin/users" navigate={navigate} />);

    await waitFor(() => {
      expect(screen.getByText('owner@empowereducare.example')).toBeTruthy();
    });
    expect(screen.getByText('viewer@empowereducare.example')).toBeTruthy();
    expect(screen.getByText('Provision Admin')).toBeTruthy();
  });

  it('renders Roles & Permission Matrix accurately for authorized Owner', async () => {
    const navigate = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/auth/me')) return jsonResponse(OWNER_ME, 200);
      if (url.includes('/api/v1/admin/roles')) {
        return jsonResponse({ roles: SAMPLE_ROLES, customRolesSupported: false }, 200);
      }
      if (url.includes('/api/v1/admin/permissions')) {
        return jsonResponse({ permissions: SAMPLE_PERMISSIONS }, 200);
      }
      return jsonResponse({}, 404);
    });

    render(<AdminApp currentPath="/admin/roles" navigate={navigate} />);

    await waitFor(() => {
      expect(screen.getByText('dashboard.view')).toBeTruthy();
    });
    expect(screen.getByText('Roles & Permission Matrix')).toBeTruthy();
    expect(screen.getByText('admins.manage')).toBeTruthy();
    expect(screen.getByLabelText('OWNER has admins.manage')).toBeTruthy();
    expect(screen.getByLabelText('VIEWER lacks admins.manage')).toBeTruthy();
  });

  it('requires confirmation dialog before revoking an active session and sends CSRF-protected POST', async () => {
    const navigate = vi.fn();
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes('/api/v1/auth/me')) return jsonResponse(OWNER_ME, 200);
        if (url.includes('/api/v1/auth/csrf')) {
          return jsonResponse({ csrfToken: 'test-csrf-token-1234567890abcdef' }, 200);
        }
        if (url.includes('/api/v1/admin/sessions/33333333-3333-4333-8333-333333333333/revoke')) {
          expect(init?.method).toBe('POST');
          const headers = init?.headers as Record<string, string>;
          expect(headers['X-CSRF-Token']).toBe('test-csrf-token-1234567890abcdef');
          return jsonResponse({ session: { ...SAMPLE_SESSIONS.items[1], status: 'revoked' } }, 200);
        }
        if (url.includes('/api/v1/admin/sessions')) {
          return jsonResponse(SAMPLE_SESSIONS, 200);
        }
        return jsonResponse({}, 404);
      });

    render(<AdminApp currentPath="/admin/sessions" navigate={navigate} />);

    await waitFor(() => {
      expect(screen.getByText('viewer@empowereducare.example')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));

    await waitFor(() => {
      expect(screen.getByText('Revoke Administrative Session')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Revoke Session' }));

    await waitFor(() => {
      expect(
        screen.getByText('Session revoked for viewer@empowereducare.example.')
      ).toBeTruthy();
    });

    expect(
      fetchMock.mock.calls.some(([url]) =>
        String(url).includes('/api/v1/admin/sessions/33333333-3333-4333-8333-333333333333/revoke')
      )
    ).toBe(true);
  });

  it('renders Immutable Audit Logs with filter queries and zero edit/delete actions', async () => {
    const navigate = vi.fn();
    const queriedUrls: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      queriedUrls.push(url);
      if (url.includes('/api/v1/auth/me')) return jsonResponse(OWNER_ME, 200);
      if (url.includes('/api/v1/admin/audit-logs/meta/filters')) {
        return jsonResponse(SAMPLE_AUDIT_META, 200);
      }
      if (url.includes('/api/v1/admin/audit-logs')) {
        return jsonResponse(SAMPLE_AUDIT_LOGS, 200);
      }
      return jsonResponse({}, 404);
    });

    render(<AdminApp currentPath="/admin/audit-logs" navigate={navigate} />);

    await waitFor(() => {
      expect(screen.getByText('Immutable Audit Logs')).toBeTruthy();
    });
    expect(screen.getByText('Append-Only')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /clear/i })).toBeNull();

    // Change outcome filter -> triggers filtered backend query
    const outcomeSelect = screen.getByLabelText('Filter by outcome');
    fireEvent.change(outcomeSelect, { target: { value: 'denied' } });

    await waitFor(() => {
      expect(
        queriedUrls.some((u) => u.includes('/api/v1/admin/audit-logs') && u.includes('outcome=denied'))
      ).toBe(true);
    });
  });

  it('logs out cleanly via POST /api/v1/auth/logout and navigates back to /admin/login', async () => {
    const navigate = vi.fn();
    let logoutCalled = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/v1/auth/me')) return jsonResponse(OWNER_ME, 200);
      if (url.includes('/api/v1/admin/overview')) return jsonResponse(SAMPLE_OVERVIEW, 200);
      if (url.includes('/api/v1/auth/csrf')) {
        return jsonResponse({ csrfToken: 'logout-csrf-token-1234567890abcd' }, 200);
      }
      if (url.includes('/api/v1/auth/logout') && init?.method === 'POST') {
        logoutCalled = true;
        return jsonResponse({ loggedOut: true }, 200);
      }
      return jsonResponse({}, 404);
    });

    render(<AdminApp currentPath="/admin" navigate={navigate} />);

    await waitFor(() => {
      expect(screen.getByText('Admissions & Leads Funnel')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));

    await waitFor(() => {
      expect(logoutCalled).toBe(true);
      expect(navigate).toHaveBeenCalledWith('/admin/login');
    });
  });
});

import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  KeyRound,
  LogOut,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  UserCog,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi } from '../services/adminApi';
import type {
  AdminUserStatus,
  SafeAdminRoleSummary,
  SafeAdminSessionSummary,
  SafeAdminUserDetail,
  SafeAdminUserSummary,
} from '../types';
import {
  formatDateTime,
  formatRoleLabel,
  getAuditOutcomeBadgeClass,
  getUserStatusBadgeClass,
} from '../utils/formatters';

interface PendingConfirmation {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'danger' | 'primary';
  action: () => Promise<void>;
}

export function AdminUsersPage() {
  const { user: currentUser, hasPermission, hasRole } = useAdminAuth();
  const canManageAdmins = hasPermission('admins.manage');
  const canManageRoles = hasPermission('roles.manage');
  const canViewRoles = hasPermission('roles.view');
  const isOwner = hasRole('OWNER');

  // Table & filter state
  const [users, setUsers] = useState<readonly SafeAdminUserSummary[]>([]);
  const [rolesCatalog, setRolesCatalog] = useState<
    readonly SafeAdminRoleSummary[]
  >([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<AdminUserStatus | ''>('');
  const [sortBy, setSortBy] = useState<
    'createdAt' | 'lastLoginAt' | 'email' | 'displayName' | 'status'
  >('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Detail drawer state
  const [detailUser, setDetailUser] = useState<SafeAdminUserDetail | null>(null);
  const [detailSessions, setDetailSessions] = useState<
    readonly SafeAdminSessionSummary[]
  >([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newStatus, setNewStatus] = useState<'active' | 'pending'>('active');
  const [newRoles, setNewRoles] = useState<string[]>(['VIEWER']);
  const [submitting, setSubmitting] = useState(false);

  // Edit profile/roles modal state
  const [editingUser, setEditingUser] = useState<SafeAdminUserSummary | null>(
    null
  );
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editStatus, setEditStatus] = useState<AdminUserStatus>('active');
  const [editRolesUser, setEditRolesUser] =
    useState<SafeAdminUserSummary | null>(null);
  const [editSelectedRoles, setEditSelectedRoles] = useState<string[]>([]);

  // Confirmation modal state
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(
    null
  );
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listUsers({
        page,
        pageSize: 15,
        search: appliedSearch || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        sortBy,
        sortDir,
      });
      setUsers(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load admin users.'
      );
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, roleFilter, statusFilter, sortBy, sortDir]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (!canViewRoles) return;
    adminApi
      .listRoles()
      .then((res) => setRolesCatalog(res.roles))
      .catch(() => {
        // Role catalog is supplemental for filter/assignment controls.
      });
  }, [canViewRoles]);

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const openUserDetail = async (userId: string) => {
    setDetailLoading(true);
    setDetailUser(null);
    setDetailSessions([]);
    try {
      const [detailRes, sessionsRes] = await Promise.all([
        adminApi.getUserDetail(userId),
        adminApi
          .listSessions({ userId, status: 'active', page: 1, pageSize: 20 })
          .catch(() => null),
      ]);
      setDetailUser(detailRes.user);
      setDetailSessions(sessionsRes?.items ?? []);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load administrator details.',
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCreateUser = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await adminApi.createUser({
        email: newEmail.trim(),
        displayName: newDisplayName.trim() || null,
        status: newStatus,
        roles: newRoles,
      });
      setCreateOpen(false);
      setNewEmail('');
      setNewDisplayName('');
      setNewStatus('active');
      setNewRoles(['VIEWER']);
      setFeedback({
        type: 'success',
        message: `Administrator record provisioned for ${res.user.email}.`,
      });
      await loadUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to provision administrator account.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveUserEdit = (event: FormEvent) => {
    event.preventDefault();
    if (!editingUser) return;
    const target = editingUser;
    const statusChanging = editStatus !== target.status;
    const isDestructive =
      statusChanging && (editStatus === 'suspended' || editStatus === 'disabled');

    const performUpdate = async () => {
      setSubmitting(true);
      setFeedback(null);
      try {
        const res = await adminApi.updateUser(target.id, {
          displayName: editDisplayName.trim() || null,
          status: editStatus,
        });
        setEditingUser(null);
        setFeedback({
          type: 'success',
          message:
            res.revokedSessionCount > 0
              ? `Updated ${res.user.email} (${res.revokedSessionCount} active session(s) revoked).`
              : `Updated ${res.user.email}.`,
        });
        await loadUsers();
      } catch (err) {
        setFeedback({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to update administrator account.',
        });
      } finally {
        setSubmitting(false);
      }
    };

    if (isDestructive) {
      setConfirmation({
        title: `${editStatus === 'suspended' ? 'Suspend' : 'Disable'} Administrator`,
        description: `Are you sure you want to mark ${target.email} as ${editStatus}? All active sessions for this administrator will be revoked immediately and the action will be permanently logged.`,
        confirmLabel:
          editStatus === 'suspended' ? 'Suspend Account' : 'Disable Account',
        tone: 'danger',
        action: performUpdate,
      });
    } else {
      void performUpdate();
    }
  };

  const handleSaveRoles = (event: FormEvent) => {
    event.preventDefault();
    if (!editRolesUser || editSelectedRoles.length === 0) return;
    const target = editRolesUser;
    const nextRoles = [...editSelectedRoles];

    setConfirmation({
      title: 'Confirm Role Assignment Change',
      description: `Update roles for ${target.email} to: ${nextRoles
        .map(formatRoleLabel)
        .join(', ')}? If a mandatory-MFA role is assigned to an unenrolled administrator, their active sessions will be revoked immediately.`,
      confirmLabel: 'Update Roles',
      tone: 'primary',
      action: async () => {
        setFeedback(null);
        try {
          const res = await adminApi.updateUserRoles(target.id, nextRoles);
          setEditRolesUser(null);
          setFeedback({
            type: 'success',
            message:
              res.revokedSessionCount > 0
                ? `Roles updated for ${res.user.email} (${res.revokedSessionCount} session(s) revoked for MFA policy compliance).`
                : `Roles updated for ${res.user.email}.`,
          });
          await loadUsers();
        } catch (err) {
          setFeedback({
            type: 'error',
            message:
              err instanceof Error
                ? err.message
                : 'Unable to update administrator roles.',
          });
        }
      },
    });
  };

  const requestRevokeAllSessions = (target: SafeAdminUserSummary) => {
    setConfirmation({
      title: 'Revoke All Active Sessions',
      description: `Force sign-out all active sessions for ${target.email}? The administrator will need to re-authenticate with Firebase and MFA.`,
      confirmLabel: 'Revoke All Sessions',
      tone: 'danger',
      action: async () => {
        setFeedback(null);
        try {
          const res = await adminApi.revokeAllUserSessions(target.id);
          setFeedback({
            type: 'success',
            message: `Revoked ${res.revokedCount} active session(s) for ${target.email}.`,
          });
          if (detailUser && detailUser.id === target.id) {
            await openUserDetail(target.id);
          }
        } catch (err) {
          setFeedback({
            type: 'error',
            message:
              err instanceof Error
                ? err.message
                : 'Unable to revoke user sessions.',
          });
        }
      },
    });
  };

  const executeConfirmation = async () => {
    if (!confirmation) return;
    setConfirmBusy(true);
    try {
      await confirmation.action();
    } finally {
      setConfirmBusy(false);
      setConfirmation(null);
    }
  };

  const assignableRoles = rolesCatalog.filter(
    (r) => isOwner || r.roleKey !== 'OWNER'
  );

  const toggleSelection = (
    list: string[],
    roleKey: string,
    setter: (next: string[]) => void
  ) => {
    if (list.includes(roleKey)) {
      if (list.length === 1) return; // Always keep at least one role selected
      setter(list.filter((r) => r !== roleKey));
    } else {
      setter([...list, roleKey]);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#102A43]">
            Administrator Accounts
          </h2>
          <p className="text-xs text-[#64748B]">
            Authoritative PostgreSQL admin records bound to verified Firebase Auth identities.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          {canManageAdmins && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#102A43] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Provision Admin
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-md border px-4 py-3 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="p-0.5 hover:opacity-75 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Filters & Search */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
        <form
          onSubmit={handleSearchSubmit}
          className="grid grid-cols-1 gap-3 md:grid-cols-12"
        >
          <div className="md:col-span-4 relative">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search email or display name…"
              aria-label="Search admin users"
              className="w-full rounded-md border border-[#CBD5E1] py-2 pl-9 pr-3 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value as AdminUserStatus | '');
              }}
              className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                setPage(1);
                setRoleFilter(e.target.value);
              }}
              className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
            >
              <option value="">All Roles</option>
              {rolesCatalog.map((r) => (
                <option key={r.roleKey} value={r.roleKey}>
                  {formatRoleLabel(r.roleKey)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Sort by"
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [field, dir] = e.target.value.split(':') as [
                  typeof sortBy,
                  'asc' | 'desc',
                ];
                setSortBy(field);
                setSortDir(dir);
                setPage(1);
              }}
              className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
            >
              <option value="createdAt:desc">Newest Created</option>
              <option value="lastLoginAt:desc">Recent Login</option>
              <option value="email:asc">Email (A–Z)</option>
              <option value="status:asc">Status</option>
            </select>
          </div>

          <div className="md:col-span-2 flex gap-2">
            <button
              type="submit"
              className="flex-1 rounded-md bg-[#174A85] px-3 py-2 text-xs font-semibold text-white hover:bg-[#102A43] cursor-pointer"
            >
              Apply
            </button>
            {(appliedSearch || roleFilter || statusFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setAppliedSearch('');
                  setRoleFilter('');
                  setStatusFilter('');
                  setPage(1);
                }}
                className="rounded-md border border-[#CBD5E1] px-2.5 py-2 text-xs text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Table Container */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#64748B]" aria-busy="true">
            Loading administrator directory…
          </div>
        ) : error ? (
          <div role="alert" className="p-6 text-sm text-red-700 space-y-2">
            <p className="font-semibold">Failed to load admin users</p>
            <p className="text-xs text-[#475569]">{error}</p>
          </div>
        ) : users.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            No administrator accounts match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                <tr>
                  <th className="px-4 py-3">Administrator</th>
                  <th className="px-4 py-3">Roles</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">MFA</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {users.map((item) => {
                  const isSelf = item.id === currentUser?.id;
                  const targetIsOwner = item.roles.includes('OWNER');
                  const canModifyTarget =
                    canManageAdmins && (!targetIsOwner || isOwner);
                  const canEditTargetRoles =
                    canManageRoles && !isSelf && (!targetIsOwner || isOwner);

                  return (
                    <tr key={item.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#102A43]">
                          {item.displayName || 'Unnamed Admin'}
                          {isSelf && (
                            <span className="ml-1.5 text-[11px] font-medium text-[#174A85]">
                              (You)
                            </span>
                          )}
                        </p>
                        <p className="text-[#64748B]">{item.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {item.roles.map((r) => (
                            <span
                              key={r}
                              className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#102A43]"
                            >
                              {formatRoleLabel(r)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium capitalize ${getUserStatusBadgeClass(
                            item.status
                          )}`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={
                            item.mfaEnrolled
                              ? 'font-medium text-emerald-800'
                              : 'text-[#64748B]'
                          }
                        >
                          {item.mfaEnrolled ? 'Enrolled' : 'Not Enrolled'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#475569] tabular-nums whitespace-nowrap">
                        {formatDateTime(item.lastLoginAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openUserDetail(item.id)}
                            title="View Details"
                            className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#102A43] hover:bg-[#F1F5F9] cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Details
                          </button>
                          {canModifyTarget && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUser(item);
                                setEditDisplayName(item.displayName ?? '');
                                setEditStatus(item.status);
                              }}
                              className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#102A43] hover:bg-[#F1F5F9] cursor-pointer"
                            >
                              <UserCog className="h-3.5 w-3.5" />
                              Edit
                            </button>
                          )}
                          {canEditTargetRoles && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditRolesUser(item);
                                setEditSelectedRoles([...item.roles]);
                              }}
                              className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#174A85] hover:bg-[#F1F5F9] cursor-pointer"
                            >
                              <Shield className="h-3.5 w-3.5" />
                              Roles
                            </button>
                          )}
                          {canModifyTarget && (
                            <button
                              type="button"
                              onClick={() => requestRevokeAllSessions(item)}
                              className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <LogOut className="h-3.5 w-3.5" />
                              Revoke Sessions
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {!loading && total > 0 && (
          <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569]">
            <p className="tabular-nums">
              Showing page {page} of {Math.max(1, totalPages)} ({total}{' '}
              administrator{total === 1 ? '' : 's'})
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-medium text-[#102A43] hover:bg-[#F1F5F9] disabled:opacity-50 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-medium text-[#102A43] hover:bg-[#F1F5F9] disabled:opacity-50 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Provision Verified Firebase Admin Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="provision-admin-title"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E2E8F0] bg-white shadow-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <h3
                id="provision-admin-title"
                className="text-base font-semibold text-[#102A43]"
              >
                Provision Administrator Account
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateUser(e)}
              className="p-5 space-y-4 text-xs"
            >
              <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-[#475569] leading-relaxed">
                Enter the administrator&apos;s verified email address, display name,
                status, and roles. Identity UID lookup and binding are resolved
                automatically by email on the server—no manual Firebase UID entry is
                required.
              </div>

              <div>
                <label
                  htmlFor="new-admin-email"
                  className="block font-medium text-[#334155]"
                >
                  Verified Email Address
                </label>
                <input
                  id="new-admin-email"
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="administrator@empowereducare.com"
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="new-admin-name"
                    className="block font-medium text-[#334155]"
                  >
                    Display Name
                  </label>
                  <input
                    id="new-admin-name"
                    type="text"
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    placeholder="Full name"
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-admin-status"
                    className="block font-medium text-[#334155]"
                  >
                    Initial Status
                  </label>
                  <select
                    id="new-admin-status"
                    value={newStatus}
                    onChange={(e) =>
                      setNewStatus(e.target.value as 'active' | 'pending')
                    }
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
              </div>

              <div>
                <p className="font-medium text-[#334155] mb-1.5">
                  Assigned Roles (at least one)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {assignableRoles.map((role) => (
                    <label
                      key={role.roleKey}
                      className="flex items-center gap-2 rounded border border-[#E2E8F0] px-2.5 py-2 hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={newRoles.includes(role.roleKey)}
                        onChange={() =>
                          toggleSelection(newRoles, role.roleKey, setNewRoles)
                        }
                      />
                      <span className="font-medium text-[#102A43]">
                        {formatRoleLabel(role.roleKey)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 font-medium text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-[#174A85] px-4 py-2 font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Provisioning…' : 'Provision Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Profile / Status Modal */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-admin-title"
        >
          <div className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <h3
                id="edit-admin-title"
                className="text-base font-semibold text-[#102A43]"
              >
                Edit Administrator
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Close modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveUserEdit} className="p-5 space-y-4 text-xs">
              <p className="text-[#475569]">
                Account: <span className="font-semibold text-[#102A43]">{editingUser.email}</span>
              </p>
              <div>
                <label
                  htmlFor="edit-display-name"
                  className="block font-medium text-[#334155]"
                >
                  Display Name
                </label>
                <input
                  id="edit-display-name"
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-status"
                  className="block font-medium text-[#334155]"
                >
                  Account Status
                </label>
                <select
                  id="edit-status"
                  value={editStatus}
                  disabled={editingUser.id === currentUser?.id}
                  onChange={(e) =>
                    setEditStatus(e.target.value as AdminUserStatus)
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#102A43] disabled:bg-slate-100 focus:border-[#174A85] focus:outline-none"
                >
                  <option value="active">Active</option>
                  <option value="pending">Pending</option>
                  <option value="suspended">Suspended (revokes sessions)</option>
                  <option value="disabled">Disabled (revokes sessions)</option>
                </select>
                {editingUser.id === currentUser?.id && (
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Administrators cannot deactivate their own account.
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 font-medium text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-[#174A85] px-4 py-2 font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Roles Modal */}
      {editRolesUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-roles-title"
        >
          <div className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <h3
                id="edit-roles-title"
                className="text-base font-semibold text-[#102A43]"
              >
                Assign Administrator Roles
              </h3>
              <button
                type="button"
                onClick={() => setEditRolesUser(null)}
                aria-label="Close modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRoles} className="p-5 space-y-4 text-xs">
              <p className="text-[#475569]">
                Target: <span className="font-semibold text-[#102A43]">{editRolesUser.email}</span>
              </p>
              <div className="space-y-2">
                {assignableRoles.map((role) => (
                  <label
                    key={role.roleKey}
                    className="flex items-start gap-2.5 rounded border border-[#E2E8F0] px-3 py-2.5 hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={editSelectedRoles.includes(role.roleKey)}
                      onChange={() =>
                        toggleSelection(
                          editSelectedRoles,
                          role.roleKey,
                          setEditSelectedRoles
                        )
                      }
                    />
                    <div>
                      <p className="font-semibold text-[#102A43]">
                        {formatRoleLabel(role.roleKey)}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {role.description}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setEditRolesUser(null)}
                  className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 font-medium text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-[#174A85] px-4 py-2 font-semibold text-white hover:bg-[#102A43] cursor-pointer"
                >
                  Review & Apply
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Administrator Details & Security Drawer */}
      {(detailLoading || detailUser) && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#102A43]/60"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-detail-title"
        >
          <div className="flex h-full w-full max-w-2xl flex-col border-l border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#0B1F3A] px-5 py-4 text-white">
              <div>
                <h3
                  id="admin-detail-title"
                  className="text-base font-semibold tracking-tight"
                >
                  Administrator Details &amp; Security
                </h3>
                <p className="text-[11px] text-slate-300">
                  Roles, effective permissions, MFA status, active sessions, and immutable audit trail (IST)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetailUser(null);
                  setDetailSessions([]);
                }}
                aria-label="Close detail view"
                className="rounded p-1.5 text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {detailLoading ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                Loading administrator security profile…
              </div>
            ) : detailUser ? (
              (() => {
                const effectivePermissions = Array.from(
                  new Set(
                    rolesCatalog
                      .filter((r) => detailUser.roles.includes(r.roleKey))
                      .flatMap((r) => r.permissions)
                  )
                ).sort();
                const targetIsOwner = detailUser.roles.includes('OWNER');
                const canModifyDetail =
                  canManageAdmins && (!targetIsOwner || isOwner);

                return (
                  <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
                    {/* Profile & Status Summary */}
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-[#102A43]">
                            {detailUser.displayName || 'Unnamed Administrator'}
                          </p>
                          <p className="text-xs text-[#475569]">{detailUser.email}</p>
                        </div>
                        <span
                          className={`inline-block rounded border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${getUserStatusBadgeClass(
                            detailUser.status
                          )}`}
                        >
                          {detailUser.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t border-[#E2E8F0] pt-3">
                        <div>
                          <p className="text-[11px] text-[#64748B]">MFA Enrollment</p>
                          <p className="mt-0.5 inline-flex items-center gap-1.5 font-semibold text-[#102A43]">
                            <KeyRound className="h-3.5 w-3.5 text-[#174A85]" />
                            {detailUser.mfaEnrolled
                              ? `Enrolled · ${formatDateTime(detailUser.mfaEnrolledAt)}`
                              : 'Not Enrolled'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-[#64748B]">Last Login (IST)</p>
                          <p className="mt-0.5 inline-flex items-center gap-1.5 font-medium text-[#334155] tabular-nums">
                            <Clock className="h-3.5 w-3.5 text-[#64748B]" />
                            {formatDateTime(detailUser.lastLoginAt)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-[#64748B]">Account Created (IST)</p>
                          <p className="mt-0.5 text-[#334155] tabular-nums">
                            {formatDateTime(detailUser.createdAt)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-[#64748B]">
                            Bound Identity Reference
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#334155] break-all">
                            {detailUser.firebaseUid}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Assigned Roles & Effective Permissions */}
                    <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#102A43]">
                          <ShieldCheck className="h-4 w-4 text-[#174A85]" />
                          Assigned Roles &amp; Effective Permissions
                        </h4>
                        <span className="text-[11px] text-[#64748B] tabular-nums">
                          {detailUser.roles.length} role(s)
                          {effectivePermissions.length > 0
                            ? ` · ${effectivePermissions.length} permission(s)`
                            : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {detailUser.roles.map((roleKey) => (
                          <span
                            key={roleKey}
                            className="rounded border border-[#174A85]/30 bg-[#174A85]/10 px-2.5 py-1 text-[11px] font-semibold text-[#102A43]"
                          >
                            {formatRoleLabel(roleKey)}
                          </span>
                        ))}
                      </div>

                      {effectivePermissions.length > 0 && (
                        <div className="border-t border-[#E2E8F0] pt-3">
                          <p className="mb-1.5 text-[11px] font-medium text-[#64748B]">
                            Effective Permissions
                          </p>
                          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                            {effectivePermissions.map((perm) => (
                              <span
                                key={perm}
                                className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[10px] text-[#334155]"
                              >
                                {perm}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Active Sessions */}
                    <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#102A43]">
                          <Monitor className="h-4 w-4 text-[#174A85]" />
                          Active Sessions ({detailUser.activeSessionCount})
                        </h4>
                        {canModifyDetail && detailUser.activeSessionCount > 0 && (
                          <button
                            type="button"
                            onClick={() => requestRevokeAllSessions(detailUser)}
                            className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <LogOut className="h-3 w-3" />
                            Revoke All
                          </button>
                        )}
                      </div>

                      {detailSessions.length === 0 ? (
                        <p className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center text-[#64748B]">
                          {detailUser.activeSessionCount > 0
                            ? `${detailUser.activeSessionCount} active session(s) recorded.`
                            : 'No active sessions for this administrator.'}
                        </p>
                      ) : (
                        <ul className="divide-y divide-[#E2E8F0] rounded border border-[#E2E8F0]">
                          {detailSessions.map((sess) => (
                            <li
                              key={sess.id}
                              className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                            >
                              <div>
                                <p className="font-medium text-[#102A43]">
                                  {sess.userAgentSummary || 'Admin Session'}
                                  {sess.isCurrentSession && (
                                    <span className="ml-1.5 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                      Current
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] text-[#64748B] tabular-nums">
                                  Started: {formatDateTime(sess.createdAt)} · Last active:{' '}
                                  {formatDateTime(sess.lastActivityAt)}
                                </p>
                              </div>
                              <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-800">
                                {sess.status}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Recent Audit Trail */}
                    <div>
                      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#475569]">
                        Recent Audit Trail (IST)
                      </h4>
                      {detailUser.recentActivity.length === 0 ? (
                        <p className="rounded border border-[#E2E8F0] p-4 text-center text-[#64748B]">
                          No recent audit records linked to this administrator.
                        </p>
                      ) : (
                        <ul className="divide-y divide-[#E2E8F0] rounded border border-[#E2E8F0]">
                          {detailUser.recentActivity.map((ev) => (
                            <li
                              key={ev.id}
                              className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                            >
                              <div>
                                <p className="font-mono font-medium text-[#102A43]">
                                  {ev.action}
                                </p>
                                <p className="text-[11px] text-[#64748B] tabular-nums">
                                  {ev.resourceType} · {formatDateTime(ev.occurredAt)}
                                </p>
                              </div>
                              <span
                                className={`rounded border px-2 py-0.5 text-[11px] font-medium capitalize ${getAuditOutcomeBadgeClass(
                                  ev.outcome
                                )}`}
                              >
                                {ev.outcome}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : null}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmation !== null}
        title={confirmation?.title ?? ''}
        description={confirmation?.description ?? ''}
        confirmLabel={confirmation?.confirmLabel ?? 'Confirm'}
        tone={confirmation?.tone ?? 'danger'}
        busy={confirmBusy}
        onConfirm={executeConfirmation}
        onCancel={() => setConfirmation(null)}
      />
    </div>
  );
}

import {
  AlertCircle,
  Check,
  CheckCircle2,
  Edit3,
  Lock,
  RefreshCw,
  Shield,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi } from '../services/adminApi';
import type {
  SafeAdminPermissionSummary,
  SafeAdminRoleSummary,
} from '../types';
import { formatRoleLabel } from '../utils/formatters';

const PROTECTED_OWNER_PERMISSIONS = new Set([
  'dashboard.view',
  'admins.view',
  'admins.manage',
  'roles.view',
  'roles.manage',
]);

export function AdminRolesPage() {
  const { hasPermission, hasRole } = useAdminAuth();
  const canEditSystemRoles =
    hasPermission('roles.manage') && hasRole('OWNER');

  const [roles, setRoles] = useState<readonly SafeAdminRoleSummary[]>([]);
  const [permissions, setPermissions] = useState<
    readonly SafeAdminPermissionSummary[]
  >([]);
  const [customRolesSupported, setCustomRolesSupported] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Edit role permissions modal
  const [editingRole, setEditingRole] = useState<SafeAdminRoleSummary | null>(
    null
  );
  const [draftPermissions, setDraftPermissions] = useState<string[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        adminApi.listRoles(),
        adminApi.listPermissions(),
      ]);
      setRoles(rolesRes.roles);
      setCustomRolesSupported(rolesRes.customRolesSupported);
      setPermissions(permsRes.permissions);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load roles and permissions.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const permissionsByResource = useMemo(() => {
    const groups = new Map<string, SafeAdminPermissionSummary[]>();
    for (const perm of permissions) {
      const existing = groups.get(perm.resource) ?? [];
      existing.push(perm);
      groups.set(perm.resource, existing);
    }
    return [...groups.entries()];
  }, [permissions]);

  const openEditor = (role: SafeAdminRoleSummary) => {
    setEditingRole(role);
    setDraftPermissions([...role.permissions]);
  };

  const toggleDraftPermission = (permKey: string) => {
    if (
      editingRole?.roleKey === 'OWNER' &&
      PROTECTED_OWNER_PERMISSIONS.has(permKey)
    ) {
      return;
    }
    setDraftPermissions((prev) =>
      prev.includes(permKey)
        ? prev.filter((k) => k !== permKey)
        : [...prev, permKey]
    );
  };

  const handleConfirmSave = async () => {
    if (!editingRole) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await adminApi.updateRolePermissions(
        editingRole.id,
        draftPermissions
      );
      setConfirmOpen(false);
      setEditingRole(null);
      setFeedback({
        type: 'success',
        message: `Updated permission mappings for ${formatRoleLabel(
          res.role.roleKey
        )}.`,
      });
      await loadData();
    } catch (err) {
      setConfirmOpen(false);
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to update role permissions.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#102A43]">
            Roles & Permission Matrix
          </h2>
          <p className="text-xs text-[#64748B]">
            Server-enforced PostgreSQL RBAC catalogue.{' '}
            {!customRolesSupported &&
              'Custom role creation and system role deletion are disabled in Phase A1.5.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 self-start rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#102A43] hover:bg-[#F8FAFC] sm:self-center cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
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

      {loading ? (
        <div
          className="rounded-lg border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]"
          aria-busy="true"
        >
          Loading RBAC role and permission definitions…
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-white p-6 text-sm text-red-700"
        >
          {error}
        </div>
      ) : (
        <>
          {/* Roles Summary Table */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
            <div className="border-b border-[#E2E8F0] px-5 py-3.5">
              <h3 className="text-sm font-semibold text-[#102A43]">
                System-Managed Roles ({roles.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Governance</th>
                    <th className="px-4 py-3 text-right">Assigned Users</th>
                    <th className="px-4 py-3 text-right">Permissions</th>
                    {canEditSystemRoles && (
                      <th className="px-4 py-3 text-right">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {roles.map((role) => (
                    <tr key={role.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Shield className="h-3.5 w-3.5 text-[#174A85]" />
                          <div>
                            <p className="font-semibold text-[#102A43]">
                              {role.name}
                            </p>
                            <p className="font-mono text-[11px] text-[#64748B]">
                              {role.roleKey}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#475569] max-w-md">
                        {role.description}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#334155]">
                          <Lock className="h-3 w-3" />
                          {role.isSystemManaged ? 'System Managed' : 'Custom'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#102A43] tabular-nums">
                        {role.assignedUserCount}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#102A43] tabular-nums">
                        {role.permissions.length}
                      </td>
                      {canEditSystemRoles && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditor(role)}
                            className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#174A85] hover:bg-[#F1F5F9] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit Permissions
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Permission Matrix Grid */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
            <div className="border-b border-[#E2E8F0] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#102A43]">
                  Permission Matrix ({permissions.length} Permissions)
                </h3>
                <p className="text-xs text-[#64748B]">
                  Read-only comparison across all roles. Only an active Owner may update system role mappings.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                  <tr>
                    <th className="sticky left-0 bg-[#F8FAFC] px-4 py-3 min-w-[220px]">
                      Permission
                    </th>
                    {roles.map((role) => (
                      <th
                        key={role.id}
                        className="px-3 py-3 text-center whitespace-nowrap"
                      >
                        {formatRoleLabel(role.roleKey)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {permissions.map((perm) => (
                    <tr key={perm.id} className="hover:bg-[#F8FAFC]">
                      <td className="sticky left-0 bg-white px-4 py-2.5">
                        <p className="font-mono font-medium text-[#102A43]">
                          {perm.permissionKey}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {perm.description}
                        </p>
                      </td>
                      {roles.map((role) => {
                        const granted = role.permissions.includes(
                          perm.permissionKey
                        );
                        return (
                          <td
                            key={`${role.id}-${perm.id}`}
                            className="px-3 py-2.5 text-center"
                          >
                            {granted ? (
                              <span
                                aria-label={`${role.roleKey} has ${perm.permissionKey}`}
                                className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#174A85]/10 text-[#174A85]"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </span>
                            ) : (
                              <span
                                aria-label={`${role.roleKey} lacks ${perm.permissionKey}`}
                                className="text-slate-300"
                              >
                                —
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Owner Role Permission Editor Modal */}
      {editingRole && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-role-perms-title"
        >
          <div className="w-full max-w-2xl rounded-lg border border-[#E2E8F0] bg-white shadow-lg max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h3
                  id="edit-role-perms-title"
                  className="text-base font-semibold text-[#102A43]"
                >
                  Edit Permissions — {editingRole.name}
                </h3>
                <p className="text-xs text-[#64748B]">
                  {editingRole.roleKey === 'OWNER'
                    ? 'Core governance permissions are locked on the OWNER role to prevent administrative lockout.'
                    : 'Changes take effect on the next authorized backend check and are permanently audited.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRole(null)}
                aria-label="Close editor"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {permissionsByResource.map(([resource, resourcePerms]) => (
                <div
                  key={resource}
                  className="rounded-md border border-[#E2E8F0] overflow-hidden"
                >
                  <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-3.5 py-2 font-semibold uppercase tracking-wider text-[11px] text-[#475569]">
                    {resource}
                  </div>
                  <div className="divide-y divide-[#E2E8F0]">
                    {resourcePerms.map((perm) => {
                      const locked =
                        editingRole.roleKey === 'OWNER' &&
                        PROTECTED_OWNER_PERMISSIONS.has(perm.permissionKey);
                      const checked = draftPermissions.includes(
                        perm.permissionKey
                      );
                      return (
                        <label
                          key={perm.permissionKey}
                          className={`flex items-start gap-3 px-3.5 py-2.5 ${
                            locked ? 'bg-slate-50' : 'hover:bg-[#F8FAFC] cursor-pointer'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked}
                            onChange={() =>
                              toggleDraftPermission(perm.permissionKey)
                            }
                            className="mt-0.5"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-mono font-medium text-[#102A43]">
                              {perm.permissionKey}
                              {locked && (
                                <span className="ml-2 font-sans text-[10px] font-semibold uppercase text-[#174A85]">
                                  Protected
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {perm.description}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 text-xs">
              <span className="text-[#475569] tabular-nums">
                {draftPermissions.length} permission(s) selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRole(null)}
                  className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 font-medium text-[#102A43] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="rounded-md bg-[#174A85] px-4 py-2 font-semibold text-white hover:bg-[#102A43] cursor-pointer"
                >
                  Save Permissions
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Role Permission Update"
        description={`Save ${draftPermissions.length} permission(s) for ${
          editingRole?.name ?? 'this role'
        }? All added and removed permissions will be written to the immutable audit log.`}
        confirmLabel="Confirm Update"
        tone="primary"
        busy={saving}
        onConfirm={handleConfirmSave}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

import {
  AlertCircle,
  CheckCircle2,
  History,
  LogOut,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import type { SafeAdminSessionSummary } from '../types';
import { formatDateTime } from '../utils/formatDateTime';
import {
  formatRoleLabel,
  getSessionStatusBadgeClass,
} from '../utils/formatters';

interface PendingRevocation {
  type: 'single' | 'all_user';
  title: string;
  description: string;
  confirmLabel: string;
  targetId: string;
  targetLabel: string;
}

export function AdminSessionsPage() {
  const { hasPermission, hasRole, logout } = useAdminAuth();
  const canManageAdmins = hasPermission('admins.manage');
  const isOwner = hasRole('OWNER');

  const [sessions, setSessions] = useState<readonly SafeAdminSessionSummary[]>(
    []
  );
  const [statusFilter, setStatusFilter] = useState<
    'active' | 'expired' | 'revoked' | 'all'
  >('active');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [pendingRevoke, setPendingRevoke] = useState<PendingRevocation | null>(
    null
  );
  const [revoking, setRevoking] = useState(false);

  const [loginHistory, setLoginHistory] = useState(() =>
    devPreviewStore.listLoginHistory(25)
  );

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listSessions({
        page,
        pageSize: 20,
        status: statusFilter,
      });
      setSessions(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
      setLoginHistory(devPreviewStore.listLoginHistory(25));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load admin sessions.'
      );
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const executeRevocation = async () => {
    if (!pendingRevoke) return;
    setRevoking(true);
    setFeedback(null);
    try {
      if (pendingRevoke.type === 'single') {
        await adminApi.revokeSession(pendingRevoke.targetId);
        setFeedback({
          type: 'success',
          message: `Session revoked for ${pendingRevoke.targetLabel}.`,
        });
      } else {
        const res = await adminApi.revokeAllUserSessions(
          pendingRevoke.targetId
        );
        setFeedback({
          type: 'success',
          message: `Revoked ${res.revokedCount} active session(s) for ${pendingRevoke.targetLabel}.`,
        });
      }
      setPendingRevoke(null);
      await loadSessions();
    } catch (err) {
      setPendingRevoke(null);
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to revoke session.',
      });
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#102A43]">
            Administrative Sessions
          </h2>
          <p className="text-xs text-[#64748B]">
            Server-managed PostgreSQL sessions. Session tokens and hashes are never exposed.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter sessions by status"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(
                e.target.value as 'active' | 'expired' | 'revoked' | 'all'
              );
            }}
            className="rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
          >
            <option value="active">Active Sessions</option>
            <option value="revoked">Revoked Sessions</option>
            <option value="expired">Expired Sessions</option>
            <option value="all">All Sessions</option>
          </select>
          <button
            type="button"
            onClick={() => void loadSessions()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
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

      <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#64748B]" aria-busy="true">
            Loading session records…
          </div>
        ) : error ? (
          <div role="alert" className="p-6 text-sm text-red-700">
            {error}
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            No {statusFilter === 'all' ? '' : `${statusFilter} `}sessions found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                <tr>
                  <th className="px-4 py-3">Administrator</th>
                  <th className="px-4 py-3">State / Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Last Activity</th>
                  <th className="px-4 py-3">Idle Expiry</th>
                  <th className="px-4 py-3">Client Summary</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {sessions.map((session) => {
                  const targetIsOwner = session.adminRoles.includes('OWNER');
                  const canRevoke =
                    canManageAdmins &&
                    session.status === 'active' &&
                    (!targetIsOwner || isOwner);

                  return (
                    <tr key={session.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#102A43]">
                          {session.adminDisplayName || session.adminEmail}
                          {session.isCurrentSession && (
                            <span className="ml-1.5 rounded border border-[#174A85]/30 bg-[#174A85]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#174A85]">
                              Current Session
                            </span>
                          )}
                        </p>
                        <p className="text-[#64748B]">{session.adminEmail}</p>
                        <p className="mt-0.5 text-[11px] text-[#475569]">
                          {session.adminRoles.map(formatRoleLabel).join(' · ')}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium capitalize ${getSessionStatusBadgeClass(
                            session.status
                          )}`}
                        >
                          {session.status}
                        </span>
                        <p className="mt-1 font-mono text-[11px] text-[#64748B]">
                          {session.state}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[#475569] tabular-nums whitespace-nowrap">
                        {formatDateTime(session.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-[#475569] tabular-nums whitespace-nowrap">
                        {formatDateTime(session.lastActivityAt)}
                      </td>
                      <td className="px-4 py-3 text-[#475569] tabular-nums whitespace-nowrap">
                        {formatDateTime(session.idleExpiresAt)}
                      </td>
                      <td className="px-4 py-3 text-[#475569] max-w-[200px] truncate">
                        {session.userAgentSummary || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {session.isCurrentSession ? (
                          <button
                            type="button"
                            onClick={() => void logout()}
                            className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#102A43] hover:bg-[#F1F5F9] cursor-pointer"
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            Logout
                          </button>
                        ) : canRevoke ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPendingRevoke({
                                  type: 'single',
                                  title: 'Revoke Administrative Session',
                                  description: `Immediately invalidate this session for ${session.adminEmail}? The session will be rejected on its next request and logged to the audit trail.`,
                                  confirmLabel: 'Revoke Session',
                                  targetId: session.id,
                                  targetLabel: session.adminEmail,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                              Revoke
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingRevoke({
                                  type: 'all_user',
                                  title: 'Revoke All User Sessions',
                                  description: `Revoke every active session belonging to ${session.adminEmail}?`,
                                  confirmLabel: 'Revoke All',
                                  targetId: session.adminUserId,
                                  targetLabel: session.adminEmail,
                                })
                              }
                              className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                            >
                              Revoke All
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#94A3B8]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && total > 0 && (
          <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569]">
            <p className="tabular-nums">
              Page {page} of {Math.max(1, totalPages)} ({total} session
              {total === 1 ? '' : 's'})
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

      {/* Login & Security History */}
      <section
        aria-label="Login History"
        className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#174A85]" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#102A43]">
              Login &amp; Session Security History
            </h3>
          </div>
          <span className="text-[11px] text-[#64748B]">
            {loginHistory.length} recent events
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
            <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
              <tr>
                <th className="px-4 py-2.5">Administrator</th>
                <th className="px-4 py-2.5">Event</th>
                <th className="px-4 py-2.5">Outcome</th>
                <th className="px-4 py-2.5">Device / Context</th>
                <th className="px-4 py-2.5">IP / Network</th>
                <th className="px-4 py-2.5">Timestamp (IST)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loginHistory.map((item) => (
                <tr key={item.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-[#102A43]">{item.displayName}</p>
                    <p className="text-[11px] text-[#64748B]">{item.email}</p>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#334155]">
                    {item.eventType}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        item.outcome === 'success'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-red-200 bg-red-50 text-red-800'
                      }`}
                    >
                      {item.outcome}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-[#475569]">{item.deviceSummary}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#64748B]">
                    {item.ipLabel}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#475569] tabular-nums whitespace-nowrap">
                    {formatDateTime(item.occurredAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={pendingRevoke !== null}
        title={pendingRevoke?.title ?? ''}
        description={pendingRevoke?.description ?? ''}
        confirmLabel={pendingRevoke?.confirmLabel ?? 'Revoke'}
        tone="danger"
        busy={revoking}
        onConfirm={executeRevocation}
        onCancel={() => setPendingRevoke(null)}
      />
    </div>
  );
}

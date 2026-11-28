import {
  AlertCircle,
  CheckCircle2,
  Eye,
  History,
  RotateCcw,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import type {
  AdminCourseListItem,
  AdminCourseVersionDetail,
  AdminCourseVersionSummary,
} from '../types';
import { formatDateTime } from '../utils/formatters';

export interface AdminCourseHistoryPageProps {
  readonly initialCourseId?: string;
}

export function AdminCourseHistoryPage({
  initialCourseId,
}: AdminCourseHistoryPageProps = {}) {
  const { hasPermission } = useAdminAuth();
  const canRestore = hasPermission('courses.update');

  const requestedCourseId =
    initialCourseId ??
    (typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('courseId') ?? ''
      : '');

  const [courses, setCourses] = useState<readonly AdminCourseListItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState(requestedCourseId);
  const [versions, setVersions] = useState<
    readonly AdminCourseVersionSummary[]
  >([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingVersions, setLoadingVersions] = useState(false);

  const [inspectedVersion, setInspectedVersion] =
    useState<AdminCourseVersionDetail | null>(null);
  const [restoreTarget, setRestoreTarget] =
    useState<AdminCourseVersionSummary | null>(null);
  const [restoreReason, setRestoreReason] = useState('');
  const [restoring, setRestoring] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    setLoadingCourses(true);
    try {
      const res = await adminApi.listCourses({
        page: 1,
        pageSize: 100,
        sortBy: 'displayOrder',
        sortDir: 'asc',
      });
      setCourses(res.items);
      if (res.items.length > 0) {
        setSelectedCourseId((prev) => {
          if (requestedCourseId && res.items.some((item) => item.id === requestedCourseId)) {
            return requestedCourseId;
          }
          if (prev && res.items.some((item) => item.id === prev)) {
            return prev;
          }
          return res.items[0].id;
        });
      }
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load courses for version history.'
      );
    } finally {
      setLoadingCourses(false);
    }
  }, [requestedCourseId]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  const loadVersions = useCallback(async (courseId: string) => {
    if (!courseId) return;
    setLoadingVersions(true);
    setError(null);
    setInspectedVersion(null);
    try {
      const res = await adminApi.listCourseVersions(courseId);
      setVersions(res.versions);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load course version history.'
      );
    } finally {
      setLoadingVersions(false);
    }
  }, []);

  useEffect(() => {
    if (selectedCourseId) {
      void loadVersions(selectedCourseId);
    }
  }, [selectedCourseId, loadVersions]);

  const handleInspectVersion = async (versionId: string) => {
    if (!selectedCourseId) return;
    setError(null);
    try {
      const res = await adminApi.getCourseVersionDetail(
        selectedCourseId,
        versionId
      );
      setInspectedVersion(res.version);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load version snapshot.'
      );
    }
  };

  const handleConfirmRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !restoreTarget) return;
    if (restoreReason.trim().length < 5) {
      setError(
        'Please provide a restore change summary (minimum 5 characters).'
      );
      return;
    }

    setRestoring(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi.restoreCourseVersion(
        selectedCourseId,
        restoreTarget.id,
        restoreReason.trim()
      );
      setRestoreTarget(null);
      setRestoreReason('');
      setSuccess(
        `Version v${restoreTarget.versionNumber} restored safely into a new draft version. Live published content was not overwritten.`
      );
      await loadVersions(selectedCourseId);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to restore selected course version.'
      );
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#102A43]">
            Course Version History &amp; Safe Restore
          </h2>
          <p className="text-sm text-[#64748B]">
            Inspect immutable course snapshots across drafts and publications.
            Restoring creates a new draft version without disturbing live
            published pages.
          </p>
        </div>
        <div className="w-full sm:w-80">
          <label
            htmlFor="history-course-select"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1"
          >
            Select Course
          </label>
          <select
            id="history-course-select"
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            disabled={loadingCourses}
            className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#102A43]"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.courseCode} — {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#174A85]" />
            <h3 className="text-sm font-semibold text-[#102A43]">
              Version Snapshots ({versions.length})
            </h3>
          </div>
          <span className="font-mono text-[11px] text-[#64748B]">
            IMMUTABLE SNAPSHOT LOG
          </span>
        </div>

        {loadingVersions ? (
          <div className="p-6 text-center text-sm text-[#64748B]">
            Loading version snapshots…
          </div>
        ) : versions.length === 0 ? (
          <div className="p-6 text-center text-sm text-[#64748B]">
            No version snapshots available for this course.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-4 py-2.5">Version</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Change Summary</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-[#334155]">
                {versions.map((v) => (
                  <tr key={v.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#102A43]">
                      v{v.versionNumber}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-block rounded border border-[#CBD5E1] bg-slate-50 px-2 py-0.5 text-[11px] font-medium uppercase">
                        {v.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 max-w-md">{v.changeSummary}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-[#64748B]">
                      {v.createdByEmail ?? 'System Seed'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-[#64748B]">
                      {formatDateTime(v.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => void handleInspectVersion(v.id)}
                        className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </button>
                      {canRestore && (
                        <button
                          type="button"
                          onClick={() => {
                            setRestoreTarget(v);
                            setRestoreReason(
                              `Restore draft from version v${v.versionNumber}`
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#174A85] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore as Draft
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Snapshot Inspector Panel */}
      {inspectedVersion && (
        <div className="rounded-lg border border-[#CBD5E1] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div>
              <p className="font-mono text-xs text-[#174A85]">
                SNAPSHOT v{inspectedVersion.versionNumber} ·{' '}
                {inspectedVersion.status.toUpperCase()}
              </p>
              <h3 className="text-sm font-semibold text-[#102A43]">
                {inspectedVersion.snapshot.name} ({inspectedVersion.snapshot.slug}
                )
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setInspectedVersion(null)}
              aria-label="Close snapshot inspector"
              className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-[#64748B]">Online Fee</p>
              <p className="mt-0.5 font-semibold tabular-nums text-[#102A43]">
                {inspectedVersion.snapshot.commercial.onlineCourseFeeInr !== null
                  ? `₹${inspectedVersion.snapshot.commercial.onlineCourseFeeInr.toLocaleString('en-IN')}`
                  : 'Pending'}
              </p>
            </div>
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-[#64748B]">Duration</p>
              <p className="mt-0.5 font-semibold text-[#102A43]">
                {inspectedVersion.snapshot.academic.durationLabel ?? 'Pending'}
              </p>
            </div>
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-[#64748B]">Modules</p>
              <p className="mt-0.5 font-semibold tabular-nums text-[#102A43]">
                {inspectedVersion.snapshot.academic.modules.length}
              </p>
            </div>
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-[#64748B]">Completeness</p>
              <p className="mt-0.5 font-semibold text-[#102A43]">
                {inspectedVersion.snapshot.verification.contentApprovalStatus}
              </p>
            </div>
          </div>
          {inspectedVersion.snapshot.shortDescription && (
            <p className="text-xs text-[#475569]">
              {inspectedVersion.snapshot.shortDescription}
            </p>
          )}
        </div>
      )}

      {/* Restore Confirmation Modal */}
      {restoreTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Restore Course Version"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 p-4"
        >
          <form
            onSubmit={handleConfirmRestore}
            className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-semibold text-[#102A43]">
              Restore Version v{restoreTarget.versionNumber} as New Draft
            </h3>
            <p className="text-xs text-[#475569]">
              This safely copies snapshot v{restoreTarget.versionNumber} into
              the course&apos;s working draft and increments the draft version
              number. Live published content remains untouched until explicitly
              published.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Restore Reason
              </label>
              <input
                type="text"
                required
                minLength={5}
                value={restoreReason}
                onChange={(e) => setRestoreReason(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="rounded-md border border-[#CBD5E1] px-3.5 py-2 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={restoring}
                className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
              >
                {restoring ? 'Restoring…' : 'Confirm Restore to Draft'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

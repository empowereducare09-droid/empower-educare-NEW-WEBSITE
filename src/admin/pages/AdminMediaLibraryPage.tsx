import {
  AlertCircle,
  CheckCircle2,
  HardDrive,
  Image as ImageIcon,
  Lock,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import type {
  AdminCourseListItem,
  AdminMediaAssetSummary,
  CourseMediaRole,
  MediaAccessClassification,
  MediaStorageStatus,
} from '../types';
import { formatDateTime } from '../utils/formatters';

const ROLE_OPTIONS: readonly { readonly value: CourseMediaRole; readonly label: string }[] = [
  { value: 'thumbnail', label: 'Course Thumbnail' },
  { value: 'banner', label: 'Course Banner' },
  { value: 'gallery', label: 'Gallery Image' },
  { value: 'module_resource', label: 'Module Resource' },
  { value: 'pdf_reference', label: 'PDF Reference (Read-Only)' },
  { value: 'ebook_reference', label: 'eBook Reference (Read-Only)' },
  { value: 'video_reference', label: 'Video Reference' },
  { value: 'assignment_attachment', label: 'Assignment Attachment' },
  { value: 'project_resource', label: 'Project Resource' },
];

export function AdminMediaLibraryPage() {
  const { hasPermission } = useAdminAuth();
  const canManageMedia = hasPermission('courses.media.manage');

  const [courses, setCourses] = useState<readonly AdminCourseListItem[]>([]);
  const [assets, setAssets] = useState<readonly AdminMediaAssetSummary[]>([]);
  const [storageStatus, setStorageStatus] = useState<MediaStorageStatus | null>(
    null
  );
  const [filterCourseId, setFilterCourseId] = useState('');
  const [filterClassification, setFilterClassification] = useState<
    MediaAccessClassification | ''
  >('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Registration form
  const [courseId, setCourseId] = useState('');
  const [moduleNumber, setModuleNumber] = useState('');
  const [assetRole, setAssetRole] = useState<CourseMediaRole>('thumbnail');
  const [accessClassification, setAccessClassification] =
    useState<MediaAccessClassification>('public_marketing');
  const [fileName, setFileName] = useState('');
  const [mimeType, setMimeType] = useState('image/webp');
  const [fileSizeBytes, setFileSizeBytes] = useState('128000');
  const [storageObjectKey, setStorageObjectKey] = useState('');
  const [publicUrl, setPublicUrl] = useState('');
  const [altText, setAltText] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [coursesRes, mediaRes] = await Promise.all([
        adminApi.listCourses({
          page: 1,
          pageSize: 100,
          sortBy: 'displayOrder',
          sortDir: 'asc',
        }),
        adminApi.listMediaAssets({
          courseId: filterCourseId || undefined,
          accessClassification: filterClassification || undefined,
        }),
      ]);
      setCourses(coursesRes.items);
      setAssets(mediaRes.items);
      setStorageStatus(mediaRes.storageStatus);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load media asset metadata.'
      );
    } finally {
      setLoading(false);
    }
  }, [filterCourseId, filterClassification]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleClassificationChange = (next: MediaAccessClassification) => {
    setAccessClassification(next);
    if (next !== 'public_marketing') {
      setPublicUrl('');
    }
  };

  const handleRegisterAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageMedia) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi.createMediaAssetMetadata({
        courseId: courseId || null,
        moduleNumber:
          moduleNumber.trim() !== '' && Number(moduleNumber) > 0
            ? Math.round(Number(moduleNumber))
            : null,
        assetRole,
        fileName: fileName.trim(),
        mimeType: mimeType.trim(),
        fileSizeBytes: Math.max(0, Math.round(Number(fileSizeBytes) || 0)),
        storageObjectKey: storageObjectKey.trim(),
        publicUrl:
          accessClassification === 'public_marketing' && publicUrl.trim()
            ? publicUrl.trim()
            : null,
        accessClassification,
        altText: altText.trim() || null,
      });
      setFileName('');
      setStorageObjectKey('');
      setPublicUrl('');
      setAltText('');
      setSuccess('Media metadata record saved to PostgreSQL.');
      await loadData();
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to register media asset metadata.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isPublicClassification = accessClassification === 'public_marketing';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-[#102A43]">
          Course Media &amp; Protected Resource Library
        </h2>
        <p className="text-sm text-[#64748B]">
          Provider-independent PostgreSQL media metadata registry with strict
          access classification enforcement.
        </p>
      </div>

      {/* Honest Object Storage Configuration Banner */}
      {storageStatus && (
        <div
          className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-xs ${
            storageStatus.configured
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-amber-200 bg-amber-50 text-amber-950'
          }`}
        >
          <HardDrive className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">
              Object Storage Status:{' '}
              {storageStatus.configured
                ? `Configured (${storageStatus.provider.toUpperCase()} · ${storageStatus.bucketName ?? 'bucket'})`
                : 'Not Configured (Metadata-Only Mode)'}
            </p>
            <p>{storageStatus.policyNote}</p>
          </div>
        </div>
      )}

      {/* Study Material & B2B White-Label Governance Banner */}
      <div className="flex items-start gap-3 rounded-lg border border-[#CBD5E1] bg-white px-4 py-3 text-xs text-[#334155]">
        <ShieldAlert className="h-4 w-4 shrink-0 text-[#174A85] mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-[#102A43]">
            Strict Study Material &amp; White-Label Access Policy
          </p>
          <p>
            <strong>Enrolled-student materials</strong> (PDFs, eBooks, PPTs,
            recordings) are read-only inside the authenticated Student System —
            never publicly downloadable and never linked to raw Google Drive
            master folders.{' '}
            <strong>White-label / rebrandable assets</strong> are strictly
            restricted to authorized B2B partners and never exposed to public
            visitors or normal students.
          </p>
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

      {/* Register Media Metadata Form */}
      {canManageMedia ? (
        <form
          onSubmit={handleRegisterAsset}
          className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <Plus className="h-4 w-4 text-[#174A85]" />
            <h3 className="text-sm font-semibold text-[#102A43]">
              Register Media Asset Metadata
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Linked Course (Optional)
              </label>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
              >
                <option value="">Global / Unassigned</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.courseCode} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Asset Role
              </label>
              <select
                value={assetRole}
                onChange={(e) =>
                  setAssetRole(e.target.value as CourseMediaRole)
                }
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Access Classification
              </label>
              <select
                value={accessClassification}
                onChange={(e) =>
                  handleClassificationChange(
                    e.target.value as MediaAccessClassification
                  )
                }
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
              >
                <option value="public_marketing">
                  Public Marketing (Website Visible)
                </option>
                <option value="enrolled_student_readonly">
                  Enrolled Student Read-Only (Private)
                </option>
                <option value="restricted_b2b_whitelabel">
                  Restricted B2B White-Label (Private)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                File Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g., cae-hero-banner.webp"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                MIME Type
              </label>
              <input
                type="text"
                required
                value={mimeType}
                onChange={(e) => setMimeType(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                File Size (Bytes)
              </label>
              <input
                type="number"
                min={0}
                value={fileSizeBytes}
                onChange={(e) => setFileSizeBytes(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Storage Object Key
              </label>
              <input
                type="text"
                required
                placeholder="e.g., courses/ee-master-04/banner.webp"
                value={storageObjectKey}
                onChange={(e) => setStorageObjectKey(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Public URL (Only for Public Marketing)
              </label>
              <input
                type="text"
                disabled={!isPublicClassification}
                placeholder={
                  isPublicClassification
                    ? '/images/... or https://...'
                    : 'Blocked for private classifications'
                }
                value={publicUrl}
                onChange={(e) => setPublicUrl(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Module Number / Alt Text
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  placeholder="Mod #"
                  value={moduleNumber}
                  onChange={(e) => setModuleNumber(e.target.value)}
                  className="w-20 rounded-md border border-[#CBD5E1] px-2 py-2 text-sm tabular-nums"
                />
                <input
                  type="text"
                  placeholder="Accessible alt text"
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  className="flex-1 rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Registering…' : 'Register Media Metadata'}
            </button>
          </div>
        </form>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-slate-50 px-4 py-3 text-xs text-[#475569]">
          <Lock className="h-4 w-4 shrink-0 text-[#64748B]" />
          <span>
            Read-only mode: your role does not include{' '}
            <span className="font-mono">courses.media.manage</span>.
          </span>
        </div>
      )}

      {/* Filter Bar & Asset Table */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#E2E8F0] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-[#174A85]" />
            <h3 className="text-sm font-semibold text-[#102A43]">
              Registered Media Assets ({assets.length})
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter media by course"
              value={filterCourseId}
              onChange={(e) => setFilterCourseId(e.target.value)}
              className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.courseCode}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter media by classification"
              value={filterClassification}
              onChange={(e) =>
                setFilterClassification(
                  e.target.value as MediaAccessClassification | ''
                )
              }
              className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">All Classifications</option>
              <option value="public_marketing">Public Marketing</option>
              <option value="enrolled_student_readonly">
                Enrolled Student Read-Only
              </option>
              <option value="restricted_b2b_whitelabel">
                Restricted B2B White-Label
              </option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-6 text-center text-sm text-[#64748B]">
            Loading media registry…
          </div>
        ) : assets.length === 0 ? (
          <div className="p-6 text-center text-sm text-[#64748B]">
            No media asset metadata records match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-4 py-2.5">File / Key</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Classification</th>
                  <th className="px-4 py-2.5">Public URL</th>
                  <th className="px-4 py-2.5">Registered</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-[#334155]">
                {assets.map((asset) => (
                  <tr key={asset.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#102A43]">
                        {asset.fileName}
                      </p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {asset.storageObjectKey}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      {asset.assetRole}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${
                          asset.accessClassification === 'public_marketing'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : asset.accessClassification ===
                                'enrolled_student_readonly'
                              ? 'border-amber-200 bg-amber-50 text-amber-900'
                              : 'border-red-200 bg-red-50 text-red-800'
                        }`}
                      >
                        {asset.accessClassification}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#64748B]">
                      {asset.publicUrl ?? 'Private (None)'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[#64748B]">
                      {formatDateTime(asset.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

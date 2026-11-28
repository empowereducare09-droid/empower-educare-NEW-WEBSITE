import {
  AlertCircle,
  Archive,
  Copy,
  Edit3,
  EyeOff,
  Globe,
  PlusSquare,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import type {
  AdminCourseCategorySummary,
  AdminCourseListItem,
  CourseContentCompleteness,
  CoursePricingType,
  CourseStatus,
} from '../types';

export interface AdminCoursesListPageProps {
  readonly navigate: (path: string) => void;
}

function formatInrSimple(amount: number | null): string {
  if (amount === null) return 'Not set';
  return `₹${amount.toLocaleString('en-IN')}`;
}

function statusClass(status: CourseStatus): string {
  switch (status) {
    case 'published':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'draft':
      return 'border-amber-200 bg-amber-50 text-amber-900';
    case 'unpublished':
      return 'border-slate-300 bg-slate-100 text-slate-800';
    case 'archived':
    case 'discontinued':
      return 'border-red-200 bg-red-50 text-red-800';
  }
}

export function AdminCoursesListPage({ navigate }: AdminCoursesListPageProps) {
  const { hasPermission } = useAdminAuth();

  const [items, setItems] = useState<readonly AdminCourseListItem[]>([]);
  const [categories, setCategories] = useState<
    readonly AdminCourseCategorySummary[]
  >([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<CourseStatus | ''>('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [completenessFilter, setCompletenessFilter] = useState<
    CourseContentCompleteness | ''
  >('');
  const [pricingFilter, setPricingFilter] = useState<CoursePricingType | ''>('');
  const [sortBy, setSortBy] = useState<
    'displayOrder' | 'name' | 'updatedAt' | 'status'
  >('displayOrder');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Confirmation modal state
  const [confirmAction, setConfirmAction] = useState<{
    readonly type: 'publish' | 'unpublish' | 'archive' | 'duplicate';
    readonly course: AdminCourseListItem;
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [dupCode, setDupCode] = useState('');
  const [dupSlug, setDupSlug] = useState('');
  const [dupName, setDupName] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const canCreate = hasPermission('courses.create');
  const canUpdate = hasPermission('courses.update');
  const canPublish = hasPermission('courses.publish');
  const canArchive = hasPermission('courses.archive');

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [coursesRes, categoriesRes] = await Promise.all([
        adminApi.listCourses({
          page,
          pageSize: 20,
          search: search.trim() || undefined,
          status: statusFilter,
          categoryId: categoryFilter || undefined,
          completeness: completenessFilter,
          pricingType: pricingFilter,
          sortBy,
          sortDir: 'asc',
        }),
        adminApi.listCourseCategories(),
      ]);
      setItems(coursesRes.items);
      setTotal(coursesRes.total);
      setTotalPages(coursesRes.totalPages);
      setCategories(categoriesRes.categories);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Failed to load courses catalogue.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    page,
    search,
    statusFilter,
    categoryFilter,
    completenessFilter,
    pricingFilter,
    sortBy,
  ]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  const openModal = (
    type: 'publish' | 'unpublish' | 'archive' | 'duplicate',
    course: AdminCourseListItem
  ) => {
    setConfirmAction({ type, course });
    setActionReason(
      type === 'publish'
        ? 'Verified draft approved for public website publication.'
        : ''
    );
    if (type === 'duplicate') {
      setDupCode(`${course.courseCode}-COPY`);
      setDupSlug(`${course.slug}-copy`);
      setDupName(`${course.name} (Copy)`);
    }
  };

  const executeModalAction = async () => {
    if (!confirmAction) return;
    setSubmittingAction(true);
    setError(null);
    setFeedback(null);

    try {
      const { type, course } = confirmAction;
      if (type === 'publish') {
        await adminApi.publishCourse(
          course.id,
          actionReason.trim() || 'Published course draft.'
        );
        setFeedback(`Published "${course.name}" to the public website.`);
      } else if (type === 'unpublish') {
        await adminApi.unpublishCourse(course.id, actionReason.trim());
        setFeedback(`Unpublished "${course.name}" from the public website.`);
      } else if (type === 'archive') {
        await adminApi.archiveCourse(course.id, {
          nextStatus: 'archived',
          reason: actionReason.trim(),
        });
        setFeedback(
          `Archived "${course.name}". Version history and pricing ledger remain preserved.`
        );
      } else if (type === 'duplicate') {
        const res = await adminApi.duplicateCourse(course.id, {
          courseCode: dupCode.trim().toUpperCase(),
          slug: dupSlug.trim().toLowerCase(),
          name: dupName.trim(),
        });
        setFeedback(
          `Created draft duplicate "${res.course.name}" (${res.course.courseCode}).`
        );
      }

      setConfirmAction(null);
      await loadCourses();
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to complete the requested course action.'
      );
    } finally {
      setSubmittingAction(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#102A43]">
            All Courses ({total})
          </h2>
          <p className="text-sm text-[#475569]">
            Authoritative Central Course Master records. Edits remain in draft
            until explicitly published.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => navigate('/admin/courses/new')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#F6A45B] px-3.5 py-2 text-xs font-bold text-[#102A43] hover:bg-[#F5943E] cursor-pointer"
          >
            <PlusSquare className="h-3.5 w-3.5" />
            Add New Course
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          {feedback}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-2.5" />
          <input
            type="search"
            aria-label="Search courses"
            placeholder="Search by title, code, or slug…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-md border border-[#CBD5E1] pl-9 pr-3 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as CourseStatus | '');
            setPage(1);
          }}
          className="rounded-md border border-[#CBD5E1] px-2.5 py-2 text-xs text-[#102A43] bg-white"
        >
          <option value="">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="unpublished">Unpublished</option>
          <option value="archived">Archived</option>
          <option value="discontinued">Discontinued</option>
        </select>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-[#CBD5E1] px-2.5 py-2 text-xs text-[#102A43] bg-white"
        >
          <option value="">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by completeness"
          value={completenessFilter}
          onChange={(e) => {
            setCompletenessFilter(
              e.target.value as CourseContentCompleteness | ''
            );
            setPage(1);
          }}
          className="rounded-md border border-[#CBD5E1] px-2.5 py-2 text-xs text-[#102A43] bg-white"
        >
          <option value="">All Completeness</option>
          <option value="owner_verified">Owner Verified</option>
          <option value="partial_verified">Partial Verified</option>
          <option value="pending_owner_input">Pending Owner Input</option>
        </select>

        <select
          aria-label="Filter by pricing type"
          value={pricingFilter}
          onChange={(e) => {
            setPricingFilter(e.target.value as CoursePricingType | '');
            setPage(1);
          }}
          className="rounded-md border border-[#CBD5E1] px-2.5 py-2 text-xs text-[#102A43] bg-white"
        >
          <option value="">All Pricing Types</option>
          <option value="paid">Paid</option>
          <option value="free">Free</option>
          <option value="enquiry_only">Enquiry Only</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-x-auto">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#475569]">
          <span>
            Showing <strong className="font-mono tabular-nums">{items.length}</strong>{' '}
            of <strong className="font-mono tabular-nums">{total}</strong> courses
          </span>
          <label className="inline-flex items-center gap-2">
            <span>Sort:</span>
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as 'displayOrder' | 'name' | 'updatedAt' | 'status'
                )
              }
              className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs text-[#102A43]"
            >
              <option value="displayOrder">Official Order</option>
              <option value="name">Course Title</option>
              <option value="status">Status</option>
              <option value="updatedAt">Recently Updated</option>
            </select>
          </label>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            Loading courses…
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-[#102A43]">
              No courses match your current filters
            </p>
            <p className="text-xs text-[#64748B]">
              Adjust your search query or status filter to view courses.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                <th className="py-3 px-4 font-semibold">Code &amp; Course</th>
                <th className="py-3 px-3 font-semibold">Status</th>
                <th className="py-3 px-3 font-semibold">Online Fee</th>
                <th className="py-3 px-3 font-semibold">Opt. Classroom</th>
                <th className="py-3 px-3 font-semibold">Duration / Modules</th>
                <th className="py-3 px-3 font-semibold">Completeness</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {items.map((course) => (
                <tr key={course.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 px-4">
                    <div className="font-mono text-[11px] font-semibold text-[#174A85]">
                      {course.courseCode} · #{course.displayOrder}
                    </div>
                    <div className="font-semibold text-[#102A43] text-sm">
                      {course.name}
                    </div>
                    <div className="font-mono text-[11px] text-[#64748B]">
                      /courses/{course.slug}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold capitalize ${statusClass(
                        course.status
                      )}`}
                    >
                      {course.status}
                    </span>
                    {course.hasUnpublishedDraftChanges &&
                      course.status === 'published' && (
                        <div className="text-[10px] font-medium text-amber-800 mt-1">
                          Unpublished draft v{course.draftVersionNumber}
                        </div>
                      )}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-[#102A43]">
                    {formatInrSimple(course.onlineCourseFeeInr)}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-[#475569]">
                    {formatInrSimple(course.optionalClassroomTotalInr)}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-[#475569]">
                    <div>
                      {course.durationMonths
                        ? `${course.durationMonths} Mo`
                        : 'Pending'}
                    </div>
                    <div>
                      {course.moduleCount
                        ? `${course.moduleCount} Modules`
                        : 'No syllabus'}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-[#475569]">
                    {course.contentCompleteness === 'owner_verified'
                      ? 'Owner Verified'
                      : course.contentCompleteness === 'partial_verified'
                        ? 'Partial Verified'
                        : 'Pending Owner Input'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/admin/courses/edit/${course.id}`)
                        }
                        className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#102A43] hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        {canUpdate ? 'Edit' : 'View'}
                      </button>

                      {canCreate && (
                        <button
                          type="button"
                          onClick={() => openModal('duplicate', course)}
                          className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#475569] hover:text-[#102A43] cursor-pointer"
                          title="Duplicate as draft"
                        >
                          <Copy className="h-3 w-3" />
                          Duplicate
                        </button>
                      )}

                      {canPublish &&
                        (course.status !== 'published' ||
                          course.hasUnpublishedDraftChanges) &&
                        course.status !== 'discontinued' && (
                          <button
                            type="button"
                            onClick={() => openModal('publish', course)}
                            className="inline-flex items-center gap-1 rounded bg-[#174A85] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#102A43] cursor-pointer"
                          >
                            <Globe className="h-3 w-3" />
                            Publish
                          </button>
                        )}

                      {canPublish && course.status === 'published' && (
                        <button
                          type="button"
                          onClick={() => openModal('unpublish', course)}
                          className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
                        >
                          <EyeOff className="h-3 w-3" />
                          Unpublish
                        </button>
                      )}

                      {canArchive && course.status !== 'archived' && (
                        <button
                          type="button"
                          onClick={() => openModal('archive', course)}
                          className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-800 hover:bg-red-100 cursor-pointer"
                        >
                          <Archive className="h-3 w-3" />
                          Archive
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] text-xs">
            <span className="font-mono tabular-nums text-[#475569]">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-[#CBD5E1] bg-white px-3 py-1 font-medium text-[#102A43] disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border border-[#CBD5E1] bg-white px-3 py-1 font-medium text-[#102A43] disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="course-action-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 px-4"
        >
          <div className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-6 space-y-4 shadow-xl">
            <h3
              id="course-action-title"
              className="text-base font-semibold text-[#102A43]"
            >
              {confirmAction.type === 'publish'
                ? 'Confirm Course Publication'
                : confirmAction.type === 'unpublish'
                  ? 'Confirm Unpublish Course'
                  : confirmAction.type === 'archive'
                    ? 'Confirm Archive Course'
                    : 'Duplicate Course as Draft'}
            </h3>

            <p className="text-xs text-[#475569] leading-relaxed">
              Course:{' '}
              <strong className="text-[#102A43]">
                {confirmAction.course.name} ({confirmAction.course.courseCode})
              </strong>
              .{' '}
              {confirmAction.type === 'publish' &&
                'Publishing pushes the latest sanitized draft snapshot live to the public website.'}
              {confirmAction.type === 'unpublish' &&
                'Unpublishing hides this course from the public website immediately without deleting data.'}
              {confirmAction.type === 'archive' &&
                'Archiving removes this course from public listing while preserving all version snapshots and commercial price history.'}
              {confirmAction.type === 'duplicate' &&
                'A new independent draft copy will be created without affecting the published source course.'}
            </p>

            {confirmAction.type === 'duplicate' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    New Course Code
                  </label>
                  <input
                    type="text"
                    value={dupCode}
                    onChange={(e) => setDupCode(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    New Canonical Slug
                  </label>
                  <input
                    type="text"
                    value={dupSlug}
                    onChange={(e) => setDupSlug(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    New Course Name
                  </label>
                  <input
                    type="text"
                    value={dupName}
                    onChange={(e) => setDupName(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="course-action-reason"
                  className="block text-xs font-semibold text-[#102A43] mb-1"
                >
                  {confirmAction.type === 'publish'
                    ? 'Publication Summary (Recorded in Version History)'
                    : 'Reason (Recorded in Immutable Audit Log)'}
                </label>
                <textarea
                  id="course-action-reason"
                  rows={3}
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Enter a clear summary or operational reason…"
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#102A43]"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                disabled={submittingAction}
                className="rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  submittingAction ||
                  (confirmAction.type !== 'duplicate' &&
                    actionReason.trim().length < 3) ||
                  (confirmAction.type === 'duplicate' &&
                    (!dupCode.trim() || !dupSlug.trim() || !dupName.trim()))
                }
                onClick={() => void executeModalAction()}
                className={`rounded-md px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer ${
                  confirmAction.type === 'archive'
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-[#174A85] hover:bg-[#102A43]'
                }`}
              >
                {submittingAction
                  ? 'Processing…'
                  : confirmAction.type === 'publish'
                    ? 'Confirm Publish'
                    : confirmAction.type === 'unpublish'
                      ? 'Confirm Unpublish'
                      : confirmAction.type === 'archive'
                        ? 'Confirm Archive'
                        : 'Create Draft Copy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

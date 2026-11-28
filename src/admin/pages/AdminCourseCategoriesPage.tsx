import { AlertCircle, CheckCircle2, Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import type { AdminCourseCategorySummary } from '../types';

export function AdminCourseCategoriesPage() {
  const { hasPermission } = useAdminAuth();
  const canUpdate = hasPermission('courses.update');

  const [categories, setCategories] = useState<
    readonly AdminCourseCategorySummary[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [slug, setSlug] = useState('');
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [displayOrder, setDisplayOrder] = useState('1');
  const [isApproved, setIsApproved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listCourseCategories();
      setCategories(res.categories);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load course categories.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpdate) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await adminApi.createCourseCategory({
        slug: slug.trim().toLowerCase(),
        label: label.trim(),
        description: description.trim() || null,
        displayOrder: Number.parseInt(displayOrder, 10) || 0,
        isApproved,
      });
      setFeedback(`Created category "${res.category.label}".`);
      setSlug('');
      setLabel('');
      setDescription('');
      setIsApproved(false);
      await load();
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Failed to create course category.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const toggleApproval = async (cat: AdminCourseCategorySummary) => {
    if (!canUpdate) return;
    setError(null);
    setFeedback(null);
    try {
      await adminApi.updateCourseCategory(cat.id, {
        isApproved: !cat.isApproved,
      });
      setFeedback(
        `Updated approval state for "${cat.label}" to ${!cat.isApproved ? 'Owner Approved' : 'Draft Only'}.`
      );
      await load();
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Failed to update category.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-[#102A43]">
          Course Categories
        </h2>
        <p className="text-sm text-[#475569]">
          Categories remain hidden from public filters until formally marked as
          Owner Approved.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {canUpdate && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-[#102A43]">
            Add Category
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Category Label *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Accounting & Finance"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Slug *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. accounting-finance"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Display Order
              </label>
              <input
                type="number"
                min={0}
                value={displayOrder}
                onChange={(e) => setDisplayOrder(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#102A43] pb-2">
                <input
                  type="checkbox"
                  checked={isApproved}
                  onChange={(e) => setIsApproved(e.target.checked)}
                  className="accent-[#174A85]"
                />
                Owner Approved
              </label>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102A43] mb-1">
              Description (Optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {submitting ? 'Creating…' : 'Create Category'}
          </button>
        </form>
      )}

      <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            Loading categories…
          </div>
        ) : categories.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#64748B]">
            No course categories registered yet. Existing official courses remain
            in catalogue order until owner taxonomy is added.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                <th className="py-3 px-4 font-semibold">Order</th>
                <th className="py-3 px-4 font-semibold">Label &amp; Slug</th>
                <th className="py-3 px-4 font-semibold">Courses</th>
                <th className="py-3 px-4 font-semibold">Approval</th>
                {canUpdate && (
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {categories.map((cat) => (
                <tr key={cat.id}>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    {cat.displayOrder}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#102A43]">
                      {cat.label}
                    </div>
                    <div className="font-mono text-[11px] text-[#64748B]">
                      {cat.slug}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    {cat.courseCount}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${
                        cat.isApproved
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      {cat.isApproved ? 'Owner Approved' : 'Draft Only'}
                    </span>
                  </td>
                  {canUpdate && (
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void toggleApproval(cat)}
                        className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
                      >
                        {cat.isApproved ? 'Mark Draft' : 'Approve'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

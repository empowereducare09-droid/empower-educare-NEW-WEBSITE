import {
  AlertCircle,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Landmark,
  Lock,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  FOUNDER_BOOK_CATEGORIES,
  cloneDefaultFounderProfile,
  type AuthoredBookEntry,
  type FounderMilestoneItem,
  type FounderProfileData,
  type FounderQualificationItem,
  type FounderVentureItem,
} from '../../data/founderProfile';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import { formatDateTime } from '../utils/formatters';

export interface AdminFounderProfileEditorProps {
  readonly navigate?: (path: string) => void;
}

export function AdminFounderProfileEditor({
  navigate,
}: AdminFounderProfileEditorProps) {
  const { hasPermission } = useAdminAuth();
  const canUpdate = hasPermission('cms.update');

  const [profile, setProfile] = useState<FounderProfileData>(() =>
    cloneDefaultFounderProfile()
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getFounderProfile();
      setProfile(res.profile);
    } catch (err) {
      setError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to load Founder Profile CMS data.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canUpdate) return;
    setError(null);
    setSuccess(null);

    if (profile.headline.trim().length < 4) {
      setError('Founder headline must be at least 4 characters.');
      return;
    }

    setSaving(true);
    try {
      const res = await adminApi.updateFounderProfile(profile);
      setProfile(res.profile);
      setSuccess(
        'Founder profile saved and published live to /founder (persisted across reloads and backups).'
      );
    } catch (err) {
      setError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to save Founder Profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Bio paragraphs helpers
  const updateBioParagraph = (idx: number, value: string) => {
    setProfile((prev) => ({
      ...prev,
      bioParagraphs: prev.bioParagraphs.map((p, i) => (i === idx ? value : p)),
    }));
  };
  const addBioParagraph = () => {
    setProfile((prev) => ({
      ...prev,
      bioParagraphs: [...prev.bioParagraphs, ''],
    }));
  };
  const removeBioParagraph = (idx: number) => {
    setProfile((prev) => ({
      ...prev,
      bioParagraphs:
        prev.bioParagraphs.length > 1
          ? prev.bioParagraphs.filter((_, i) => i !== idx)
          : prev.bioParagraphs,
    }));
  };

  // Highlights helpers
  const updateHighlight = (idx: number, value: string) => {
    setProfile((prev) => ({
      ...prev,
      varanasiHighlights: prev.varanasiHighlights.map((h, i) =>
        i === idx ? value : h
      ),
    }));
  };
  const addHighlight = () => {
    setProfile((prev) => ({
      ...prev,
      varanasiHighlights: [...prev.varanasiHighlights, ''],
    }));
  };
  const removeHighlight = (idx: number) => {
    setProfile((prev) => ({
      ...prev,
      varanasiHighlights: prev.varanasiHighlights.filter((_, i) => i !== idx),
    }));
  };

  // Qualifications helpers
  const updateQualification = (
    idx: number,
    patch: Partial<FounderQualificationItem>
  ) => {
    setProfile((prev) => ({
      ...prev,
      qualifications: prev.qualifications.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      ),
    }));
  };
  const addQualification = () => {
    setProfile((prev) => ({
      ...prev,
      qualifications: [
        ...prev.qualifications,
        { credential: '', detail: '' },
      ],
    }));
  };
  const removeQualification = (idx: number) => {
    setProfile((prev) => ({
      ...prev,
      qualifications: prev.qualifications.filter((_, i) => i !== idx),
    }));
  };

  // Milestones helpers
  const updateMilestone = (
    idx: number,
    patch: Partial<FounderMilestoneItem>
  ) => {
    setProfile((prev) => ({
      ...prev,
      milestones: prev.milestones.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      ),
    }));
  };
  const addMilestone = () => {
    setProfile((prev) => ({
      ...prev,
      milestones: [
        ...prev.milestones,
        {
          period: 'Since 2003',
          organization: '',
          location: 'Varanasi',
          role: '',
          summary: '',
        },
      ],
    }));
  };
  const removeMilestone = (idx: number) => {
    setProfile((prev) => ({
      ...prev,
      milestones: prev.milestones.filter((_, i) => i !== idx),
    }));
  };

  // Sister Ventures helpers
  const updateVenture = (idx: number, patch: Partial<FounderVentureItem>) => {
    setProfile((prev) => ({
      ...prev,
      ventures: prev.ventures.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      ),
    }));
  };
  const addVenture = () => {
    setProfile((prev) => ({
      ...prev,
      ventures: [
        ...prev.ventures,
        {
          name: '',
          established: 'Sister Venture',
          tagline: '',
          description: '',
        },
      ],
    }));
  };
  const removeVenture = (idx: number) => {
    setProfile((prev) => ({
      ...prev,
      ventures: prev.ventures.filter((_, i) => i !== idx),
    }));
  };

  // Featured Authored Books helpers
  const updateFeaturedBook = (
    idx: number,
    patch: Partial<AuthoredBookEntry>
  ) => {
    setProfile((prev) => ({
      ...prev,
      featuredBooks: prev.featuredBooks.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      ),
    }));
  };
  const addFeaturedBook = () => {
    setProfile((prev) => ({
      ...prev,
      featuredBooks: [
        ...prev.featuredBooks,
        {
          number: String(prev.featuredBooks.length + 1).padStart(2, '0'),
          title: '',
          category: 'TallyPrime & Taxation',
          focus: '',
        },
      ],
    }));
  };
  const removeFeaturedBook = (idx: number) => {
    setProfile((prev) => ({
      ...prev,
      featuredBooks: prev.featuredBooks.filter((_, i) => i !== idx),
    }));
  };

  if (loading) {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
        Loading Founder Profile CMS…
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-[#E2E8F0] bg-white p-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174A85]">
            <Landmark className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
            <span>Founder Profile CMS · Live on /founder · Since 2003</span>
          </div>
          <h3 className="mt-0.5 text-base font-bold text-[#0B1F3A]">
            Ashish Verma — Public Founder Profile Editor
          </h3>
          <p className="text-xs text-[#64748B]">
            Updates publish live to <span className="font-mono">/founder</span>. Use{' '}
            <span className="font-semibold text-[#0B1F3A]">&ldquo;Since 2003&rdquo;</span>{' '}
            consistently (never numeric year counters). Last saved:{' '}
            <span className="font-mono">{formatDateTime(profile.updatedAt)}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {navigate && (
            <button
              type="button"
              onClick={() => navigate('/founder')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              View /founder Live
            </button>
          )}
          {canUpdate && (
            <button
              type="submit"
              disabled={saving}
              data-testid="save-founder-profile-btn"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? 'Saving Founder Profile…' : 'Save & Publish Founder Profile'}
            </button>
          )}
        </div>
      </div>

      {!canUpdate && (
        <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-slate-50 px-4 py-3 text-xs text-[#475569]">
          <Lock className="h-4 w-4 shrink-0 text-[#64748B]" />
          <span>
            Read-only mode: <span className="font-mono">cms.update</span> is required to modify
            the Founder profile.
          </span>
        </div>
      )}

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

      {/* Hero & Biography */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
        <h4 className="text-sm font-bold text-[#0B1F3A]">
          1. Hero Header &amp; Official Biography
        </h4>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="founder-eyebrow"
              className="block text-xs font-semibold text-[#334155] mb-1"
            >
              Hero Eyebrow
            </label>
            <input
              id="founder-eyebrow"
              type="text"
              required
              disabled={!canUpdate}
              value={profile.eyebrow}
              onChange={(e) =>
                setProfile((p) => ({ ...p, eyebrow: e.target.value }))
              }
              className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A] disabled:bg-slate-50"
            />
          </div>
          <div>
            <label
              htmlFor="founder-bio-heading"
              className="block text-xs font-semibold text-[#334155] mb-1"
            >
              Biography Heading
            </label>
            <input
              id="founder-bio-heading"
              type="text"
              required
              disabled={!canUpdate}
              value={profile.bioHeading}
              onChange={(e) =>
                setProfile((p) => ({ ...p, bioHeading: e.target.value }))
              }
              className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A] disabled:bg-slate-50"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="founder-headline"
            className="block text-xs font-semibold text-[#334155] mb-1"
          >
            Founder Page Headline (H1)
          </label>
          <input
            id="founder-headline"
            type="text"
            required
            disabled={!canUpdate}
            value={profile.headline}
            onChange={(e) =>
              setProfile((p) => ({ ...p, headline: e.target.value }))
            }
            className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm font-medium text-[#0B1F3A] disabled:bg-slate-50"
          />
        </div>

        <div>
          <label
            htmlFor="founder-subtitle"
            className="block text-xs font-semibold text-[#334155] mb-1"
          >
            Hero Subtitle
          </label>
          <textarea
            id="founder-subtitle"
            rows={2}
            required
            disabled={!canUpdate}
            value={profile.subtitle}
            onChange={(e) =>
              setProfile((p) => ({ ...p, subtitle: e.target.value }))
            }
            className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A] disabled:bg-slate-50"
          />
        </div>

        {/* Bio Paragraphs */}
        <div className="space-y-2.5 pt-2 border-t border-[#E2E8F0]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#334155]">
              Biography Paragraphs ({profile.bioParagraphs.length})
            </span>
            {canUpdate && (
              <button
                type="button"
                onClick={addBioParagraph}
                className="inline-flex items-center gap-1 rounded border border-[#174A85] px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Add Paragraph
              </button>
            )}
          </div>
          {profile.bioParagraphs.map((para, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <textarea
                aria-label={`Biography paragraph ${idx + 1}`}
                rows={3}
                disabled={!canUpdate}
                value={para}
                onChange={(e) => updateBioParagraph(idx, e.target.value)}
                className="flex-1 rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A] disabled:bg-slate-50"
              />
              {canUpdate && profile.bioParagraphs.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove biography paragraph ${idx + 1}`}
                  onClick={() => removeBioParagraph(idx)}
                  className="rounded border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Varanasi Roots Highlights */}
        <div className="space-y-2.5 pt-2 border-t border-[#E2E8F0]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#334155]">
              Varanasi Roots &amp; Leadership Highlights ({profile.varanasiHighlights.length})
            </span>
            {canUpdate && (
              <button
                type="button"
                onClick={addHighlight}
                className="inline-flex items-center gap-1 rounded border border-[#174A85] px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Add Highlight
              </button>
            )}
          </div>
          {profile.varanasiHighlights.map((item, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                aria-label={`Leadership highlight ${idx + 1}`}
                disabled={!canUpdate}
                value={item}
                onChange={(e) => updateHighlight(idx, e.target.value)}
                className="flex-1 rounded-md border border-[#CBD5E1] px-3 py-1.5 text-xs text-[#0B1F3A] disabled:bg-slate-50"
              />
              {canUpdate && (
                <button
                  type="button"
                  aria-label={`Remove highlight ${idx + 1}`}
                  onClick={() => removeHighlight(idx)}
                  className="rounded border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Academic & Professional Qualifications */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
            <h4 className="text-sm font-bold text-[#0B1F3A]">
              2. Academic &amp; Professional Qualifications ({profile.qualifications.length})
            </h4>
          </div>
          {canUpdate && (
            <button
              type="button"
              onClick={addQualification}
              className="inline-flex items-center gap-1 rounded border border-[#174A85] px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              Add Qualification
            </button>
          )}
        </div>
        <div className="space-y-2.5">
          {profile.qualifications.map((q, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3"
            >
              <input
                type="text"
                aria-label={`Qualification credential ${idx + 1}`}
                placeholder="Credential (e.g., PGDCA)"
                disabled={!canUpdate}
                value={q.credential}
                onChange={(e) =>
                  updateQualification(idx, { credential: e.target.value })
                }
                className="sm:col-span-4 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A]"
              />
              <input
                type="text"
                aria-label={`Qualification detail ${idx + 1}`}
                placeholder="Institution / Detail"
                disabled={!canUpdate}
                value={q.detail}
                onChange={(e) =>
                  updateQualification(idx, { detail: e.target.value })
                }
                className="sm:col-span-7 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#334155]"
              />
              <div className="sm:col-span-1 flex justify-end">
                {canUpdate && (
                  <button
                    type="button"
                    aria-label={`Remove qualification ${idx + 1}`}
                    onClick={() => removeQualification(idx)}
                    className="rounded border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Career & Teaching Milestones */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
            <h4 className="text-sm font-bold text-[#0B1F3A]">
              3. Teaching, Aptech &amp; Institutional Milestones ({profile.milestones.length})
            </h4>
          </div>
          {canUpdate && (
            <button
              type="button"
              onClick={addMilestone}
              className="inline-flex items-center gap-1 rounded border border-[#174A85] px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              Add Milestone
            </button>
          )}
        </div>
        <div className="space-y-3">
          {profile.milestones.map((m, idx) => (
            <div
              key={idx}
              className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  aria-label={`Milestone period ${idx + 1}`}
                  placeholder="Period (e.g., Since 2003)"
                  disabled={!canUpdate}
                  value={m.period}
                  onChange={(e) =>
                    updateMilestone(idx, { period: e.target.value })
                  }
                  className="sm:col-span-3 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-mono"
                />
                <input
                  type="text"
                  aria-label={`Milestone organization ${idx + 1}`}
                  placeholder="Organization"
                  disabled={!canUpdate}
                  value={m.organization}
                  onChange={(e) =>
                    updateMilestone(idx, { organization: e.target.value })
                  }
                  className="sm:col-span-5 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold"
                />
                <input
                  type="text"
                  aria-label={`Milestone location ${idx + 1}`}
                  placeholder="Location"
                  disabled={!canUpdate}
                  value={m.location}
                  onChange={(e) =>
                    updateMilestone(idx, { location: e.target.value })
                  }
                  className="sm:col-span-3 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
                />
                <div className="sm:col-span-1 flex justify-end">
                  {canUpdate && (
                    <button
                      type="button"
                      aria-label={`Remove milestone ${idx + 1}`}
                      onClick={() => removeMilestone(idx)}
                      className="rounded border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <input
                type="text"
                aria-label={`Milestone role ${idx + 1}`}
                placeholder="Role / Designation"
                disabled={!canUpdate}
                value={m.role}
                onChange={(e) => updateMilestone(idx, { role: e.target.value })}
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium"
              />
              <textarea
                aria-label={`Milestone summary ${idx + 1}`}
                rows={2}
                placeholder="Milestone summary"
                disabled={!canUpdate}
                value={m.summary}
                onChange={(e) =>
                  updateMilestone(idx, { summary: e.target.value })
                }
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Sister Ventures */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
            <h4 className="text-sm font-bold text-[#0B1F3A]">
              4. Sister Ventures ({profile.ventures.length})
            </h4>
          </div>
          {canUpdate && (
            <button
              type="button"
              onClick={addVenture}
              className="inline-flex items-center gap-1 rounded border border-[#174A85] px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              Add Venture
            </button>
          )}
        </div>
        <div className="space-y-3">
          {profile.ventures.map((v, idx) => (
            <div
              key={idx}
              className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  aria-label={`Venture name ${idx + 1}`}
                  placeholder="Venture Name"
                  disabled={!canUpdate}
                  value={v.name}
                  onChange={(e) => updateVenture(idx, { name: e.target.value })}
                  className="sm:col-span-4 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold"
                />
                <input
                  type="text"
                  aria-label={`Venture established ${idx + 1}`}
                  placeholder="Established (e.g., Since 2021)"
                  disabled={!canUpdate}
                  value={v.established}
                  onChange={(e) =>
                    updateVenture(idx, { established: e.target.value })
                  }
                  className="sm:col-span-3 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-mono"
                />
                <input
                  type="text"
                  aria-label={`Venture tagline ${idx + 1}`}
                  placeholder="Tagline"
                  disabled={!canUpdate}
                  value={v.tagline}
                  onChange={(e) =>
                    updateVenture(idx, { tagline: e.target.value })
                  }
                  className="sm:col-span-4 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
                />
                <div className="sm:col-span-1 flex justify-end">
                  {canUpdate && (
                    <button
                      type="button"
                      aria-label={`Remove venture ${idx + 1}`}
                      onClick={() => removeVenture(idx)}
                      className="rounded border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <textarea
                aria-label={`Venture description ${idx + 1}`}
                rows={2}
                placeholder="Venture description"
                disabled={!canUpdate}
                value={v.description}
                onChange={(e) =>
                  updateVenture(idx, { description: e.target.value })
                }
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Featured Authored Books Bibliography */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
            <h4 className="text-sm font-bold text-[#0B1F3A]">
              5. Featured Authored Books on /founder ({profile.featuredBooks.length})
            </h4>
          </div>
          {canUpdate && (
            <button
              type="button"
              data-testid="add-founder-book-btn"
              onClick={addFeaturedBook}
              className="inline-flex items-center gap-1 rounded border border-[#174A85] px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              Add Book Entry
            </button>
          )}
        </div>
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {profile.featuredBooks.map((book, idx) => (
            <div
              key={`${book.number}-${idx}`}
              className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  aria-label={`Book number ${idx + 1}`}
                  disabled={!canUpdate}
                  value={book.number}
                  onChange={(e) =>
                    updateFeaturedBook(idx, { number: e.target.value })
                  }
                  className="sm:col-span-2 rounded-md border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs font-mono"
                />
                <input
                  type="text"
                  aria-label={`Book title ${idx + 1}`}
                  placeholder="Book Title"
                  disabled={!canUpdate}
                  value={book.title}
                  onChange={(e) =>
                    updateFeaturedBook(idx, { title: e.target.value })
                  }
                  className="sm:col-span-5 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold"
                />
                <select
                  aria-label={`Book category ${idx + 1}`}
                  disabled={!canUpdate}
                  value={book.category}
                  onChange={(e) =>
                    updateFeaturedBook(idx, {
                      category: e.target.value as AuthoredBookEntry['category'],
                    })
                  }
                  className="sm:col-span-4 rounded-md border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs"
                >
                  {FOUNDER_BOOK_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <div className="sm:col-span-1 flex justify-end">
                  {canUpdate && (
                    <button
                      type="button"
                      aria-label={`Remove book ${idx + 1}`}
                      onClick={() => removeFeaturedBook(idx)}
                      className="rounded border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <input
                type="text"
                aria-label={`Book focus ${idx + 1}`}
                placeholder="Short description / focus"
                disabled={!canUpdate}
                value={book.focus}
                onChange={(e) =>
                  updateFeaturedBook(idx, { focus: e.target.value })
                }
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#475569]"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Save Action */}
      {canUpdate && (
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-[#174A85] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Saving Founder Profile…' : 'Save & Publish Founder Profile'}
          </button>
        </div>
      )}
    </form>
  );
}

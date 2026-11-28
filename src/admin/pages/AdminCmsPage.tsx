import {
  AlertCircle,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  History,
  Landmark,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { clearPublicCmsCache } from '../../services/cmsService';
import { AdminCourseCatalogueAuditPanel } from '../components/AdminCourseCatalogueAuditPanel';
import { AdminFounderProfileEditor } from '../components/AdminFounderProfileEditor';
import { AdminTechnicalSeoPanel } from '../components/AdminTechnicalSeoPanel';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import type {
  AdminCmsPageSummary,
  AdminCmsPageVersionSummary,
  CmsPageContent,
  CmsSectionBlock,
} from '../types';
import { formatDateTime } from '../utils/formatters';

export interface AdminCmsPageProps {
  readonly navigate?: (path: string) => void;
}

export function AdminCmsPage({ navigate }: AdminCmsPageProps = {}) {
  const { hasPermission } = useAdminAuth();
  const canUpdate = hasPermission('cms.update');
  const canPublish = hasPermission('cms.publish');
  const canViewHistory = hasPermission('cms.history.view');

  const [cmsWorkspace, setCmsWorkspace] = useState<
    'pages' | 'founder' | 'seo' | 'catalogue-audit'
  >('pages');
  const [pages, setPages] = useState<readonly AdminCmsPageSummary[]>([]);
  const [selectedPageId, setSelectedPageId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<'editor' | 'preview' | 'history'>(
    'editor'
  );
  const [versions, setVersions] = useState<
    readonly AdminCmsPageVersionSummary[]
  >([]);

  // Draft form state
  const [title, setTitle] = useState('');
  const [lockVersion, setLockVersion] = useState(1);
  const [heroEyebrow, setHeroEyebrow] = useState('');
  const [heroTitle, setHeroTitle] = useState('');
  const [heroSubtitle, setHeroSubtitle] = useState('');
  const [primaryCtaLabel, setPrimaryCtaLabel] = useState('');
  const [primaryCtaPath, setPrimaryCtaPath] = useState('');
  const [secondaryCtaLabel, setSecondaryCtaLabel] = useState('');
  const [secondaryCtaPath, setSecondaryCtaPath] = useState('');
  const [bannerNotice, setBannerNotice] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [sections, setSections] = useState<CmsSectionBlock[]>([]);
  const [changeSummary, setChangeSummary] = useState('');

  // Publish / Schedule / Unpublish modals
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishSummary, setPublishSummary] = useState('');
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  const [scheduleSummary, setScheduleSummary] = useState('');
  const [unpublishModalOpen, setUnpublishModalOpen] = useState(false);
  const [unpublishReason, setUnpublishReason] = useState('');

  const hydratePage = useCallback((page: AdminCmsPageSummary) => {
    setTitle(page.title);
    setLockVersion(page.lockVersion);
    const d = page.draftContent;
    setHeroEyebrow(d.heroEyebrow ?? '');
    setHeroTitle(d.heroTitle);
    setHeroSubtitle(d.heroSubtitle ?? '');
    setPrimaryCtaLabel(d.primaryCtaLabel ?? '');
    setPrimaryCtaPath(d.primaryCtaPath ?? '');
    setSecondaryCtaLabel(d.secondaryCtaLabel ?? '');
    setSecondaryCtaPath(d.secondaryCtaPath ?? '');
    setBannerNotice(d.bannerNotice ?? '');
    setSeoTitle(d.seoTitle ?? '');
    setSeoDescription(d.seoDescription ?? '');
    setSections(d.sections.map((s) => ({ ...s, items: [...s.items] })));
    setChangeSummary('');
  }, []);

  const loadPages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listCmsPages();
      setPages(res.pages);
      if (res.pages.length > 0) {
        setSelectedPageId((prev) => {
          const target =
            res.pages.find((p) => p.id === prev) ?? res.pages[0];
          hydratePage(target);
          return target.id;
        });
      }
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load Website CMS pages.'
      );
    } finally {
      setLoading(false);
    }
  }, [hydratePage]);

  useEffect(() => {
    void loadPages();
  }, [loadPages]);

  const selectedPage = pages.find((p) => p.id === selectedPageId) ?? null;

  const handleSelectPage = (pageId: string) => {
    setSelectedPageId(pageId);
    setError(null);
    setSuccess(null);
    setActiveView('editor');
    const found = pages.find((p) => p.id === pageId);
    if (found) {
      hydratePage(found);
    }
  };

  const loadHistory = useCallback(async () => {
    if (!selectedPageId || !canViewHistory) return;
    try {
      const res = await adminApi.listCmsPageVersions(selectedPageId);
      setVersions(res.versions);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load CMS page version history.'
      );
    }
  }, [selectedPageId, canViewHistory]);

  useEffect(() => {
    if (activeView === 'history') {
      void loadHistory();
    }
  }, [activeView, loadHistory]);

  const buildContentPayload = (): CmsPageContent => ({
    heroEyebrow: heroEyebrow.trim() || null,
    heroTitle: heroTitle.trim(),
    heroSubtitle: heroSubtitle.trim() || null,
    primaryCtaLabel: primaryCtaLabel.trim() || null,
    primaryCtaPath: primaryCtaPath.trim() || null,
    secondaryCtaLabel: secondaryCtaLabel.trim() || null,
    secondaryCtaPath: secondaryCtaPath.trim() || null,
    bannerNotice: bannerNotice.trim() || null,
    seoTitle: seoTitle.trim() || null,
    seoDescription: seoDescription.trim() || null,
    sections,
  });

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpdate || !selectedPageId) return;
    if (changeSummary.trim().length < 5) {
      setError('Please enter a change summary (minimum 5 characters).');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await adminApi.updateCmsPage(selectedPageId, {
        expectedLockVersion: lockVersion,
        title: title.trim(),
        changeSummary: changeSummary.trim(),
        content: buildContentPayload(),
      });
      setPages((prev) =>
        prev.map((p) => (p.id === res.page.id ? res.page : p))
      );
      hydratePage(res.page);
      setSuccess(
        'CMS page draft saved safely. Live public pages remain unchanged until published.'
      );
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to save CMS page draft.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPublish || !selectedPageId) return;
    if (publishSummary.trim().length < 5) {
      setError('Please provide a publication summary (minimum 5 characters).');
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await adminApi.publishCmsPage(
        selectedPageId,
        publishSummary.trim()
      );
      clearPublicCmsCache();
      setPages((prev) =>
        prev.map((p) => (p.id === res.page.id ? res.page : p))
      );
      hydratePage(res.page);
      setPublishModalOpen(false);
      setPublishSummary('');
      setSuccess('CMS page published to the live public website API.');
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to publish CMS page.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSchedulePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPublish || !selectedPageId) return;
    if (!scheduleDateTime) {
      setError('Please select a scheduled publication date and time.');
      return;
    }
    if (scheduleSummary.trim().length < 5) {
      setError('Please enter a schedule summary (minimum 5 characters).');
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const isoDate = new Date(scheduleDateTime).toISOString();
      const res = await adminApi.scheduleCmsPage(
        selectedPageId,
        isoDate,
        scheduleSummary.trim()
      );
      clearPublicCmsCache();
      setPages((prev) =>
        prev.map((p) => (p.id === res.page.id ? res.page : p))
      );
      hydratePage(res.page);
      setScheduleModalOpen(false);
      setScheduleDateTime('');
      setScheduleSummary('');
      setSuccess(
        res.page.status === 'published'
          ? 'Scheduled time reached — CMS page has been published live automatically.'
          : `CMS page scheduled for automatic publication at ${formatDateTime(isoDate)}.`
      );
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to schedule CMS page publication.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreVersion = async (versionNumber: number) => {
    if (!canUpdate || !selectedPageId) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await adminApi.restoreCmsPageVersion(
        selectedPageId,
        versionNumber
      );
      clearPublicCmsCache();
      setPages((prev) =>
        prev.map((p) => (p.id === res.page.id ? res.page : p))
      );
      hydratePage(res.page);
      await loadHistory();
      setSuccess(
        `Restored snapshot v${versionNumber} into the current draft safely. Review and publish when ready.`
      );
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to restore CMS version snapshot.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUnpublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPublish || !selectedPageId) return;
    if (unpublishReason.trim().length < 5) {
      setError('Please provide an unpublish reason (minimum 5 characters).');
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await adminApi.unpublishCmsPage(
        selectedPageId,
        unpublishReason.trim()
      );
      clearPublicCmsCache();
      setPages((prev) =>
        prev.map((p) => (p.id === res.page.id ? res.page : p))
      );
      hydratePage(res.page);
      setUnpublishModalOpen(false);
      setUnpublishReason('');
      setSuccess(
        'CMS page unpublished. Public API will no longer serve this override.'
      );
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to unpublish CMS page.'
      );
    } finally {
      setSaving(false);
    }
  };

  const addSection = () => {
    setSections((prev) => [
      ...prev,
      {
        sectionKey: `section_${prev.length + 1}`,
        heading: 'New Section',
        subheading: null,
        body: '',
        ctaLabel: null,
        ctaPath: null,
        visible: true,
        items: [],
      },
    ]);
  };

  const updateSection = (
    idx: number,
    patch: Partial<CmsSectionBlock>
  ) => {
    setSections((prev) =>
      prev.map((sec, i) => (i === idx ? { ...sec, ...patch } : sec))
    );
  };

  const removeSection = (idx: number) => {
    setSections((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#102A43]">
            Website CMS, Technical SEO &amp; Catalogue Verification
          </h2>
          <p className="text-sm text-[#64748B]">
            Unified Draft/Scheduled/Published content blocks, Founder Profile CMS, Technical SEO &amp; Redirects, and 20-Course Catalogue Alignment Audit.
          </p>
        </div>
        {cmsWorkspace === 'pages' && selectedPage && (
          <div className="flex flex-wrap items-center gap-2">
            {canPublish && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPublishSummary(
                      `Publish approved updates for ${selectedPage.title}`
                    );
                    setPublishModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  <Globe className="h-3.5 w-3.5" />
                  Publish Live
                </button>
                <button
                  type="button"
                  data-testid="cms-schedule-publish-btn"
                  onClick={() => {
                    const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
                    const localIso = future.toISOString().slice(0, 16);
                    setScheduleDateTime(localIso);
                    setScheduleSummary(
                      `Scheduled publication for ${selectedPage.title}`
                    );
                    setScheduleModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#174A85] bg-white px-3.5 py-2 text-xs font-semibold text-[#174A85] hover:bg-[#F0F7FF] cursor-pointer"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  Schedule Publish
                </button>
                {selectedPage.status === 'published' && (
                  <button
                    type="button"
                    onClick={() => {
                      setUnpublishReason('');
                      setUnpublishModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    Unpublish
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Top-Level CMS Workspace Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0]">
        <button
          type="button"
          data-testid="cms-tab-website-pages"
          onClick={() => setCmsWorkspace('pages')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold cursor-pointer ${
            cmsWorkspace === 'pages'
              ? 'border-[#174A85] text-[#174A85]'
              : 'border-transparent text-[#64748B] hover:text-[#0B1F3A]'
          }`}
        >
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          Website Content Blocks ({pages.length})
        </button>
        <button
          type="button"
          data-testid="cms-tab-founder-profile"
          onClick={() => setCmsWorkspace('founder')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold cursor-pointer ${
            cmsWorkspace === 'founder'
              ? 'border-[#174A85] text-[#174A85]'
              : 'border-transparent text-[#64748B] hover:text-[#0B1F3A]'
          }`}
        >
          <Landmark className="h-3.5 w-3.5 text-[#F97316]" aria-hidden="true" />
          Founder Profile CMS (/founder)
        </button>
        <button
          type="button"
          data-testid="cms-tab-technical-seo"
          onClick={() => setCmsWorkspace('seo')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold cursor-pointer ${
            cmsWorkspace === 'seo'
              ? 'border-[#174A85] text-[#174A85]'
              : 'border-transparent text-[#64748B] hover:text-[#0B1F3A]'
          }`}
        >
          <Search className="h-3.5 w-3.5 text-[#174A85]" aria-hidden="true" />
          Technical SEO &amp; Redirects
        </button>
        <button
          type="button"
          data-testid="cms-tab-course-audit"
          onClick={() => setCmsWorkspace('catalogue-audit')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold cursor-pointer ${
            cmsWorkspace === 'catalogue-audit'
              ? 'border-[#174A85] text-[#174A85]'
              : 'border-transparent text-[#64748B] hover:text-[#0B1F3A]'
          }`}
        >
          <BookOpenCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
          20-Course Catalogue Audit
        </button>
      </div>

      {cmsWorkspace === 'founder' ? (
        <AdminFounderProfileEditor navigate={navigate} />
      ) : cmsWorkspace === 'seo' ? (
        <AdminTechnicalSeoPanel canUpdate={canUpdate} />
      ) : cmsWorkspace === 'catalogue-audit' ? (
        <AdminCourseCatalogueAuditPanel navigate={navigate} />
      ) : (
        <>
          {!canUpdate && (
        <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-slate-50 px-4 py-3 text-xs text-[#475569]">
          <Lock className="h-4 w-4 shrink-0 text-[#64748B]" />
          <span>
            Read-only mode: your role includes{' '}
            <span className="font-mono">cms.view</span> without{' '}
            <span className="font-mono">cms.update</span>.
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

      {loading ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
          Loading structured CMS pages…
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          {/* Page List Sidebar */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-3 space-y-1.5 h-fit">
            <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Managed Pages ({pages.length})
            </p>
            {pages.map((page) => {
              const active = page.id === selectedPageId;
              return (
                <button
                  key={page.id}
                  type="button"
                  onClick={() => handleSelectPage(page.id)}
                  className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#174A85] text-white'
                      : 'text-[#102A43] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-semibold">{page.title}</p>
                    <p
                      className={`font-mono text-[10px] truncate ${
                        active ? 'text-slate-200' : 'text-[#64748B]'
                      }`}
                    >
                      /{page.slug}
                      {page.contentBlockGroup ? ` · ${page.contentBlockGroup}` : ''}
                    </p>
                  </div>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase shrink-0 ${
                      active
                        ? 'border-white/30 bg-white/10 text-white'
                        : page.status === 'published'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : page.status === 'scheduled'
                            ? 'border-blue-200 bg-blue-50 text-blue-800'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    {page.status}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Main Workspace */}
          <div className="lg:col-span-3 space-y-4">
            {/* Mode Tabs */}
            <div className="flex items-center gap-2 border-b border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setActiveView('editor')}
                className={`border-b-2 px-3 py-2 text-xs font-semibold cursor-pointer ${
                  activeView === 'editor'
                    ? 'border-[#174A85] text-[#174A85]'
                    : 'border-transparent text-[#64748B] hover:text-[#102A43]'
                }`}
              >
                Structured Editor
              </button>
              <button
                type="button"
                onClick={() => setActiveView('preview')}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold cursor-pointer ${
                  activeView === 'preview'
                    ? 'border-[#174A85] text-[#174A85]'
                    : 'border-transparent text-[#64748B] hover:text-[#102A43]'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Draft Preview
              </button>
              {canViewHistory && (
                <button
                  type="button"
                  onClick={() => setActiveView('history')}
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold cursor-pointer ${
                    activeView === 'history'
                      ? 'border-[#174A85] text-[#174A85]'
                      : 'border-transparent text-[#64748B] hover:text-[#102A43]'
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  Version History
                </button>
              )}
            </div>

            {activeView === 'editor' && selectedPage && (
              <>
                {selectedPage.status === 'scheduled' &&
                  selectedPage.scheduledPublishAt && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-950">
                      <span className="inline-flex items-center gap-2 font-medium">
                        <CalendarClock className="h-4 w-4 text-blue-700 shrink-0" />
                        Scheduled for automatic publication at{' '}
                        <strong className="font-mono">
                          {formatDateTime(selectedPage.scheduledPublishAt)}
                        </strong>
                      </span>
                      <span className="text-[11px] text-blue-800">
                        Live site remains unchanged until the scheduled timestamp arrives.
                      </span>
                    </div>
                  )}
                {selectedPage.slug === 'founder' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F97316]/35 bg-[#FFF7ED] px-4 py-3 text-xs text-[#9A3412]">
                    <span>
                      Edit Ashish Verma&apos;s full biography, qualifications, teaching milestones,
                      sister ventures, and authored books list in the dedicated Founder Profile CMS.
                    </span>
                    <button
                      type="button"
                      onClick={() => setCmsWorkspace('founder')}
                      className="rounded-md bg-[#174A85] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer whitespace-nowrap"
                    >
                      Open Founder Profile CMS →
                    </button>
                  </div>
                )}
              <form
                onSubmit={handleSaveDraft}
                className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-5"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      CMS Page Title
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      disabled={!canUpdate}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Hero Eyebrow
                    </label>
                    <input
                      type="text"
                      value={heroEyebrow}
                      disabled={!canUpdate}
                      onChange={(e) => setHeroEyebrow(e.target.value)}
                      className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-50"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Hero Headline
                  </label>
                  <input
                    type="text"
                    required
                    value={heroTitle}
                    disabled={!canUpdate}
                    onChange={(e) => setHeroTitle(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Hero Subtitle
                  </label>
                  <textarea
                    rows={2}
                    value={heroSubtitle}
                    disabled={!canUpdate}
                    onChange={(e) => setHeroSubtitle(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Announcement Banner Notice (Optional)
                  </label>
                  <input
                    type="text"
                    value={bannerNotice}
                    disabled={!canUpdate}
                    onChange={(e) => setBannerNotice(e.target.value)}
                    placeholder="Shown cleanly at top of page when published"
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Primary CTA Label
                    </label>
                    <input
                      type="text"
                      value={primaryCtaLabel}
                      disabled={!canUpdate}
                      onChange={(e) => setPrimaryCtaLabel(e.target.value)}
                      className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Primary CTA Path
                    </label>
                    <input
                      type="text"
                      value={primaryCtaPath}
                      disabled={!canUpdate}
                      onChange={(e) => setPrimaryCtaPath(e.target.value)}
                      placeholder="/courses"
                      className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm font-mono disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Secondary CTA Label
                    </label>
                    <input
                      type="text"
                      value={secondaryCtaLabel}
                      disabled={!canUpdate}
                      onChange={(e) => setSecondaryCtaLabel(e.target.value)}
                      className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Secondary CTA Path
                    </label>
                    <input
                      type="text"
                      value={secondaryCtaPath}
                      disabled={!canUpdate}
                      onChange={(e) => setSecondaryCtaPath(e.target.value)}
                      placeholder="/admissions"
                      className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm font-mono disabled:bg-slate-50"
                    />
                  </div>
                </div>

                {/* SEO fields */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#E2E8F0] pt-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      SEO Meta Title
                    </label>
                    <input
                      type="text"
                      value={seoTitle}
                      disabled={!canUpdate}
                      onChange={(e) => setSeoTitle(e.target.value)}
                      className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      SEO Meta Description
                    </label>
                    <input
                      type="text"
                      value={seoDescription}
                      disabled={!canUpdate}
                      onChange={(e) => setSeoDescription(e.target.value)}
                      className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-50"
                    />
                  </div>
                </div>

                {/* Structured Sections */}
                <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                      Structured Page Sections ({sections.length})
                    </h4>
                    {canUpdate && (
                      <button
                        type="button"
                        onClick={addSection}
                        className="inline-flex items-center gap-1 rounded border border-[#174A85] px-2.5 py-1 text-xs font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Section
                      </button>
                    )}
                  </div>

                  {sections.map((sec, idx) => (
                    <div
                      key={`${sec.sectionKey}-${idx}`}
                      className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[#174A85]">
                            {sec.sectionKey}
                          </span>
                          <label className="inline-flex items-center gap-1 text-[11px] text-[#475569]">
                            <input
                              type="checkbox"
                              checked={sec.visible}
                              disabled={!canUpdate}
                              onChange={(e) =>
                                updateSection(idx, {
                                  visible: e.target.checked,
                                })
                              }
                            />
                            Visible
                          </label>
                        </div>
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => removeSection(idx)}
                            aria-label={`Remove section ${sec.sectionKey}`}
                            className="rounded border border-red-200 bg-white p-1 text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={sec.heading}
                          disabled={!canUpdate}
                          onChange={(e) =>
                            updateSection(idx, { heading: e.target.value })
                          }
                          placeholder="Section Heading"
                          className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={sec.subheading ?? ''}
                          disabled={!canUpdate}
                          onChange={(e) =>
                            updateSection(idx, {
                              subheading: e.target.value || null,
                            })
                          }
                          placeholder="Subheading (optional)"
                          className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={sec.body}
                        disabled={!canUpdate}
                        onChange={(e) =>
                          updateSection(idx, { body: e.target.value })
                        }
                        placeholder="Structured plain-text body content (HTML/scripts blocked server-side)"
                        className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  ))}
                </div>

                {canUpdate && (
                  <div className="flex flex-col gap-3 border-t border-[#E2E8F0] pt-4 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label
                        htmlFor="cms-change-summary"
                        className="block text-xs font-semibold text-[#334155] mb-1"
                      >
                        Change Summary
                      </label>
                      <input
                        id="cms-change-summary"
                        type="text"
                        required
                        minLength={5}
                        placeholder="e.g., Updated homepage admissions notice"
                        value={changeSummary}
                        onChange={(e) => setChangeSummary(e.target.value)}
                        className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center justify-center gap-2 rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-4 w-4" />
                      {saving ? 'Saving Draft…' : 'Save CMS Draft'}
                    </button>
                  </div>
                )}
              </form>
              </>
            )}

            {activeView === 'preview' && (
              <div className="rounded-lg border border-amber-200 bg-white p-6 space-y-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                  Draft Preview Only — Not Published Live
                </p>
                {bannerNotice && (
                  <div className="rounded border border-[#174A85]/20 bg-[#174A85]/5 px-4 py-2 text-xs font-medium text-[#102A43]">
                    {bannerNotice}
                  </div>
                )}
                {heroEyebrow && (
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#174A85]">
                    {heroEyebrow}
                  </p>
                )}
                <h3 className="text-2xl font-bold text-[#102A43]">
                  {heroTitle}
                </h3>
                {heroSubtitle && (
                  <p className="text-sm text-[#475569]">{heroSubtitle}</p>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  {primaryCtaLabel && (
                    <span className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white">
                      {primaryCtaLabel} ({primaryCtaPath || '/'})
                    </span>
                  )}
                  {secondaryCtaLabel && (
                    <span className="rounded-md border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#102A43]">
                      {secondaryCtaLabel} ({secondaryCtaPath || '/'})
                    </span>
                  )}
                </div>
                <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
                  {sections
                    .filter((s) => s.visible)
                    .map((sec, i) => (
                      <div
                        key={i}
                        className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                      >
                        <h4 className="text-sm font-semibold text-[#102A43]">
                          {sec.heading}
                        </h4>
                        {sec.subheading && (
                          <p className="text-xs text-[#174A85]">
                            {sec.subheading}
                          </p>
                        )}
                        <p className="mt-1.5 text-xs text-[#475569]">
                          {sec.body}
                        </p>
                      </div>
                    ))}
                </div>

                {/* SEO Search Snippet Preview */}
                <div className="border-t border-[#E2E8F0] pt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                    Search Engine Result Snippet Preview
                  </p>
                  <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-1">
                    <p className="font-mono text-[11px] text-emerald-700">
                      https://empowereducare.com/
                      {selectedPage?.slug === 'homepage' ? '' : selectedPage?.slug ?? ''}
                    </p>
                    <p className="text-sm font-semibold text-[#1A0DAB]">
                      {seoTitle || `${title} – Empower Educare`}
                    </p>
                    <p className="text-xs text-[#475569] leading-relaxed">
                      {seoDescription ||
                        heroSubtitle ||
                        'Empower Educare (Est. 2003, Varanasi) official webpage.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeView === 'history' && canViewHistory && (
              <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
                {versions.length === 0 ? (
                  <div className="p-6 text-center text-sm text-[#64748B]">
                    No CMS version snapshots recorded yet.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                      <tr>
                        <th className="px-4 py-2.5">Version</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Summary</th>
                        <th className="px-4 py-2.5">Recorded</th>
                        {canUpdate && <th className="px-4 py-2.5 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-[#334155]">
                      {versions.map((v) => (
                        <tr key={v.id}>
                          <td className="px-4 py-3 font-mono font-semibold">
                            v{v.versionNumber}
                          </td>
                          <td className="px-4 py-3 uppercase text-[11px]">
                            {v.status}
                          </td>
                          <td className="px-4 py-3">{v.changeSummary}</td>
                          <td className="px-4 py-3 font-mono text-[11px] text-[#64748B]">
                            {formatDateTime(v.createdAt)}
                          </td>
                          {canUpdate && (
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleRestoreVersion(v.versionNumber)}
                                className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#F0F7FF] disabled:opacity-50 cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Restore to Draft
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Publish Confirmation Modal */}
      {publishModalOpen && selectedPage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Publish CMS Page"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 p-4"
        >
          <form
            onSubmit={handlePublish}
            className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-semibold text-[#102A43]">
              Publish &ldquo;{selectedPage.title}&rdquo; Live?
            </h3>
            <p className="text-xs text-[#475569]">
              This pushes the saved draft snapshot to the public Website CMS API
              and writes an immutable audit log entry.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Publication Summary
              </label>
              <input
                type="text"
                required
                minLength={5}
                value={publishSummary}
                onChange={(e) => setPublishSummary(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                className="rounded-md border border-[#CBD5E1] px-3.5 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Publishing…' : 'Confirm Publish'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Schedule Publish Modal */}
      {scheduleModalOpen && selectedPage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Schedule CMS Page Publication"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 p-4"
        >
          <form
            onSubmit={handleSchedulePublish}
            className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-semibold text-[#102A43]">
              Schedule &ldquo;{selectedPage.title}&rdquo; Publication
            </h3>
            <p className="text-xs text-[#475569]">
              Queue the current draft snapshot for automatic publication at the chosen date and time.
              An immutable version snapshot and audit log entry are recorded.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Scheduled Publish Date &amp; Time
              </label>
              <input
                type="datetime-local"
                required
                value={scheduleDateTime}
                onChange={(e) => setScheduleDateTime(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Schedule Summary
              </label>
              <input
                type="text"
                required
                minLength={5}
                value={scheduleSummary}
                onChange={(e) => setScheduleSummary(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="rounded-md border border-[#CBD5E1] px-3.5 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Scheduling…' : 'Confirm Schedule'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Unpublish Confirmation Modal */}
      {unpublishModalOpen && selectedPage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Unpublish CMS Page"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 p-4"
        >
          <form
            onSubmit={handleUnpublish}
            className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-semibold text-[#102A43]">
              Unpublish &ldquo;{selectedPage.title}&rdquo;?
            </h3>
            <p className="text-xs text-[#475569]">
              Unpublishing withdraws the live CMS override from the public API.
              Your draft remains safely preserved.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Unpublish Reason
              </label>
              <input
                type="text"
                required
                minLength={5}
                value={unpublishReason}
                onChange={(e) => setUnpublishReason(e.target.value)}
                placeholder="e.g., Seasonal notice expired"
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnpublishModalOpen(false)}
                className="rounded-md border border-[#CBD5E1] px-3.5 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Unpublishing…' : 'Confirm Unpublish'}
              </button>
            </div>
          </form>
        </div>
      )}
        </>
      )}
    </div>
  );
}

import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Globe,
  Plus,
  Route,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { COURSE_MASTER_LIST } from '../../data/courseMaster';
import {
  generateRobotsTxt,
  generateXmlSitemap,
  normalizeSeoPath,
  PUBLIC_INDEXABLE_ROUTES,
  type SeoIndexingConfig,
  type SeoRedirectRule,
} from '../../services/seoManager';
import { devPreviewStore } from '../services/devPreviewData';
import { formatDateTime } from '../utils/formatters';

interface AdminTechnicalSeoPanelProps {
  readonly canUpdate: boolean;
}

export function AdminTechnicalSeoPanel({
  canUpdate,
}: AdminTechnicalSeoPanelProps) {
  const [config, setConfig] = useState<SeoIndexingConfig>(() =>
    devPreviewStore.getSeoIndexingConfig()
  );
  const [redirects, setRedirects] = useState<readonly SeoRedirectRule[]>(() =>
    devPreviewStore.listSeoRedirects()
  );

  // Editable indexing settings
  const [allowSearchIndexing, setAllowSearchIndexing] = useState(
    config.allowSearchIndexing
  );
  const [canonicalOrigin, setCanonicalOrigin] = useState(config.canonicalOrigin);
  const [defaultOgImage, setDefaultOgImage] = useState(config.defaultOgImage);
  const [noindexPathsInput, setNoindexPathsInput] = useState(
    config.customNoindexPaths.join(', ')
  );

  // New redirect form
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');
  const [statusCode, setStatusCode] = useState<301 | 302>(301);
  const [redirectNotes, setRedirectNotes] = useState('');

  // Active preview tab for generated artifacts
  const [artifactTab, setArtifactTab] = useState<'sitemap' | 'robots'>('sitemap');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const liveSitemapXml = useMemo(
    () => generateXmlSitemap(config, COURSE_MASTER_LIST),
    [config]
  );

  const liveRobotsTxt = useMemo(() => generateRobotsTxt(config), [config]);

  const handleSaveSeoConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpdate) return;
    setErrorMsg(null);
    setStatusMsg(null);

    const parsedNoindex = noindexPathsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => normalizeSeoPath(s));

    const updated = devPreviewStore.updateSeoIndexingConfig({
      allowSearchIndexing,
      canonicalOrigin: canonicalOrigin.trim() || 'https://empowereducare.com',
      defaultOgImage: defaultOgImage.trim() || '/images/empower-educare-logo.png',
      customNoindexPaths: parsedNoindex,
    });
    setConfig(updated);
    setStatusMsg(
      'Technical SEO indexing settings saved and persisted (included in JSON backup/restore).'
    );
  };

  const handleAddRedirect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpdate) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      devPreviewStore.upsertSeoRedirect({
        fromPath,
        toPath,
        statusCode,
        enabled: true,
        notes: redirectNotes,
      });
      setRedirects(devPreviewStore.listSeoRedirects());
      setFromPath('');
      setToPath('');
      setRedirectNotes('');
      setStatusMsg('Redirect rule added and activated.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save redirect rule.'
      );
    }
  };

  const handleToggleRedirect = (rule: SeoRedirectRule) => {
    if (!canUpdate) return;
    setErrorMsg(null);
    devPreviewStore.upsertSeoRedirect({
      id: rule.id,
      fromPath: rule.fromPath,
      toPath: rule.toPath,
      statusCode: rule.statusCode,
      enabled: !rule.enabled,
      notes: rule.notes,
    });
    setRedirects(devPreviewStore.listSeoRedirects());
    setStatusMsg(
      `Redirect ${rule.fromPath} → ${rule.toPath} ${!rule.enabled ? 'enabled' : 'paused'}.`
    );
  };

  const handleDeleteRedirect = (id: string) => {
    if (!canUpdate) return;
    setErrorMsg(null);
    devPreviewStore.deleteSeoRedirect(id);
    setRedirects(devPreviewStore.listSeoRedirects());
    setStatusMsg('Redirect rule deleted.');
  };

  const handleCopyArtifact = async () => {
    const text = artifactTab === 'sitemap' ? liveSitemapXml : liveRobotsTxt;
    try {
      await navigator.clipboard.writeText(text);
      setStatusMsg(
        `Copied ${artifactTab === 'sitemap' ? 'sitemap.xml' : 'robots.txt'} to clipboard.`
      );
    } catch {
      setErrorMsg('Clipboard access unavailable in this browser context.');
    }
  };

  const handleDownloadArtifact = () => {
    const isSitemap = artifactTab === 'sitemap';
    const content = isSitemap ? liveSitemapXml : liveRobotsTxt;
    const blob = new Blob([content], {
      type: isSitemap ? 'application/xml;charset=utf-8' : 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = isSitemap ? 'sitemap.xml' : 'robots.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  const totalSitemapUrls =
    PUBLIC_INDEXABLE_ROUTES.length + COURSE_MASTER_LIST.length;

  return (
    <div data-testid="admin-technical-seo-panel" className="space-y-6">
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Global Search Indexing
          </p>
          <p
            className={`mt-1 text-lg font-bold ${
              config.allowSearchIndexing ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {config.allowSearchIndexing ? 'Indexable (Live)' : 'Blocked (Noindex)'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Private portals always forced noindex
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            XML Sitemap URLs
          </p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0B1F3A]">
            {totalSitemapUrls}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            {PUBLIC_INDEXABLE_ROUTES.length} public pages + {COURSE_MASTER_LIST.length} courses
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Active Redirect Rules
          </p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0B1F3A]">
            {redirects.filter((r) => r.enabled).length} / {redirects.length}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Canonical 301 &amp; 302 URL mapping
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Structured Data Graphs
          </p>
          <p className="mt-1 text-lg font-bold text-[#174A85]">4 Active Types</p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Organization · Course · Breadcrumb · FAQ
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Search Indexing & Canonical Controls */}
        <form
          onSubmit={handleSaveSeoConfig}
          className="lg:col-span-6 rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#174A85]" />
              <h3 className="text-sm font-semibold text-[#102A43]">
                Search Indexing &amp; Canonical Controls
              </h3>
            </div>
            <span className="font-mono text-[11px] text-[#64748B]">
              robots · canonical · OG
            </span>
          </div>

          <label className="flex items-start gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 cursor-pointer">
            <input
              type="checkbox"
              data-testid="seo-indexing-toggle"
              checked={allowSearchIndexing}
              disabled={!canUpdate}
              onChange={(e) => setAllowSearchIndexing(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1]"
            />
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-[#0B1F3A]">
                Allow Search Engine Indexing on Public Pages (index, follow)
              </p>
              <p className="text-[11px] text-[#64748B]">
                Uncheck for staging/maintenance mode to emit{' '}
                <code className="font-mono">noindex, nofollow</code> site-wide and disallow
                crawlers in <code className="font-mono">robots.txt</code>.
              </p>
            </div>
          </label>

          <div>
            <label
              htmlFor="seo-canonical-origin"
              className="block text-xs font-semibold text-[#334155] mb-1"
            >
              Canonical Site Origin
            </label>
            <input
              id="seo-canonical-origin"
              type="url"
              value={canonicalOrigin}
              disabled={!canUpdate}
              onChange={(e) => setCanonicalOrigin(e.target.value)}
              placeholder="https://empowereducare.com"
              className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono disabled:bg-slate-50"
            />
          </div>

          <div>
            <label
              htmlFor="seo-default-og-image"
              className="block text-xs font-semibold text-[#334155] mb-1"
            >
              Default Open Graph / Social Share Image
            </label>
            <input
              id="seo-default-og-image"
              type="text"
              value={defaultOgImage}
              disabled={!canUpdate}
              onChange={(e) => setDefaultOgImage(e.target.value)}
              placeholder="/images/empower-educare-logo.png"
              className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono disabled:bg-slate-50"
            />
          </div>

          <div>
            <label
              htmlFor="seo-noindex-paths"
              className="block text-xs font-semibold text-[#334155] mb-1"
            >
              Custom Noindex Path Prefixes (comma-separated)
            </label>
            <input
              id="seo-noindex-paths"
              type="text"
              value={noindexPathsInput}
              disabled={!canUpdate}
              onChange={(e) => setNoindexPathsInput(e.target.value)}
              placeholder="/admin, /student, /partner, /login, /verify"
              className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono disabled:bg-slate-50"
            />
            <p className="mt-1 text-[11px] text-[#64748B]">
              Protected portals (<code className="font-mono">/admin</code>,{' '}
              <code className="font-mono">/student</code>,{' '}
              <code className="font-mono">/partner</code>,{' '}
              <code className="font-mono">/login</code>) remain permanently noindexed.
            </p>
          </div>

          {canUpdate && (
            <div className="pt-1">
              <button
                type="submit"
                data-testid="seo-save-config-btn"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                Save Indexing Controls
              </button>
            </div>
          )}
        </form>

        {/* Technical SEO Verification Checklist */}
        <div className="lg:col-span-6 rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <h3 className="text-sm font-semibold text-[#102A43]">
                Active Technical SEO &amp; Structured Data Audit
              </h3>
            </div>
            <span className="font-mono text-[11px] text-emerald-700 font-semibold">
              Verified
            </span>
          </div>

          <ul className="divide-y divide-[#E2E8F0] text-xs">
            {[
              {
                label: 'Dynamic Route Title, Meta Description & Canonical URL',
                detail:
                  'Synced on every route navigation via applyRouteSeoHead() with self-referencing canonicals.',
              },
              {
                label: 'Open Graph & Twitter Social Cards',
                detail:
                  'og:title, og:description, og:url, og:image, og:site_name, and twitter:card maintained per route.',
              },
              {
                label: 'Schema.org JSON-LD Structured Data',
                detail:
                  'EducationalOrganization globally + Course (with verified INR Offer & Syllabus) + BreadcrumbList + FAQPage.',
              },
              {
                label: 'Accessible Breadcrumb Navigation',
                detail:
                  'Rendered on all public inner routes (<nav aria-label="Breadcrumb">) aligned with BreadcrumbList schema.',
              },
              {
                label: 'Image Optimization & Core Web Vitals',
                detail:
                  'ResilientImage emits decoding="async", lazy-loading by default, and fetchPriority="high" eager LCP on Hero.',
              },
              {
                label: 'Static & Live sitemap.xml + robots.txt',
                detail:
                  'Published in /public/sitemap.xml & /public/robots.txt and dynamically exportable below.',
              },
            ].map((item) => (
              <li key={item.label} className="py-2.5 flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#0B1F3A]">{item.label}</p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">{item.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Redirect Manager */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2">
            <Route className="h-4 w-4 text-[#174A85]" />
            <h3 className="text-sm font-semibold text-[#102A43]">
              URL Redirect Manager (301 / 302)
            </h3>
          </div>
          <span className="text-[11px] text-[#64748B]">
            Loop-protected canonical redirects executed on public route entry
          </span>
        </div>

        {canUpdate && (
          <form
            onSubmit={handleAddRedirect}
            className="grid grid-cols-1 gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:grid-cols-12 sm:items-end"
          >
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-[#334155] mb-1">
                From Path
              </label>
              <input
                type="text"
                required
                data-testid="seo-redirect-from"
                value={fromPath}
                onChange={(e) => setFromPath(e.target.value)}
                placeholder="/old-course-page"
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-[#334155] mb-1">
                To Canonical Path
              </label>
              <input
                type="text"
                required
                data-testid="seo-redirect-to"
                value={toPath}
                onChange={(e) => setToPath(e.target.value)}
                placeholder="/courses"
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[#334155] mb-1">
                HTTP Type
              </label>
              <select
                value={statusCode}
                onChange={(e) => setStatusCode(Number(e.target.value) as 301 | 302)}
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-mono"
              >
                <option value={301}>301 Permanent</option>
                <option value={302}>302 Temporary</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[#334155] mb-1">
                Notes
              </label>
              <input
                type="text"
                value={redirectNotes}
                onChange={(e) => setRedirectNotes(e.target.value)}
                placeholder="Reason"
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                data-testid="seo-add-redirect-btn"
                className="inline-flex w-full items-center justify-center gap-1 rounded-md bg-[#174A85] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Rule
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
              <tr>
                <th className="px-3 py-2.5">Source Path</th>
                <th className="px-3 py-2.5">Target Path</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Notes</th>
                <th className="px-3 py-2.5">Updated</th>
                {canUpdate && <th className="px-3 py-2.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-[#334155]">
              {redirects.map((rule) => (
                <tr key={rule.id}>
                  <td className="px-3 py-2.5 font-mono font-semibold text-[#0B1F3A]">
                    {rule.fromPath}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[#174A85]">
                    {rule.toPath}
                  </td>
                  <td className="px-3 py-2.5 font-mono">{rule.statusCode}</td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`font-semibold ${
                        rule.enabled ? 'text-emerald-700' : 'text-[#64748B]'
                      }`}
                    >
                      {rule.enabled ? 'Active' : 'Paused'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-[#475569]">{rule.notes || '—'}</td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-[#64748B]">
                    {formatDateTime(rule.updatedAt)}
                  </td>
                  {canUpdate && (
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleRedirect(rule)}
                          className="rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          {rule.enabled ? 'Pause' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRedirect(rule.id)}
                          aria-label={`Delete redirect ${rule.fromPath}`}
                          className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* XML Sitemap & robots.txt Live Inspector */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-[#174A85]" />
            <h3 className="text-sm font-semibold text-[#102A43]">
              Live Generated Sitemap &amp; Robots Inspector
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setArtifactTab('sitemap')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                artifactTab === 'sitemap'
                  ? 'bg-[#174A85] text-white'
                  : 'border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
              }`}
            >
              sitemap.xml ({totalSitemapUrls} URLs)
            </button>
            <button
              type="button"
              onClick={() => setArtifactTab('robots')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                artifactTab === 'robots'
                  ? 'bg-[#174A85] text-white'
                  : 'border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
              }`}
            >
              robots.txt
            </button>
            <button
              type="button"
              onClick={() => void handleCopyArtifact()}
              className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy
            </button>
            <button
              type="button"
              onClick={handleDownloadArtifact}
              className="inline-flex items-center gap-1 rounded-md border border-[#174A85] px-2.5 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#F0F7FF] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
            <a
              href={artifactTab === 'sitemap' ? '/sitemap.xml' : '/robots.txt'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Static File
            </a>
          </div>
        </div>

        <pre
          data-testid="seo-artifact-preview"
          className="max-h-72 overflow-auto rounded-md border border-[#E2E8F0] bg-[#0B1F3A] p-4 font-mono text-[11px] leading-relaxed text-slate-100"
        >
          {artifactTab === 'sitemap' ? liveSitemapXml : liveRobotsTxt}
        </pre>
      </div>
    </div>
  );
}

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HomePage } from '../../pages/HomePage';
import { clearPublicCmsCache, fetchPublishedCmsPage } from '../../services/cmsService';
import { getPublicCourseBySlug } from '../../services/courseService';
import {
  applyRouteSeoHead,
  buildRouteBreadcrumbs,
  DEFAULT_SEO_INDEXING_CONFIG,
  generateRobotsTxt,
  generateXmlSitemap,
  isRouteNoindex,
  resolveActiveRedirect,
} from '../../services/seoManager';
import { auditTwentyCourseCatalogue } from '../../utils/courseCatalogueAudit';
import { AdminCourseCatalogueAuditPanel } from '../components/AdminCourseCatalogueAuditPanel';
import { AdminTechnicalSeoPanel } from '../components/AdminTechnicalSeoPanel';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { devPreviewStore } from '../services/devPreviewData';
import {
  importDevPreviewBackupFromJson,
  serializeDevPreviewBackup,
} from '../services/devPreviewPersistence';

describe('Section 3 — 20-Course Catalogue, Unified Website CMS, Technical SEO & Home Sections', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setAdminDevPreviewTestOverride(true);
    clearPublicCmsCache();
    devPreviewStore.reset();
  });

  afterEach(() => {
    setAdminDevPreviewTestOverride(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('audits all 20 official courses cleanly with zero math, slug, or NSDC issues', () => {
    const audit = auditTwentyCourseCatalogue();
    expect(audit.totalCourses).toBe(20);
    expect(audit.expectedCourseCount).toBe(20);
    expect(audit.allIdsValid).toBe(true);
    expect(audit.allSlugsUnique).toBe(true);
    expect(audit.allLegacyAliasesResolve).toBe(true);
    expect(audit.verifiedCommercialCount).toBe(20);
    expect(audit.verifiedDurationCount).toBe(20);
    expect(audit.verifiedModulesCount).toBe(20);
    expect(audit.feeSeparationCompliantCount).toBe(20);
    expect(audit.zeroNsdcViolations).toBe(true);
    expect(audit.totalIssuesCount).toBe(0);

    // Honest non-invented optional classroom handling
    const salesRow = audit.rows.find((r) => r.slug === 'certificate-in-sales-management');
    expect(salesRow?.optionalClassroomLabel).toContain('₹1,500/month');
    const careerYatraRow = audit.rows.find((r) => r.slug === 'career-yatra');
    expect(careerYatraRow?.optionalClassroomLabel).toBe('Not Required (Online)');
  });

  it('provides all 12 unified Website CMS content blocks with Draft, Scheduled Publish, Version History & Restore', async () => {
    const { pages } = devPreviewStore.listCmsPages();
    const slugs = pages.map((p) => p.slug);
    expect(slugs).toEqual(
      expect.arrayContaining([
        'homepage',
        'about',
        'founder',
        'contact',
        'global',
        'courses-hub',
        'testimonials',
        'success-stories',
        'announcements',
        'faqs',
        'seo-meta',
        'policies',
      ])
    );

    const announcements = pages.find((p) => p.slug === 'announcements')!;
    const originalTitle = announcements.draftContent.heroTitle;

    // 1. Save a draft edit — must NOT leak to published public CMS
    const updatedDraft = devPreviewStore.updateCmsPage(announcements.id, {
      expectedLockVersion: announcements.lockVersion,
      title: announcements.title,
      changeSummary: 'Drafting winter batch notice update',
      content: {
        ...announcements.draftContent,
        heroTitle: 'Winter 2026 Admissions & Batch Updates',
      },
    });
    expect(updatedDraft.page.draftContent.heroTitle).toBe(
      'Winter 2026 Admissions & Batch Updates'
    );

    clearPublicCmsCache();
    const publishedBefore = await fetchPublishedCmsPage('announcements');
    expect(publishedBefore?.content.heroTitle).toBe(originalTitle);

    // 2. Schedule for the future — remains scheduled until due
    const futureIso = new Date(Date.now() + 3600_000).toISOString();
    const scheduledFuture = devPreviewStore.scheduleCmsPage(
      announcements.id,
      futureIso,
      'Schedule winter notice for next hour'
    );
    expect(scheduledFuture.page.status).toBe('scheduled');
    expect(scheduledFuture.page.scheduledPublishAt).toBe(futureIso);

    // 3. Schedule with a due timestamp — auto-promotes to published
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const scheduledDue = devPreviewStore.scheduleCmsPage(
      announcements.id,
      pastIso,
      'Auto-publish due winter batch notice'
    );
    expect(scheduledDue.page.status).toBe('published');
    expect(scheduledDue.page.publishedContent?.heroTitle).toBe(
      'Winter 2026 Admissions & Batch Updates'
    );

    clearPublicCmsCache();
    const publishedAfter = await fetchPublishedCmsPage('announcements');
    expect(publishedAfter?.content.heroTitle).toBe(
      'Winter 2026 Admissions & Batch Updates'
    );

    // 4. Version history + Restore to Draft
    const { versions } = devPreviewStore.listCmsPageVersions(announcements.id);
    expect(versions.length).toBeGreaterThanOrEqual(3);
    const oldestVersion = versions[versions.length - 1];
    const restored = devPreviewStore.restoreCmsPageVersion(
      announcements.id,
      oldestVersion.versionNumber
    );
    expect(restored.page.draftContent.heroTitle).toBe(originalTitle);
  });

  it('applies route Technical SEO head tags, Schema.org JSON-LD, XML sitemap, robots.txt, and persists redirects in JSON backup', () => {
    const caeCourse = getPublicCourseBySlug('cae-certified-accounting-executive')!;
    const breadcrumbs = buildRouteBreadcrumbs(`/courses/${caeCourse.slug}`, caeCourse);
    expect(breadcrumbs).toHaveLength(3);

    applyRouteSeoHead({
      pathname: `/courses/${caeCourse.slug}`,
      title: 'AI Powered CAE – Empower Educare',
      description: 'Official 12-month accounting and TallyPrime program.',
      config: DEFAULT_SEO_INDEXING_CONFIG,
      breadcrumbs,
      courseMatch: caeCourse,
    });

    expect(document.title).toBe('AI Powered CAE – Empower Educare');
    expect(
      document.querySelector('link[rel="canonical"]')?.getAttribute('href')
    ).toBe('https://empowereducare.com/courses/cae-certified-accounting-executive');
    expect(
      document.querySelector('meta[name="robots"]')?.getAttribute('content')
    ).toBe('index, follow');
    expect(
      document.querySelector('meta[property="og:url"]')?.getAttribute('content')
    ).toBe('https://empowereducare.com/courses/cae-certified-accounting-executive');

    const jsonLdEl = document.getElementById('ee-route-jsonld');
    expect(jsonLdEl).not.toBeNull();
    const graph = JSON.parse(jsonLdEl!.textContent || '{}')['@graph'] as Array<{
      '@type': string;
    }>;
    const types = graph.map((n) => n['@type']);
    expect(types).toContain('EducationalOrganization');
    expect(types).toContain('BreadcrumbList');
    expect(types).toContain('Course');

    // Private routes remain strictly noindex even when global indexing is enabled
    expect(isRouteNoindex('/admin', DEFAULT_SEO_INDEXING_CONFIG)).toBe(true);
    expect(isRouteNoindex('/student', DEFAULT_SEO_INDEXING_CONFIG)).toBe(true);
    expect(isRouteNoindex('/partner', DEFAULT_SEO_INDEXING_CONFIG)).toBe(true);
    expect(isRouteNoindex('/courses', DEFAULT_SEO_INDEXING_CONFIG)).toBe(false);

    // Sitemap & Robots generation
    const xml = generateXmlSitemap(DEFAULT_SEO_INDEXING_CONFIG);
    expect(xml).toContain('<urlset');
    expect(xml).toContain('/courses/cae-certified-accounting-executive');
    expect(xml).toContain('/courses/career-yatra');
    const robots = generateRobotsTxt(DEFAULT_SEO_INDEXING_CONFIG);
    expect(robots).toContain('Disallow: /admin');
    expect(robots).toContain('Sitemap: https://empowereducare.com/sitemap.xml');

    // Redirect CRUD + JSON backup/restore round-trip
    devPreviewStore.upsertSeoRedirect({
      fromPath: '/promo-tally',
      toPath: '/courses/ai-powered-tallyprime-ultimate',
      statusCode: 302,
      enabled: true,
      notes: 'Seasonal campaign redirect',
    });
    const resolved = resolveActiveRedirect(
      '/promo-tally',
      devPreviewStore.listSeoRedirects()
    );
    expect(resolved?.toPath).toBe('/courses/ai-powered-tallyprime-ultimate');

    devPreviewStore.updateSeoIndexingConfig({ allowSearchIndexing: false });
    const backup = serializeDevPreviewBackup();

    devPreviewStore.reset();
    expect(devPreviewStore.getSeoIndexingConfig().allowSearchIndexing).toBe(true);

    importDevPreviewBackupFromJson(backup.json);
    devPreviewStore.reloadFromStorage();

    expect(devPreviewStore.getSeoIndexingConfig().allowSearchIndexing).toBe(false);
    expect(
      resolveActiveRedirect('/promo-tally', devPreviewStore.listSeoRedirects())?.toPath
    ).toBe('/courses/ai-powered-tallyprime-ultimate');
  });

  it('renders HomePage Testimonials, Latest Updates & WhatsApp Enquiry flow without re-adding the removed 6-card Quick-Services strip', async () => {
    const navigate = vi.fn();
    const onOpenCareerQuiz = vi.fn();
    render(<HomePage navigate={navigate} onOpenCareerQuiz={onOpenCareerQuiz} />);

    await waitFor(() => {
      expect(screen.getByTestId('home-whatsapp-enquiry-card')).toBeTruthy();
      expect(screen.getByTestId('home-testimonials-section')).toBeTruthy();
      expect(screen.getByTestId('home-latest-updates-section')).toBeTruthy();
    });

    // Verify Hero image uses eager LCP & async decoding
    const heroImg = screen.getByAltText(
      /Practical financial accounting dashboard and spreadsheet study workspace/i
    );
    expect(heroImg.getAttribute('loading')).toBe('eager');
    expect(heroImg.getAttribute('decoding')).toBe('async');

    // Confirm the removed 6-card Quick-Services strip was NOT re-added
    expect(screen.queryByText(/Quick-Services/i)).toBeNull();
    expect(screen.queryByText(/Instant Career Tools/i)).toBeNull();
  });

  it('renders AdminTechnicalSeoPanel and AdminCourseCatalogueAuditPanel cleanly with interactive controls', () => {
    render(<AdminTechnicalSeoPanel canUpdate />);
    expect(screen.getByTestId('admin-technical-seo-panel')).toBeTruthy();
    expect(screen.getByTestId('seo-artifact-preview').textContent).toContain('<urlset');

    // Add a redirect rule via UI
    fireEvent.change(screen.getByTestId('seo-redirect-from'), {
      target: { value: '/old-tally' },
    });
    fireEvent.change(screen.getByTestId('seo-redirect-to'), {
      target: { value: '/courses/ai-powered-tallyprime-ultimate' },
    });
    fireEvent.click(screen.getByTestId('seo-add-redirect-btn'));
    expect(screen.getByText('/old-tally')).toBeTruthy();

    cleanup();

    render(<AdminCourseCatalogueAuditPanel />);
    expect(screen.getByTestId('admin-course-catalogue-audit-panel')).toBeTruthy();
    expect(screen.getByText('20 / 20 PASS · 0 ISSUES')).toBeTruthy();
    expect(screen.getAllByText('EE-MASTER-01').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('EE-MASTER-20').length).toBeGreaterThanOrEqual(1);
  });
});

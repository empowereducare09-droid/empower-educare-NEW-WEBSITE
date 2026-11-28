// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { adminApi } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { devPreviewExamsStore } from '../services/devPreviewExamsStore';
import { DEV_PREVIEW_STORAGE_KEY } from '../services/devPreviewPersistence';
import {
  getPublicCourseBySlug,
  reloadDevPreviewCourseMediaOverridesForTest,
} from '../../services/courseService';

describe('Dev Preview Persistence, Course Pricing/Syllabus/History/CMS & ?courseId= Flow', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setAdminDevPreviewTestOverride(true);
    devPreviewStore.reset();
    devPreviewExamsStore.reset();
  });

  afterEach(() => {
    devPreviewStore.reset();
    devPreviewExamsStore.reset();
    window.localStorage.clear();
    setAdminDevPreviewTestOverride(null);
    cleanup();
  });

  it('persists course edits, Google Drive banner normalization, and pricing updates across localStorage reloads and resets cleanly', async () => {
    const adca = getPublicCourseBySlug('ai-powered-adca');
    expect(adca).toBeDefined();
    if (!adca) return;

    const updatedCourse = await adminApi.updateCourse(adca.id, {
      bannerImageUrl: 'https://drive.google.com/file/d/drivePoster9988/view?usp=sharing',
      overviewYoutubeUrl: 'https://youtu.be/dQw4w9WgXcQ',
      changeSummary: 'Added Drive banner poster and overview video',
    });
    expect(updatedCourse.course.draftData.bannerImageUrl).toBe(
      'https://lh3.googleusercontent.com/d/drivePoster9988'
    );

    await adminApi.publishCourse(adca.id, 'Publish updated ADCA poster and video');

    // Update pricing & syllabus & verify immutable version history snapshot creation
    const pricing = await adminApi.getCoursePricing(adca.id);
    const updatedPricing = await adminApi.updateCoursePricing(adca.id, {
      expectedLockVersion: pricing.lockVersion,
      pricingType: 'paid',
      onlineCourseFeeInr: 4999,
      listFeeInr: 5999,
      promotionalFeeInr: 4499,
      discountLabel: 'Festival Offer',
      discountValidFrom: null,
      discountValidUntil: null,
      effectiveFrom: null,
      installmentNote: '2 installments',
      paymentTerms: 'Online access for 12 months',
      optionalClassroom: null,
      feeVerificationStatus: 'owner_verified',
      reason: 'Festival fee adjustment for Q4 batch',
    });
    expect(updatedPricing.course.onlineCourseFeeInr).toBe(4999);
    expect(updatedPricing.priceHistoryEntry.newOnlineFeeInr).toBe(4999);

    const syllabus = await adminApi.getCourseSyllabus(adca.id);
    expect(syllabus.academic.modules.length).toBeGreaterThan(0);

    const versionsRes = await adminApi.listCourseVersions(adca.id);
    expect(versionsRes.versions.length).toBeGreaterThanOrEqual(3);

    // Ensure localStorage has persisted bundle under DEV_PREVIEW_STORAGE_KEY
    const rawSaved = window.localStorage.getItem(DEV_PREVIEW_STORAGE_KEY);
    expect(rawSaved).toBeTruthy();

    // Simulate full browser reload across all stores
    devPreviewStore.reloadFromStorage();
    devPreviewExamsStore.reloadFromStorage();
    reloadDevPreviewCourseMediaOverridesForTest();

    const reloadedAdca = getPublicCourseBySlug('ai-powered-adca');
    expect(reloadedAdca?.bannerImageUrl).toBe(
      'https://lh3.googleusercontent.com/d/drivePoster9988'
    );
    expect(reloadedAdca?.promoVideoUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');

    const reloadedPricing = await adminApi.getCoursePricing(adca.id);
    expect(reloadedPricing.draftPricing.onlineCourseFeeInr).toBe(4999);
    expect(reloadedPricing.priceHistory[0]?.reason).toBe(
      'Festival fee adjustment for Q4 batch'
    );

    // Verify Reset Preview Data clears persisted edits
    adminApi.resetDevPreviewData();
    expect(window.localStorage.getItem(DEV_PREVIEW_STORAGE_KEY)).toBeNull();
    const afterResetPricing = await adminApi.getCoursePricing(adca.id);
    expect(afterResetPricing.priceHistory.length).toBe(0);
    const resetAdca = getPublicCourseBySlug('ai-powered-adca');
    expect(resetAdca?.bannerImageUrl ?? null).toBeNull();
  });

  it('handles Website CMS CRUD & publishing cleanly in Dev Preview Mode across reload', async () => {
    const pages = await adminApi.listCmsPages();
    expect(pages.pages.length).toBeGreaterThanOrEqual(4);

    const home = await adminApi.getCmsPage('cms-home');
    const updated = await adminApi.updateCmsPage(home.page.id, {
      expectedLockVersion: home.page.lockVersion,
      title: 'Home Page (Q4 Updated)',
      changeSummary: 'Updated homepage hero headline for Q4 intake',
      content: {
        ...home.page.draftContent,
        heroTitle: 'Career-Ready Accounting & AI Training Since 2003',
      },
    });
    expect(updated.page.title).toBe('Home Page (Q4 Updated)');

    const published = await adminApi.publishCmsPage(
      home.page.id,
      'Publish Q4 hero update'
    );
    expect(published.page.status).toBe('published');

    const cmsVersions = await adminApi.listCmsPageVersions(home.page.id);
    expect(cmsVersions.versions.length).toBeGreaterThanOrEqual(2);

    devPreviewStore.reloadFromStorage();
    const reloadedHome = await adminApi.getCmsPage('cms-home');
    expect(reloadedHome.page.publishedContent?.heroTitle).toBe(
      'Career-Ready Accounting & AI Training Since 2003'
    );
  });

  it('pre-selects the target course via ?courseId= when opening Pricing, Syllabus, and History managers, and shows Academy KPIs + Reset Preview button in AdminApp', async () => {
    const adca = getPublicCourseBySlug('ai-powered-adca');
    const dca = getPublicCourseBySlug('ai-powered-dca');
    expect(adca).toBeDefined();
    expect(dca).toBeDefined();
    if (!adca || !dca) return;

    const navigate = vi.fn();

    // 1. Course Editor Tab 6 passes ?courseId=<id> to Pricing, Syllabus, History
    const editorView = render(
      <AdminApp
        currentPath={`/admin/courses/edit/${encodeURIComponent(dca.id)}`}
        navigate={navigate}
      />
    );
    await waitFor(() => {
      expect(
        screen.getByRole('tab', { name: /6\. Pricing \/ Syllabus \/ Publish/i })
      ).toBeTruthy();
    });
    fireEvent.click(
      screen.getByRole('tab', { name: /6\. Pricing \/ Syllabus \/ Publish/i })
    );
    fireEvent.click(screen.getByRole('button', { name: /Open Pricing Manager →/i }));
    expect(navigate).toHaveBeenCalledWith(
      `/admin/courses/pricing?courseId=${encodeURIComponent(dca.id)}`
    );
    fireEvent.click(screen.getByRole('button', { name: /Open Syllabus Manager →/i }));
    expect(navigate).toHaveBeenCalledWith(
      `/admin/courses/syllabus?courseId=${encodeURIComponent(dca.id)}`
    );
    fireEvent.click(screen.getByRole('button', { name: /Inspect Version History →/i }));
    expect(navigate).toHaveBeenCalledWith(
      `/admin/courses/history?courseId=${encodeURIComponent(dca.id)}`
    );
    editorView.unmount();

    // 2. Pricing Manager honors ?courseId=dca.id (does not fall back to items[0])
    const pricingView = render(
      <AdminApp
        currentPath={`/admin/courses/pricing?courseId=${encodeURIComponent(dca.id)}`}
        navigate={navigate}
      />
    );
    await waitFor(() => {
      const select = screen.getByLabelText(/Select Course/i) as HTMLSelectElement;
      expect(select.value).toBe(dca.id);
    });
    pricingView.unmount();

    // 3. Syllabus Manager honors ?courseId=dca.id
    const syllabusView = render(
      <AdminApp
        currentPath={`/admin/courses/syllabus?courseId=${encodeURIComponent(dca.id)}`}
        navigate={navigate}
      />
    );
    await waitFor(() => {
      const select = screen.getByLabelText(/Select Course/i) as HTMLSelectElement;
      expect(select.value).toBe(dca.id);
    });
    syllabusView.unmount();

    // 4. Version History honors ?courseId=dca.id
    const historyView = render(
      <AdminApp
        currentPath={`/admin/courses/history?courseId=${encodeURIComponent(dca.id)}`}
        navigate={navigate}
      />
    );
    await waitFor(() => {
      const select = screen.getByLabelText(/Select Course/i) as HTMLSelectElement;
      expect(select.value).toBe(dca.id);
    });
    historyView.unmount();

    // 4. Overview page displays Academy Operations KPIs + Reset Preview Data button
    render(<AdminApp currentPath="/admin" navigate={navigate} />);
    await waitFor(() => {
      expect(screen.getByText('Admissions & Leads Funnel')).toBeTruthy();
    });
    expect(screen.getByText('Financial Snapshot')).toBeTruthy();
    expect(screen.getByText('Academic & Batches')).toBeTruthy();
    const funnelSection = screen.getByLabelText('Admissions & Leads Funnel');
    expect(within(funnelSection).getByText('Confirmed Admissions')).toBeTruthy();

    const resetBtn = screen.getByTestId('reset-preview-data-btn');
    fireEvent.click(resetBtn);
    await waitFor(() => {
      expect(screen.getByText('Preview data reset to defaults.')).toBeTruthy();
    });
  });
});

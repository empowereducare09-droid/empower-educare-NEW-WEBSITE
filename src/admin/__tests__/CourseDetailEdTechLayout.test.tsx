// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { CourseDetailPage } from '../../pages/CourseDetailPage';
import {
  getPublicCourseBySlug,
  setDevPreviewCourseMedia,
} from '../../services/courseService';
import {
  getCourseContentBadges,
  hasCourseRecordedVideos,
  splitCourseDisplayTitle,
  validateCourseBannerImageUrl,
} from '../../utils/courseMedia';

afterEach(() => {
  setAdminDevPreviewTestOverride(null);
  cleanup();
});

describe('Public Course Detail Rich EdTech Layout & IP Protection', () => {
  it('validates course banner image URLs safely, normalizes Google Drive file links, and blocks unsafe schemes/folders', () => {
    expect(validateCourseBannerImageUrl(null)).toEqual({
      valid: true,
      normalizedUrl: null,
    });
    expect(validateCourseBannerImageUrl('')).toEqual({
      valid: true,
      normalizedUrl: null,
    });
    expect(validateCourseBannerImageUrl('/images/adca-poster.png')).toEqual({
      valid: true,
      normalizedUrl: '/images/adca-poster.png',
    });
    expect(
      validateCourseBannerImageUrl('https://cdn.empowereducare.com/posters/adca.webp')
        .valid
    ).toBe(true);
    expect(
      validateCourseBannerImageUrl('https://drive.google.com/file/d/abc123_XYZ/view?usp=sharing')
    ).toEqual({
      valid: true,
      normalizedUrl: 'https://lh3.googleusercontent.com/d/abc123_XYZ',
    });
    expect(
      validateCourseBannerImageUrl('https://drive.google.com/open?id=fileId999')
    ).toEqual({
      valid: true,
      normalizedUrl: 'https://lh3.googleusercontent.com/d/fileId999',
    });

    expect(validateCourseBannerImageUrl('javascript:alert(1)').valid).toBe(false);
    expect(
      validateCourseBannerImageUrl('data:image/png;base64,iVBORw0KGgo=').valid
    ).toBe(false);
    expect(validateCourseBannerImageUrl('http://example.com/banner.png').valid).toBe(
      false
    );
    expect(
      validateCourseBannerImageUrl('https://drive.google.com/drive/folders/folder123').valid
    ).toBe(false);
    expect(
      validateCourseBannerImageUrl('https://docs.google.com/document/d/doc123/edit').valid
    ).toBe(false);
    expect(validateCourseBannerImageUrl('/images/../secret.png').valid).toBe(false);
  });

  it('formats short-name courses with full names in parentheses cleanly without duplication', () => {
    const adca = getPublicCourseBySlug('ai-powered-adca');
    expect(adca).toBeDefined();
    expect(adca?.name).toBe(
      'AI Powered ADCA (Advanced Diploma in Computer Applications)'
    );
    expect(splitCourseDisplayTitle(adca!.name, adca!.fullForm)).toEqual({
      shortTitle: 'AI Powered ADCA',
      parentheticalSubtitle: '(Advanced Diploma in Computer Applications)',
    });

    const cae = getPublicCourseBySlug('cae');
    expect(cae).toBeDefined();
    expect(cae?.name).toBe(
      'AI Powered CAE (Certified Accounts Executive + AI-Powered Accounting)'
    );
    expect(splitCourseDisplayTitle(cae!.name, cae!.fullForm)).toEqual({
      shortTitle: 'AI Powered CAE',
      parentheticalSubtitle: '(Certified Accounts Executive + AI-Powered Accounting)',
    });
  });

  it('renders rich EdTech layout, accurate badges, interactive read-only Free Preview Modal, media gallery modals, tabs, sticky poster sidebar, and zero Print/PDF buttons for video-included course (AI-Powered ADCA)', () => {
    const course = getPublicCourseBySlug('ai-powered-adca');
    expect(course).toBeDefined();
    if (!course) return;

    const navigate = vi.fn();
    const onOpenCareerQuiz = vi.fn();

    render(
      <CourseDetailPage
        course={course}
        totalCourseCount={20}
        navigate={navigate}
        onOpenCareerQuiz={onOpenCareerQuiz}
      />
    );

    // Zero public Print Course Overview or Save PDF buttons
    expect(screen.queryByText(/Print Course Overview/i)).toBeNull();
    expect(screen.queryByText(/Save PDF/i)).toBeNull();

    // Content Type Badges include FREE PREVIEW CONTENT, E-BOOKS / PDFS, RECORDED VIDEOS
    const badgesContainer = screen.getByTestId('course-content-badges');
    const previewBtn = within(badgesContainer).getByText('FREE PREVIEW CONTENT');
    expect(previewBtn).toBeTruthy();
    expect(within(badgesContainer).getByText('E-BOOKS / PDFS')).toBeTruthy();
    expect(within(badgesContainer).getByText('RECORDED VIDEOS')).toBeTruthy();

    // Clicking FREE PREVIEW CONTENT opens the read-only Free Preview Modal with zero Print/PDF
    fireEvent.click(previewBtn);
    const previewModal = screen.getByTestId('free-preview-modal');
    expect(previewModal).toBeTruthy();
    expect(within(previewModal).getByText(/Free Course Preview \(Read-Only Sample\)/i)).toBeTruthy();
    expect(within(previewModal).queryByText(/Print/i)).toBeNull();
    expect(within(previewModal).queryByText(/Save PDF/i)).toBeNull();
    fireEvent.click(screen.getByLabelText('Close free course preview'));
    expect(screen.queryByTestId('free-preview-modal')).toBeNull();

    // 3-Card Media Gallery Strip renders and opens interactive modals
    const posterCard = screen.getByTestId('media-gallery-poster-card');
    const videoCard = screen.getByTestId('media-gallery-video-card');
    const guideCard = screen.getByTestId('media-gallery-guide-card');
    expect(posterCard).toBeTruthy();
    expect(videoCard).toBeTruthy();
    expect(guideCard).toBeTruthy();

    fireEvent.click(posterCard);
    expect(screen.getByText(/Official Empower Educare Course Poster/i)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close course poster preview'));

    fireEvent.click(guideCard);
    expect(screen.getByText(/How You Learn with Empower Educare/i)).toBeTruthy();
    expect(screen.getByText(/co\.learnol\.gsmor/i)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close student learning guide modal'));

    // Right-hand Sticky Sidebar displays verified online fee, CTA, and strictly separated Optional Classroom box
    expect(screen.getByTestId('sidebar-online-fee').textContent).toContain('₹');
    expect(screen.getByTestId('sidebar-optional-classroom-card')).toBeTruthy();
    expect(screen.getByText(/Billed Separately/i)).toBeTruthy();

    const enrollBtn = screen.getByRole('button', {
      name: /Get This Course \/ Enroll Now/i,
    });
    fireEvent.click(enrollBtn);
    expect(navigate).toHaveBeenCalledWith(
      '/admissions?course=ai-powered-adca&source=course-detail'
    );

    // OVERVIEW tab is active by default and displays Institute Trust Bar & 33% Assessment Policy
    const overviewTab = screen.getByRole('tab', { name: /OVERVIEW/i });
    const contentTab = screen.getByRole('tab', { name: /CONTENT/i });
    expect(overviewTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText(/Excellence Since 2003/i)).toBeTruthy();
    expect(screen.getByText(/33% marks in each mandatory assessment stage/i)).toBeTruthy();

    // Switching to CONTENT tab reveals complete module-by-module syllabus & study material breakdown
    fireEvent.click(contentTab);
    expect(contentTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText(/Complete Module-by-Module Syllabus/i)).toBeTruthy();
    expect(screen.getByText(/Study Material Breakdown/i)).toBeTruthy();
    expect(
      screen.getAllByText(/Included \(Enrolled Students\)/i).length
    ).toBeGreaterThan(0);
  });

  it('never shows RECORDED VIDEOS badge on self-study courses without recorded videos (AI-Powered Career Counselor)', () => {
    const course = getPublicCourseBySlug('ai-powered-career-counselor');
    expect(course).toBeDefined();
    if (!course) return;

    expect(hasCourseRecordedVideos(course.learningPackage.recordedVideos)).toBe(false);
    const badges = getCourseContentBadges(course);
    expect(badges.some((b) => b.id === 'recorded-videos')).toBe(false);
    expect(badges.some((b) => b.label === 'E-BOOKS & PPTS')).toBe(true);

    render(
      <CourseDetailPage
        course={course}
        totalCourseCount={20}
        navigate={vi.fn()}
        onOpenCareerQuiz={vi.fn()}
      />
    );

    const badgesContainer = screen.getByTestId('course-content-badges');
    expect(within(badgesContainer).getByText('FREE PREVIEW CONTENT')).toBeTruthy();
    expect(within(badgesContainer).getByText('E-BOOKS & PPTS')).toBeTruthy();
    expect(within(badgesContainer).queryByText('RECORDED VIDEOS')).toBeNull();
    expect(screen.queryByText(/Print Course Overview/i)).toBeNull();
    expect(screen.queryByText(/Save PDF/i)).toBeNull();

    // Switch to CONTENT tab and confirm Recorded Videos shows "Not Included"
    fireEvent.click(screen.getByRole('tab', { name: /CONTENT/i }));
    expect(screen.getByText('Not Included')).toBeTruthy();
  });

  it('respects admin storefront badge toggles and custom free preview content on public CourseDetailPage', () => {
    setAdminDevPreviewTestOverride(true);
    setDevPreviewCourseMedia('ai-powered-dca', {
      hasFreePreview: true,
      hasEbooksPdfs: false,
      hasRecordedVideos: true,
      freePreviewTitle: 'DCA Module 1 Demo Lesson',
      freePreviewContent: 'Hands-on MS Word document formatting and AI summary prompt lab.',
    });

    const dca = getPublicCourseBySlug('ai-powered-dca');
    expect(dca).toBeDefined();
    if (!dca) return;

    render(
      <CourseDetailPage
        course={dca}
        totalCourseCount={20}
        navigate={vi.fn()}
        onOpenCareerQuiz={vi.fn()}
      />
    );

    const badgesContainer = screen.getByTestId('course-content-badges');
    expect(within(badgesContainer).getByText('FREE PREVIEW CONTENT')).toBeTruthy();
    expect(within(badgesContainer).getByText('RECORDED VIDEOS')).toBeTruthy();
    expect(within(badgesContainer).queryByText('E-BOOKS / PDFS')).toBeNull();

    fireEvent.click(screen.getByTestId('open-free-preview-button'));
    const modal = screen.getByTestId('free-preview-modal');
    expect(within(modal).getByText('DCA Module 1 Demo Lesson')).toBeTruthy();
    expect(
      within(modal).getByText(/Hands-on MS Word document formatting/i)
    ).toBeTruthy();

    // Reset override
    setDevPreviewCourseMedia('ai-powered-dca', {
      hasFreePreview: undefined,
      hasEbooksPdfs: undefined,
      hasRecordedVideos: undefined,
      freePreviewTitle: null,
      freePreviewContent: null,
    });
  });

  it('renders YouTube preview thumbnails on Media Gallery Cards 2 & 3 when YouTube URLs exist and opens privacy-enhanced player modal', () => {
    setAdminDevPreviewTestOverride(true);
    setDevPreviewCourseMedia('ai-powered-adca', {
      overviewYoutubeUrl: 'https://youtu.be/dQw4w9WgXcQ',
      promoVideoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      youtubePreviewUrl: 'https://youtu.be/dQw4w9WgXcQ',
      studentGuideYoutubeUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
      studentGuideVideoUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    });

    const adca = getPublicCourseBySlug('ai-powered-adca');
    expect(adca).toBeDefined();
    if (!adca) return;

    render(
      <CourseDetailPage
        course={adca}
        totalCourseCount={20}
        navigate={vi.fn()}
        onOpenCareerQuiz={vi.fn()}
      />
    );

    const videoCard = screen.getByTestId('media-gallery-video-card');
    const videoImg = within(videoCard).getByRole('img');
    expect(videoImg.getAttribute('src')).toBe(
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
    );

    const guideCard = screen.getByTestId('media-gallery-guide-card');
    const guideImg = within(guideCard).getByRole('img');
    expect(guideImg.getAttribute('src')).toBe(
      'https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg'
    );

    fireEvent.click(videoCard);
    const iframe = screen.getByTitle(/AI Powered ADCA.*Course Overview Video/i);
    expect(iframe.getAttribute('src')).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ');

    // Reset override
    setDevPreviewCourseMedia('ai-powered-adca', {
      overviewYoutubeUrl: null,
      promoVideoUrl: null,
      youtubePreviewUrl: null,
      studentGuideYoutubeUrl: null,
      studentGuideVideoUrl: null,
    });
  });
});

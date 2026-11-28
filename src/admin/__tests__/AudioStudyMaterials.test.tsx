// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COURSE_MASTER_LIST } from '../../data/courseMaster';
import { CourseDetailPage } from '../../pages/CourseDetailPage';
import { StudentPortalPage } from '../../pages/student/StudentPortalPage';
import { setStudentDevPreviewTestOverride } from '../../services/studentPortalService';
import { validateViewOnlyMaterialUrlClient } from '../../utils/lmsUrlGuard';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { clearInMemoryCsrfToken } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { devPreviewExamsStore } from '../services/devPreviewExamsStore';

function TestAdminHarness({ initialPath }: { initialPath: string }) {
  const [path, setPath] = useState(initialPath);
  return <AdminApp currentPath={path} navigate={setPath} />;
}

function TestStudentHarness() {
  const [path, setPath] = useState('/student');
  return <StudentPortalPage currentPath={path} navigate={setPath} />;
}

describe('Study Materials Audio Section (NotebookLM Course Topic Audios)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearInMemoryCsrfToken();
    devPreviewStore.reset();
    devPreviewExamsStore.reset();
    setAdminDevPreviewTestOverride(true);
    setStudentDevPreviewTestOverride(true);
  });

  afterEach(() => {
    devPreviewStore.reset();
    devPreviewExamsStore.reset();
    window.localStorage.clear();
    setAdminDevPreviewTestOverride(null);
    setStudentDevPreviewTestOverride(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('validates AUDIO URLs and uploaded audio data URLs while blocking unsafe or non-audio data URIs', () => {
    expect(
      validateViewOnlyMaterialUrlClient('/audio/gst-overview.mp3', 'AUDIO').valid
    ).toBe(true);
    expect(
      validateViewOnlyMaterialUrlClient(
        'https://cdn.empowereducare.com/audio/notebooklm-gst.mp3',
        'AUDIO'
      ).valid
    ).toBe(true);
    expect(
      validateViewOnlyMaterialUrlClient('data:audio/mpeg;base64,SUQzBAAAAAA=', 'AUDIO')
        .valid
    ).toBe(true);

    // Non-AUDIO materials must still reject data: URLs and /audio/ paths
    expect(
      validateViewOnlyMaterialUrlClient('data:audio/mpeg;base64,SUQzBAAAAAA=', 'EBOOK')
        .valid
    ).toBe(false);
    expect(
      validateViewOnlyMaterialUrlClient('javascript:alert(1)', 'AUDIO').valid
    ).toBe(false);
    expect(
      validateViewOnlyMaterialUrlClient('data:text/html;base64,PHNjcmlwdD4=', 'AUDIO')
        .valid
    ).toBe(false);
  });

  it('lets Admin LMS Studio publish a NotebookLM Audio lesson, persists across reload, and streams it inside Student Portal Audio tab', async () => {
    render(<TestAdminHarness initialPath="/admin/lms" />);

    await waitFor(() => {
      expect(
        screen.getByLabelText(/Active Course in LMS Studio/i)
      ).toBeTruthy();
      expect(
        screen.getByRole('tab', { name: /View-Only Study Materials/i })
      ).toBeTruthy();
    });

    const courseSelect = screen.getByLabelText(
      /Active Course in LMS Studio/i
    ) as HTMLSelectElement;
    const caeOption = Array.from(courseSelect.options).find((opt) =>
      /AI Powered CAE/i.test(opt.text)
    );
    expect(caeOption).toBeDefined();
    fireEvent.change(courseSelect, { target: { value: caeOption!.value } });

    fireEvent.click(
      screen.getByRole('tab', { name: /View-Only Study Materials/i })
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Add Audio Lesson/i })).toBeTruthy();
    });

    // Click Add Audio Lesson -> opens modal pre-set to AUDIO
    fireEvent.click(screen.getByRole('button', { name: /Add Audio Lesson/i }));

    fireEvent.change(screen.getByLabelText(/Material Title/i), {
      target: { value: 'NotebookLM Revision Audio: Final Balance Sheet Adjustments' },
    });
    fireEvent.change(screen.getByLabelText(/Audio Stream URL or Uploaded Audio Data/i), {
      target: { value: '/audio/balance-sheet-adjustments-notebooklm.mp3' },
    });
    fireEvent.change(screen.getByLabelText(/Duration \(Minutes\)/i), {
      target: { value: '16' },
    });
    fireEvent.change(screen.getByLabelText(/Topic Summary \/ Key Takeaways/i), {
      target: {
        value: 'Covers closing stock, depreciation, and accrued expenses adjustments.',
      },
    });

    const submitButtons = screen.getAllByRole('button', { name: /Publish Material/i });
    fireEvent.click(submitButtons[submitButtons.length - 1]!);

    await waitFor(() => {
      expect(
        screen.getAllByText(
          /NotebookLM Revision Audio: Final Balance Sheet Adjustments/i
        ).length
      ).toBeGreaterThan(0);
    });

    // Persist across simulated reload from localStorage
    devPreviewStore.reloadFromStorage();
    cleanup();

    // Open Student Portal and navigate into the CAE course's View-Only Materials tab
    render(<TestStudentHarness />);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Continue Learning/i })
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Continue Learning/i }));

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /View-Only Materials/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('tab', { name: /View-Only Materials/i }));

    // Verify all 4 organized Study Material categories exist alongside All
    const categoryTabs = screen.getByRole('tablist', {
      name: /Study Material Categories/i,
    });
    expect(within(categoryTabs).getByRole('tab', { name: /^E-Books/i })).toBeTruthy();
    expect(within(categoryTabs).getByRole('tab', { name: /^PPTs/i })).toBeTruthy();
    expect(within(categoryTabs).getByRole('tab', { name: /^Videos/i })).toBeTruthy();
    const audioTab = within(categoryTabs).getByRole('tab', { name: /^Audio/i });
    expect(audioTab).toBeTruthy();

    // Switch to Audio tab and verify persisted NotebookLM audio lesson + HTML5 <audio> player
    fireEvent.click(audioTab);
    expect(
      screen.getByText(/NotebookLM Revision Audio: Final Balance Sheet Adjustments/i)
    ).toBeTruthy();
    expect(screen.getByText(/16 min/i)).toBeTruthy();

    const audioEl = screen.getByLabelText(
      /Play audio lesson: NotebookLM Revision Audio: Final Balance Sheet Adjustments/i
    ) as HTMLAudioElement;
    expect(audioEl.tagName).toBe('AUDIO');
    expect(audioEl.getAttribute('src')).toBe(
      '/audio/balance-sheet-adjustments-notebooklm.mp3'
    );
    expect(audioEl.getAttribute('controlsList')).toBe('nodownload');
  });

  it('shows Topic Audio Lessons in CourseDetailPage Study Material Breakdown without leaking private audio URLs', () => {
    const caeCourse = COURSE_MASTER_LIST.find(
      (c) => c.slug === 'cae-certified-accounting-executive'
    );
    expect(caeCourse).toBeDefined();

    render(
      <CourseDetailPage
        course={caeCourse!}
        totalCourseCount={COURSE_MASTER_LIST.length}
        navigate={vi.fn()}
        onOpenCareerQuiz={vi.fn()}
      />
    );

    // Switch to Content tab
    fireEvent.click(screen.getByRole('tab', { name: /CONTENT/i }));

    expect(screen.getByText(/Topic Audio Lessons \(NotebookLM Audio\)/i)).toBeTruthy();
    expect(
      screen.getByText(/NotebookLM Audio Overview: Practical Voucher Entry & Ledger Balancing/i)
    ).toBeTruthy();

    // Must never leak private /audio/... stream URLs publicly on the catalog page
    expect(document.body.innerHTML).not.toContain(
      '/audio/cae-voucher-entry-notebooklm-overview.mp3'
    );
  });
});

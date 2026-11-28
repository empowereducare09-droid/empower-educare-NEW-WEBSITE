// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StudentPortalPage } from '../../pages/student/StudentPortalPage';
import { setStudentDevPreviewTestOverride } from '../../services/studentPortalService';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { clearInMemoryCsrfToken } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';

function TestStudentHarness({ initialPath = '/student' }: { initialPath?: string }) {
  const [path, setPath] = useState(initialPath);
  return <StudentPortalPage currentPath={path} navigate={setPath} />;
}

function TestAdminLmsHarness({ initialPath = '/admin/lms' }: { initialPath?: string }) {
  const [path, setPath] = useState(initialPath);
  return <AdminApp currentPath={path} navigate={setPath} />;
}

describe('Phase 6.0 Student Learning Portal (/student) & Admin LMS Studio (/admin/lms)', () => {
  beforeEach(() => {
    clearInMemoryCsrfToken();
    devPreviewStore.reset();
    setAdminDevPreviewTestOverride(true);
    setStudentDevPreviewTestOverride(true);
  });

  afterEach(() => {
    setAdminDevPreviewTestOverride(null);
    setStudentDevPreviewTestOverride(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders Student Portal dashboard, opens Course Player, toggles live lesson completion %, opens view-only material reader, and submits an assignment', async () => {
    render(<TestStudentHarness />);

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Saurabh Pandey/i)).toBeTruthy();
      expect(screen.getByText(/Resume Learning/i)).toBeTruthy();
      expect(screen.getByText(/My Enrolled Courses/i)).toBeTruthy();
    });

    // 1. Click "Continue Learning" to enter interactive Course Player
    fireEvent.click(
      screen.getByRole('button', { name: /Continue Learning/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/Course Curriculum/i)).toBeTruthy();
      expect(screen.getByTestId('course-completion-percent').textContent).toContain(
        '25%'
      );
    });

    // 2. Mark current lesson complete -> completion % advances from 25% to 50%
    fireEvent.click(
      screen.getByRole('button', { name: /Mark Lesson Complete/i })
    );

    await waitFor(() => {
      expect(screen.getByTestId('course-completion-percent').textContent).toContain(
        '50%'
      );
    });

    // 3. Switch to View-Only Materials tab and open View-Only Reader modal
    fireEvent.click(screen.getByRole('tab', { name: /View-Only Materials/i }));

    await waitFor(() => {
      expect(screen.getByText('MAT-2026-0001')).toBeTruthy();
    });

    const openReaderButtons = screen.getAllByRole('button', {
      name: /Open View-Only Reader/i,
    });
    fireEvent.click(openReaderButtons[0]!);

    const readerDialog = await screen.findByRole('dialog', {
      name: /View-Only Material Reader/i,
    });
    expect(
      within(readerDialog).getByText(/Download, print, copy, and public sharing are disabled/i)
    ).toBeTruthy();
    fireEvent.click(
      within(readerDialog).getByRole('button', {
        name: /Close material reader/i,
      })
    );

    // 4. Switch to Assignments tab, verify graded feedback & submit pending ASN-2026-0002
    fireEvent.click(screen.getByRole('tab', { name: /Assignments/i }));

    await waitFor(() => {
      expect(screen.getByText('ASN-2026-0001')).toBeTruthy();
      expect(screen.getByText(/Score: 92 \/ 100/i)).toBeTruthy();
      expect(screen.getByText('ASN-2026-0002')).toBeTruthy();
    });

    const textarea = screen.getByLabelText(
      /Your Practical Solution \/ Answer Summary/i
    );
    fireEvent.change(textarea, {
      target: {
        value:
          'Identified all 3 missing supplier invoices and computed net eligible ITC cleanly.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Assignment/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Assignment ASN-2026-0002 submitted for faculty evaluation/i)
      ).toBeTruthy();
    });

    // 5. Verify Multi-Course Switcher allows direct switching between enrolled courses
    const switchBtn = screen.getByRole('button', {
      name: /AI Powered TallyPrime Ultimate/i,
    });
    expect(switchBtn).toBeTruthy();
    fireEvent.click(switchBtn);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: /AI Powered TallyPrime Ultimate/i,
        })
      ).toBeTruthy();
    });
  });

  it('renders Admin LMS Studio across all 20 official courses, authors a module & lesson, blocks unsafe material URLs, and grades a submission', async () => {
    render(<TestAdminLmsHarness />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 2,
          name: /LMS Content Studio & Faculty Grading Queue/i,
        })
      ).toBeTruthy();
      expect(
        screen.getByText(/Active Course in LMS Studio \(20 Official Programs\)/i)
      ).toBeTruthy();
      expect(screen.getByText('MODULE 1')).toBeTruthy();
    });

    // 1. Create a new Module
    fireEvent.click(screen.getByRole('button', { name: /Create Module/i }));
    const modDialog = await screen.findByRole('dialog', {
      name: /Create LMS Course Module/i,
    });
    fireEvent.change(within(modDialog).getByLabelText(/Module Title/i), {
      target: { value: 'TDS & Payroll Statutory Compliance' },
    });
    fireEvent.click(
      within(modDialog).getByRole('button', { name: /Save Module/i })
    );

    await waitFor(() => {
      expect(
        screen.getAllByText(/TDS & Payroll Statutory Compliance/i).length
      ).toBeGreaterThan(0);
    });

    // 2. Add a Lesson to the first module
    const addLessonButtons = screen.getAllByRole('button', {
      name: /Add Lesson/i,
    });
    fireEvent.click(addLessonButtons[0]!);
    const lesDialog = await screen.findByRole('dialog', {
      name: /Add Lesson to Module/i,
    });
    fireEvent.change(within(lesDialog).getByLabelText(/Lesson Title/i), {
      target: { value: 'Audit Trail Verification Practical' },
    });
    fireEvent.click(
      within(lesDialog).getByRole('button', { name: /^Add Lesson$/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Lesson "Audit Trail Verification Practical" added successfully/i)
      ).toBeTruthy();
    });

    // 3. Switch to View-Only Materials tab and confirm unsafe Google Drive folder link is blocked
    fireEvent.click(
      screen.getByRole('tab', { name: /View-Only Study Materials/i })
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Add View-Only Material/i })
    );

    const matDialog = await screen.findByRole('dialog', {
      name: /Add View-Only Study Material/i,
    });
    fireEvent.change(within(matDialog).getByLabelText(/Material Title/i), {
      target: { value: 'GST E-Way Bill Guide' },
    });
    fireEvent.change(
      within(matDialog).getByLabelText(/Protected View-Only URL/i),
      {
        target: { value: 'https://drive.google.com/drive/folders/unsafe-root' },
      }
    );
    fireEvent.click(
      within(matDialog).getByRole('button', { name: /Publish Material/i })
    );

    await waitFor(() => {
      expect(
        within(matDialog).getByText(
          /Raw public Google Drive folder or direct download links are prohibited/i
        )
      ).toBeTruthy();
    });

    // Replace with valid controlled /viewer/ URL and publish
    fireEvent.change(
      within(matDialog).getByLabelText(/Protected View-Only URL/i),
      {
        target: { value: '/viewer/gst-eway-bill-guide-v1' },
      }
    );
    fireEvent.click(
      within(matDialog).getByRole('button', { name: /Publish Material/i })
    );

    await waitFor(() => {
      expect(
        screen.getAllByText(/GST E-Way Bill Guide/i).length
      ).toBeGreaterThan(0);
      expect(screen.getByText('MAT-2026-0005')).toBeTruthy();
    });

    // 4. Switch to Assignments & Grading Queue tab and grade Ritesh Kumar's submission
    fireEvent.click(
      screen.getByRole('tab', { name: /Assignments & Grading Queue/i })
    );

    await waitFor(() => {
      expect(screen.getByText('Ritesh Kumar')).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Grade Submission/i })
    );

    const gradeDialog = await screen.findByRole('dialog', {
      name: /Grade Assignment Submission/i,
    });
    fireEvent.change(within(gradeDialog).getByLabelText(/Marks Awarded/i), {
      target: { value: '46' },
    });
    fireEvent.change(within(gradeDialog).getByLabelText(/Faculty Feedback/i), {
      target: {
        value: 'Clear mismatch breakdown and accurate ITC ledger calculation.',
      },
    });
    fireEvent.click(
      within(gradeDialog).getByRole('button', { name: /Save Evaluation/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Submission by Ritesh Kumar \(ASN-2026-0002\) updated to GRADED/i)
      ).toBeTruthy();
    });
  });
});

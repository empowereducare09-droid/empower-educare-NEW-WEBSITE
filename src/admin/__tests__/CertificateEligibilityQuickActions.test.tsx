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
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { clearInMemoryCsrfToken } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { devPreviewExamsStore } from '../services/devPreviewExamsStore';
import {
  importDevPreviewBackupFromJson,
  serializeDevPreviewBackup,
} from '../services/devPreviewPersistence';

function TestStudentPortalHarness({
  onExternalNavigate,
}: {
  onExternalNavigate?: (path: string) => void;
}) {
  const [path, setPath] = useState('/student');
  const handleNavigate = (nextPath: string) => {
    setPath(nextPath);
    onExternalNavigate?.(nextPath);
  };
  return <StudentPortalPage currentPath={path} navigate={handleNavigate} />;
}

describe('Student Portal Certificate Eligibility Checklist & 1-Click Quick Actions', () => {
  beforeEach(() => {
    clearInMemoryCsrfToken();
    window.localStorage.clear();
    devPreviewStore.reset();
    devPreviewExamsStore.reset();
    setAdminDevPreviewTestOverride(true);
    setStudentDevPreviewTestOverride(true);
  });

  afterEach(() => {
    setAdminDevPreviewTestOverride(null);
    setStudentDevPreviewTestOverride(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('displays all 6 live Completed/Pending eligibility items with direct 1-click actions and unlocked ISO/IAF/MCA/MSME certificate controls (zero NSDC)', async () => {
    const navigatedPaths: string[] = [];
    render(
      <TestStudentPortalHarness
        onExternalNavigate={(p) => navigatedPaths.push(p)}
      />
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /My Certificates/i })
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /My Certificates/i }));

    // Wait for both enrolled course eligibility cards (CAE in progress & TallyPrime issued)
    await waitFor(() => {
      expect(screen.getByTestId('eligibility-card-EE-ENR-2026-0106')).toBeTruthy();
      expect(screen.getByTestId('eligibility-card-EE-ENR-2026-0110')).toBeTruthy();
    });

    const caeCard = screen.getByTestId('eligibility-card-EE-ENR-2026-0106');

    // Verify all 6 requirements render with live Completed / Pending indicators
    const enrolmentRow = within(caeCard).getByTestId(
      'eligibility-item-EE-ENR-2026-0106-enrolment_validity'
    );
    expect(enrolmentRow.textContent).toContain('Active Enrolment & Access Validity');
    expect(enrolmentRow.textContent).toContain('Completed');

    const lessonsRow = within(caeCard).getByTestId(
      'eligibility-item-EE-ENR-2026-0106-lessons'
    );
    expect(lessonsRow.textContent).toContain('Lesson / Video Completion');
    expect(lessonsRow.textContent).toContain('Pending');
    expect(
      within(lessonsRow).getByRole('button', { name: /Continue Lesson/i })
    ).toBeTruthy();

    const assignmentsRow = within(caeCard).getByTestId(
      'eligibility-item-EE-ENR-2026-0106-assignments'
    );
    expect(assignmentsRow.textContent).toContain('Approved Assignments');
    expect(assignmentsRow.textContent).toContain('Pending');
    expect(
      within(assignmentsRow).getByRole('button', { name: /Go to Assignments/i })
    ).toBeTruthy();

    const mcqRow = within(caeCard).getByTestId(
      'eligibility-item-EE-ENR-2026-0106-mcq_assessment'
    );
    expect(mcqRow.textContent).toContain('Passed MCQ Assessment');
    expect(mcqRow.textContent).toContain('Pending');
    expect(
      within(mcqRow).getByRole('button', { name: /Take MCQ Exam/i })
    ).toBeTruthy();

    const attendanceRow = within(caeCard).getByTestId(
      'eligibility-item-EE-ENR-2026-0106-attendance'
    );
    expect(attendanceRow.textContent).toContain('Attendance (Where Applicable)');

    const feesRow = within(caeCard).getByTestId(
      'eligibility-item-EE-ENR-2026-0106-fees'
    );
    expect(feesRow.textContent).toContain('Fee / Installment Clearance');
    expect(feesRow.textContent).toContain('Pending');
    expect(feesRow.textContent).toContain('4,000');
    expect(
      within(feesRow).getByRole('button', { name: /Pay Fee \/ View Receipt/i })
    ).toBeTruthy();

    // Verify unlocked certificate view & ISO 9001:2015 / IAF / MCA / MSME branding on panel & TallyPrime card
    expect(screen.getByText(/ISO 9001:2015 Certified · IAF · MCA · MSME/i)).toBeTruthy();
    expect(screen.getByText('EE-CERT-2026-00002')).toBeTruthy();
    const tallyUnlocked = screen.getByTestId(
      'eligibility-unlocked-EE-ENR-2026-0110'
    );
    expect(tallyUnlocked.textContent).toContain('Certificate Unlocked');
    expect(tallyUnlocked.textContent).toContain('Empower Educare India Pvt. Ltd.');
    expect(tallyUnlocked.textContent).toContain('IAF');
    expect(tallyUnlocked.textContent).toContain('MCA');
    expect(tallyUnlocked.textContent).toContain('MSME');
    expect(document.body.textContent ?? '').not.toMatch(/\bNSDC\b/i);

    // 1-click "Verify Online" navigates directly to /verify/EE-CERT-2026-00002
    fireEvent.click(
      within(tallyUnlocked).getByRole('button', { name: /Verify Online/i })
    );
    expect(navigatedPaths).toContain('/verify/EE-CERT-2026-00002');

    // 1-click "Pay Fee / View Receipt" switches straight to Fee Receipts & Invoices
    fireEvent.click(
      within(feesRow).getByRole('button', { name: /Pay Fee \/ View Receipt/i })
    );
    await waitFor(() => {
      expect(
        screen.getByText(/My Fees, Installment Schedule & Official Receipts/i)
      ).toBeTruthy();
    });

    // Return to My Certificates and test 1-click "Take MCQ Exam"
    fireEvent.click(screen.getByRole('button', { name: /My Certificates/i }));
    await waitFor(() => {
      expect(screen.getByTestId('eligibility-card-EE-ENR-2026-0106')).toBeTruthy();
    });
    const caeMcqBtn = within(
      screen.getByTestId('eligibility-item-EE-ENR-2026-0106-mcq_assessment')
    ).getByRole('button', { name: /Take MCQ Exam/i });
    fireEvent.click(caeMcqBtn);

    await waitFor(() => {
      expect(screen.getByText(/Showing MCQ assessments for/i)).toBeTruthy();
      expect(
        screen.getByRole('button', { name: /Show All Courses/i })
      ).toBeTruthy();
    });

    // Return to My Certificates and test 1-click "Go to Assignments" -> opens Course Player on Assignments tab
    fireEvent.click(screen.getByRole('button', { name: /My Certificates/i }));
    await waitFor(() => {
      expect(
        screen.getByTestId('eligibility-item-EE-ENR-2026-0106-assignments')
      ).toBeTruthy();
    });
    fireEvent.click(
      within(
        screen.getByTestId('eligibility-item-EE-ENR-2026-0106-assignments')
      ).getByRole('button', { name: /Go to Assignments/i })
    );

    await waitFor(() => {
      const assignmentsTab = screen.getByRole('tab', { name: /Assignments/i });
      expect(assignmentsTab.getAttribute('aria-selected')).toBe('true');
    });

    // Return to dashboard -> My Certificates and test 1-click "Continue Lesson" -> opens Course Player on Lesson tab
    fireEvent.click(screen.getByRole('button', { name: /Back to My Courses/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /My Certificates/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /My Certificates/i }));
    await waitFor(() => {
      expect(
        screen.getByTestId('eligibility-item-EE-ENR-2026-0106-lessons')
      ).toBeTruthy();
    });
    fireEvent.click(
      within(
        screen.getByTestId('eligibility-item-EE-ENR-2026-0106-lessons')
      ).getByRole('button', { name: /Continue Lesson/i })
    );

    await waitFor(() => {
      const lessonTab = screen.getByRole('tab', { name: /Lesson/i });
      expect(lessonTab.getAttribute('aria-selected')).toBe('true');
    });
  });

  it('flags expired enrolment validity with Check Access & Support action and preserves certificate records across JSON backup/restore', async () => {
    const dash = devPreviewStore.getStudentDashboard().dashboard;
    const caeCard = dash.enrolledCourses.find(
      (c) => c.enrollmentCode === 'EE-ENR-2026-0106'
    );
    expect(caeCard).toBeTruthy();

    devPreviewStore.setEnrollmentAccessValidity(
      caeCard!.enrollmentId,
      '2020-01-01T00:00:00.000Z'
    );

    render(<TestStudentPortalHarness />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /My Certificates/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /My Certificates/i }));

    await waitFor(() => {
      const enrolmentRow = screen.getByTestId(
        'eligibility-item-EE-ENR-2026-0106-enrolment_validity'
      );
      expect(enrolmentRow.textContent).toContain('Pending');
      expect(
        within(enrolmentRow).getByRole('button', {
          name: /Check Access & Support/i,
        })
      ).toBeTruthy();
    });

    fireEvent.click(
      within(
        screen.getByTestId(
          'eligibility-item-EE-ENR-2026-0106-enrolment_validity'
        )
      ).getByRole('button', { name: /Check Access & Support/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Student Account, Access Validity & Support/i)
      ).toBeTruthy();
    });

    // JSON backup/restore compatibility check
    const backup = serializeDevPreviewBackup();
    devPreviewStore.reset();
    devPreviewExamsStore.reset();
    importDevPreviewBackupFromJson(backup.json);
    devPreviewStore.reloadFromStorage();
    devPreviewExamsStore.reloadFromStorage();

    const restoredCerts = devPreviewExamsStore.listStudentCertificates();
    expect(
      restoredCerts.certificates.some(
        (c) => c.certificateNumber === 'EE-CERT-2026-00002'
      )
    ).toBe(true);
  });
});

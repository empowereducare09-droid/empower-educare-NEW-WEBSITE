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

function TestStudentHarness({
  initialPath = '/student',
}: {
  initialPath?: string;
}) {
  const [path, setPath] = useState(initialPath);
  return <StudentPortalPage currentPath={path} navigate={setPath} />;
}

describe('Section 5: Student Dashboard, Hybrid LMS, Controlled Video/Drive Materials, Assessments, Certificates & Student Account', () => {
  beforeEach(() => {
    clearInMemoryCsrfToken();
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

  it('renders unified Student Dashboard with courses, progress, resume learning, assessments, assignments, attendance, fees, certificates, notifications, and support', async () => {
    render(<TestStudentHarness />);

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Saurabh Pandey/i)).toBeTruthy();
    });

    // Core KPI cards & unified actionable overview strip
    expect(screen.getByText(/Active Enrolled Courses/i)).toBeTruthy();
    expect(screen.getByText(/Overall Course Progress/i)).toBeTruthy();
    expect(screen.getByText(/Batch Attendance/i)).toBeTruthy();
    expect(screen.getByText(/View Fee Receipts & Invoices/i)).toBeTruthy();

    const actionSummary = screen.getByLabelText(/Academic action summary/i);
    expect(within(actionSummary).getByText(/Upcoming Assessments/i)).toBeTruthy();
    expect(within(actionSummary).getByText(/Pending Assignments/i)).toBeTruthy();
    expect(within(actionSummary).getByText(/Certificates Issued/i)).toBeTruthy();
    expect(within(actionSummary).getByText(/Support & Account/i)).toBeTruthy();

    // Resume learning & official published notifications
    expect(screen.getByLabelText(/Resume Learning/i)).toBeTruthy();
    const noticesSection = screen.getByLabelText(/Official Notifications/i);
    expect(
      within(noticesSection).getByText(/Official Notifications & Notices/i)
    ).toBeTruthy();
    expect(within(noticesSection).getByText(/NTC-2026-0001/i)).toBeTruthy();
    expect(
      within(noticesSection).getByText(
        /Monthly Practical Lab Assessment Schedule Published/i
      )
    ).toBeTruthy();

    // Strict institutional policy: zero NSDC mentions anywhere
    expect(document.body.textContent ?? '').not.toMatch(/\bNSDC\b/i);
  });

  it('tracks YouTube Unlisted watch-threshold milestones (80% auto-complete) and links Course -> Module -> Lesson -> Material -> Assessment', async () => {
    render(<TestStudentHarness />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Continue Learning/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Continue Learning/i }));

    await waitFor(() => {
      expect(screen.getByTestId('course-completion-percent').textContent).toContain('25%');
    });

    // Linked Course Assessments inside curriculum & lesson stage
    const curriculum = screen.getByLabelText(/Course Curriculum/i);
    expect(within(curriculum).getByText(/Course Assessments/i)).toBeTruthy();
    expect(screen.getByText(/Linked Study Materials/i)).toBeTruthy();
    expect(screen.getByText(/Module \/ Course Assessment/i)).toBeTruthy();

    // Switch to AI Powered TallyPrime Ultimate where Lesson 1.1 is an uncompleted YouTube Unlisted VIDEO lesson (0%)
    const switcher = screen.getByLabelText(/Enrolled course switcher/i);
    fireEvent.click(
      within(switcher).getByRole('button', {
        name: /AI Powered TallyPrime Ultimate/i,
      })
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: /AI Powered TallyPrime Ultimate/i,
        })
      ).toBeTruthy();
      expect(screen.getByTestId('course-completion-percent').textContent).toContain('0%');
      expect(screen.getByTestId('video-watch-percent').textContent).toContain('0%');
    });

    // Honest hybrid video wording — no unbreakable DRM claim
    expect(screen.getByText(/not claimed as unbreakable DRM/i)).toBeTruthy();

    // Click 80% Threshold milestone -> auto-completes lesson 1.1 & updates course completion % from 0% to 50%
    fireEvent.click(screen.getByRole('button', { name: /80% Threshold/i }));

    await waitFor(() => {
      expect(screen.getByTestId('course-completion-percent').textContent).toContain('50%');
      expect(screen.getByText(/80% Watch Threshold Met/i)).toBeTruthy();
    });
  });

  it('presents controlled single-file Google Drive /preview study materials with version notes and blocks expired enrolments cleanly', async () => {
    render(<TestStudentHarness />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Continue Learning/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue Learning/i }));

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /View-Only Materials/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('tab', { name: /View-Only Materials/i }));

    await waitFor(() => {
      expect(screen.getByText(/MAT-2026-0003/i)).toBeTruthy();
    });

    // Scope inside MAT-2026-0003 card to verify Google Drive View-Only badge & Update Notes
    const matCard = screen
      .getByText(/MAT-2026-0003/i)
      .closest('div.rounded-lg') as HTMLElement;
    expect(
      within(matCard).getAllByText(/Google Drive View-Only/i).length
    ).toBeGreaterThanOrEqual(1);
    expect(within(matCard).getByText(/Update Notes:/i)).toBeTruthy();

    fireEvent.click(
      within(matCard).getByRole('button', { name: /Open View-Only Reader/i })
    );

    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /View-Only Material Reader/i })
      ).toBeTruthy();
      expect(
        screen.getByRole('button', { name: /Drive \/preview Frame/i })
      ).toBeTruthy();
    });

    // Honest controlled-access notice + controlled single-file /preview iframe
    const dialog = screen.getByRole('dialog', {
      name: /View-Only Material Reader/i,
    });
    expect(within(dialog).getByText(/not unbreakable DRM/i)).toBeTruthy();

    fireEvent.click(
      within(dialog).getByRole('button', { name: /Drive \/preview Frame/i })
    );

    const driveIframe = dialog.querySelector('iframe');
    expect(driveIframe).toBeTruthy();
    expect(driveIframe?.getAttribute('src')).toMatch(
      /^https:\/\/drive\.google\.com\/file\/d\/[a-zA-Z0-9_-]+\/preview$/
    );

    // Close viewer
    fireEvent.click(screen.getByLabelText(/Close material reader/i));

    // Verify access-expiry validation blocks both course player & DRM token
    const dash = devPreviewStore.getStudentDashboard().dashboard;
    const caeCard = dash.enrolledCourses.find((c) =>
      c.courseTitle.toLowerCase().includes('certified accounts executive')
    );
    expect(caeCard).toBeTruthy();

    const playerBefore = devPreviewStore.getStudentCoursePlayer(
      caeCard!.courseId,
      dash.student.studentId
    ).player;
    const mat3 = playerBefore.studyMaterials.find(
      (m) => m.materialCode === 'MAT-2026-0003'
    );
    expect(mat3).toBeTruthy();

    devPreviewStore.setEnrollmentAccessValidity(
      caeCard!.enrollmentId,
      '2020-01-01T00:00:00.000Z'
    );

    expect(() =>
      devPreviewStore.getStudentCoursePlayer(
        caeCard!.courseId,
        dash.student.studentId
      )
    ).toThrow(/ACCESS_EXPIRED/i);

    expect(() =>
      devPreviewStore.getDrmContentToken(mat3!.id, {
        studentId: dash.student.studentId,
        deviceFingerprint: 'test_device_expiry_check_1234',
        deviceLabel: 'Test Browser',
      })
    ).toThrow(/access expired on 2020-01-01/i);
  });

  it('supports assignment faculty feedback & RESUBMIT_REQUIRED resubmission, randomized MCQ exams without leaking answer keys, and ISO/MCA/MSME certificate eligibility checklist', async () => {
    const dash = devPreviewStore.getStudentDashboard().dashboard;
    const caeCard = dash.enrolledCourses.find((c) =>
      c.courseTitle.toLowerCase().includes('certified accounts executive')
    );
    expect(caeCard).toBeTruthy();

    const asn2 = devPreviewStore
      .getStudentCoursePlayer(caeCard!.courseId, dash.student.studentId)
      .player.assignments.find((a) => a.assignmentCode === 'ASN-2026-0002');
    expect(asn2).toBeTruthy();

    // Submit & mark ASN-2026-0002 as RESUBMIT_REQUIRED with faculty feedback
    const { submission } = devPreviewStore.submitStudentAssignment(
      asn2!.id,
      {
        submissionText:
          'Initial draft reconciliation summary with partial voucher notes.',
      },
      dash.student.studentId
    );
    devPreviewStore.gradeLmsSubmission(submission.id, {
      marksAwarded: 18,
      status: 'RESUBMIT_REQUIRED',
      facultyFeedback:
        'Please attach GSTR-2B mismatch ledger working and resubmit.',
    });

    render(<TestStudentHarness />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Continue Learning/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue Learning/i }));

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Assignments/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('tab', { name: /Assignments/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Faculty requested a revised submission/i)
      ).toBeTruthy();
      expect(
        screen.getByText(/Please attach GSTR-2B mismatch ledger working/i)
      ).toBeTruthy();
      expect(
        screen.getByRole('button', { name: /Resubmit Revised Solution/i })
      ).toBeTruthy();
    });

    // Resubmit revised solution
    const textarea = screen.getByLabelText(
      /Your Practical Solution \/ Answer Summary/i
    );
    fireEvent.change(textarea, {
      target: {
        value:
          'Revised GSTR-2B reconciliation with full ITC working and vendor follow-up notes.',
      },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Resubmit Revised Solution/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(
          /Assignment ASN-2026-0002 submitted for faculty evaluation/i
        )
      ).toBeTruthy();
    });

    // Verify exam attempt never leaks correctOptionIndex and supports randomized MCQs
    const exams = devPreviewExamsStore.listStudentExams().exams;
    const openExam = exams.find((e) => !e.isLocked && e.attemptsRemaining > 0);
    expect(openExam).toBeTruthy();

    const started = devPreviewExamsStore.startStudentExamAttempt(
      openExam!.assessmentId
    );
    expect(started.attempt.questions.length).toBeGreaterThan(0);
    for (const q of started.attempt.questions) {
      expect(
        'correctOptionIndex' in (q as unknown as Record<string, unknown>)
      ).toBe(false);
    }

    // Navigate back to dashboard -> Certificates tab -> verify eligibility checklist & ISO/MCA/MSME branding (no NSDC)
    fireEvent.click(screen.getByRole('button', { name: /Back to My Courses/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /My Certificates/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /My Certificates/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Certificate Eligibility Checklist/i)
      ).toBeTruthy();
      expect(screen.getByText(/ISO 9001:2015/i)).toBeTruthy();
      expect(screen.getByText(/EE-CERT-2026-00002/i)).toBeTruthy();
    });
    expect(document.body.textContent ?? '').not.toMatch(/\bNSDC\b/i);
  });

  it('manages Student Account (profile, validity, learning history, synced support tickets, password policy) and preserves state across JSON backup/restore', async () => {
    const dash = devPreviewStore.getStudentDashboard().dashboard;

    render(<TestStudentHarness />);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Account & Support/i })
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Account & Support/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Student Account, Access Validity & Support/i)
      ).toBeTruthy();
    });

    // 1. Update Student Profile City / Area
    const cityInput = screen.getByLabelText(/City \/ Area/i);
    fireEvent.change(cityInput, { target: { value: 'Lucknow' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save Profile$/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toBeTruthy();
    });

    // 2. Access Validity & Learning History subtabs render cleanly
    fireEvent.click(screen.getByRole('tab', { name: /Access Validity/i }));
    await waitFor(() => {
      expect(screen.getByText(/Access Valid Till/i)).toBeTruthy();
      expect(screen.getByText(/Certified Accounts Executive/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('tab', { name: /Learning History/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Unified Learning & Evaluation History/i)
      ).toBeTruthy();
    });

    // 3. Submit a Support Ticket and verify it syncs into Admin Student 360 support notes
    fireEvent.click(screen.getByRole('tab', { name: /Support Tickets/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/^Subject$/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/^Subject$/i), {
      target: { value: 'Need clarification on GSTR-3B practice case' },
    });
    fireEvent.change(screen.getByLabelText(/Describe Your Request/i), {
      target: {
        value:
          'Requesting faculty office-hour slot for Module 1 GSTR-3B filing doubt.',
      },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Submit Support Ticket/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Need clarification on GSTR-3B practice case/i)
      ).toBeTruthy();
    });

    const syncedNotes = devPreviewStore.listStudentSupportNotes(
      dash.student.studentId
    );
    expect(
      syncedNotes.some((n) =>
        n.subject.includes('Need clarification on GSTR-3B practice case')
      )
    ).toBe(true);

    // 4. Password & Security policy enforcement
    fireEvent.click(
      screen.getByRole('tab', { name: /Password & Security/i })
    );
    await waitFor(() => {
      expect(screen.getByLabelText(/Current Password/i)).toBeTruthy();
    });

    // Weak password rejected
    fireEvent.change(screen.getByLabelText(/Current Password/i), {
      target: { value: 'OldPass@2025' },
    });
    fireEvent.change(screen.getByLabelText(/^New Password$/i), {
      target: { value: 'weak' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), {
      target: { value: 'weak' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });

    // Strong policy-compliant password succeeds
    fireEvent.change(screen.getByLabelText(/^New Password$/i), {
      target: { value: 'Empower@2026Strong!' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), {
      target: { value: 'Empower@2026Strong!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Your Student Portal password has been updated cleanly/i)
      ).toBeTruthy();
    });

    // 5. JSON backup -> full reset -> JSON restore preserves all Section 5 mutations
    const backup = serializeDevPreviewBackup();
    devPreviewStore.reset();
    devPreviewExamsStore.reset();

    expect(
      devPreviewStore
        .listStudentSupportNotes(dash.student.studentId)
        .some((n) =>
          n.subject.includes('Need clarification on GSTR-3B practice case')
        )
    ).toBe(false);

    const restored = importDevPreviewBackupFromJson(backup.json);
    expect(restored.admissionsCount).toBeGreaterThan(0);
    devPreviewStore.reloadFromStorage();
    devPreviewExamsStore.reloadFromStorage();

    const { account: restoredAccount } =
      devPreviewStore.getStudentAccountSummary(dash.student.studentId);
    expect(restoredAccount.student.cityOrArea).toBe('Lucknow');
    expect(restoredAccount.security.lastPasswordChangedAt).toBeTruthy();
    expect(
      restoredAccount.supportTickets.some((t) =>
        t.subject.includes('Need clarification on GSTR-3B practice case')
      )
    ).toBe(true);
  });
});

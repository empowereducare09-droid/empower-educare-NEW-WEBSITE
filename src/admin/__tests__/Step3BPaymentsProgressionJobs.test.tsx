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
import { JobsPlacementPage } from '../../pages/JobsPlacementPage';
import { PayNowPage } from '../../pages/PayNowPage';
import { StudentPortalPage } from '../../pages/student/StudentPortalPage';
import { setStudentDevPreviewTestOverride } from '../../services/studentPortalService';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { clearInMemoryCsrfToken } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { devPreviewExamsStore } from '../services/devPreviewExamsStore';

function TestAdminFinanceHarness() {
  const [path, setPath] = useState('/admin/finance');
  return <AdminApp currentPath={path} navigate={setPath} />;
}

function TestStudentHarness() {
  const [path, setPath] = useState('/student');
  return <StudentPortalPage currentPath={path} navigate={setPath} />;
}

describe('Step 3B — Razorpay + Bank UPI QR Payment, Module Progression Lock, and /jobs Placement Cell', () => {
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

  it('supports Bank UPI QR and Razorpay checkout submission on /pay-now and Admin Finance verification into an official receipt', async () => {
    const nav = vi.fn();
    render(<PayNowPage navigate={nav} />);

    // Verify official Bank UPI QR details and Varanasi WhatsApp desk
    expect(screen.getAllByText(/empowereducare@hdfcbank/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/\+91 80812\s?11830/i).length).toBeGreaterThan(0);

    // Switch to Razorpay Gateway and confirm server-verified checkout session flow
    fireEvent.click(screen.getByTestId('payment-method-razorpay'));
    expect(screen.getByText(/Server-Verified Payment Guarantee/i)).toBeTruthy();
    fireEvent.click(screen.getByTestId('init-razorpay-checkout-btn'));
    expect(screen.getByText(/Checkout Reference Captured/i)).toBeTruthy();

    // Switch back to Bank UPI QR Code and submit a real UTR reference
    fireEvent.click(screen.getByTestId('payment-method-upi-qr'));
    fireEvent.change(screen.getByLabelText(/Student \/ Admission ID/i), {
      target: { value: 'EE-STU-2026-0201' },
    });
    fireEvent.change(screen.getByLabelText(/Student Full Name/i), {
      target: { value: 'Saurabh Pandey' },
    });
    fireEvent.change(screen.getByLabelText(/Registered Mobile/i), {
      target: { value: '9839011223' },
    });
    fireEvent.change(screen.getByLabelText(/Amount Paid/i), {
      target: { value: '2000' },
    });
    fireEvent.change(screen.getByLabelText(/Bank UPI UTR/i), {
      target: { value: 'UTR998877665544' },
    });

    fireEvent.click(screen.getByTestId('submit-fee-payment-btn'));

    const confirmation = await screen.findByTestId(
      'payment-submission-confirmation'
    );
    expect(confirmation.textContent).toContain('EE-PAY-');
    expect(confirmation.textContent).toContain('PENDING VERIFICATION');
    expect(confirmation.textContent).toContain('IST');
    expect(confirmation.textContent).toContain('UTR998877665544');

    cleanup();

    // Open Admin Finance -> Razorpay / UPI Queue tab and verify into an official receipt
    render(<TestAdminFinanceHarness />);
    const queueTab = await screen.findByTestId('finance-tab-payment-submissions');
    fireEvent.click(queueTab);

    await waitFor(() => {
      expect(screen.getByText(/UTR998877665544/i)).toBeTruthy();
    });

    const verifyButtons = screen.getAllByRole('button', {
      name: /Verify & Receipt/i,
    });
    fireEvent.click(verifyButtons[0]!);

    const dialog = await screen.findByRole('dialog', {
      name: /Verify Online Fee Payment Submission/i,
    });
    fireEvent.change(
      within(dialog).getByLabelText(/Bank Settlement \/ Verification Remark/i),
      { target: { value: 'Confirmed in HDFC Bank statement.' } }
    );
    fireEvent.click(within(dialog).getByTestId('confirm-verify-submission-btn'));

    // Official CourseFeeInvoiceModal opens immediately for the issued receipt
    await waitFor(() => {
      expect(screen.getByText(/issued official receipt RCP-/i)).toBeTruthy();
    });
  });

  it('enforces sequential module progression lock on Final Exam until practical assignment is submitted and syncs graded marks into Student 360', async () => {
    const studentId = '00000000-0000-4000-8000-000000000191';
    const caeFinalId = '00000000-0000-4000-8000-000000001c22';

    // 1. Before Module 2 assignment (ASN-2026-0002) is submitted, Final Exam is locked
    const initialExams = devPreviewExamsStore.listStudentExams(studentId);
    const caeFinalBefore = initialExams.exams.find(
      (e) => e.assessmentId === caeFinalId
    );
    expect(caeFinalBefore).toBeTruthy();
    expect(caeFinalBefore?.isLocked).toBe(true);
    expect(caeFinalBefore?.lockReason).toMatch(/Final Exam is locked/i);

    // Direct API attempt to start locked Final Exam is blocked
    expect(() =>
      devPreviewExamsStore.startStudentExamAttempt(caeFinalId, studentId)
    ).toThrow(/MODULE_PROGRESSION_LOCKED/i);

    // UI shows Locked state on Student Portal -> Online Exams & Results
    render(<TestStudentHarness />);
    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Saurabh Pandey/i)).toBeTruthy();
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Online Exams & Results/i })
    );

    const lockedCard = await screen.findByTestId(
      `student-exam-card-${caeFinalId}`
    );
    expect(within(lockedCard).getByTestId('exam-lock-reason')).toBeTruthy();
    const lockedBtn = within(lockedCard).getByRole('button', {
      name: /^Locked$/i,
    });
    expect((lockedBtn as HTMLButtonElement).disabled).toBe(true);

    // 2. Submit Module 2 practical assignment (ASN-2026-0002) -> Final Exam unlocks
    const asn2Id = '10000000-0000-4000-8000-000000000842';
    const submitted = devPreviewStore.submitStudentAssignment(
      asn2Id,
      {
        submissionText:
          'Reconciled GSTR-2B supplier invoices and calculated net cash ledger liability accurately.',
        attachmentRef: null,
      },
      studentId
    );

    const examsAfterSubmit = devPreviewExamsStore.listStudentExams(studentId);
    const caeFinalAfter = examsAfterSubmit.exams.find(
      (e) => e.assessmentId === caeFinalId
    );
    expect(caeFinalAfter?.isLocked).toBe(false);

    // 3. Admin LMS grades the submission -> Student 360° moduleExamRecordsJson updates
    devPreviewStore.gradeLmsSubmission(submitted.submission.id, {
      status: 'GRADED',
      marksAwarded: 46,
      facultyFeedback: 'Accurate GSTR-2B reconciliation and ITC breakdown.',
    });

    const student360 = devPreviewStore.getStudent360(studentId);
    const mod2Record = student360.profile.moduleExamRecordsJson.find(
      (r) => r.moduleNo === 2
    );
    expect(mod2Record).toBeTruthy();
    expect(mod2Record?.assignmentSubmitted).toBe(true);
    expect(mod2Record?.obtainedMarks).toBe(46);
    expect(mod2Record?.passed).toBe(true);
  });

  it('renders /jobs with Varanasi hiring drives, interactive readiness checklist, and syncs placement request into CRM and Student 360', async () => {
    const nav = vi.fn();
    render(<JobsPlacementPage navigate={nav} />);

    // Verify all 4 target Varanasi roles appear
    expect(screen.getAllByText(/Accounts Executive/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Tally \/ GST Operator/i).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/Back-Office \/ MIS Executive/i).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText(/Computer Operator/i).length).toBeGreaterThan(0);

    // Verify honest placement policy (no fake 100% job guarantee claim)
    expect(screen.getByText(/Honest, Skill-First Placement Assistance Policy/i)).toBeTruthy();

    // Toggle a readiness checklist item and confirm live score increases from 2/5 (40%) to 3/5 (60%)
    expect(screen.getByTestId('placement-readiness-score').textContent).toContain(
      '2/5 Ready (40%)'
    );
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[2]!);
    expect(screen.getByTestId('placement-readiness-score').textContent).toContain(
      '3/5 Ready (60%)'
    );

    // Submit Placement Assistance Request linked to existing student EE-STU-2026-0201
    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: 'Saurabh Pandey' },
    });
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
      target: { value: '9839011223' },
    });
    fireEvent.change(screen.getByLabelText(/Student \/ Admission ID/i), {
      target: { value: 'EE-STU-2026-0201' },
    });
    fireEvent.change(screen.getByLabelText(/Skills, Completed Course/i), {
      target: { value: 'Completed CAE with TallyPrime & GST practicals.' },
    });

    fireEvent.click(screen.getByTestId('submit-placement-request-btn'));

    const conf = await screen.findByTestId('placement-request-confirmation');
    expect(conf.textContent).toContain('EE-LD-');
    expect(conf.textContent).toContain('Student 360° Placement Register');

    // Confirm CRM lead created with source CAREER_PLACEMENT_CELL
    const crmLeads = devPreviewStore.listCrmLeads({ search: 'Saurabh Pandey' });
    const placementLead = crmLeads.items.find(
      (l) => l.source === 'CAREER_PLACEMENT_CELL'
    );
    expect(placementLead).toBeTruthy();
    expect(placementLead?.priority).toBe('HIGH');

    // Confirm Student 360° Job Placement status synced
    const student360 = devPreviewStore.getStudent360(
      '00000000-0000-4000-8000-000000000191'
    );
    expect(student360.profile.placementDetails?.status).toBe('INTERVIEWING');
    expect(student360.profile.placementDetails?.jobRole).toBe(
      'Accounts Executive'
    );
  });
});

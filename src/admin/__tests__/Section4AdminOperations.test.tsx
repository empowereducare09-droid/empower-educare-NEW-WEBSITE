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
import { AdminApp } from '../AdminApp';
import * as AdminAuthContextModule from '../context/AdminAuthContext';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { AdminAuditLogsPage } from '../pages/AdminAuditLogsPage';
import { clearInMemoryCsrfToken } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { devPreviewExamsStore } from '../services/devPreviewExamsStore';
import {
  importDevPreviewBackupFromJson,
  serializeDevPreviewBackup,
} from '../services/devPreviewPersistence';
import {
  buildSafeCsvContent,
  sanitizeCsvCell,
} from '../services/section4Governance';
import type { AuthenticatedAdminUser } from '../types';

function TestAdminHarness({ initialPath }: { initialPath: string }) {
  const [path, setPath] = useState(initialPath);
  return <AdminApp currentPath={path} navigate={setPath} />;
}

describe('Section 4 Admin Operations: Student 360°, Transfers, Payment Links, Expenses, Faculty Attendance, Cert Correction & Controlled Reports', () => {
  beforeEach(() => {
    clearInMemoryCsrfToken();
    devPreviewStore.reset();
    devPreviewExamsStore.reset();
    setAdminDevPreviewTestOverride(true);
  });

  afterEach(() => {
    setAdminDevPreviewTestOverride(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('supports Student 360° tabs, duplicate-protected Course Transfer/Upgrade, and Support Ticket creation/resolution', async () => {
    render(<TestAdminHarness initialPath="/admin/students" />);

    const viewButtons = await screen.findAllByRole('button', {
      name: /View 360/i,
    });
    expect(viewButtons.length).toBeGreaterThan(0);
    fireEvent.click(viewButtons[0]!);

    const drawer = await screen.findByRole('dialog', {
      name: /Student 360 Profile/i,
    });

    // Verify Student 360° section filter tabs exist and default to All 360°
    expect(within(drawer).getByTestId('student-360-tab-all')).toBeTruthy();
    expect(
      within(drawer).getByTestId('student-360-tab-enrollments')
    ).toBeTruthy();
    expect(within(drawer).getByTestId('student-360-tab-support')).toBeTruthy();

    // Open Course Transfer / Upgrade form
    fireEvent.click(within(drawer).getByTestId('toggle-course-transfer-btn'));
    const transferForm = within(drawer).getByTestId('course-transfer-form');
    const reasonInput = within(transferForm).getByLabelText(
      /Transfer \/ Upgrade Reason/i
    );
    fireEvent.change(reasonInput, {
      target: {
        value: 'Upgraded to advanced accounting track after academic counseling',
      },
    });
    fireEvent.click(
      within(transferForm).getByTestId('confirm-course-transfer-btn')
    );

    await waitFor(() => {
      expect(
        within(drawer).getByText(/online\/classroom fee separation preserved/i)
      ).toBeTruthy();
    });

    // Switch to Support & Notes tab and create + resolve a support ticket
    fireEvent.click(within(drawer).getByTestId('student-360-tab-support'));
    const supportSection = within(drawer).getByTestId(
      'student-360-support-section'
    );
    fireEvent.change(
      within(supportSection).getByLabelText(/Support ticket subject/i),
      { target: { value: 'LMS Drive viewer orientation' } }
    );
    fireEvent.change(
      within(supportSection).getByLabelText(/Support ticket message/i),
      {
        target: {
          value: 'Learner requested walkthrough for zero-forward study PDFs.',
        },
      }
    );
    fireEvent.click(within(supportSection).getByTestId('add-support-note-btn'));

    await waitFor(() => {
      expect(
        within(supportSection).getByText('LMS Drive viewer orientation')
      ).toBeTruthy();
    });

    const resolveBtns = within(supportSection).getAllByRole('button', {
      name: /^Resolve$/i,
    });
    fireEvent.click(resolveBtns[0]!);

    await waitFor(() => {
      expect(within(supportSection).getByText(/marked Resolved/i)).toBeTruthy();
    });
  });

  it('enforces strict Payment Link expiry, redeems active links to official receipts, and supports Monthly Expense Summary & Voucher Attachment', async () => {
    const plans = devPreviewStore.listFeePlans({ page: 1, pageSize: 50 }).items;
    const planWithDue = plans.find((p) => p.balanceDueInr > 0) ?? plans[0]!;
    const expiredLink = devPreviewStore.createPaymentLink({
      feePlanId: planWithDue.id,
      amountInr: Math.min(500, planWithDue.balanceDueInr || 500),
      installmentLabel: 'Expired Demo Installment',
      expiresAtIso: '2025-01-01T00:00:00.000Z',
    });

    expect(() => devPreviewStore.redeemPaymentLink(expiredLink.id)).toThrow(
      /expired/i
    );

    render(<TestAdminHarness initialPath="/admin/finance?tab=payment_links" />);

    const panel = await screen.findByTestId('payment-links-panel');
    const expiredRow = within(panel).getByTestId(
      `payment-link-row-${expiredLink.linkCode}`
    );
    expect(within(expiredRow).getByText('EXPIRED')).toBeTruthy();
    expect(within(expiredRow).getByText(/Expired \(Locked\)/i)).toBeTruthy();

    // Generate a fresh active payment link via UI
    fireEvent.change(within(panel).getByLabelText(/Amount \(INR\)/i), {
      target: { value: '500' },
    });
    fireEvent.change(within(panel).getByLabelText(/Expiry \(Hours\)/i), {
      target: { value: '48' },
    });
    fireEvent.click(within(panel).getByTestId('create-payment-link-btn'));

    await waitFor(() => {
      expect(within(panel).getByText(/Payment link EE-PAY-/i)).toBeTruthy();
    });

    const redeemButtons = within(panel).getAllByRole('button', {
      name: /Redeem & Receipt/i,
    });
    fireEvent.click(redeemButtons[0]!);

    await waitFor(() => {
      expect(within(panel).getByText(/Official receipt/i)).toBeTruthy();
    });

    // Switch to Office Expenses tab: verify Monthly Summary + Voucher Attachment
    fireEvent.click(screen.getByRole('tab', { name: /Office Expenses/i }));
    const expenseSummary = await screen.findByTestId('monthly-expense-summary');
    expect(within(expenseSummary).getByText(/Approved Total/i)).toBeTruthy();
    expect(within(expenseSummary).getByText(/Pending Approval/i)).toBeTruthy();

    const firstExp = devPreviewStore.listOfficeExpenses({
      page: 1,
      pageSize: 50,
    }).items[0]!;
    fireEvent.click(
      screen.getByTestId(`attach-voucher-${firstExp.expenseNumber}`)
    );

    const voucherDialog = await screen.findByRole('dialog', {
      name: /Attach Expense Voucher URL/i,
    });
    fireEvent.change(
      within(voucherDialog).getByLabelText(/Verified Voucher/i),
      {
        target: {
          value: 'https://drive.google.com/file/d/voucher123/preview',
        },
      }
    );
    fireEvent.click(within(voucherDialog).getByTestId('save-voucher-url-btn'));

    await waitFor(() => {
      expect(
        screen.getByText(/Voucher attachment linked to expense/i)
      ).toBeTruthy();
    });
  });

  it('records Faculty Daily Attendance and exports formula-safe Attendance CSV in AdminAcademicsPage', async () => {
    render(<TestAdminHarness initialPath="/admin/academics" />);

    const attTab = await screen.findByRole('tab', {
      name: /Daily Attendance/i,
    });
    fireEvent.click(attTab);

    const facultySection = await screen.findByTestId(
      'faculty-attendance-section'
    );
    fireEvent.change(
      within(facultySection).getByLabelText(/Classroom \/ Lab/i),
      {
        target: { value: 'Lab 02 · Nichibagh' },
      }
    );
    fireEvent.change(
      within(facultySection).getByLabelText(/Faculty attendance remarks/i),
      { target: { value: 'Supervised Tally & GST practical session' } }
    );
    fireEvent.click(
      within(facultySection).getByTestId('mark-faculty-attendance-btn')
    );

    await waitFor(() => {
      expect(
        within(facultySection).getByText(/Faculty attendance saved/i)
      ).toBeTruthy();
      expect(
        within(facultySection).getByText(/Lab 02 · Nichibagh/i)
      ).toBeTruthy();
    });

    fireEvent.click(
      within(facultySection).getByTestId('export-attendance-csv-btn')
    );
    await waitFor(() => {
      expect(
        within(facultySection).getByText(
          /formula-safe CSV logged to audit trail/i
        )
      ).toBeTruthy();
    });
  });

  it('supports Certificate Correction & Reissue (revoking original and issuing replacement) in AdminExamsCertificatesPage', async () => {
    render(<TestAdminHarness initialPath="/admin/exams" />);

    const validCert = devPreviewExamsStore
      .listCertificates({})
      .certificates.find((c) => c.status === 'VALID');
    expect(validCert).toBeTruthy();

    const correctBtn = await screen.findByTestId(
      `correct-cert-${validCert!.certificateNumber}`
    );
    fireEvent.click(correctBtn);

    const dialog = await screen.findByRole('dialog', {
      name: /Correct and Reissue Official Certificate/i,
    });
    fireEvent.change(
      within(dialog).getByLabelText(/Corrected Student Name/i),
      {
        target: { value: `${validCert!.studentName} Verified` },
      }
    );
    fireEvent.change(
      within(dialog).getByLabelText(/Official Correction Reason/i),
      {
        target: {
          value: 'Spelling verified against original admission ledger record',
        },
      }
    );
    fireEvent.click(
      within(dialog).getByRole('button', {
        name: /Confirm Correction & Reissue/i,
      })
    );

    await waitFor(() => {
      const updated = devPreviewExamsStore.listCertificates({}).certificates;
      const revokedOrig = updated.find((c) => c.id === validCert!.id);
      const reissued = updated.find(
        (c) =>
          c.id !== validCert!.id &&
          c.status === 'VALID' &&
          c.studentName === `${validCert!.studentName} Verified`
      );
      expect(revokedOrig?.status).toBe('REVOKED');
      expect(reissued).toBeTruthy();
    });
  });

  it('enforces RBAC permission filtering and CSV formula neutralization in Controlled Reports & Export', async () => {
    // 1. Formula injection neutralization unit check
    expect(sanitizeCsvCell("=CMD|' /C calc'!A0")).toBe(
      `"'=CMD|' /C calc'!A0"`
    );
    expect(sanitizeCsvCell('+SUM(A1:A5)')).toBe(`"'+SUM(A1:A5)"`);
    const safeCsv = buildSafeCsvContent(
      ['Name', 'Formula'],
      [['Aarav', '=1+1']]
    );
    expect(safeCsv).toContain(`"'=1+1"`);

    // 2. VIEWER without reports.export cannot export and only sees permitted datasets
    const viewerUser: AuthenticatedAdminUser = {
      id: 'viewer-1',
      email: 'viewer@empowereducare.com',
      displayName: 'Read-Only Viewer',
      status: 'active',
      mfaEnrolled: true,
      roles: ['VIEWER'],
      permissions: ['audit.view', 'crm.leads.view'],
    };

    const authSpy = vi.spyOn(AdminAuthContextModule, 'useAdminAuth').mockReturnValue({
      status: 'authenticated',
      isDevPreview: true,
      sessionState: 'active',
      sessionId: 'sess-viewer',
      mfaVerifiedAt: '2026-11-27T00:00:00.000Z',
      user: viewerUser,
      sessionExpiredNotice: null,
      backendUnavailableError: null,
      refreshSession: async () => {},
      signInWithEmailPassword: async () => ({
        authenticated: true,
        mfaRequired: false,
        sessionState: 'active',
        user: viewerUser,
      }),
      completeMfaEnrollment: async () => ({
        authenticated: true,
        mfaEnrolled: true,
        recoveryCodes: [],
        sessionState: 'active',
        user: viewerUser,
      }),
      verifyMfa: async () => {},
      logout: async () => {},
      clearNotices: () => {},
      hasPermission: (p) => viewerUser.permissions.includes(p),
      hasAnyPermission: (ps) =>
        ps.some((p) => viewerUser.permissions.includes(p)),
      hasRole: (r) => viewerUser.roles.includes(r),
    });

    const { unmount } = render(<AdminAuditLogsPage />);

    fireEvent.click(screen.getByTestId('tab-controlled-reports'));
    const panel = await screen.findByTestId('controlled-reports-panel');

    expect(
      within(panel).getByTestId('report-card-crm_leads_report')
    ).toBeTruthy();
    expect(
      within(panel).queryByTestId('report-card-fee_collections_receipts')
    ).toBeNull();
    expect(
      within(panel).getByText(/Export Restricted \(Read-Only\)/i)
    ).toBeTruthy();
    const viewerExportBtn = within(panel).getByTestId(
      'export-report-crm_leads_report'
    ) as HTMLButtonElement;
    expect(viewerExportBtn.disabled).toBe(true);

    unmount();
    authSpy.mockRestore();

    // 3. OWNER with reports.export can export and logs immutable audit entry
    render(<TestAdminHarness initialPath="/admin/audit-logs" />);
    fireEvent.click(await screen.findByTestId('tab-controlled-reports'));
    const ownerPanel = await screen.findByTestId('controlled-reports-panel');
    expect(
      within(ownerPanel).getByTestId('report-card-fee_collections_receipts')
    ).toBeTruthy();
    fireEvent.click(
      within(ownerPanel).getByTestId('export-report-fee_collections_receipts')
    );

    await waitFor(() => {
      expect(
        within(ownerPanel).getByText(
          /with CSV formula neutralization and immutable audit trail/i
        )
      ).toBeTruthy();
    });

    const auditLogs = devPreviewStore.listAuditLogs({
      page: 1,
      pageSize: 20,
      action: 'reports.exported',
    });
    expect(auditLogs.items.length).toBeGreaterThan(0);
    expect(auditLogs.items[0]?.resourceId).toBe('fee_collections_receipts');
  });

  it('preserves Section 4 payment links, course transfers, support notes, and faculty attendance across JSON backup and restore', () => {
    const plan = devPreviewStore.listFeePlans({ page: 1, pageSize: 50 })
      .items[0]!;
    const link = devPreviewStore.createPaymentLink({
      feePlanId: plan.id,
      amountInr: 400,
      installmentLabel: 'Backup Roundtrip Installment',
      expiresInHours: 72,
    });
    const student = devPreviewStore.listStudents({ page: 1, pageSize: 5 })
      .items[0]!;
    const note = devPreviewStore.createStudentSupportNote({
      studentId: student.id,
      category: 'COUNSELOR_NOTE',
      subject: 'Backup Verification Note',
      message: 'Verified roundtrip persistence for student support notes.',
    });
    const staff = devPreviewStore.listHrStaff()[0]!;
    const fac = devPreviewStore.markFacultyAttendance({
      date: '2026-11-28',
      staffId: staff.id,
      status: 'PRESENT',
      classroomName: 'Lab 01',
    });

    const backup = serializeDevPreviewBackup();
    devPreviewStore.reset();
    expect(
      devPreviewStore.listPaymentLinks().some((l) => l.linkCode === link.linkCode)
    ).toBe(false);

    const summary = importDevPreviewBackupFromJson(backup.json);
    expect(summary.studentsCount).toBeGreaterThan(0);
    devPreviewStore.reloadFromStorage();

    expect(
      devPreviewStore.listPaymentLinks().some((l) => l.linkCode === link.linkCode)
    ).toBe(true);
    expect(
      devPreviewStore
        .listStudentSupportNotes(student.id)
        .some((n) => n.id === note.id)
    ).toBe(true);
    expect(
      devPreviewStore
        .listFacultyAttendance('2026-11-28')
        .some((f) => f.id === fac.id)
    ).toBe(true);
  });
});

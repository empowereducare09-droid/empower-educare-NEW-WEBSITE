// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { devPreviewStore } from '../services/devPreviewData';
import {
  importDevPreviewBackupFromJson,
  serializeDevPreviewBackup,
} from '../services/devPreviewPersistence';
import type { FeePaymentReceiptDto, StudentFeePlanDto } from '../types';
import { CourseFeeInvoiceModal } from '../../components/finance/CourseFeeInvoiceModal';
import { PayNowPage } from '../../pages/PayNowPage';
import {
  buildInstallmentScheduleForPublicPlan,
  buildProvisionalPublicReceipt,
  computeReceiptVerificationCode,
  deriveInstallmentSummaryFromFeePlan,
} from '../../utils/feeReceiptBuilder';

const HISTORICAL_INSTALLMENT_PLAN: StudentFeePlanDto = {
  id: 'fp-hist-inst-001',
  enrollmentId: 'enr-hist-001',
  enrollmentCode: 'EE-ENR-2026-0042',
  studentId: 'stu-hist-001',
  studentCode: 'EE-STU-2026-0042',
  studentName: 'Priya Srivastava',
  courseId: 'cae-certified-accounting-executive',
  courseTitle: 'CAE (Certified Accounting Executive)',
  onlineFeeInr: 4500,
  optionalClassroomOpted: true,
  optionalClassroomFeeInr: 3000,
  grossFeeInr: 7500,
  discountInr: 500,
  netPayableInr: 7000,
  paidAmountInr: 4000,
  balanceDueInr: 3000,
  planType: 'INSTALLMENT',
  status: 'PARTIAL',
  notes: '3-installment scholarship plan',
  installments: [
    {
      id: 'inst-1',
      feePlanId: 'fp-hist-inst-001',
      installmentNumber: 1,
      dueDate: '2026-10-05',
      amountInr: 2500,
      paidAmountInr: 2500,
      remainingAmountInr: 0,
      status: 'PAID',
      remarks: '1st installment paid',
      createdAt: '2026-10-01T08:00:00.000Z',
      updatedAt: '2026-10-04T10:00:00.000Z',
    },
    {
      id: 'inst-2',
      feePlanId: 'fp-hist-inst-001',
      installmentNumber: 2,
      dueDate: '2026-11-05',
      amountInr: 2500,
      paidAmountInr: 1500,
      remainingAmountInr: 1000,
      status: 'DUE',
      remarks: 'Partial 2nd installment',
      createdAt: '2026-10-01T08:00:00.000Z',
      updatedAt: '2026-11-06T09:15:00.000Z',
    },
    {
      id: 'inst-3',
      feePlanId: 'fp-hist-inst-001',
      installmentNumber: 3,
      dueDate: '2026-12-05',
      amountInr: 2000,
      paidAmountInr: 0,
      remainingAmountInr: 2000,
      status: 'UPCOMING',
      remarks: 'Final installment',
      createdAt: '2026-10-01T08:00:00.000Z',
      updatedAt: '2026-10-01T08:00:00.000Z',
    },
  ],
  createdAt: '2026-10-01T08:00:00.000Z',
  updatedAt: '2026-11-06T09:15:00.000Z',
};

const HISTORICAL_PARTIAL_RECEIPT: FeePaymentReceiptDto = {
  id: 'rcp-hist-002',
  receiptNumber: 'RCP-2026-00001',
  feePlanId: 'fp-hist-inst-001',
  installmentId: 'inst-2',
  studentId: 'stu-hist-001',
  studentCode: 'EE-STU-2026-0042',
  studentName: 'Priya Srivastava',
  courseTitle: 'CAE (Certified Accounting Executive)',
  feeComponent: 'COMBINED',
  amountInr: 1500,
  paymentMode: 'UPI',
  transactionRef: 'UTR202611060915',
  bankName: 'HDFC Bank',
  depositDate: '2026-11-06',
  paymentDate: '2026-11-06T09:15:00.000Z',
  remarks: 'Partial settlement of 2nd installment',
  recordedBy: 'admin-01',
  recordedByLabel: 'Ashish Verma (Director)',
  refundedAmountInr: 0,
  isVoided: false,
  voidReason: null,
  supersededByReceiptNumber: null,
  replacesReceiptNumber: null,
  createdAt: '2026-11-06T09:15:00.000Z',
};

describe('Official Student Fee Receipt & Installment Plan System', () => {
  beforeEach(() => {
    setAdminDevPreviewTestOverride(true);
    devPreviewStore.reset();
  });

  afterEach(() => {
    cleanup();
    setAdminDevPreviewTestOverride(false);
    vi.restoreAllMocks();
  });

  it('derives accurate Installment Plan & Schedule details for partial installment payments', () => {
    const summary = deriveInstallmentSummaryFromFeePlan(
      HISTORICAL_INSTALLMENT_PLAN,
      HISTORICAL_PARTIAL_RECEIPT
    );

    expect(summary.isInstallmentPlan).toBe(true);
    expect(summary.paymentPlanType).toBe('Installments');
    expect(summary.totalInstallments).toBe(3);
    expect(summary.currentInstallmentNumber).toBe(2);
    expect(summary.currentInstallmentLabel).toBe('Installment 2 of 3');
    expect(summary.dueDate).toBe('2026-11-05');
    expect(summary.paidDate).toBe('2026-11-06');
    expect(summary.amountPaidTowardsInstallmentInr).toBe(1500);
    expect(summary.remainingInCurrentInstallmentInr).toBe(1000);
    expect(summary.nextDueDate).toBe('2026-11-05');
    expect(summary.nextDueAmountInr).toBe(1000);
    expect(summary.schedule).toHaveLength(3);
  });

  it('renders print-ready Official Fee Receipt with ISO/IAF/MCA/MSME branding, Installment Schedule, QR Verification, and strictly ZERO NSDC', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    render(
      <CourseFeeInvoiceModal
        receipt={HISTORICAL_PARTIAL_RECEIPT}
        feePlan={HISTORICAL_INSTALLMENT_PLAN}
        student={{
          id: 'stu-hist-001',
          studentCode: 'EE-STU-2026-0042',
          fullName: 'Priya Srivastava',
          mobile: '+91 9839001122',
          email: 'priya.srivastava@example.com',
          dateOfBirth: null,
          cityOrArea: 'Lanka, Varanasi',
          qualification: 'B.Com',
          status: 'ACTIVE',
          guardianName: 'Ramesh Srivastava',
          guardianMobile: null,
          enrollmentCount: 1,
          totalNetPayableInr: 7000,
          totalPaidInr: 4000,
          totalBalanceDueInr: 3000,
          createdAt: '2026-10-01T08:00:00.000Z',
          updatedAt: '2026-11-06T09:15:00.000Z',
        }}
        studentEmail="priya.srivastava@example.com"
        batchName="Morning Batch (08:30 AM – 10:30 AM)"
        allowAdminLookup={false}
        onClose={vi.fn()}
      />
    );

    const sheet = screen.getByTestId('official-fee-receipt-sheet');
    const text = sheet.textContent ?? '';

    // Brand identity & institutional compliance
    expect(text).toContain('EMPOWER EDUCARE INDIA PVT. LTD.');
    expect(text).toContain('Nichibagh, Varanasi');
    expect(text).toContain('ISO 9001:2015');
    expect(text).toContain('IAF');
    expect(text).toContain('MCA');
    expect(text).toContain('MSME');
    expect(text.toUpperCase()).not.toContain('NSDC');

    // Student & Course details
    expect(text).toContain('RCP-2026-00001');
    expect(text).toContain('Priya Srivastava');
    expect(text).toContain('priya.srivastava@example.com');
    expect(text).toContain('Morning Batch (08:30 AM – 10:30 AM)');
    expect(text).toContain('CAE (Certified Accounting Executive)');
    expect(text).toContain('UTR202611060915');

    // Installment Plan & Schedule section
    const instSection = screen.getByTestId('receipt-installment-section');
    const instText = instSection.textContent ?? '';
    expect(instText).toContain('Installment Plan & Schedule Details');
    expect(instText).toContain('Installment 2 of 3');
    expect(instText).toContain('2026-11-05');
    expect(instText).toContain('₹1,500');
    expect(instText).toContain('₹1,000');

    // Deterministic Verification Code & Authorized Signatory
    const expectedCode = computeReceiptVerificationCode(
      'RCP-2026-00001',
      'EE-STU-2026-0042',
      1500
    );
    expect(screen.getByTestId('receipt-verification-code').textContent).toBe(
      expectedCode
    );
    expect(text).toContain('Ashish Verma');

    // Print button triggers isolated print cleanly
    fireEvent.click(screen.getByRole('button', { name: /Print Receipt/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it('builds valid public provisional receipts & installment schedules for /admissions and /pay-now', () => {
    const schedule = buildInstallmentScheduleForPublicPlan(
      6000,
      2000,
      'THREE_INSTALLMENTS',
      '2026-11-28'
    );
    expect(schedule.isInstallmentPlan).toBe(true);
    expect(schedule.totalInstallments).toBe(3);
    expect(schedule.currentInstallmentLabel).toBe('Installment 1 of 3');
    expect(schedule.amountPaidTowardsInstallmentInr).toBe(2000);
    expect(schedule.remainingInCurrentInstallmentInr).toBe(0);
    expect(schedule.nextDueAmountInr).toBe(2000);
    expect(schedule.schedule).toHaveLength(3);

    const bundle = buildProvisionalPublicReceipt({
      referenceId: 'ADM-2026-7788',
      studentName: 'Ankit Verma',
      studentCode: 'EE-STU-2026-7788',
      studentMobile: '+91 9839112233',
      studentEmail: 'ankit@example.com',
      guardianName: 'Suresh Verma',
      batchName: 'Evening Batch (04:00 PM – 06:00 PM)',
      courseSlug: 'cae-certified-accounting-executive',
      courseTitle: 'CAE (Certified Accounting Executive)',
      onlineFeeInr: 6000,
      amountPaidNowInr: 2000,
      paymentMode: 'UPI',
      transactionRef: 'UTR778899001122',
      paymentDateIso: '2026-11-28T10:00:00.000Z',
      installmentOption: 'THREE_INSTALLMENTS',
      statusLabel: 'INSTALLMENT PAID',
    });

    expect(bundle.receipt.receiptNumber).toMatch(/^EE-RCP-\d{4}-\d{4}$/);
    expect(bundle.feePlan.balanceDueInr).toBe(4000);
    expect(bundle.installmentSummary.totalInstallments).toBe(3);
  });

  it('shows View / Print Fee Receipt card immediately after /pay-now submission and opens Official Receipt with Installment Schedule', async () => {
    render(<PayNowPage navigate={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/Student Full Name/i), {
      target: { value: 'Rohan Mishra' },
    });
    fireEvent.change(screen.getByLabelText(/Registered Mobile/i), {
      target: { value: '9839223344' },
    });
    fireEvent.change(screen.getByLabelText(/Payment Plan Type/i), {
      target: { value: 'TWO_INSTALLMENTS' },
    });
    fireEvent.change(screen.getByLabelText(/Bank UPI UTR/i), {
      target: { value: '432198765401' },
    });

    fireEvent.click(screen.getByTestId('submit-fee-payment-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('paynow-official-receipt-card')).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId('paynow-view-print-receipt-btn'));

    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /Fee Payment Receipt/i })
      ).toBeTruthy();
    });

    expect(screen.getByTestId('receipt-installment-section')).toBeTruthy();
    expect(
      screen.getByTestId('official-fee-receipt-sheet').textContent
    ).toContain('Rohan Mishra');
    expect(
      screen.getByTestId('official-fee-receipt-sheet').textContent
    ).toContain('Installment 1 of 2');
  });

  it('preserves all existing fee receipts and plans across JSON backup and restore', () => {
    const beforeReceipts = devPreviewStore.listFeeReceipts({}).items;
    const beforePlans = devPreviewStore.listFeePlans({}).items;
    expect(beforeReceipts.length).toBeGreaterThan(0);
    expect(beforePlans.length).toBeGreaterThan(0);

    const backup = serializeDevPreviewBackup();
    devPreviewStore.reset();
    const restoreSummary = importDevPreviewBackupFromJson(backup.json);
    expect(restoreSummary.coursesCount).toBeGreaterThanOrEqual(0);
    devPreviewStore.reloadFromStorage();

    const afterReceipts = devPreviewStore.listFeeReceipts({}).items;
    const afterPlans = devPreviewStore.listFeePlans({}).items;
    expect(afterReceipts.length).toBe(beforeReceipts.length);
    expect(afterPlans.length).toBe(beforePlans.length);
  });
});

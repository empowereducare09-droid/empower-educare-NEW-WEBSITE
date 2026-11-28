// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseFeeInvoiceModal } from '../../components/finance/CourseFeeInvoiceModal';
import {
  amountToIndianWords,
  buildWhatsAppReceiptShareUrl,
  deriveAcademicSession,
  deriveInvoiceReference,
  sanitizeIndianMobileForWhatsApp,
} from '../../utils/pdfExport';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { devPreviewStore } from '../services/devPreviewData';
import type { FeePaymentReceiptDto, StudentFeePlanDto } from '../types';

const SAMPLE_RECEIPT: FeePaymentReceiptDto = {
  id: 'rcp-test-001',
  receiptNumber: 'RCP-2026-00099',
  feePlanId: 'fp-test-001',
  installmentId: null,
  studentId: '10000000-0000-4000-8000-000000000401',
  studentCode: 'EE-STU-2026-0201',
  studentName: 'Saurabh Pandey',
  courseTitle: 'AI Powered ADCA',
  feeComponent: 'COMBINED',
  amountInr: 4999,
  paymentMode: 'UPI',
  transactionRef: 'UTR9988776655',
  bankName: 'State Bank of India',
  depositDate: '2026-11-24',
  paymentDate: '2026-11-24',
  remarks: 'Online course fee paid in full',
  recordedBy: '00000000-0000-4000-8000-000000000001',
  recordedByLabel: 'Ashish Verma (Director)',
  refundedAmountInr: 0,
  isVoided: false,
  voidReason: null,
  supersededByReceiptNumber: null,
  replacesReceiptNumber: null,
  createdAt: '2026-11-24T06:30:00.000Z',
};

const SAMPLE_FEE_PLAN: StudentFeePlanDto = {
  id: 'fp-test-001',
  enrollmentId: 'enr-test-001',
  enrollmentCode: 'EE-ENR-2026-0106',
  studentId: '10000000-0000-4000-8000-000000000401',
  studentCode: 'EE-STU-2026-0201',
  studentName: 'Saurabh Pandey',
  courseId: 'ai-powered-adca',
  courseTitle: 'AI Powered ADCA',
  onlineFeeInr: 4999,
  optionalClassroomOpted: false,
  optionalClassroomFeeInr: 0,
  grossFeeInr: 5499,
  discountInr: 500,
  netPayableInr: 4999,
  paidAmountInr: 4999,
  balanceDueInr: 0,
  planType: 'FULL',
  status: 'PAID',
  notes: null,
  installments: [],
  createdAt: '2026-11-24T06:00:00.000Z',
  updatedAt: '2026-11-24T06:30:00.000Z',
};

describe('PDF Export Utilities, Course Fee Invoice Modal & Admin Users Dev Preview Flow', () => {
  beforeEach(() => {
    setAdminDevPreviewTestOverride(false);
    devPreviewStore.reset();
  });

  afterEach(() => {
    cleanup();
    setAdminDevPreviewTestOverride(false);
    vi.restoreAllMocks();
  });

  describe('Indian Currency Words, Invoice Reference & WhatsApp Receipt URL Helpers', () => {
    it('converts INR amounts to Indian numbering words accurately', () => {
      expect(amountToIndianWords(0)).toBe('RUPEES ZERO ONLY');
      expect(amountToIndianWords(4999)).toBe(
        'RUPEES FOUR THOUSAND NINE HUNDRED NINETY NINE ONLY'
      );
      expect(amountToIndianWords(125450)).toBe(
        'RUPEES ONE LAKH TWENTY FIVE THOUSAND FOUR HUNDRED FIFTY ONLY'
      );
    });

    it('derives academic session, invoice reference, and formatted WhatsApp receipt URL', () => {
      expect(deriveAcademicSession('2026-11-24')).toBe('2026-27');
      expect(deriveAcademicSession('2026-02-15')).toBe('2025-26');
      expect(deriveInvoiceReference('RCP-2026-00099')).toBe('EE/INV/2026/00099');
      expect(sanitizeIndianMobileForWhatsApp('+91 98391-23401')).toBe('919839123401');
      expect(sanitizeIndianMobileForWhatsApp('9839123401')).toBe('919839123401');

      const waUrl = buildWhatsAppReceiptShareUrl({
        receiptNumber: 'RCP-2026-00099',
        studentName: 'Saurabh Pandey',
        studentCode: 'EE-STU-2026-0201',
        studentMobile: '9839123401',
        courseTitle: 'AI Powered ADCA',
        amountPaidInr: 4999,
        paymentModeLabel: 'UPI',
        paymentDateIso: '2026-11-24',
        balanceDueInr: 0,
      });
      expect(waUrl).toContain('https://wa.me/919839123401?text=');
      const decoded = decodeURIComponent(waUrl.split('?text=')[1] ?? '');
      expect(decoded).toContain('EMPOWER EDUCARE INDIA PVT. LTD.');
      expect(decoded).toContain('RCP-2026-00099');
      expect(decoded).toContain('Saurabh Pandey');
      expect(decoded).toContain('AI Powered ADCA');
    });
  });

  describe('CourseFeeInvoiceModal Executive Layout, GST Split, Save PDF & WhatsApp Sharing', () => {
    it('renders comprehensive invoice details, toggles 18% GST split, and provides WhatsApp, Print & Save PDF actions', async () => {
      setAdminDevPreviewTestOverride(true);
      const onClose = vi.fn();

      render(
        <CourseFeeInvoiceModal
          receipt={SAMPLE_RECEIPT}
          feePlan={SAMPLE_FEE_PLAN}
          student={{
            id: SAMPLE_RECEIPT.studentId,
            studentCode: SAMPLE_RECEIPT.studentCode,
            fullName: SAMPLE_RECEIPT.studentName,
            mobile: '9839123401',
            email: 'saurabh@example.com',
            dateOfBirth: null,
            cityOrArea: 'Sigra, Varanasi',
            qualification: 'Graduate',
            status: 'ACTIVE',
            guardianName: 'Rajesh Pandey',
            guardianMobile: '9839100000',
            enrollmentCount: 1,
            totalNetPayableInr: 4999,
            totalPaidInr: 4999,
            totalBalanceDueInr: 0,
            createdAt: '2026-11-24T06:00:00.000Z',
            updatedAt: '2026-11-24T06:30:00.000Z',
          }}
          onClose={onClose}
        />
      );

      expect(
        screen.getByRole('dialog', { name: /Fee Payment Receipt/i })
      ).toBeTruthy();
      expect(
        screen.getAllByText(/EMPOWER EDUCARE INDIA PVT\. LTD\./i).length
      ).toBeGreaterThan(0);
      expect(screen.getByText(/Official Fee Payment Receipt/i)).toBeTruthy();
      expect(screen.getAllByText(/999293/).length).toBeGreaterThan(0);
      expect(screen.getByText(/EE\/INV\/2026\/00099/)).toBeTruthy();
      expect(
        screen.getByText(/RUPEES FOUR THOUSAND NINE HUNDRED NINETY NINE ONLY/i)
      ).toBeTruthy();
      expect(screen.getByText(/Exempt — Educational Receipt/i)).toBeTruthy();

      // Toggle 18% GST split (CGST 9% + SGST 9%)
      const gstCheckbox = screen.getByRole('checkbox', {
        name: /Show 18% GST Split/i,
      });
      fireEvent.click(gstCheckbox);
      expect(screen.getByText(/CGST \(9%\) \+ SGST \(9%\)/i)).toBeTruthy();

      // Verify WhatsApp anchor uses safe external attributes & formatted link
      const waLink = screen.getByRole('link', {
        name: /Send Receipt via WhatsApp/i,
      });
      expect(waLink.getAttribute('href')).toContain('https://wa.me/919839123401?text=');
      expect(waLink.getAttribute('target')).toBe('_blank');
      expect(waLink.getAttribute('rel')).toContain('noopener');
      expect(waLink.getAttribute('rel')).toContain('noreferrer');

      // Print and Save PDF buttons exist
      expect(screen.getByRole('button', { name: /Print Receipt/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Save PDF/i })).toBeTruthy();

      // Close button works
      fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('AdminUsersPage in Development Preview Mode (Email-Only Provisioning & Working Details Drawer)', () => {
    it('provisions admin without manual Firebase UID input and opens Details security drawer without JSON parse error', async () => {
      setAdminDevPreviewTestOverride(true);

      render(<AdminApp currentPath="/admin/users" navigate={vi.fn()} />);

      // Wait for Admin Users table to load in Dev Preview Mode
      await waitFor(() => {
        expect(screen.getByText('ashish.verma@empowereducare.dev')).toBeTruthy();
      });

      // Open Provision Admin modal and verify Verified Firebase UID input is removed
      fireEvent.click(screen.getByRole('button', { name: /Provision Admin/i }));
      await waitFor(() => {
        expect(screen.getByText('Provision Administrator Account')).toBeTruthy();
      });
      expect(screen.queryByLabelText(/Verified Firebase UID/i)).toBeNull();

      // Provision a new admin using only Verified Email, Display Name, Status, and Roles
      fireEvent.change(screen.getByLabelText(/Verified Email Address/i), {
        target: { value: 'faculty.varanasi@empowereducare.dev' },
      });
      fireEvent.change(screen.getByLabelText(/Display Name/i), {
        target: { value: 'Dr. Kavita Sharma' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Provision Account/i }));

      await waitFor(() => {
        expect(
          screen.getByText(
            /Administrator record provisioned for faculty\.varanasi@empowereducare\.dev/i
          )
        ).toBeTruthy();
      });
      expect(
        screen.getByText('faculty.varanasi@empowereducare.dev')
      ).toBeTruthy();

      // Click Details on the first row and verify Administrator Details & Security drawer opens cleanly
      const detailButtons = screen.getAllByRole('button', { name: /Details/i });
      fireEvent.click(detailButtons[0]!);

      await waitFor(() => {
        expect(
          screen.getByRole('dialog', {
            name: /Administrator Details & Security/i,
          })
        ).toBeTruthy();
      });

      expect(
        screen.getByText(/Assigned Roles & Effective Permissions/i)
      ).toBeTruthy();
      expect(
        screen.getAllByText(/Active Sessions/i).length
      ).toBeGreaterThan(0);
      expect(screen.getByText(/Recent Audit Trail \(IST\)/i)).toBeTruthy();
      expect(screen.queryByText(/is not valid JSON/i)).toBeNull();
    });
  });
});

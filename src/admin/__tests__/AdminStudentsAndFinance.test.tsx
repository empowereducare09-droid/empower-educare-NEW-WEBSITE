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
import { FloatingWhatsAppButton } from '../../components/FloatingWhatsAppButton';
import {
  CAMPUS_CONTACT,
  getOfficialWhatsAppQuickConnectUrl,
} from '../../config/campusContact';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { clearInMemoryCsrfToken } from '../services/adminApi';

function TestAdminHarness({ initialPath }: { initialPath: string }) {
  const [path, setPath] = useState(initialPath);
  return <AdminApp currentPath={path} navigate={setPath} />;
}

describe('Phase 4.0 Admin Students, Fees & Finance UI + Official WhatsApp Quick-Connect', () => {
  beforeEach(() => {
    clearInMemoryCsrfToken();
    setAdminDevPreviewTestOverride(true);
  });

  afterEach(() => {
    setAdminDevPreviewTestOverride(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('configures official Empower Educare WhatsApp (+91 80812 11830) and renders FloatingWhatsAppButton', () => {
    expect(CAMPUS_CONTACT.whatsappNumberE164).toBe('918081211830');
    expect(CAMPUS_CONTACT.whatsappDisplay).toBe('+91 80812 11830');
    expect(getOfficialWhatsAppQuickConnectUrl()).toContain(
      'https://wa.me/918081211830?text='
    );

    render(<FloatingWhatsAppButton />);
    const link = screen.getByRole('link', {
      name: /WhatsApp Enquiry on \+91 80812 11830/i,
    });
    expect(link.getAttribute('href')).toContain('https://wa.me/918081211830');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('renders Student Directory, opens Student 360° drawer, and saves guardian profile updates', async () => {
    render(<TestAdminHarness initialPath="/admin/students" />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 2,
          name: /Student Directory & 360° Profiles/i,
        })
      ).toBeTruthy();
      expect(screen.getByText('Saurabh Pandey')).toBeTruthy();
      expect(screen.getByText('Neha Agarwal')).toBeTruthy();
    });

    // Open Student 360 drawer for first student
    const viewButtons = screen.getAllByRole('button', { name: /View 360/i });
    fireEvent.click(viewButtons[0]!);

    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /Student 360 Profile/i })
      ).toBeTruthy();
      expect(screen.getByLabelText(/Guardian Name/i)).toBeTruthy();
    });

    const guardianInput = screen.getByLabelText(/Guardian Name/i);
    fireEvent.change(guardianInput, {
      target: { value: 'Shri Rajeshwar Pandey' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Save Student Profile/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Student guardian profile & status saved successfully/i)
      ).toBeTruthy();
    });
  });

  it('renders Finance KPIs, collects a fee payment with instant printable receipt, and records + approves an office expense', async () => {
    render(<TestAdminHarness initialPath="/admin/finance" />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 2,
          name: /Fees, Receipts & Office Finance/i,
        })
      ).toBeTruthy();
      expect(screen.getByText(/Total Collections/i)).toBeTruthy();
      expect(screen.getByText(/Net Operating Balance/i)).toBeTruthy();
      expect(screen.getByText('Saurabh Pandey')).toBeTruthy();
    });

    // Collect remaining installment payment for Saurabh Pandey
    const collectBtn = screen.getByRole('button', { name: /Collect Fee/i });
    fireEvent.click(collectBtn);

    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /Record Fee Payment/i })
      ).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: /Record Payment & Generate Receipt/i,
      })
    );

    // Instant Printable Receipt Preview modal opens with RCP-2026-...
    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /Fee Payment Receipt/i })
      ).toBeTruthy();
      expect(screen.getByText(/Official Fee Payment Receipt/i)).toBeTruthy();
      expect(screen.getAllByText(/RCP-2026-00003/i).length).toBeGreaterThan(0);
    });

    // Close receipt modal
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));

    // Switch to Office Expenses tab and approve the seeded pending expense
    fireEvent.click(screen.getByRole('tab', { name: /Office Expenses/i }));

    await waitFor(() => {
      expect(screen.getByText('EXP-2026-00002')).toBeTruthy();
    });

    const approveBtn = screen.getByRole('button', { name: /^Approve$/i });
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Expense EXP-2026-00002 marked approved/i)
      ).toBeTruthy();
    });

    // Record a new office expense
    fireEvent.click(screen.getByRole('button', { name: /Record Expense/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /Record Office Expense/i })
      ).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Vendor \/ Payee Name/i), {
      target: { value: 'Deoria Broadband Services' },
    });
    fireEvent.change(screen.getByLabelText(/Amount \(INR\)/i), {
      target: { value: '1499' },
    });
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: 'Fiber internet monthly rental for computer lab' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Expense/i }));

    await waitFor(() => {
      expect(screen.getByText('Deoria Broadband Services')).toBeTruthy();
    });
  });

  it('edits full student personal profile and sets ON_HOLD status via Edit Student Profile modal', async () => {
    render(<TestAdminHarness initialPath="/admin/students" />);

    await waitFor(() => {
      expect(screen.getByText('Saurabh Pandey')).toBeTruthy();
    });

    const editButtons = screen.getAllByRole('button', {
      name: /Edit Profile/i,
    });
    fireEvent.click(editButtons[0]!);

    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /Edit Student Profile/i })
      ).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Full Name \*/i), {
      target: { value: 'Saurabh Kumar Pandey' },
    });
    fireEvent.change(screen.getByLabelText(/Academic Status/i), {
      target: { value: 'ON_HOLD' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Save Profile Changes/i })
    );

    await waitFor(() => {
      expect(screen.getByText('Saurabh Kumar Pandey')).toBeTruthy();
      expect(
        screen
          .getAllByText(/On Hold/i)
          .some((el) => el.tagName === 'SPAN')
      ).toBe(true);
    });
  });

  it('displays Cash in Hand & Bank Balance KPIs, enforces bank deposit overdraft guard, and voids & re-issues receipts', async () => {
    render(<TestAdminHarness initialPath="/admin/finance" />);

    await waitFor(() => {
      expect(screen.getByText(/Cash in Hand/i)).toBeTruthy();
      expect(screen.getByText(/Bank Balance/i)).toBeTruthy();
      expect(screen.getByText('₹2,499')).toBeTruthy();
    });

    // Open Record Bank Deposit modal
    fireEvent.click(
      screen.getByRole('button', { name: /Record Bank Deposit/i })
    );
    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /Record Bank Deposit/i })
      ).toBeTruthy();
    });

    // Attempt overdraft (5000 > 2499 Cash in Hand) -> inline error alert
    fireEvent.change(screen.getByLabelText(/Deposit Amount \(INR\)/i), {
      target: { value: '5000' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Submit Bank Deposit/i })
    );

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(
        /exceeds available Cash in Hand/i
      );
    });

    // Submit valid deposit (1000 <= 2499) -> Cash in Hand drops to ₹1,499
    fireEvent.change(screen.getByLabelText(/Deposit Amount \(INR\)/i), {
      target: { value: '1000' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Submit Bank Deposit/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/DEP-2026-00002/)).toBeTruthy();
      expect(screen.getByText('₹1,499')).toBeTruthy();
    });

    // Switch to Receipts & Refunds tab and Void & Re-issue a receipt
    fireEvent.click(screen.getByRole('tab', { name: /Receipts & Refunds/i }));

    await waitFor(() => {
      expect(
        screen.getAllByRole('button', { name: /Correct \/ Re-issue/i }).length
      ).toBeGreaterThan(0);
    });

    const correctButtons = screen.getAllByRole('button', {
      name: /Correct \/ Re-issue/i,
    });
    fireEvent.click(correctButtons[0]!);

    const voidDialog = await waitFor(() =>
      screen.getByRole('dialog', { name: /Void and Re-issue Receipt/i })
    );
    const modal = within(voidDialog);

    fireEvent.change(modal.getByLabelText(/Audit Correction Reason \*/i), {
      target: { value: 'Corrected bank transfer account details' },
    });
    fireEvent.change(modal.getByLabelText(/Payment Mode/i), {
      target: { value: 'BANK_TRANSFER' },
    });
    fireEvent.change(modal.getByLabelText(/Sender \/ Deposit Bank Name/i), {
      target: { value: 'State Bank of India' },
    });
    fireEvent.change(modal.getByLabelText(/Deposit \/ Value Date/i), {
      target: { value: '2026-11-25' },
    });
    fireEvent.click(
      modal.getByRole('button', { name: /Void & Issue Replacement Receipt/i })
    );

    // Close generated replacement receipt dialog and inspect ledger badges
    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /Fee Payment Receipt/i })
      ).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));

    await waitFor(() => {
      expect(screen.getAllByText('VOIDED').length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Replaces RCP-2026-/i).length).toBeGreaterThan(
        0
      );
    });
  });
});


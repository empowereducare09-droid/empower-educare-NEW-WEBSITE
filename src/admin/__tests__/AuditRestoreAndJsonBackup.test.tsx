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
import {
  adminApi,
  clearInMemoryCsrfToken,
} from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { clearDevPreviewBundle } from '../services/devPreviewPersistence';

function TestAdminHarness({ initialPath }: { initialPath: string }) {
  const [path, setPath] = useState(initialPath);
  return <AdminApp currentPath={path} navigate={setPath} />;
}

function TestStudentHarness({
  initialPath = '/student',
}: {
  initialPath?: string;
}) {
  const [path, setPath] = useState(initialPath);
  return <StudentPortalPage currentPath={path} navigate={setPath} />;
}

describe('UI Audit Restored Fee Receipt Flows & Preview JSON Backup/Restore', () => {
  beforeEach(() => {
    clearInMemoryCsrfToken();
    clearDevPreviewBundle();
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

  it('exports full localStorage preview state as JSON, survives reset, and restores via Import Backup (.json) UI', async () => {
    // Make a real state mutation (create a new CRM lead)
    const { lead: createdLead } = await adminApi.createCrmLead({
      fullName: 'Backup Test Candidate',
      mobile: '9876543299',
      email: 'backup.test@example.com',
      cityOrArea: 'Indira Nagar, Lucknow',
      courseSlug: 'dca',
      source: 'WEBSITE_ADMISSION_FORM',
    });
    expect(createdLead.fullName).toBe('Backup Test Candidate');

    // Export JSON snapshot
    const exported = adminApi.exportDevPreviewBackup();
    expect(exported.fileName).toMatch(/^empower-educare-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(exported.json).toContain('Backup Test Candidate');
    expect(exported.summary.studentsCount).toBeGreaterThan(0);

    // Render Admin Dashboard with Dev Preview Banner
    render(<TestAdminHarness initialPath="/admin" />);
    await waitFor(() => {
      expect(screen.getByTestId('export-backup-btn')).toBeTruthy();
      expect(screen.getByTestId('import-backup-btn')).toBeTruthy();
    });

    // Trigger Reset Preview Data via API -> verify custom lead is gone
    adminApi.resetDevPreviewData();
    const leadsAfterReset = await adminApi.listCrmLeads({ search: 'Backup Test Candidate' });
    expect(leadsAfterReset.items.length).toBe(0);

    // Import the JSON backup file via the AdminLayout hidden file input
    const fileInput = screen.getByTestId('import-backup-input') as HTMLInputElement;
    const backupFile = new File([exported.json], exported.fileName, {
      type: 'application/json',
    });
    Object.defineProperty(backupFile, 'text', {
      value: async () => exported.json,
    });
    fireEvent.change(fileInput, { target: { files: [backupFile] } });

    await waitFor(() => {
      const statusBanner = screen.getByRole('status');
      expect(statusBanner.textContent).toMatch(/Backup restored/i);
    });

    // Verify custom lead was restored cleanly
    const leadsAfterRestore = await adminApi.listCrmLeads({ search: 'Backup Test Candidate' });
    expect(leadsAfterRestore.items.length).toBe(1);
    expect(leadsAfterRestore.items[0]?.fullName).toBe('Backup Test Candidate');

    // Verify invalid JSON shows an error alert without corrupting restored data
    const badFile = new File(['{"version": 999}'], 'bad.json', {
      type: 'application/json',
    });
    Object.defineProperty(badFile, 'text', {
      value: async () => '{"version": 999}',
    });
    fireEvent.change(fileInput, { target: { files: [badFile] } });

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(
        /Unsupported backup format version/i
      );
    });

    const leadsStillIntact = await adminApi.listCrmLeads({ search: 'Backup Test Candidate' });
    expect(leadsStillIntact.items.length).toBe(1);
  });

  it('restores top-level Record Payment / Fee Receipt button in Admin Finance and supports deep-link tabs', async () => {
    render(<TestAdminHarness initialPath="/admin/finance?tab=receipts_refunds" />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 2,
          name: /Fees, Receipts & Office Finance/i,
        })
      ).toBeTruthy();
      expect(screen.getByText(/Immutable Payment Receipts Ledger/i)).toBeTruthy();
    });

    // Verify Invoice / Print, Save PDF, and WhatsApp buttons are present on Receipts tab
    expect(screen.getAllByRole('button', { name: /Invoice \/ Print/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /Save PDF/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /WhatsApp/i }).length).toBeGreaterThan(0);

    // Click top-level "Record Payment / Fee Receipt" button right from the header
    fireEvent.click(
      screen.getByRole('button', { name: /Record Payment \/ Fee Receipt/i })
    );

    const dialog = await screen.findByRole('dialog', {
      name: /Record Fee Payment/i,
    });
    expect(within(dialog).getByLabelText(/Student Fee Plan/i)).toBeTruthy();
    expect(within(dialog).getByLabelText(/Amount Received \(INR\)/i)).toBeTruthy();
  });

  it('restores Fees & Receipts navigation and Record Payment actions in Admin Students 360° drawer', async () => {
    render(<TestAdminHarness initialPath="/admin/students" />);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Fees & Receipts/i })
      ).toBeTruthy();
    });

    const viewButtons = screen.getAllByRole('button', { name: /View 360/i });
    fireEvent.click(viewButtons[0]!);

    const drawer = await screen.findByRole('dialog', {
      name: /Student 360 Profile/i,
    });

    expect(
      within(drawer).getByRole('button', { name: /Record Payment \/ Fee Receipt/i })
    ).toBeTruthy();
    expect(
      within(drawer).getByRole('button', { name: /Open in Receipts Ledger/i })
    ).toBeTruthy();
    expect(
      within(drawer).getAllByRole('button', { name: /Invoice \/ PDF/i }).length
    ).toBeGreaterThan(0);
    expect(
      within(drawer).getAllByRole('link', { name: /WhatsApp/i }).length
    ).toBeGreaterThan(0);

    // Clicking Record Payment / Fee Receipt navigates directly to /admin/finance
    fireEvent.click(
      within(drawer).getByRole('button', { name: /Record Payment \/ Fee Receipt/i })
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 2,
          name: /Fees, Receipts & Office Finance/i,
        })
      ).toBeTruthy();
    });
  });

  it('restores Student Portal Fee Receipts & Invoices tab and opens Executive Course Fee Invoice modal', async () => {
    render(<TestStudentHarness />);

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Saurabh Pandey/i)).toBeTruthy();
      expect(
        screen.getByRole('button', { name: /View Fee Receipts & Invoices/i })
      ).toBeTruthy();
    });

    // Navigate to Fee Receipts & Invoices tab via the KPI card shortcut
    fireEvent.click(
      screen.getByRole('button', { name: /View Fee Receipts & Invoices/i })
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 2,
          name: /My Fee Plans & Official Fee Receipts/i,
        })
      ).toBeTruthy();
    });

    expect(screen.getAllByRole('button', { name: /Invoice \/ Print/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /Save PDF/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /WhatsApp/i }).length).toBeGreaterThan(0);

    // Open Course Fee Invoice modal
    fireEvent.click(
      screen.getAllByRole('button', { name: /Invoice \/ Print/i })[0]!
    );

    const invoiceDialog = await screen.findByRole('dialog', {
      name: /Course Fee Invoice/i,
    });
    expect(within(invoiceDialog).getByText(/Paperless Invoice & Receipt Preview/i)).toBeTruthy();
    expect(within(invoiceDialog).getByText(/Invoice Particulars/i)).toBeTruthy();
    expect(within(invoiceDialog).getByRole('button', { name: /Print/i })).toBeTruthy();
    expect(within(invoiceDialog).getByRole('button', { name: /Save PDF/i })).toBeTruthy();
    expect(
      within(invoiceDialog).getByRole('link', {
        name: /Send Receipt via WhatsApp/i,
      })
    ).toBeTruthy();
  });
});

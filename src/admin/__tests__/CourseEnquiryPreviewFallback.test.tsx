// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdmissionsPage } from '../../pages/AdmissionsPage';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { devPreviewStore } from '../services/devPreviewData';
import {
  importDevPreviewBackupFromJson,
  serializeDevPreviewBackup,
} from '../services/devPreviewPersistence';

function TestAdminHarness({ initialPath }: { initialPath: string }) {
  return <AdminApp currentPath={initialPath} navigate={() => {}} />;
}

describe('Course Enquiry Preview Fallback Persistence, Admin CRM Visibility & WhatsApp Ref ID', () => {
  beforeEach(() => {
    window.localStorage.clear();
    devPreviewStore.reset();
    setAdminDevPreviewTestOverride(true);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    setAdminDevPreviewTestOverride(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('persists offline preview-fallback course enquiry with EE-PRV ref ID, prefilled WhatsApp context, Admin CRM visibility, and JSON backup/restore', async () => {
    // Simulate offline CRM backend (network failure -> Preview Fallback)
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

    const initialTotalLeads = devPreviewStore.listCrmLeads().total;

    const { unmount } = render(
      <AdmissionsPage navigate={() => {}} onOpenCareerQuiz={() => {}} />
    );

    // Switch to Quick Course Enquiry tab
    fireEvent.click(screen.getByRole('tab', { name: /Quick Course Enquiry/i }));

    // Fill Quick Course Enquiry fields
    fireEvent.change(screen.getByLabelText(/Student Full Name/i), {
      target: { value: 'Rohan Keshari' },
    });
    fireEvent.change(screen.getByLabelText(/Mobile Number \(India\)/i), {
      target: { value: '9839554433' },
    });
    fireEvent.change(screen.getByLabelText(/Course \/ Program Interest/i), {
      target: { value: 'ai-powered-adca' },
    });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'rohan.keshari@example.com' },
    });
    fireEvent.click(screen.getByRole('checkbox'));

    // Submit enquiry while backend is offline
    fireEvent.click(screen.getByRole('button', { name: /Submit Admission Enquiry/i }));

    // Verify Preview Fallback confirmation displays a generated EE-PRV-YYYY-XXXX reference ID
    let previewRef = '';
    await waitFor(() => {
      const refBadge = screen.getByTestId('enquiry-preview-ref');
      expect(refBadge.textContent?.trim()).toMatch(/^EE-PRV-\d{4}-\d{4,}$/);
      previewRef = refBadge.textContent!.trim();
    });

    expect(
      screen.getByText(/Preview Fallback · Saved Locally \(Pending Live Sync\)/i)
    ).toBeTruthy();
    expect(screen.getByText(/Course Enquiry Saved — Preview Reference Issued/i)).toBeTruthy();

    // Verify prefilled WhatsApp draft message AND WhatsApp href both include the generated reference ID
    const whatsappLinks = screen.getAllByRole('link', { name: /Continue on WhatsApp/i });
    expect(whatsappLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of whatsappLinks) {
      const href = link.getAttribute('href') || '';
      expect(href).toContain('https://wa.me/');
      expect(decodeURIComponent(href)).toContain(`Enquiry Reference ID: ${previewRef}`);
    }

    const preElements = document.querySelectorAll('pre');
    expect(preElements.length).toBeGreaterThan(0);
    expect(preElements[0].textContent).toContain(`Enquiry Reference ID: ${previewRef}`);

    unmount();

    // Verify local/preview CRM store persisted the enquiry with Course Enquiry attribution & pending sync note
    const afterStoreList = devPreviewStore.listCrmLeads({ source: 'COURSE_ENQUIRY' });
    const persistedLead = afterStoreList.items.find((l) => l.leadRef === previewRef);
    expect(persistedLead).toBeTruthy();
    expect(persistedLead?.fullName).toBe('Rohan Keshari');
    expect(persistedLead?.mobile).toBe('9839554433');
    expect(persistedLead?.email).toBe('rohan.keshari@example.com');
    expect(persistedLead?.source).toBe('COURSE_ENQUIRY');
    expect(persistedLead?.courseTitle).toContain('AI Powered ADCA');
    expect(persistedLead?.learningMode).toBeTruthy();
    expect(persistedLead?.remarks).toContain('Preview Fallback');
    expect(persistedLead?.remarks).toContain(previewRef);
    expect(devPreviewStore.listCrmLeads().total).toBe(initialTotalLeads + 1);

    // Simulate reload from localStorage and verify Master Admin > CRM Leads shows the lead immediately
    devPreviewStore.reloadFromStorage();

    const { unmount: unmountAdmin } = render(<TestAdminHarness initialPath="/admin/crm" />);

    await waitFor(() => {
      expect(screen.getByText('Rohan Keshari')).toBeTruthy();
      expect(screen.getByText(previewRef)).toBeTruthy();
    });

    // Filter Master Admin > CRM Leads by Source = Course Enquiry & Search = previewRef
    const sourceFilter = screen.getByLabelText(/Filter by source/i);
    fireEvent.change(sourceFilter, { target: { value: 'COURSE_ENQUIRY' } });
    const searchInput = screen.getByLabelText(/Search CRM leads/i);
    fireEvent.change(searchInput, { target: { value: previewRef } });

    await waitFor(() => {
      expect(screen.getByText('Rohan Keshari')).toBeTruthy();
      expect(screen.getByText(previewRef)).toBeTruthy();
    });

    unmountAdmin();

    // Verify JSON backup & restore preserves both existing CRM leads and the new preview-fallback lead
    const backup = serializeDevPreviewBackup();
    devPreviewStore.reset();
    expect(
      devPreviewStore.listCrmLeads().items.some((l) => l.leadRef === previewRef)
    ).toBe(false);

    importDevPreviewBackupFromJson(backup.json);
    devPreviewStore.reloadFromStorage();

    const restored = devPreviewStore.listCrmLeads({ source: 'COURSE_ENQUIRY' });
    const restoredLead = restored.items.find((l) => l.leadRef === previewRef);
    expect(restoredLead).toBeTruthy();
    expect(restoredLead?.fullName).toBe('Rohan Keshari');
    expect(devPreviewStore.listCrmLeads().total).toBe(initialTotalLeads + 1);
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PartnerPortalPage } from '../../pages/partner/PartnerPortalPage';
import { PartnerPortalError, partnerPortalService } from '../../services/partnerPortalService';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { devPreviewStore } from '../services/devPreviewData';
import {
  importDevPreviewBackupFromJson,
  serializeDevPreviewBackup,
} from '../services/devPreviewPersistence';

describe('Dedicated Partner Portal (/partner) — Workspace, Lifecycle States, Permission Boundaries & Persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
    partnerPortalService.signOut();
    devPreviewStore.reset();
    setAdminDevPreviewTestOverride(true);
  });

  afterEach(() => {
    partnerPortalService.signOut();
    devPreviewStore.reset();
    window.localStorage.clear();
    setAdminDevPreviewTestOverride(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders dedicated /partner workspace across all 6 sections for an Active partner without NSDC or admin controls', () => {
    const navigate = vi.fn();
    render(<PartnerPortalPage currentPath="/partner" navigate={navigate} />);

    // Sign in as Active partner EE-PTR-VNS-01
    fireEvent.change(screen.getByLabelText(/Authorized Center \/ Partner Code/i), {
      target: { value: 'EE-PTR-VNS-01' },
    });
    fireEvent.change(screen.getByLabelText(/Registered Partner Email/i), {
      target: { value: 'director@kashiskills.in' },
    });
    fireEvent.change(screen.getByLabelText(/Partner Account Password/i), {
      target: { value: 'partnerpass2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign In to Partner Portal/i }));

    // 1. Overview & Agreement
    expect(screen.getByText(/Center Profile & Agreement Record/i)).toBeTruthy();
    expect(screen.getByText(/EE-AGR-2025-VNS-01/i)).toBeTruthy();
    expect(screen.getByText(/Active Partner Permissions/i)).toBeTruthy();

    // Never expose raw password in localStorage or DOM, never expose NSDC, never expose Admin Console link
    expect(window.localStorage.getItem('empower_educare_dev_preview_v3') ?? '').not.toContain(
      'partnerpass2026'
    );
    expect(document.body.textContent ?? '').not.toMatch(/\bNSDC\b/i);
    expect(document.body.textContent ?? '').not.toMatch(/revenue.?share|commission %/i);
    expect(screen.queryByRole('button', { name: /Master Admin/i })).toBeNull();

    // 2. Authorized Resources
    fireEvent.click(screen.getByRole('button', { name: /Authorized Resources/i }));
    expect(
      screen.getByText(/Authorized Study Center Onboarding & Academic SOP Handbook/i)
    ).toBeTruthy();
    expect(
      screen.getByText(/White-Label \.DOCX Study Material Customization & Print Guide/i)
    ).toBeTruthy();

    // 3. Courses & Study Kits
    fireEvent.click(screen.getByRole('button', { name: /Courses & Study Kits/i }));
    expect(screen.getByText(/Course & Study-Material Catalogue/i)).toBeTruthy();
    expect(screen.getByText(/All Courses \(20\)/i)).toBeTruthy();

    // 4. Orders & History — submit a new material requisition
    fireEvent.click(screen.getByRole('button', { name: /Orders & History/i }));
    expect(screen.getByText(/EE-PORD-2026-0101/i)).toBeTruthy();
    // Strictly isolated: must NOT show Prayagraj partner's order EE-PORD-2025-0089
    expect(screen.queryByText(/EE-PORD-2025-0089/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /New Material Requisition/i }));
    fireEvent.change(screen.getByLabelText(/Quantity \(1–500\)/i), {
      target: { value: '12' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Requisition/i }));
    expect(screen.getAllByText(/EE-PORD-2026-0103/i).length).toBeGreaterThanOrEqual(1);

    // 5. White-Label & Branding — save branding + attach valid .docx template
    fireEvent.click(screen.getByRole('button', { name: /White-Label & Branding/i }));
    fireEvent.change(screen.getByLabelText(/Co-Branded Center Display Name/i), {
      target: { value: 'Kashi Skill Academy Varanasi' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Branding Details/i }));
    expect(
      screen.getByText(/Center co-branding details saved and synced to your partner workspace/i)
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Co-Branded \.docx Filename/i), {
      target: { value: 'kashi-tallyprime-ultimate.docx' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Attach \.docx/i }));
    expect(screen.getByText(/kashi-tallyprime-ultimate\.docx/i)).toBeTruthy();

    // 6. Support & Requests
    fireEvent.click(screen.getByRole('button', { name: /Support & Requests/i }));
    expect(screen.getByText(/EE-PSUP-2026-0201/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Subject$/i), {
      target: { value: 'June 2026 Batch Exam Schedule' },
    });
    fireEvent.change(screen.getByLabelText(/^Details$/i), {
      target: { value: 'Please confirm practical assessment dates for our June morning batch.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Support Request/i }));
    expect(screen.getByText(/June 2026 Batch Exam Schedule/i)).toBeTruthy();
  });

  it('enforces operational lifecycle boundaries cleanly across APPROVED, PENDING_APPROVAL, SUSPENDED, and EXPIRED states', () => {
    // APPROVED (EE-PTR-GKP-02): onboarding resources + branding allowed, but orders & white-label .docx blocked
    const approvedSnap = partnerPortalService.switchPreviewPartnerAccount('ptr-acct-gkp-02');
    expect(approvedSnap.capabilities.canAccessOnboardingResources).toBe(true);
    expect(approvedSnap.capabilities.canEditBranding).toBe(true);
    expect(approvedSnap.capabilities.canPlaceMaterialOrders).toBe(false);
    expect(approvedSnap.capabilities.canAccessWhiteLabelDocx).toBe(false);
    expect(() =>
      partnerPortalService.placeMaterialOrder('ptr-acct-gkp-02', {
        itemCode: 'BOOK-CCC',
        title: 'CCC Book',
        itemType: 'PRINTED_BOOKS',
        quantity: 5,
      })
    ).toThrow(PartnerPortalError);

    // SUSPENDED (EE-PTR-LKO-04): branding, resources, and orders strictly blocked; support reactivation allowed
    const suspendedSnap = partnerPortalService.switchPreviewPartnerAccount('ptr-acct-lko-04');
    expect(suspendedSnap.authorizedResources).toHaveLength(0);
    expect(suspendedSnap.capabilities.canEditBranding).toBe(false);
    expect(suspendedSnap.capabilities.canPlaceMaterialOrders).toBe(false);
    expect(suspendedSnap.capabilities.canCreateSupportRequests).toBe(true);
    expect(() =>
      partnerPortalService.updateBranding('ptr-acct-lko-04', {
        displayInstituteName: 'Tampered Name',
        territoryLine: 'Lucknow',
        centerSupportPhone: '+91 99180 51204',
        websiteOrContactLine: 'test',
        accentHex: '#174A85',
        logoUrl: null,
        coBrandFooterStamp: 'stamp',
      })
    ).toThrow(/locked/i);

    const reactivation = partnerPortalService.createSupportRequest('ptr-acct-lko-04', {
      category: 'REACTIVATION_REQUEST',
      subject: 'Lab Inspection Register Uploaded',
      message: 'We have completed our annual lab inspection register and request reactivation.',
    });
    expect(reactivation.ticket.category).toBe('REACTIVATION_REQUEST');

    // EXPIRED (EE-PTR-PRY-03): historical order viewable, new orders & branding blocked, renewal ticket allowed
    const expiredSnap = partnerPortalService.switchPreviewPartnerAccount('ptr-acct-pry-03');
    expect(expiredSnap.orders.some((o) => o.orderNumber === 'EE-PORD-2025-0089')).toBe(true);
    expect(expiredSnap.capabilities.canPlaceMaterialOrders).toBe(false);
    expect(expiredSnap.capabilities.canAccessWhiteLabelDocx).toBe(false);
    expect(() =>
      partnerPortalService.attachWhiteLabelDocx('ptr-acct-pry-03', 'ebook-tally-ultimate', {
        fileName: 'expired-attempt.docx',
      })
    ).toThrow(PartnerPortalError);

    // PENDING_APPROVAL (EE-PTR-APP-05): application visible, resources/orders/branding locked
    const pendingSnap = partnerPortalService.switchPreviewPartnerAccount('ptr-acct-app-05');
    expect(pendingSnap.authorizedResources).toHaveLength(0);
    expect(pendingSnap.capabilities.canEditBranding).toBe(false);
    expect(pendingSnap.capabilities.canPlaceMaterialOrders).toBe(false);
  });

  it('enforces strict partner scope isolation, blocks unsafe logo URLs/non-docx files, and blocks admin mutations', () => {
    // Sign in as Active Partner A (Varanasi)
    partnerPortalService.switchPreviewPartnerAccount('ptr-acct-vns-01');

    // Attempt to load, update branding, or reply to Partner B (Prayagraj) must throw FORBIDDEN
    expect(() => partnerPortalService.loadWorkspace('ptr-acct-pry-03')).toThrow(PartnerPortalError);
    expect(() =>
      partnerPortalService.updateBranding('ptr-acct-pry-03', {
        displayInstituteName: 'Unauthorized Cross-Partner Edit',
        territoryLine: 'Prayagraj',
        centerSupportPhone: '+91 90000 00000',
        websiteOrContactLine: 'test',
        accentHex: '#174A85',
        logoUrl: null,
        coBrandFooterStamp: 'stamp',
      })
    ).toThrow(/Access denied/i);
    expect(() =>
      partnerPortalService.replyToSupportRequest(
        'ptr-acct-vns-01',
        'ptr-tkt-202',
        'Cross-partner reply attempt'
      )
    ).toThrow(/Access denied/i);

    // Admin mutation guard always blocks partner role
    expect(() =>
      partnerPortalService.assertPartnerCannotMutateAdmin('approve partner agreement')
    ).toThrow(/Permission boundary enforced/i);

    // Reject javascript: / data: logo URLs
    expect(() =>
      partnerPortalService.updateBranding('ptr-acct-vns-01', {
        displayInstituteName: 'Kashi Skill Academy',
        territoryLine: 'Varanasi',
        centerSupportPhone: '+91 98390 44120',
        websiteOrContactLine: 'kashiskills.in',
        accentHex: '#174A85',
        logoUrl: 'javascript:alert(1)',
        coBrandFooterStamp: 'Kashi Skill Academy',
      })
    ).toThrow(/https:\/\//i);

    // Reject non-.docx files in white-label attachment
    const books = partnerPortalService.loadWorkspace('ptr-acct-vns-01').whiteLabelBooks;
    expect(() =>
      partnerPortalService.attachWhiteLabelDocx('ptr-acct-vns-01', books[0]!.id, {
        fileName: 'malicious-script.exe',
      })
    ).toThrow(/\.docx/i);
  });

  it('registers new partner applications as PENDING_APPROVAL, supports status lookup, and preserves partner data across JSON Backup & Restore', () => {
    // Register a new center application
    const regSnap = partnerPortalService.registerNewPartnerApplication({
      centerName: 'Jaunpur Digital Skill Center',
      directorName: 'Vikas Yadav',
      registeredEmail: 'vikas@jaunpurskill.in',
      contactPhone: '9839011223',
      city: 'Jaunpur',
      state: 'Uttar Pradesh',
      addressLine: 'Civil Lines Road, Near Collectorate, Jaunpur - 222002',
      interestNote: '20-system computer lab ready for TallyPrime & CCC.',
    });
    expect(regSnap.account.status).toBe('PENDING_APPROVAL');
    expect(regSnap.account.partnerCode).toMatch(/^EE-PTR-APP-\d{2}$/);

    // Verify application status lookup works
    const statusInfo = partnerPortalService.lookupApplicationStatus(
      regSnap.account.partnerCode,
      'vikas@jaunpurskill.in'
    );
    expect(statusInfo.status).toBe('PENDING_APPROVAL');
    expect(statusInfo.centerName).toBe('Jaunpur Digital Skill Center');

    // Update active partner branding & place order, then export JSON backup
    partnerPortalService.switchPreviewPartnerAccount('ptr-acct-vns-01');
    partnerPortalService.updateBranding('ptr-acct-vns-01', {
      displayInstituteName: 'Kashi Skill Academy — Persisted Edition',
      territoryLine: 'Sigra, Varanasi',
      centerSupportPhone: '+91 98390 44120',
      websiteOrContactLine: 'kashiskills.in',
      accentHex: '#0F766E',
      logoUrl: 'https://kashiskills.in/assets/logo.png',
      coBrandFooterStamp: 'Kashi Skill Academy Persisted Stamp',
    });
    const { order } = partnerPortalService.placeMaterialOrder('ptr-acct-vns-01', {
      itemCode: 'BOOK-EXCEL',
      title: 'Excel Expert Printed Set',
      itemType: 'PRINTED_BOOKS',
      quantity: 18,
    });

    const backup = serializeDevPreviewBackup();

    // Wipe store completely, restore from JSON backup, and verify partner data survives 100%
    devPreviewStore.reset();
    expect(
      devPreviewStore.getPartnerScopedAccount('ptr-acct-vns-01').branding.displayInstituteName
    ).toBe('Kashi Skill Academy');

    importDevPreviewBackupFromJson(backup.json);
    devPreviewStore.reloadFromStorage();

    const restoredAccount = devPreviewStore.getPartnerScopedAccount('ptr-acct-vns-01');
    expect(restoredAccount.branding.displayInstituteName).toBe(
      'Kashi Skill Academy — Persisted Edition'
    );
    expect(restoredAccount.branding.logoUrl).toBe('https://kashiskills.in/assets/logo.png');

    const restoredOrders = devPreviewStore.listPartnerScopedOrders('ptr-acct-vns-01');
    expect(restoredOrders.some((o) => o.orderNumber === order.orderNumber)).toBe(true);

    const restoredLookup = partnerPortalService.lookupApplicationStatus(
      regSnap.account.partnerCode,
      'vikas@jaunpurskill.in'
    );
    expect(restoredLookup.centerName).toBe('Jaunpur Digital Skill Center');
  });
});

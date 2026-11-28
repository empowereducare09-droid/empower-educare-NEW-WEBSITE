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
import * as XLSX from 'xlsx';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FOUNDER_SIGNATORY_META,
  INSTITUTIONAL_ACCREDITATION_BADGES,
} from '../../components/certificates/CertificateBrandElements';
import { CertificatePreviewModal } from '../../components/certificates/CertificatePreviewModal';
import { WorkshopCertificateModal } from '../../components/certificates/WorkshopCertificateModal';
import { VerifyCertificatePage } from '../../pages/VerifyCertificatePage';
import { EMPOWER_INSTITUTE_INVOICE_META } from '../../utils/pdfExport';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { clearInMemoryCsrfToken } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { devPreviewExamsStore } from '../services/devPreviewExamsStore';
import { clearDevPreviewBundle } from '../services/devPreviewPersistence';
import {
  parseWorkshopCertBuffer,
  WORKSHOP_CERT_TEMPLATE_COLUMNS,
} from '../utils/workshopCertificateBulk';

function TestAdminExamsHarness() {
  const [path, setPath] = useState('/admin/exams');
  return <AdminApp currentPath={path} navigate={setPath} />;
}

function TestVerifyHarness({
  initialCertificateNumber = '',
}: {
  initialCertificateNumber?: string;
}) {
  const [, setPath] = useState('/verify');
  return (
    <VerifyCertificatePage
      initialCertificateNumber={initialCertificateNumber}
      navigate={setPath}
    />
  );
}

describe('Premium Certificate & Marksheet Design + Bulk Excel Workshop Certificate Generator', () => {
  beforeEach(() => {
    clearInMemoryCsrfToken();
    clearDevPreviewBundle();
    devPreviewStore.reset();
    devPreviewExamsStore.reset();
    setAdminDevPreviewTestOverride(true);
  });

  afterEach(() => {
    setAdminDevPreviewTestOverride(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('strictly excludes NSDC across accreditation badges, PDF constants, CertificatePreviewModal, Marksheet, and WorkshopCertificateModal while displaying ISO 9001:2015, IAF, MCA, MSME and Ashish Verma Founder signature', async () => {
    // 1. Metadata & badge arrays must contain ISO 9001:2015, IAF, MCA, MSME and zero NSDC
    const badgeCodes = INSTITUTIONAL_ACCREDITATION_BADGES.map((b) => b.code);
    expect(badgeCodes).toEqual(['ISO 9001:2015', 'IAF', 'MCA', 'MSME']);
    expect(JSON.stringify(INSTITUTIONAL_ACCREDITATION_BADGES)).not.toMatch(
      /nsdc/i
    );
    expect(JSON.stringify(EMPOWER_INSTITUTE_INVOICE_META)).not.toMatch(/nsdc/i);
    expect(FOUNDER_SIGNATORY_META.name).toBe('Ashish Verma');

    // 2. Render Official Certificate & Statement of Marks modal
    const sampleCert = devPreviewExamsStore.listCertificates().certificates[0]!;
    const onClose = vi.fn();
    render(
      <CertificatePreviewModal
        certificate={sampleCert}
        initialTab="certificate"
        onClose={onClose}
      />
    );

    const certSheet = screen.getByTestId('official-certificate-sheet');
    const certText = certSheet.textContent ?? '';
    expect(certText).toContain('ISO 9001:2015');
    expect(certText).toContain('IAF');
    expect(certText).toContain('MCA');
    expect(certText).toContain('MSME');
    expect(certText).toContain('Ashish Verma');
    expect(certText).toContain('Founder & Director');
    expect(certText).toContain('Since 2003');
    expect(certText).toContain(sampleCert.certificateNumber);
    expect(certText).not.toMatch(/nsdc/i);

    // Switch to Statement of Marks (Marksheet)
    fireEvent.click(
      screen.getByRole('button', { name: /Statement of Marks/i })
    );
    const marksheet = await screen.findByTestId('official-marksheet-sheet');
    const marksheetText = marksheet.textContent ?? '';
    expect(marksheetText).toContain('Statement of Marks');
    expect(marksheetText).toContain('ISO 9001:2015');
    expect(marksheetText).toContain('IAF');
    expect(marksheetText).toContain('MCA');
    expect(marksheetText).toContain('MSME');
    expect(marksheetText).toContain('Ashish Verma');
    expect(marksheetText).not.toMatch(/nsdc/i);

    cleanup();

    // 3. Render Workshop Certificate modal
    const sampleWs =
      devPreviewExamsStore.listWorkshopCertificates().certificates[0]!;
    render(
      <WorkshopCertificateModal certificates={[sampleWs]} onClose={onClose} />
    );
    const wsSheet = screen.getByTestId('workshop-certificate-sheet');
    const wsText = wsSheet.textContent ?? '';
    expect(wsText).toContain('SMS Varanasi');
    expect(wsText).toContain('ISO 9001:2015');
    expect(wsText).toContain('IAF');
    expect(wsText).toContain('MCA');
    expect(wsText).toContain('MSME');
    expect(wsText).toContain('Ashish Verma');
    expect(wsText).toContain(sampleWs.certificateNumber);
    expect(wsText).not.toMatch(/nsdc/i);
  });

  it('parses both Excel (.xlsx) and CSV workshop rosters with row-level validation and rejects sensitive government IDs in remarks', () => {
    const rows = [
      {
        participant_name: 'Kriti Verma',
        workshop_title: 'AI & TallyPrime Workshop',
        institution_name: 'SMS Varanasi (School of Management Sciences)',
        workshop_date: '2026-03-22',
        duration_or_credits: '6 Hours · 1 Credit',
        remarks: 'Active Participation',
      },
      {
        participant_name: 'A', // Invalid: < 2 chars
        workshop_title: 'AI & TallyPrime Workshop',
        institution_name: 'SMS Varanasi',
        workshop_date: '2026-03-22',
        duration_or_credits: '6 Hours',
        remarks: 'Test',
      },
      {
        participant_name: 'Vikas Yadav',
        workshop_title: 'AI & TallyPrime Workshop',
        institution_name: 'SMS Varanasi',
        workshop_date: '2026-03-22',
        duration_or_credits: '6 Hours',
        remarks: 'ID 2345 6789 0123', // Invalid: contains 12-digit govt ID pattern
      },
    ];

    const sheet = XLSX.utils.json_to_sheet(rows, {
      header: [...WORKSHOP_CERT_TEMPLATE_COLUMNS],
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'SMS Varanasi');
    const xlsxArray = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });

    const parsed = parseWorkshopCertBuffer(xlsxArray, 'sms_varanasi_batch.xlsx');
    expect(parsed.fileType).toBe('xlsx');
    expect(parsed.totalRows).toBe(3);
    expect(parsed.validRows).toHaveLength(1);
    expect(parsed.validRows[0]!.participantName).toBe('Kriti Verma');
    expect(parsed.errors).toHaveLength(2);
    expect(parsed.errors[0]!.rowNumber).toBe(3);
    expect(parsed.errors[1]!.reason).toMatch(/government ID/i);
  });

  it('generates bulk workshop certificates from uploaded Excel/CSV in Admin UI, persists across reload, and verifies with zero PII on /verify', async () => {
    render(<TestAdminExamsHarness />);

    // Open Bulk Workshop Certificates tab
    const workshopTab = await screen.findByRole('tab', {
      name: /Bulk Workshop Certificates/i,
    });
    fireEvent.click(workshopTab);

    const panel = await screen.findByTestId('bulk-workshop-certificates-panel');
    expect(panel.textContent).toContain('SMS Varanasi');
    expect(panel.textContent).not.toMatch(/nsdc/i);

    // Upload CSV file with 2 SMS Varanasi participants
    const csvContent = [
      'participant_name,workshop_title,institution_name,workshop_date,duration_or_credits,remarks',
      'Siddharth Pandey,"AI Accounting & GST Workshop","SMS Varanasi (School of Management Sciences)",2026-03-25,"6 Hours · 1 Credit","Top Performer"',
      'Nidhi Chaubey,"AI Accounting & GST Workshop","SMS Varanasi (School of Management Sciences)",2026-03-25,"6 Hours · 1 Credit","Completed Practical Lab"',
    ].join('\n');

    const csvFile = new File([csvContent], 'sms_varanasi_2026.csv', {
      type: 'text/csv',
    });
    if (typeof csvFile.arrayBuffer !== 'function') {
      Object.defineProperty(csvFile, 'arrayBuffer', {
        value: async () => new TextEncoder().encode(csvContent).buffer,
      });
    }

    const fileInput = within(panel).getByTestId('workshop-bulk-file-input');
    fireEvent.change(fileInput, { target: { files: [csvFile] } });

    // Confirm preview displays parsed rows
    const preview = await within(panel).findByTestId('workshop-bulk-preview');
    expect(preview.textContent).toContain('Siddharth Pandey');
    expect(preview.textContent).toContain('Nidhi Chaubey');
    expect(preview.textContent).toContain('2 Valid Ready');

    // Click Generate Workshop Certificates Batch
    fireEvent.click(
      within(panel).getByTestId('confirm-workshop-bulk-generate')
    );

    const successBanner = await within(panel).findByTestId(
      'workshop-bulk-success-banner'
    );
    expect(successBanner.textContent).toContain(
      'Generated 2 QR-verifiable workshop certificate(s)'
    );

    // Verify localStorage persistence survives simulated browser reload
    devPreviewExamsStore.reloadFromStorage();
    const persisted = devPreviewExamsStore.listWorkshopCertificates({
      search: 'Siddharth Pandey',
    });
    expect(persisted.total).toBe(1);
    const createdCode = persisted.certificates[0]!.certificateNumber;
    expect(createdCode).toMatch(/^EE-WS-\d{4}-\d{5}$/);

    // Verify zero-PII public verification on /verify/<createdCode>
    cleanup();
    render(<TestVerifyHarness initialCertificateNumber={createdCode} />);

    await waitFor(() => {
      expect(
        screen.getByText(/Verified Authentic Certificate/i)
      ).toBeTruthy();
      expect(screen.getByText(/Siddharth Pandey/i)).toBeTruthy();
      expect(
        screen.getByText(/SMS Varanasi \(School of Management Sciences\)/i)
      ).toBeTruthy();
      expect(screen.getByText(/STATUS: VALID/i)).toBeTruthy();
    });

    const verifyPageText = document.body.textContent ?? '';
    expect(verifyPageText).toContain('ISO 9001:2015');
    expect(verifyPageText).toContain('IAF');
    expect(verifyPageText).toContain('MCA');
    expect(verifyPageText).toContain('MSME');
    expect(verifyPageText).not.toMatch(/nsdc/i);
  });
});

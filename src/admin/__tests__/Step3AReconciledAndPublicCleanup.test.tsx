// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUpdateAdmissionSchema } from '../../../server/crm/crmValidation';
import { normalizeGoogleDriveShareUrl } from '../../../server/crm/reconciledRegister';
import { updateStudentProfileSchema } from '../../../server/finance/financeValidation';
import { AndroidAppShowcase } from '../../components/AndroidAppShowcase';
import { FounderPortraitCard } from '../../components/FounderPortraitCard';
import { GoogleReviewsBanner } from '../../components/GoogleReviewsBanner';
import { Navbar } from '../../components/Navbar';
import { HomePage } from '../../pages/HomePage';
import {
  BooksStorePage,
  FreeTestsHubPage,
  JobsPlacementsPage,
  PartnersFranchisePage,
  PayFeesOnlinePage,
  PoliciesLegalPage,
} from '../../pages/PublicHubPages';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { clearInMemoryCsrfToken } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { devPreviewExamsStore } from '../services/devPreviewExamsStore';

function TestAdminHarness({ initialPath }: { initialPath: string }) {
  const [path, setPath] = useState(initialPath);
  return <AdminApp currentPath={path} navigate={setPath} />;
}

describe('Step 3A — Public Header/Hubs Cleanup, Since 2003 Standardization & Reconciled S. No. 119 Register', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearInMemoryCsrfToken();
    devPreviewStore.reset();
    devPreviewExamsStore.reset();
    setAdminDevPreviewTestOverride(true);
  });

  afterEach(() => {
    devPreviewStore.reset();
    devPreviewExamsStore.reset();
    window.localStorage.clear();
    setAdminDevPreviewTestOverride(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders organized Navbar links without Coming Soon tags and routes live hub pages cleanly', () => {
    const navigate = vi.fn();
    render(<Navbar currentPath="/" navigate={navigate} />);

    const nav = screen.getByRole('navigation', { name: /Primary Navigation/i });
    for (const label of [
      'Home',
      'About',
      'Founder',
      'Courses',
      'Our e-Books',
      'Franchisee Partner',
      'Services',
      'Login',
    ]) {
      expect(within(nav).getByText(label)).toBeTruthy();
    }
    fireEvent.click(within(nav).getByRole('button', { name: /^Services$/i }));
    for (const svcLabel of [
      'Verify Certificate',
      'Free Online Tests',
      'Pay Fees Online',
      'Jobs & Placements',
    ]) {
      expect(screen.getByRole('menuitem', { name: new RegExp(svcLabel, 'i') })).toBeTruthy();
    }
    expect(document.body.textContent ?? '').not.toMatch(/coming soon/i);

    cleanup();
    render(
      <>
        <FreeTestsHubPage navigate={navigate} onOpenCareerQuiz={vi.fn()} />
        <PayFeesOnlinePage navigate={navigate} />
        <BooksStorePage navigate={navigate} />
        <JobsPlacementsPage navigate={navigate} />
        <PartnersFranchisePage navigate={navigate} />
        <PoliciesLegalPage navigate={navigate} />
      </>
    );

    expect(
      screen.getByRole('heading', { name: /Free Online Practice Tests/i })
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: /Pay Fees Online & Verify Official Receipts/i })
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: /Jobs, Career Readiness & Placement Support/i })
    ).toBeTruthy();

    // Test interactive MCQ quiz submit on FreeTestsHubPage (answer Q1 option A, then check score)
    const optionButtons = screen.getAllByRole('button', { name: /^A\./i });
    fireEvent.click(optionButtons[0]!);
    const submitBtn = screen.getByRole('button', { name: /Check Score & Explanations/i });
    fireEvent.click(submitBtn);
    expect(screen.getByText(/Instant Assessment Result/i)).toBeTruthy();
    expect(document.body.textContent ?? '').not.toMatch(/coming soon|phase 1\.1/i);
  });

  it('removes duplicate HomePage sections, omits Official App ID from AndroidAppShowcase, and standardizes Since 2003', () => {
    render(
      <>
        <HomePage navigate={vi.fn()} onOpenCareerQuiz={vi.fn()} />
        <AndroidAppShowcase />
        <FounderPortraitCard />
        <GoogleReviewsBanner />
      </>
    );

    const fullText = document.body.textContent ?? '';
    expect(fullText).not.toMatch(/22\+\s*Years|23\+\s*Years/i);
    expect(fullText).not.toMatch(/Official App ID:\s*co\.learnol\.gsmor/i);
    expect(fullText).toMatch(/Since 2003/i);
    expect(screen.queryByText(/Career Yatra — Free Career Path Assessment/i)).toBeNull();
    expect(screen.queryByText(/Instant QR verification/i)).toBeNull();
    expect(screen.queryByText(/Secure fee & receipt desk/i)).toBeNull();
    expect(screen.queryByText(/Authorized center network/i)).toBeNull();
  });

  it('enforces S. No. 119 Zod privacy & security constraints (blocks govt IDs, unsafe URLs, >10 installments; normalizes Drive links)', () => {
    expect(
      normalizeGoogleDriveShareUrl(
        'https://drive.google.com/file/d/1A2B3C4D5E6F7G8H9I0J/view?usp=sharing'
      )
    ).toBe('https://lh3.googleusercontent.com/d/1A2B3C4D5E6F7G8H9I0J');

    // Disallowed Government ID documents must fail Zod validation on both endpoints
    const badDocPayload = {
      documentsJson: [
        {
          id: 'doc-1',
          title: 'Student Aadhaar Card Front',
          documentType: 'ACADEMIC_OTHER' as const,
          folderPath: 'Empower-Private-Student-Docs/EE-STU-2026-0201_Saurabh_Pandey',
          url: null,
          fileName: null,
          mimeType: null,
          uploadedAt: '2026-03-10T10:00:00Z',
          privateOnly: true as const,
        },
      ],
    };
    expect(adminUpdateAdmissionSchema.safeParse(badDocPayload).success).toBe(false);
    expect(updateStudentProfileSchema.safeParse(badDocPayload).success).toBe(false);

    const badPanPayload = {
      documentsJson: [
        {
          id: 'doc-2',
          title: 'PAN Card Copy',
          documentType: 'ACADEMIC_OTHER' as const,
          folderPath: 'Empower-Private-Student-Docs/EE-STU-2026-0201_Saurabh_Pandey',
          url: null,
          fileName: null,
          mimeType: null,
          uploadedAt: '2026-03-10T10:00:00Z',
          privateOnly: true as const,
        },
      ],
    };
    expect(adminUpdateAdmissionSchema.safeParse(badPanPayload).success).toBe(false);

    // Unsafe URLs & SVGs blocked
    expect(
      adminUpdateAdmissionSchema.safeParse({
        studentPhotoUrl: 'javascript:alert(1)',
      }).success
    ).toBe(false);
    expect(
      adminUpdateAdmissionSchema.safeParse({
        studentPhotoUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      }).success
    ).toBe(false);

    // Max 10 installments enforced
    const elevenInstallments = Array.from({ length: 11 }, (_, i) => ({
      installmentNo: i + 1 <= 10 ? i + 1 : 10,
      amount: 1000,
    }));
    expect(
      adminUpdateAdmissionSchema.safeParse({
        installmentsJson: elevenInstallments,
      }).success
    ).toBe(false);

    // Valid reconciled update passes and normalizes Google Drive URL
    const validParsed = adminUpdateAdmissionSchema.safeParse({
      registrationNo: 'EE/2026/0119',
      rollNo: 'CAE-019',
      admissionDate: '2026-03-10',
      guardianName: 'Rajeshwar Pandey',
      guardianContact: '+91 9415223344',
      academicQualification: 'Graduate (B.Com)',
      batchTiming: '08:00 AM - 09:30 AM',
      kitIssued: true,
      kitIssuedDate: '2026-03-12',
      studyMaterialIssued: true,
      studyMaterialIssuedDate: '2026-03-12',
      giftOffered: false,
      giftNotes: null,
      installmentsJson: [
        {
          installmentNo: 1,
          amount: 4999,
          paidDate: '2026-03-10',
          receiptNo: 'EE-RCP-2026-0301',
          paymentMode: 'UPI',
          transactionRef: 'UTR123456',
          bankDetails: 'Primary Current A/C',
        },
      ],
      moduleExamRecordsJson: [
        {
          moduleNo: 1,
          moduleTitle: 'TallyPrime + GST',
          assignmentSubmitted: true,
          maxMarks: 100,
          obtainedMarks: 88,
          examDate: '2026-04-01',
          passed: true,
        },
      ],
      overallPercentage: 88,
      finalGrade: 'A+',
      placementDetails: {
        companyName: 'Kashi Traders Pvt. Ltd.',
        location: 'Varanasi',
        jobRole: 'Accounts Executive',
        salary: '₹18,000 / month',
        placementDate: '2026-05-01',
        status: 'PLACED',
      },
      studentPhotoUrl:
        'https://drive.google.com/file/d/photoDrive123456/view?usp=sharing',
      documentsJson: [
        {
          id: 'doc-valid-1',
          title: 'B.Com Final Marksheet',
          documentType: 'MARKSHEET',
          folderPath: 'Empower-Private-Student-Docs/EE-STU-2026-0201_Saurabh_Pandey',
          url: 'https://cdn.empowereducare.com/private/doc.pdf',
          fileName: 'marksheet.pdf',
          mimeType: 'application/pdf',
          uploadedAt: '2026-03-10T10:00:00Z',
          privateOnly: true,
        },
      ],
    });
    expect(validParsed.success).toBe(true);
    if (validParsed.success) {
      expect(validParsed.data.studentPhotoUrl).toBe(
        'https://lh3.googleusercontent.com/d/photoDrive123456'
      );
      expect(validParsed.data.guardianContact).toBe('9415223344');
    }
  });

  it('edits all 5 reconciled S. No. 119 tabs in AdminAdmissionsPage, persists via localStorage, and syncs to Student 360', async () => {
    render(<TestAdminHarness initialPath="/admin/admissions" />);

    await waitFor(() => {
      expect(screen.getByText('EE-ADM-2026-0106')).toBeTruthy();
    });

    // Open Saurabh Pandey admission drawer
    const row = screen.getByText('EE-ADM-2026-0106').closest('tr');
    expect(row).not.toBeNull();
    fireEvent.click(within(row!).getByRole('button', { name: /Edit/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Admission Details/i })).toBeTruthy();
    });

    // All 5 tabs must be present
    for (const tabLabel of [
      'Profile & Docs',
      'Kit & Materials',
      'Installments (1–10)',
      'Module Marks',
      'Job Placement',
    ]) {
      expect(screen.getByRole('tab', { name: tabLabel })).toBeTruthy();
    }

    // Attempt to add a disallowed Aadhaar document -> client policy check blocks it
    fireEvent.change(screen.getByLabelText(/Academic document title/i), {
      target: { value: 'My Aadhaar Card Scan' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add to Vault/i }));
    expect(
      screen.getByText(/Government ID documents \(Aadhaar, PAN, Passport, Voter ID\) are strictly excluded/i)
    ).toBeTruthy();

    // Update Roll No. on Profile & Docs tab
    fireEvent.change(screen.getByLabelText(/Roll No\./i), {
      target: { value: 'CAE-M1-999' },
    });

    // Switch to Kit & Materials tab & toggle giftOffered
    fireEvent.click(screen.getByRole('tab', { name: 'Kit & Materials' }));
    fireEvent.click(screen.getByLabelText(/Promotional Gift Offered/i));

    // Switch to Installments (1-10) tab and add a second installment
    fireEvent.click(screen.getByRole('tab', { name: 'Installments (1–10)' }));
    fireEvent.click(screen.getByRole('button', { name: /Add Installment/i }));
    expect(screen.getByText(/Register Installment Entries \(2\/10\)/i)).toBeTruthy();

    // Switch to Module Marks tab & update Overall Percentage
    fireEvent.click(screen.getByRole('tab', { name: 'Module Marks' }));
    fireEvent.change(screen.getByLabelText(/Overall Percentage/i), {
      target: { value: '91' },
    });

    // Switch to Job Placement tab & set employer
    fireEvent.click(screen.getByRole('tab', { name: 'Job Placement' }));
    fireEvent.change(screen.getByLabelText(/Placement Status/i), {
      target: { value: 'PLACED' },
    });
    fireEvent.change(screen.getByLabelText(/Employer \/ Company Name/i), {
      target: { value: 'Varanasi Infra Finserve' },
    });

    // Save admission changes
    fireEvent.click(screen.getByRole('button', { name: /Save Admission Changes/i }));

    await waitFor(() => {
      expect(screen.getByText(/Updated admission EE-ADM-2026-0106/i)).toBeTruthy();
    });

    // Simulate full browser reload from localStorage
    devPreviewStore.reloadFromStorage();
    cleanup();

    // Open Student 360 drawer for Saurabh Pandey and verify synced S. No. 119 register fields persisted!
    render(<TestAdminHarness initialPath="/admin/students" />);
    await waitFor(() => {
      expect(screen.getByText('EE-STU-2026-0201')).toBeTruthy();
    });
    const stuRow = screen.getByText('EE-STU-2026-0201').closest('tr');
    expect(stuRow).not.toBeNull();
    fireEvent.click(within(stuRow!).getByRole('button', { name: /View 360/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Student 360 Profile/i })).toBeTruthy();
    });

    expect((screen.getByLabelText(/Roll No\./i) as HTMLInputElement).value).toBe(
      'CAE-M1-999'
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Job Placement' }));
    expect(
      (screen.getByLabelText(/Employer \/ Company Name/i) as HTMLInputElement).value
    ).toBe('Varanasi Infra Finserve');
  });
});

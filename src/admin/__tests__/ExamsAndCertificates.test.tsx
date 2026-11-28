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
import { VerifyCertificatePage } from '../../pages/VerifyCertificatePage';
import { StudentPortalPage } from '../../pages/student/StudentPortalPage';
import { setStudentDevPreviewTestOverride } from '../../services/studentPortalService';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { clearInMemoryCsrfToken } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { devPreviewExamsStore } from '../services/devPreviewExamsStore';

function TestAdminExamsHarness({
  initialPath = '/admin/exams',
}: {
  initialPath?: string;
}) {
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

describe('Phase 7.0 Examination, Online Assessments & QR-Verifiable Certificates UI', () => {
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

  it('renders /admin/exams with issued certificates, supports Certificate/Marksheet Preview modal (Print + Save PDF), and lets admin add a new MCQ', async () => {
    render(<TestAdminExamsHarness />);

    await waitFor(() => {
      expect(screen.getAllByText(/EE-CERT-2026-00001/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Neha Agarwal/i).length).toBeGreaterThan(0);
    });

    // Open Certificate Preview modal
    const certButtons = screen.getAllByRole('button', {
      name: /^Certificate$/i,
    });
    fireEvent.click(certButtons[0]!);

    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(
        within(dialog).getByRole('button', { name: /Official Certificate/i })
      ).toBeTruthy();
      expect(within(dialog).getByRole('button', { name: /Print/i })).toBeTruthy();
      expect(within(dialog).getByRole('button', { name: /Save PDF/i })).toBeTruthy();
    });

    // Switch to Statement of Marks view inside modal
    const dialog = screen.getByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('button', { name: /Statement of Marks/i })
    );
    await waitFor(() => {
      expect(
        within(dialog).getAllByText(/Statement of Marks/i).length
      ).toBeGreaterThan(0);
    });

    // Close preview modal
    fireEvent.click(
      within(dialog).getByRole('button', { name: /Close certificate preview/i })
    );

    // Open Add MCQ Question modal and create a new question
    fireEvent.click(
      screen.getByRole('button', { name: /Add MCQ Question/i })
    );

    const mcqDialog = await screen.findByRole('dialog', {
      name: /Add MCQ Question/i,
    });
    fireEvent.change(
      within(mcqDialog).getByPlaceholderText(
        /Enter the official examination question/i
      ),
      {
        target: {
          value:
            'Which GST return summarizes monthly outward supplies in TallyPrime?',
        },
      }
    );

    const textInputs = mcqDialog.querySelectorAll('input[type="text"]');
    // Option A, B, C, D are the first 4 text inputs
    fireEvent.change(textInputs[0]!, { target: { value: 'GSTR-1' } });
    fireEvent.change(textInputs[1]!, { target: { value: 'GSTR-2A' } });
    fireEvent.change(textInputs[2]!, { target: { value: 'GSTR-3B' } });
    fireEvent.change(textInputs[3]!, { target: { value: 'GSTR-9' } });

    fireEvent.click(
      within(mcqDialog).getByRole('button', { name: /Save Question/i })
    );

    // Switch to Question Bank tab and confirm new MCQ is saved
    fireEvent.click(screen.getByRole('tab', { name: /Question Bank/i }));

    await waitFor(() => {
      expect(
        screen.getByText(
          /Which GST return summarizes monthly outward supplies in TallyPrime\?/i
        )
      ).toBeTruthy();
    });

    // Open Bulk Import Excel / CSV modal, upload a CSV file, preview rows, and import
    fireEvent.click(screen.getByTestId('open-bulk-import-mcq-button'));
    const bulkModal = await screen.findByTestId('bulk-import-mcq-modal');
    const csvContent = [
      'course_code,module_number,question_text,option_a,option_b,option_c,option_d,correct_option,marks,difficulty,explanation',
      'EE-MASTER-01,1,"Which shortcut copies selected text in Windows?",Ctrl+X,Ctrl+C,Ctrl+V,Ctrl+Z,B,2,EASY,"Ctrl+C copies to clipboard."',
    ].join('\n');
    const csvFile = new File([csvContent], 'mcqs.csv', { type: 'text/csv' });
    // Polyfill File.arrayBuffer if running in minimal jsdom
    if (typeof csvFile.arrayBuffer !== 'function') {
      Object.defineProperty(csvFile, 'arrayBuffer', {
        value: async () => new TextEncoder().encode(csvContent).buffer,
      });
    }
    const fileInput = within(bulkModal).getByTestId('bulk-mcq-file-input');
    fireEvent.change(fileInput, { target: { files: [csvFile] } });

    await waitFor(() => {
      expect(
        within(bulkModal).getByText(/Which shortcut copies selected text in Windows\?/i)
      ).toBeTruthy();
    });

    fireEvent.click(within(bulkModal).getByTestId('confirm-bulk-import-button'));

    await waitFor(() => {
      expect(
        within(bulkModal).getByTestId('bulk-import-result-banner').textContent
      ).toContain('1 imported');
    });

    fireEvent.click(within(bulkModal).getByRole('button', { name: /Done & Close/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Which shortcut copies selected text in Windows\?/i)
      ).toBeTruthy();
    });
  });

  it('allows a student on /student to switch to Online Exams & Results, take a timed MCQ exam, receive instant auto-graded scorecard, and inspect My Certificates', async () => {
    render(<TestStudentHarness />);

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Saurabh Pandey/i)).toBeTruthy();
    });

    // Switch to Online Exams & Results tab
    fireEvent.click(
      screen.getByRole('button', { name: /Online Exams & Results/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/CAE Final Certification Exam/i)).toBeTruthy();
    });

    // Start an exam
    const startButtons = screen.getAllByRole('button', {
      name: /Start Exam|Retake Exam/i,
    });
    fireEvent.click(startButtons[0]!);

    await waitFor(() => {
      expect(screen.getByText(/Question 1 of/i)).toBeTruthy();
      expect(
        screen.getByRole('button', { name: /Submit Exam for Grading/i })
      ).toBeTruthy();
    });

    // Select an answer option and submit exam
    const radioButtons = screen.getAllByRole('radio');
    fireEvent.click(radioButtons[0]!);

    fireEvent.click(
      screen.getByRole('button', { name: /Submit Exam for Grading/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/Instant Scorecard/i)).toBeTruthy();
      expect(screen.getByText(/Question-by-Question Review/i)).toBeTruthy();
    });

    // Switch to My Certificates tab and verify issued certificate with Print + Save PDF
    fireEvent.click(screen.getByRole('button', { name: /My Certificates/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/My Official Certificates & Marksheets/i)
      ).toBeTruthy();
      expect(screen.getByText(/EE-CERT-2026-00002/i)).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Preview \/ Print/i })
    );
    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(
        within(dialog).getAllByText(/EE-CERT-2026-00002/i).length
      ).toBeGreaterThan(0);
      expect(
        within(dialog).getByRole('button', { name: /Save PDF/i })
      ).toBeTruthy();
    });
  });

  it('verifies official certificates on public /verify with zero PII and resolves unknown codes as NOT_FOUND', async () => {
    render(
      <TestVerifyHarness initialCertificateNumber="EE-CERT-2026-00001" />
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Verified Authentic Certificate/i)
      ).toBeTruthy();
      expect(screen.getByText(/Neha Agarwal/i)).toBeTruthy();
      expect(screen.getByText(/STATUS: VALID/i)).toBeTruthy();
      expect(screen.getByText(/Grade A/i)).toBeTruthy();
    });

    // Ensure zero PII rendered on public /verify page
    const pageText = document.body.textContent ?? '';
    expect(pageText).not.toContain('98390');
    expect(pageText).not.toContain('balanceDue');
    expect(pageText).not.toContain('feeOverride');

    // Look up an unknown certificate number once initial verification settles
    const verifyBtn = await screen.findByRole('button', {
      name: /Verify Certificate/i,
    });
    const input = screen.getByLabelText(/Certificate Number/i);
    fireEvent.change(input, { target: { value: 'EE-CERT-2026-99999' } });
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(screen.getByText(/Certificate Record Not Found/i)).toBeTruthy();
    });
  });
});

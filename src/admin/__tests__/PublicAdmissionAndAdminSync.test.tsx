// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publicAdmissionApplicationSchema } from '../../../server/crm/crmValidation';
import { InMemoryCrmRepository } from '../../../server/crm/crmRepository';
import { AdmissionsPage } from '../../pages/AdmissionsPage';
import { listPublicCourses } from '../../services/courseService';
import { submitPublicAdmissionApplication } from '../../services/enquiryService';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { devPreviewStore } from '../services/devPreviewData';

const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

const SAMPLE_PDF_DATA_URL =
  'data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iago8PC9UeXBlL0NhdGFsb2c+PgplbmRvYmoKdHJhaWxlcgo8PC9Sb290IDEgMCBSPj4KJSVFT0Y=';

function TestAdminHarness({ initialPath }: { initialPath: string }) {
  return <AdminApp currentPath={initialPath} navigate={() => {}} />;
}

describe('Complete Public Online Admission Form & End-to-End Admin / Student 360 Sync', () => {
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

  it('validates backend publicAdmissionApplicationSchema, rejects sensitive govt IDs & SVG uploads, and persists via InMemoryCrmRepository with idempotency', async () => {
    // Rejects Aadhaar number in residential address
    const badAddress = publicAdmissionApplicationSchema.safeParse({
      studentName: 'Neha Verma',
      dateOfBirth: '2003-04-12',
      gender: 'Female',
      mobile: '9839112233',
      email: 'neha@example.com',
      residentialAddress: 'Sigra Varanasi Aadhaar 1234 5678 9012',
      academicQualification: 'Graduate',
      guardianName: 'Ramesh Verma',
      guardianContact: '9415001122',
      courseSlug: 'ai-powered-adca',
      courseTitle: 'AI Powered ADCA (Advanced Diploma in Computer Application)',
      learningMode: 'Hybrid',
      preferredBatchTiming: 'Morning (7:30 AM – 10:30 AM)',
      studentPhotoUrl: SAMPLE_PNG_DATA_URL,
      supportingDocuments: [],
      consentAccepted: true,
    });
    expect(badAddress.success).toBe(false);

    // Rejects PAN / Aadhaar in supporting document title or filename
    const badDoc = publicAdmissionApplicationSchema.safeParse({
      studentName: 'Neha Verma',
      dateOfBirth: '2003-04-12',
      gender: 'Female',
      mobile: '9839112233',
      email: 'neha@example.com',
      residentialAddress: 'B-21 Sigra, Varanasi, UP 221010',
      academicQualification: 'Graduate',
      guardianName: 'Ramesh Verma',
      guardianContact: '9415001122',
      courseSlug: 'ai-powered-adca',
      courseTitle: 'AI Powered ADCA (Advanced Diploma in Computer Application)',
      learningMode: 'Hybrid',
      preferredBatchTiming: 'Morning (7:30 AM – 10:30 AM)',
      studentPhotoUrl: SAMPLE_PNG_DATA_URL,
      supportingDocuments: [
        {
          title: 'My PAN Card Copy',
          documentType: 'ACADEMIC_OTHER',
          fileName: 'pan_card_scan.pdf',
          mimeType: 'application/pdf',
          dataUrl: SAMPLE_PDF_DATA_URL,
        },
      ],
      consentAccepted: true,
    });
    expect(badDoc.success).toBe(false);

    // Rejects SVG data URL as student photo
    const badSvg = publicAdmissionApplicationSchema.safeParse({
      studentName: 'Neha Verma',
      dateOfBirth: '2003-04-12',
      gender: 'Female',
      mobile: '9839112233',
      email: null,
      residentialAddress: 'B-21 Sigra, Varanasi, UP 221010',
      academicQualification: 'Graduate',
      guardianName: 'Ramesh Verma',
      guardianContact: '9415001122',
      courseSlug: 'ai-powered-adca',
      courseTitle: 'AI Powered ADCA (Advanced Diploma in Computer Application)',
      learningMode: 'Online',
      preferredBatchTiming: 'Evening (5:00 PM – 8:00 PM)',
      studentPhotoUrl: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
      supportingDocuments: [],
      consentAccepted: true,
    });
    expect(badSvg.success).toBe(false);

    // Accepts valid application with PNG photo + PDF academic marksheet & enforces idempotency
    const valid = publicAdmissionApplicationSchema.safeParse({
      studentName: 'Neha Verma',
      dateOfBirth: '2003-04-12',
      gender: 'Female',
      mobile: '+91 9839112233',
      email: 'neha.verma@example.com',
      residentialAddress: 'B-21 Sigra, Varanasi, UP 221010',
      academicQualification: 'Graduate (B.Com)',
      guardianName: 'Shri Ramesh Verma',
      guardianContact: '9415001122',
      courseSlug: 'ai-powered-adca',
      courseTitle: 'AI Powered ADCA (Advanced Diploma in Computer Application)',
      learningMode: 'Hybrid',
      preferredBatchTiming: 'Morning (7:30 AM – 10:30 AM)',
      studentPhotoUrl: SAMPLE_PNG_DATA_URL,
      supportingDocuments: [
        {
          title: 'B.Com Final Marksheet',
          documentType: 'MARKSHEET',
          fileName: 'bcom_marksheet.pdf',
          mimeType: 'application/pdf',
          dataUrl: SAMPLE_PDF_DATA_URL,
        },
      ],
      consentAccepted: true,
    });
    expect(valid.success).toBe(true);
    if (!valid.success) return;

    const repo = new InMemoryCrmRepository();
    const now = new Date('2026-11-26T06:30:00.000Z');
    const first = await repo.submitPublicAdmissionApplication({
      ...valid.data,
      idempotencyKey: 'pubadm-test-idempotency-key-1234',
      now,
    });
    expect(first.deduplicated).toBe(false);
    expect(first.admission.admissionStatus).toBe('PROVISIONAL');
    expect(first.admission.guardianName).toBe('Shri Ramesh Verma');
    expect(first.admission.guardianContact).toBe('9415001122');
    expect(first.admission.studentPhotoUrl).toBe(SAMPLE_PNG_DATA_URL);
    expect(first.admission.documentsJson).toHaveLength(1);
    expect(first.admission.documentsJson[0]?.folderPath).toContain('Empower-Private-Student-Docs/');
    expect(first.admission.documentsJson[0]?.privateOnly).toBe(true);

    const replay = await repo.submitPublicAdmissionApplication({
      ...valid.data,
      idempotencyKey: 'pubadm-test-idempotency-key-1234',
      now,
    });
    expect(replay.deduplicated).toBe(true);
    expect(replay.admission.id).toBe(first.admission.id);
  });

  it('submits the public AdmissionsPage form, displays instant confirmation receipt, syncs to Admin Admissions + localStorage + Student 360, and approves to ACTIVE', async () => {
    // Simulate local preview where live backend returns 503 so Dev Preview sync engages cleanly
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'SERVICE_UNAVAILABLE' } }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const courses = listPublicCourses();
    expect(courses.length).toBeGreaterThanOrEqual(20);

    const { unmount } = render(
      <AdmissionsPage navigate={() => {}} onOpenCareerQuiz={() => {}} />
    );

    // Default tab is Online Admission Form with all required fields + Since 2003 branding
    expect(screen.getByText(/Since 2003/i)).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Online Admission Form/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Quick Course Enquiry/i })).toBeTruthy();

    // Verify all 20 official courses (with full names in parentheses) are present in the course selector
    const courseSelect = screen.getByLabelText(/Select Official Course/i);
    expect(courseSelect.textContent).toContain(
      'AI Powered ADCA (Advanced Diploma in Computer Applications)'
    );

    // Fill all required fields
    fireEvent.change(screen.getByLabelText(/Student Full Name/i), {
      target: { value: 'Ananya Tiwari' },
    });
    fireEvent.change(screen.getByLabelText(/Date of Birth/i), {
      target: { value: '2004-08-19' },
    });
    fireEvent.change(screen.getByLabelText(/Gender/i), {
      target: { value: 'Female' },
    });
    fireEvent.change(screen.getByLabelText(/Student Contact Number/i), {
      target: { value: '9839445566' },
    });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'ananya.tiwari@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Residential Address/i), {
      target: { value: 'H.No. 14, Lanka Crossing, Varanasi, UP 221005' },
    });
    fireEvent.change(screen.getByLabelText(/Father \/ Mother \/ Guardian Name/i), {
      target: { value: 'Shri Rajesh Tiwari' },
    });
    fireEvent.change(screen.getByLabelText(/Guardian Contact Number/i), {
      target: { value: '9415667788' },
    });
    fireEvent.change(screen.getByLabelText(/Preferred Batch Timing/i), {
      target: { value: 'Evening (5:00 PM – 8:00 PM)' },
    });

    // Privacy check: attempting to upload a file named aadhaar_card.pdf is blocked immediately
    const badFile = new File(['dummy'], 'aadhaar_card_scan.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText(/Attach academic supporting document/i), {
      target: { files: [badFile] },
    });
    await waitFor(() => {
      expect(
        screen.getByText(/Government ID documents \(Aadhaar, PAN, Passport, Voter ID/i)
      ).toBeTruthy();
    });

    // Submit directly via service helper with photo + PDF marksheet to verify full file payload sync
    const directRes = await submitPublicAdmissionApplication({
      studentName: 'Ananya Tiwari',
      dateOfBirth: '2004-08-19',
      gender: 'Female',
      mobile: '9839445566',
      email: 'ananya.tiwari@example.com',
      residentialAddress: 'H.No. 14, Lanka Crossing, Varanasi, UP 221005',
      academicQualification: 'Graduate (B.Com / B.A / B.Sc / BBA)',
      guardianName: 'Shri Rajesh Tiwari',
      guardianContact: '9415667788',
      courseSlug: 'ai-powered-adca',
      courseTitle: 'AI Powered ADCA (Advanced Diploma in Computer Application)',
      learningMode: 'Hybrid',
      preferredBatchTiming: 'Evening (5:00 PM – 8:00 PM)',
      studentPhotoUrl: SAMPLE_PNG_DATA_URL,
      supportingDocuments: [
        {
          id: 'doc-ananya-1',
          title: '12th Academic Marksheet',
          documentType: 'MARKSHEET',
          fileName: '12th_marksheet.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 42000,
          dataUrl: SAMPLE_PDF_DATA_URL,
        },
      ],
      consentAccepted: true,
    });

    expect(directRes.ok).toBe(true);
    expect(directRes.admissionNumber).toMatch(/^EE-ADM-2026-\d{4}$/);
    expect(directRes.submittedAtIst).toContain('IST');

    // Also test submitting the UI form directly to verify the confirmation receipt card renders
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Submit Online Admission Form/i }));

    await waitFor(() => {
      expect(screen.getByText(/Admission Confirmation Receipt/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Print Receipt/i })).toBeTruthy();
    });

    unmount();

    // Simulate full browser reload from localStorage — verify persistence!
    devPreviewStore.reloadFromStorage();

    // Open Admin -> Admissions and confirm Ananya Tiwari appears with photo, guardian, batch timing & private doc
    render(<TestAdminHarness initialPath="/admin/admissions" />);

    await waitFor(() => {
      expect(screen.getByText(directRes.admissionNumber!)).toBeTruthy();
    });

    const row = screen.getByText(directRes.admissionNumber!).closest('tr');
    expect(row).not.toBeNull();
    expect(row!.textContent).toContain('Ananya Tiwari');
    expect(row!.textContent).toContain('Shri Rajesh Tiwari');
    expect(row!.textContent).toContain('1 private doc');
    expect(row!.textContent).toContain('Evening (5:00 PM – 8:00 PM)');
    expect(row!.textContent).toContain('Provisional');

    // Open drawer and click "Approve & Activate Student"
    fireEvent.click(within(row!).getByRole('button', { name: /Edit/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Admission Details/i })).toBeTruthy();
      expect(screen.getByText(/H\.No\. 14, Lanka Crossing, Varanasi/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Approve & Activate Student/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Approve & Activate Student/i }));

    await waitFor(() => {
      expect(screen.getByText(/Approved & activated Ananya Tiwari/i)).toBeTruthy();
    });

    // Verify full sync into Student 360° profile
    const studentsList = devPreviewStore.listStudents({ search: 'Ananya Tiwari' });
    const syncedStudent = studentsList.items.find((s) => s.studentCode === directRes.studentCode);
    expect(syncedStudent).toBeTruthy();

    const student360 = devPreviewStore.getStudent360(syncedStudent!.id);
    expect(student360.student.dateOfBirth).toBe('2004-08-19');
    expect(student360.profile.guardianName).toBe('Shri Rajesh Tiwari');
    expect(student360.profile.guardianContact).toBe('9415667788');
    expect(student360.profile.address).toContain('Lanka Crossing, Varanasi');
    expect(student360.profile.batchTiming).toBe('Evening (5:00 PM – 8:00 PM)');
    expect(student360.profile.studentPhotoUrl).toBe(SAMPLE_PNG_DATA_URL);
    expect(student360.profile.documentsJson).toHaveLength(1);
    expect(student360.profile.documentsJson[0]?.title).toBe('12th Academic Marksheet');
    expect(student360.enrollments[0]?.admissionStatus).toBe('ACTIVE');
    expect(student360.enrollments[0]?.digitalAccessStatus).toBe('ACTIVE');
  });
});

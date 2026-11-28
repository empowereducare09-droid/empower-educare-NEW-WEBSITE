// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { submitAdmissionEnquiry, submitCareerQuizLead } from '../../services/enquiryService';
import { AdminApp } from '../AdminApp';
import { DEV_PREVIEW_BANNER_TEXT, setAdminDevPreviewTestOverride } from '../devPreview';
import { clearInMemoryCsrfToken } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';

function TestAdminHarness({ initialPath }: { initialPath: string }) {
  const [path, setPath] = useState(initialPath);
  return <AdminApp currentPath={path} navigate={setPath} />;
}

describe('Phase 3.0 Admin CRM, Admissions Register & Development Preview Mode', () => {
  beforeEach(() => {
    clearInMemoryCsrfToken();
    devPreviewStore.reset();
    setAdminDevPreviewTestOverride(true);
  });

  afterEach(() => {
    setAdminDevPreviewTestOverride(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('auto-activates Development Preview Mode with explicit banner and renders interactive CRM Dashboard KPIs & tabs', async () => {
    render(<TestAdminHarness initialPath="/admin/crm" />);

    // Dev preview banner must be visible without requiring login
    await waitFor(() => {
      expect(screen.getByText(DEV_PREVIEW_BANNER_TEXT)).toBeTruthy();
    });

    // CRM Dashboard renders KPIs & seeded preview leads
    expect(
      screen.getByRole('heading', { name: /Leads Pipeline & Follow-Up Management/i })
    ).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText('Vikramaditya Yadav')).toBeTruthy();
      expect(screen.getByText('Shruti Jaiswal')).toBeTruthy();
    });

    // Switch to Hot Leads workspace tab
    fireEvent.click(screen.getByRole('tab', { name: /Hot Leads/i }));
    await waitFor(() => {
      expect(screen.getByText('Vikramaditya Yadav')).toBeTruthy();
    });
  });

  it('opens Lead Detail drawer, enforces LOST closure reason, and converts lead to Admission with separated Online vs Classroom fees', async () => {
    render(<TestAdminHarness initialPath="/admin/crm" />);

    await waitFor(() => {
      expect(screen.getByText('Vikramaditya Yadav')).toBeTruthy();
    });

    // Open Vikramaditya Yadav detail drawer
    const manageButtons = screen.getAllByRole('button', { name: /Manage/i });
    fireEvent.click(manageButtons[1]!);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Convert to Admission/i })).toBeTruthy();
    });

    // Attempt LOST status transition without reason -> client validation blocks
    const statusSelect = screen.getByLabelText(/Next lead status/i);
    fireEvent.change(statusSelect, { target: { value: 'LOST' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Status/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });

    // Open Convert to Admission modal and verify separate Online & Optional Classroom fee inputs
    fireEvent.click(screen.getByRole('button', { name: /Convert to Admission/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Fee Separation \(Online Course Fee vs Optional Classroom Fee\)/i)
      ).toBeTruthy();
    });

    expect(screen.getByLabelText(/Online Course Fee \(INR\)/i)).toBeTruthy();
    expect(
      screen.getByLabelText(/Student opted for Optional Classroom Training/i)
    ).toBeTruthy();

    // Confirm conversion
    fireEvent.click(screen.getByRole('button', { name: /Confirm Admission Conversion/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/EE-ADM-/i).length).toBeGreaterThan(0);
    });
  });

  it('navigates to Admissions Register, displays separated fee columns, and updates an admission record', async () => {
    render(<TestAdminHarness initialPath="/admin/admissions" />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Official Admissions Register/i })
      ).toBeTruthy();
    });

    await waitFor(() => {
      expect(screen.getByText('EE-ADM-2026-0106')).toBeTruthy();
      expect(screen.getAllByText('Saurabh Pandey').length).toBeGreaterThan(0);
    });

    // Click Edit to open admission edit drawer
    const editButtons = screen.getAllByRole('button', { name: /^Edit$/i });
    fireEvent.click(editButtons[0]!);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Save Admission Changes/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Save Admission Changes/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toBeTruthy();
    });
  });

  it('routes public website enquiries to /api/v1/public/* with Idempotency-Key and falls back honestly if backend is unavailable', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          enquiryRef: 'EE-LEAD-202611-9901',
          deduplicated: false,
          submittedAtIso: '2026-11-24T10:00:00.000Z',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const accepted = await submitAdmissionEnquiry({
      enquiryType: 'course_admission',
      studentName: 'Kavita Gupta',
      mobile: '9876543210',
      courseSlug: 'cae-certified-accounting-executive',
      courseTitle: 'CAE',
      learningMode: 'Online',
      enquirySource: 'admissions-page',
      consentAccepted: true,
    });

    expect(accepted.ok).toBe(true);
    expect(accepted.mode).toBe('backend_accepted');
    expect(accepted.enquiryRef).toBe('EE-LEAD-202611-9901');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe('/api/v1/public/course-enquiries');
    const headers = calledInit.headers as Record<string, string>;
    expect(headers['Idempotency-Key']).toMatch(/^adm-/);

    // Offline fallback must NEVER fabricate an enquiryRef
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('Network offline')));
    const fallback = await submitCareerQuizLead({
      fullName: 'Vikash Verma',
      mobile: '9839000111',
      recommendedCourseSlug: 'adfa-advanced-diploma-in-financial-accounting',
      recommendedCourseTitle: 'ADFA',
      learningMode: 'Hybrid',
      consentAccepted: true,
    });
    expect(fallback.ok).toBe(true);
    expect(fallback.mode).toBe('preview_only');
    expect(fallback.enquiryRef).toBeUndefined();
  });

  it('sends backend-aligned CRM workspace tab, source, and Admissions query parameters when calling live API', async () => {
    setAdminDevPreviewTestOverride(false);
    const { adminApi } = await import('../services/adminApi');
    const {
      ADMISSION_STATUSES,
      CRM_FOLLOWUP_CHANNELS,
      CRM_LEAD_SOURCES,
      DIGITAL_ACCESS_STATUSES,
    } = await import('../types');

    expect(CRM_LEAD_SOURCES).toContain('CAMPUS_WALKIN');
    expect(CRM_LEAD_SOURCES).toContain('PARTNER');
    expect(CRM_FOLLOWUP_CHANNELS).toContain('CALL');
    expect(CRM_FOLLOWUP_CHANNELS).toContain('ONLINE_COUNSELING');
    expect(ADMISSION_STATUSES).toContain('PROVISIONAL');
    expect(ADMISSION_STATUSES).toContain('ACTIVE');
    expect(DIGITAL_ACCESS_STATUSES).toContain('REVOKED');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ items: [], page: 1, pageSize: 25, total: 0, totalPages: 1 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ items: [], page: 1, pageSize: 25, total: 0, totalPages: 1 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
    vi.stubGlobal('fetch', fetchMock);

    await adminApi.listCrmLeads({ tab: 'hot_leads', source: 'CAMPUS_WALKIN' });
    await adminApi.listAdmissions({
      status: 'PROVISIONAL',
      digitalAccessStatus: 'REVOKED',
      learningMode: 'Hybrid',
    });

    const [crmUrl] = fetchMock.mock.calls[0] as [string];
    const [admUrl] = fetchMock.mock.calls[1] as [string];
    expect(crmUrl).toContain('tab=hot_leads');
    expect(crmUrl).toContain('source=CAMPUS_WALKIN');
    expect(admUrl).toContain('status=PROVISIONAL');
    expect(admUrl).toContain('digitalAccessStatus=REVOKED');
    expect(admUrl).toContain('learningMode=Hybrid');
  });

  it('enrolls an existing student in an additional course from Admissions Register without duplicating Student ID and blocks duplicate active course', async () => {
    render(<TestAdminHarness initialPath="/admin/admissions" />);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /\+ Enroll Additional Course/i })
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /\+ Enroll Additional Course/i }));
    await waitFor(() => {
      const btn = screen.getByRole('button', {
        name: /Confirm Additional Course/i,
      }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });

    // Default first student is Saurabh Pandey (EE-STU-2026-0201) and default first course is AI Powered ADCA
    fireEvent.click(
      screen.getByRole('button', { name: /Confirm Additional Course/i })
    );

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('EE-STU-2026-0201');
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    // Re-open and try enrolling Saurabh Pandey in the same course again -> 409 conflict alert
    fireEvent.click(screen.getByRole('button', { name: /\+ Enroll Additional Course/i }));
    await waitFor(() => {
      const btn = screen.getByRole('button', {
        name: /Confirm Additional Course/i,
      }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Confirm Additional Course/i })
    );

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/already holds an active enrollment/i);
    });
  });
});

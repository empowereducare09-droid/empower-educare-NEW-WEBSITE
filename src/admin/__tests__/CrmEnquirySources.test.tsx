// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CRM_LEAD_SOURCES as BACKEND_CRM_LEAD_SOURCES,
  adminCreateLeadSchema,
  adminUpdateLeadSchema,
  listCrmLeadsQuerySchema,
  resolvePublicEnquirySource,
} from '../../../server/crm/crmValidation';
import { InMemoryCrmRepository } from '../../../server/crm/crmRepository';
import { resolvePublicCrmLeadSource, submitPublicAdmissionApplication } from '../../services/enquiryService';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { adminApi } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { CRM_LEAD_SOURCES, formatCrmSourceLabel } from '../types';

function TestAdminHarness({ initialPath }: { initialPath: string }) {
  return <AdminApp currentPath={initialPath} navigate={() => {}} />;
}

const REQUIRED_EXISTING_LABELS = [
  'Walk-in',
  'Website',
  'Social Media',
  'Facebook Ads',
  'Instagram',
  'Seminar',
  'Referral',
  'Phone Call',
  'Newspaper Ad',
] as const;

const REQUIRED_BLUEPRINT_V3_LABELS = [
  'Course Enquiry',
  'Admission Form',
  'WhatsApp',
  'AI Career Counselor',
  'Career Quiz',
  'Landing Pages',
  'Campaign Links (UTM)',
  'Authorized Partner Referral',
] as const;

const LEGACY_PRESERVED_KEYS = [
  'WEBSITE_ADMISSION_FORM',
  'WEBSITE_CONTACT_FORM',
  'CAREER_QUIZ',
  'CAREER_PLACEMENT_CELL',
  'PHONE_CALL',
  'CAMPUS_WALKIN',
  'WHATSAPP',
  'REFERRAL',
  'PARTNER',
  'MANUAL_ADMIN',
] as const;

describe('CRM Enquiry Sources — Traditional + Blueprint v3.0 Dropdowns, Validation & Auto-Attribution', () => {
  beforeEach(() => {
    window.localStorage.clear();
    devPreviewStore.reset();
    setAdminDevPreviewTestOverride(true);
  });

  afterEach(() => {
    setAdminDevPreviewTestOverride(null);
    cleanup();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('preserves every legacy source enum key and matches backend Zod CRM_LEAD_SOURCES exactly', () => {
    for (const legacyKey of LEGACY_PRESERVED_KEYS) {
      expect(CRM_LEAD_SOURCES).toContain(legacyKey);
      expect(BACKEND_CRM_LEAD_SOURCES).toContain(legacyKey);
    }

    expect([...CRM_LEAD_SOURCES]).toEqual([...BACKEND_CRM_LEAD_SOURCES]);

    const labels = CRM_LEAD_SOURCES.map((src) => formatCrmSourceLabel(src));
    for (const expected of [...REQUIRED_EXISTING_LABELS, ...REQUIRED_BLUEPRINT_V3_LABELS]) {
      expect(labels).toContain(expected);
    }

    // Backend Zod schemas accept every Blueprint v3.0 and traditional source
    for (const src of BACKEND_CRM_LEAD_SOURCES) {
      const createParsed = adminCreateLeadSchema.safeParse({
        fullName: 'Aarav Mishra',
        mobile: '9839123456',
        source: src,
      });
      expect(createParsed.success).toBe(true);

      const updateParsed = adminUpdateLeadSchema.safeParse({
        source: src,
      });
      expect(updateParsed.success).toBe(true);

      const listParsed = listCrmLeadsQuerySchema.safeParse({
        source: src,
      });
      expect(listParsed.success).toBe(true);
    }
  });

  it('renders all existing and Blueprint v3.0 sources in All Sources filter, New Lead form, and Edit Lead form, and persists edits', async () => {
    render(<TestAdminHarness initialPath="/admin/crm" />);

    await waitFor(() => {
      expect(screen.getByLabelText('Filter by source')).toBeTruthy();
    });

    // 1. Verify "All Sources" filter dropdown contains every required source
    const filterSelect = screen.getByLabelText('Filter by source') as HTMLSelectElement;
    const filterOptionLabels = Array.from(filterSelect.options).map((o) => o.text);
    expect(filterOptionLabels[0]).toBe('All Sources');
    for (const expected of [...REQUIRED_EXISTING_LABELS, ...REQUIRED_BLUEPRINT_V3_LABELS]) {
      expect(filterOptionLabels).toContain(expected);
    }

    // 2. Open "New Lead" modal and verify New Lead source dropdown
    fireEvent.click(screen.getByRole('button', { name: /New Lead/i }));
    const createDialog = await screen.findByRole('dialog', { name: 'Create CRM Lead' });
    const newSourceSelect = within(createDialog).getByLabelText(
      'New lead source'
    ) as HTMLSelectElement;
    const newOptionLabels = Array.from(newSourceSelect.options).map((o) => o.text);
    for (const expected of [...REQUIRED_EXISTING_LABELS, ...REQUIRED_BLUEPRINT_V3_LABELS]) {
      expect(newOptionLabels).toContain(expected);
    }

    // Create a lead attributed to AI Career Counselor
    fireEvent.change(within(createDialog).getByPlaceholderText('e.g., Rahul Verma'), {
      target: { value: 'Neha Tiwari' },
    });
    fireEvent.change(within(createDialog).getByPlaceholderText('9839123456'), {
      target: { value: '9876501234' },
    });
    fireEvent.change(newSourceSelect, { target: { value: 'AI_CAREER_COUNSELOR' } });
    fireEvent.click(within(createDialog).getByRole('button', { name: 'Save Lead' }));

    await waitFor(() => {
      const row = screen.getByText('Neha Tiwari').closest('tr');
      expect(row).toBeTruthy();
      expect(within(row!).getByText('AI Career Counselor')).toBeTruthy();
    });

    // Filter by AI Career Counselor
    fireEvent.change(filterSelect, { target: { value: 'AI_CAREER_COUNSELOR' } });
    await waitFor(() => {
      expect(screen.getByText('Neha Tiwari')).toBeTruthy();
    });

    // 3. Open Edit Lead modal and verify Edit Lead source dropdown has all sources
    const nehaRow = screen.getByText('Neha Tiwari').closest('tr')!;
    fireEvent.click(within(nehaRow).getByRole('button', { name: /Edit/i }));

    const editDialog = await screen.findByRole('dialog', { name: 'Edit CRM Lead' });
    const editSourceSelect = within(editDialog).getByLabelText(
      'Edit lead source'
    ) as HTMLSelectElement;
    expect(editSourceSelect.value).toBe('AI_CAREER_COUNSELOR');
    const editOptionLabels = Array.from(editSourceSelect.options).map((o) => o.text);
    for (const expected of [...REQUIRED_EXISTING_LABELS, ...REQUIRED_BLUEPRINT_V3_LABELS]) {
      expect(editOptionLabels).toContain(expected);
    }

    // Update source to Authorized Partner Referral (PARTNER)
    fireEvent.change(editSourceSelect, { target: { value: 'PARTNER' } });
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Save Lead Changes' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit CRM Lead' })).toBeNull();
    });

    // Switch filter to Authorized Partner Referral and verify updated lead shows up
    fireEvent.change(filterSelect, { target: { value: 'PARTNER' } });
    await waitFor(() => {
      const row = screen.getByText('Neha Tiwari').closest('tr');
      expect(row).toBeTruthy();
      expect(within(row!).getByText('Authorized Partner Referral')).toBeTruthy();
    });

    // 4. Verify JSON Backup & Restore preserves both legacy and new source records cleanly
    const exported = adminApi.exportDevPreviewBackup();
    adminApi.resetDevPreviewData();
    const summary = adminApi.importDevPreviewBackup(exported.json);
    expect(summary.studentsCount).toBeGreaterThan(0);
    const restoredPartnerLeads = devPreviewStore.listCrmLeads({ source: 'PARTNER' });
    expect(restoredPartnerLeads.items.some((l) => l.fullName === 'Neha Tiwari')).toBe(true);
    const restoredWalkins = devPreviewStore.listCrmLeads({ source: 'CAMPUS_WALKIN' });
    expect(restoredWalkins.items.length).toBeGreaterThan(0);
  });

  it('automatically attributes Public Website Contact Form, Course Enquiry, Admission Form, WhatsApp CTA, Career Quiz, AI Career Counselor, Landing Pages, UTM Campaigns, and Partner flows', async () => {
    // Server & Client attribution resolvers stay in lockstep
    const cases: Array<{
      input: Parameters<typeof resolvePublicEnquirySource>[0];
      expected: string;
    }> = [
      {
        input: { channel: 'contact', subjectCategory: 'Admissions & Course Fees' },
        expected: 'WEBSITE_CONTACT_FORM',
      },
      {
        input: { channel: 'contact', subjectCategory: 'Franchise & Partner Inquiry' },
        expected: 'PARTNER',
      },
      {
        input: {
          channel: 'contact',
          subjectCategory: 'White-Label Study Materials (B2B / Institutes)',
        },
        expected: 'PARTNER',
      },
      {
        input: {
          channel: 'contact',
          subjectCategory: 'General Enquiry',
          enquirySource: 'partner-portal',
        },
        expected: 'PARTNER',
      },
      {
        input: {
          channel: 'contact',
          subjectCategory: 'General Enquiry',
          enquirySource: 'whatsapp-cta',
        },
        expected: 'WHATSAPP',
      },
      {
        input: {
          channel: 'contact',
          subjectCategory: 'General Enquiry',
          utmSource: 'google',
          utmCampaign: 'varanasi-summer-2026',
        },
        expected: 'CAMPAIGN_LINKS_UTM',
      },
      {
        input: {
          channel: 'course_enquiry',
          courseSlug: 'cae-certified-accounting-executive',
          enquirySource: 'course-detail',
        },
        expected: 'COURSE_ENQUIRY',
      },
      {
        input: {
          channel: 'course_enquiry',
          courseSlug: 'general-counselling',
          enquirySource: 'admission-form',
        },
        expected: 'WEBSITE_ADMISSION_FORM',
      },
      {
        input: {
          channel: 'course_enquiry',
          courseSlug: 'adfa-advanced-diploma-in-financial-accounting',
          enquirySource: 'whatsapp-cta',
        },
        expected: 'WHATSAPP',
      },
      {
        input: {
          channel: 'course_enquiry',
          courseSlug: 'adca-advanced-diploma-in-computer-applications',
          enquirySource: 'landing-page-varanasi',
        },
        expected: 'LANDING_PAGES',
      },
      {
        input: {
          channel: 'course_enquiry',
          courseSlug: 'general-counselling',
          enquirySource: 'direct',
          utmSource: 'facebook',
          utmMedium: 'cpc',
        },
        expected: 'CAMPAIGN_LINKS_UTM',
      },
      {
        input: { channel: 'admission_form' },
        expected: 'WEBSITE_ADMISSION_FORM',
      },
      {
        input: { channel: 'career_quiz' },
        expected: 'CAREER_QUIZ',
      },
      {
        input: { channel: 'career_quiz', enquirySource: 'ai-career-counselor' },
        expected: 'AI_CAREER_COUNSELOR',
      },
    ];

    for (const c of cases) {
      expect(resolvePublicEnquirySource(c.input)).toBe(c.expected);
      expect(resolvePublicCrmLeadSource(c.input)).toBe(c.expected);
    }

    // Verify InMemoryCrmRepository supports updating lead source cleanly
    const repo = new InMemoryCrmRepository();
    const now = new Date('2026-11-27T08:00:00.000Z');
    const { lead } = await repo.createLead({
      idempotencyKey: null,
      fullName: 'Ritu Verma',
      mobile: '9839222333',
      email: null,
      cityOrArea: 'Varanasi',
      qualification: 'Graduate',
      organizationName: null,
      courseSlug: 'cae-certified-accounting-executive',
      courseTitle: 'CAE',
      learningMode: 'Online',
      source: 'COURSE_ENQUIRY',
      sourceDetail: 'course-detail',
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      priority: 'HIGH',
      assignedCounselorId: null,
      nextFollowUpAt: null,
      message: 'Course enquiry',
      createdByUserId: null,
      now,
    });
    expect(lead.source).toBe('COURSE_ENQUIRY');

    const updated = await repo.updateLead({
      leadId: lead.id,
      patch: { source: 'CAMPAIGN_LINKS_UTM' },
      now,
    });
    expect(updated.source).toBe('CAMPAIGN_LINKS_UTM');

    // Verify Public Online Admission Form syncs an Admission Form lead into central CRM in preview mode
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('Preview offline')));
    const admRes = await submitPublicAdmissionApplication({
      studentName: 'Shreya Gupta',
      dateOfBirth: '2003-04-12',
      gender: 'Female',
      mobile: '9839555666',
      email: 'shreya@example.com',
      residentialAddress: 'Sigra, Varanasi, UP',
      academicQualification: 'Graduate (B.Com)',
      guardianName: 'Rajesh Gupta',
      guardianContact: '9839555777',
      courseSlug: 'cae-certified-accounting-executive',
      courseTitle: 'CAE',
      learningMode: 'Online',
      preferredBatchTiming: 'Morning (7:30 AM – 10:30 AM)',
      consentAccepted: true,
    });
    expect(admRes.ok).toBe(true);
    const admLeads = devPreviewStore.listCrmLeads({ source: 'WEBSITE_ADMISSION_FORM' });
    expect(admLeads.items.some((l) => l.fullName === 'Shreya Gupta')).toBe(true);
  });
});

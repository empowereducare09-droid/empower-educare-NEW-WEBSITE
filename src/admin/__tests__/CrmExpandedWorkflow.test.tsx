// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InMemoryCrmRepository } from '../../../server/crm/crmRepository';
import {
  adminCreateLeadSchema,
  adminDuplicateLeadCheckQuerySchema,
  adminLogFollowUpSchema,
  adminUpdateLeadSchema,
  listCrmLeadsQuerySchema,
} from '../../../server/crm/crmValidation';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { adminApi } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';

describe('Expanded CRM & Lead Management Workflow', () => {
  beforeEach(() => {
    setAdminDevPreviewTestOverride(true);
    window.localStorage.clear();
    devPreviewStore.reset();
    window.history.pushState({}, '', '/admin/crm');
  });

  afterEach(() => {
    setAdminDevPreviewTestOverride(null);
    cleanup();
  });

  it('renders workspace quick tabs, pipeline & temperature breakdown, and filters by temperature and counselor', async () => {
    render(<AdminApp currentPath="/admin/crm" navigate={() => undefined} />);

    // Verify all 5 Counselor Workspace Quick Tabs
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /All Leads/i })).toBeTruthy();
    });
    expect(screen.getByRole('tab', { name: /My Leads/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Today's Follow-ups/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Overdue Follow-ups/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Hot Leads/i })).toBeTruthy();

    // Verify Pipeline Stage & Temperature Breakdown strip
    expect(
      screen.getByText(/Pipeline Stage & Lead Temperature Breakdown/i)
    ).toBeTruthy();

    // Filter by Temperature = WARM (Shruti Jaiswal & Saurabh Pandey)
    const tempFilter = screen.getByLabelText('Filter by temperature');
    fireEvent.change(tempFilter, { target: { value: 'WARM' } });

    await waitFor(() => {
      expect(screen.getByText('Shruti Jaiswal')).toBeTruthy();
      expect(screen.queryByText('Vikramaditya Yadav')).toBeNull();
    });

    // Clear filters & filter by Counselor (Priya Sharma -> Shruti Jaiswal)
    fireEvent.click(screen.getByRole('button', { name: /Clear All Filters/i }));
    await waitFor(() => {
      expect(screen.getByText('Vikramaditya Yadav')).toBeTruthy();
    });

    const counselorSelect = screen.getByLabelText('Filter by counselor') as HTMLSelectElement;
    const priyaOption = Array.from(counselorSelect.options).find((o) =>
      o.textContent?.includes('Priya')
    );
    expect(priyaOption).toBeTruthy();
    fireEvent.change(counselorSelect, { target: { value: priyaOption!.value } });

    await waitFor(() => {
      expect(screen.getByText('Shruti Jaiswal')).toBeTruthy();
      expect(screen.queryByText('Ananya Tiwari')).toBeNull();
    });
  });

  it('detects potential duplicates non-blockingly on phone/email/name while still allowing Save Lead', async () => {
    render(<AdminApp currentPath="/admin/crm" navigate={() => undefined} />);

    await waitFor(() => {
      expect(screen.getByText('Ananya Tiwari')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /New Lead/i }));
    const dialog = await screen.findByRole('dialog', { name: /Create CRM Lead/i });

    // Typing unique lead details must NOT flash any transient "Checking existing leads..." banner
    fireEvent.change(within(dialog).getByPlaceholderText(/Rahul Verma/i), {
      target: { value: 'Unique Learner Varanasi' },
    });
    fireEvent.change(within(dialog).getByPlaceholderText('9839123456'), {
      target: { value: '9911002299' },
    });
    expect(
      within(dialog).queryByText(/Checking existing leads for potential duplicates/i)
    ).toBeNull();
    expect(
      within(dialog).queryByLabelText('Potential duplicate leads warning')
    ).toBeNull();

    // Enter existing phone & email of Ananya Tiwari (9839123401 / ananya.tiwari@example.com)
    fireEvent.change(within(dialog).getByPlaceholderText(/Rahul Verma/i), {
      target: { value: 'Ananya Tiwari' },
    });
    fireEvent.change(within(dialog).getByPlaceholderText('9839123456'), {
      target: { value: '9839123401' },
    });
    fireEvent.change(within(dialog).getByPlaceholderText('student@example.com'), {
      target: { value: 'ananya.tiwari@example.com' },
    });

    // Even while debouncing, no transient "Checking..." banner should flash
    expect(
      within(dialog).queryByText(/Checking existing leads for potential duplicates/i)
    ).toBeNull();

    // Warning panel highlights duplicate with reasons once actual matches resolve
    const warning = await within(dialog).findByLabelText(
      'Potential duplicate leads warning',
      {},
      { timeout: 1500 }
    );
    await waitFor(() => {
      expect(within(warning).getByText(/Potential Duplicate Lead/i)).toBeTruthy();
      expect(within(warning).getByText(/Warning Only — Save Still Allowed/i)).toBeTruthy();
      expect(within(warning).getByText('Same Phone')).toBeTruthy();
      expect(within(warning).getByText('Same Email')).toBeTruthy();
      expect(within(warning).getByText('Same Name')).toBeTruthy();
      expect(
        within(warning).getByRole('button', { name: /View Existing/i })
      ).toBeTruthy();
    });

    // Set Temperature, Next Action, and Remarks — Save Lead remains enabled (non-blocking)
    fireEvent.change(within(dialog).getByLabelText('New lead temperature'), {
      target: { value: 'HOT' },
    });
    fireEvent.change(within(dialog).getByLabelText('New lead next action'), {
      target: { value: 'Confirm second course enquiry details' },
    });
    fireEvent.change(within(dialog).getByLabelText('New lead remarks'), {
      target: { value: 'Referred sibling enquiry with shared contact' },
    });

    const saveBtn = within(dialog).getByRole('button', {
      name: /Save Lead/i,
    }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(false);
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Create CRM Lead/i })).toBeNull();
    });

    // Both rows now show the subtle "Possible Duplicate" indicator in the table
    const dupBadges = await screen.findAllByText('Possible Duplicate');
    expect(dupBadges.length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText(/Next: Confirm second course enquiry details/i)
    ).toBeTruthy();
  });

  it('supports editing classification/next action/remarks, logging follow-up, archiving/restoring, and unified interaction history timeline', async () => {
    render(<AdminApp currentPath="/admin/crm" navigate={() => undefined} />);

    await waitFor(() => {
      expect(screen.getByText('Shruti Jaiswal')).toBeTruthy();
    });

    // Open Edit modal on Shruti Jaiswal's row
    const shrutiRow = screen.getByText('Shruti Jaiswal').closest('tr')!;
    fireEvent.click(within(shrutiRow).getByRole('button', { name: /^Edit$/i }));

    const editDialog = await screen.findByRole('dialog', { name: /Edit CRM Lead/i });
    fireEvent.change(within(editDialog).getByLabelText('Edit lead temperature'), {
      target: { value: 'COLD' },
    });
    fireEvent.change(within(editDialog).getByLabelText('Edit lead next action'), {
      target: { value: 'Follow up after semester exams' },
    });
    fireEvent.change(within(editDialog).getByLabelText('Edit lead remarks'), {
      target: { value: 'Interested in next quarter online batch' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: /Save Lead Changes/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Edit CRM Lead/i })).toBeNull();
    });

    // Open Lead Detail Drawer
    const updatedRow = screen.getByText('Shruti Jaiswal').closest('tr')!;
    fireEvent.click(within(updatedRow).getByRole('button', { name: /Manage/i }));

    const drawer = await screen.findByRole('dialog', { name: /CRM Lead Details/i });
    await waitFor(() => {
      expect(
        within(drawer).getByText('Follow up after semester exams')
      ).toBeTruthy();
      expect(
        within(drawer).getByText('Interested in next quarter online batch')
      ).toBeTruthy();
    });

    // Log a follow-up with updated Next Action
    fireEvent.change(within(drawer).getByLabelText('Follow-up summary'), {
      target: { value: 'Spoke with Shruti regarding online ADFA fee plan' },
    });
    fireEvent.change(within(drawer).getByLabelText('Follow-up next action'), {
      target: { value: 'Share recorded demo link on WhatsApp' },
    });
    fireEvent.click(within(drawer).getByRole('button', { name: /Log Follow-Up/i }));

    await waitFor(() => {
      expect(
        within(drawer).getByText('Spoke with Shruti regarding online ADFA fee plan')
      ).toBeTruthy();
      expect(
        within(drawer).getByText('Share recorded demo link on WhatsApp')
      ).toBeTruthy();
    });

    // Archive and then Restore the lead via dedicated Archive/Restore button
    fireEvent.click(within(drawer).getByRole('button', { name: /Archive Lead/i }));
    await waitFor(() => {
      expect(within(drawer).getByRole('button', { name: /Restore Lead/i })).toBeTruthy();
    });

    // Unified Interaction History Timeline shows both the call interaction and archive status change
    expect(within(drawer).getByText(/Interaction History Timeline/i)).toBeTruthy();
    expect(within(drawer).getByText(/Archived lead by counselor/i)).toBeTruthy();

    fireEvent.click(within(drawer).getByRole('button', { name: /Restore Lead/i }));
    await waitFor(() => {
      expect(within(drawer).getByRole('button', { name: /Archive Lead/i })).toBeTruthy();
      expect(
        within(drawer).getByText(/Restored lead from archive to active pipeline/i)
      ).toBeTruthy();
    });
  });

  it('preserves full JSON backup/restore compatibility including legacy lead payloads missing new fields', () => {
    const exported = adminApi.exportDevPreviewBackup();
    const parsed = JSON.parse(exported.json) as {
      adminStore: { leads?: Array<Record<string, unknown>> };
    };
    expect(Array.isArray(parsed.adminStore.leads)).toBe(true);
    expect(parsed.adminStore.leads!.length).toBeGreaterThan(0);

    // Simulate a legacy backup where temperature, nextAction, and remarks do not exist yet
    for (const lead of parsed.adminStore.leads!) {
      delete lead.temperature;
      delete lead.nextAction;
      delete lead.remarks;
    }

    const summary = adminApi.importDevPreviewBackup(JSON.stringify(parsed));
    expect(summary.studentsCount).toBeGreaterThanOrEqual(0);

    const listed = devPreviewStore.listCrmLeads({ page: 1, pageSize: 50 });
    expect(listed.total).toBe(parsed.adminStore.leads!.length);
    // Every legacy lead receives a valid fallback temperature and null nextAction/remarks
    for (const lead of listed.items) {
      expect(['HOT', 'WARM', 'COLD']).toContain(lead.temperature);
      expect(lead.nextAction).toBeNull();
      expect(lead.remarks).toBeNull();
    }
  });

  it('validates backend CRM Zod schemas and InMemoryCrmRepository duplicate detection + KPI pipeline counts', async () => {
    const createParsed = adminCreateLeadSchema.safeParse({
      fullName: 'Karan Singh',
      mobile: '+91 9839001122',
      email: 'karan@example.com',
      source: 'WHATSAPP',
      priority: 'HIGH',
      temperature: 'HOT',
      nextAction: 'Send scholarship checklist',
      remarks: 'Prefers evening batch',
    });
    expect(createParsed.success).toBe(true);

    const updateParsed = adminUpdateLeadSchema.safeParse({
      temperature: 'COLD',
      nextAction: 'Re-engage next month',
      remarks: 'Deferred due to exams',
    });
    expect(updateParsed.success).toBe(true);

    const followUpParsed = adminLogFollowUpSchema.safeParse({
      channel: 'CALL',
      summary: 'Confirmed exam dates with student',
      nextAction: 'Call on 15th',
    });
    expect(followUpParsed.success).toBe(true);

    const listParsed = listCrmLeadsQuerySchema.safeParse({
      tab: 'hot_leads',
      temperature: 'HOT',
    });
    expect(listParsed.success).toBe(true);

    const dupQueryParsed = adminDuplicateLeadCheckQuerySchema.safeParse({
      mobile: '9839001122',
      email: 'karan@example.com',
      fullName: 'Karan Singh',
    });
    expect(dupQueryParsed.success).toBe(true);

    const repo = new InMemoryCrmRepository();
    const now = new Date('2026-06-01T10:00:00.000Z');
    const counselorId = '20000000-0000-4000-8000-000000000001';
    repo.seedCounselor({
      id: counselorId,
      email: 'counselor@empowereducare.in',
      displayName: 'Lead Counselor',
    });

    const { lead } = await repo.createLead({
      fullName: 'Karan Singh',
      mobile: '9839001122',
      email: 'karan@example.com',
      cityOrArea: 'Varanasi',
      qualification: 'Graduate',
      organizationName: null,
      courseSlug: 'ai-powered-adca',
      courseTitle: 'AI Powered ADCA',
      learningMode: 'Online',
      source: 'WHATSAPP',
      sourceDetail: 'WhatsApp CTA',
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      priority: 'HIGH',
      temperature: 'HOT',
      assignedCounselorId: counselorId,
      nextFollowUpAt: new Date('2026-06-01T14:00:00.000Z'),
      nextAction: 'Send scholarship checklist',
      message: 'Enquired via WhatsApp',
      remarks: 'Prefers evening batch',
      createdByUserId: counselorId,
      now,
    });

    const dupes = await repo.findPotentialDuplicates({
      mobile: '+91-9839001122',
      email: 'KARAN@example.com',
      fullName: '  karan   singh ',
    });
    expect(dupes).toHaveLength(1);
    expect(dupes[0]!.id).toBe(lead.id);
    expect(dupes[0]!.matchedReasons).toEqual(['PHONE', 'EMAIL', 'NAME']);

    const { lead: afterFollowUp } = await repo.logFollowUp({
      leadId: lead.id,
      channel: 'CALL',
      summary: 'Explained ADCA modules and fee structure',
      outcome: 'Interested',
      nextFollowUpAt: new Date('2026-06-02T11:00:00.000Z'),
      nextAction: 'Confirm admission slot',
      actorUserId: counselorId,
      now,
    });
    expect(afterFollowUp.nextAction).toBe('Confirm admission slot');

    const kpis = await repo.getDashboardKpis(counselorId, now);
    expect(kpis.pipelineCounts?.CONTACTED).toBe(1);
    expect(kpis.temperatureCounts?.HOT).toBe(1);
  });
});

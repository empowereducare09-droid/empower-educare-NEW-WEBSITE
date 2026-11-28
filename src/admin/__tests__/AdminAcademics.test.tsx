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
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { clearInMemoryCsrfToken } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';

function TestAdminHarness({ initialPath }: { initialPath: string }) {
  const [path, setPath] = useState(initialPath);
  return <AdminApp currentPath={path} navigate={setPath} />;
}

describe('Phase 5.0 Admin Academics, Batches, Timetable, Attendance & Notices UI', () => {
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

  it('renders KPIs and Batches table, creates a new batch with timetable slot, and transfers a student via Batch Detail drawer', async () => {
    render(<TestAdminHarness initialPath="/admin/academics" />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 2,
          name: /Academic Operations, Batches & Attendance/i,
        })
      ).toBeTruthy();
      expect(screen.getByText('CAE Morning Hybrid Lab Batch A')).toBeTruthy();
      expect(screen.getByText('BCH-2026-0001')).toBeTruthy();
      expect(screen.getByText(/Total Seated Students/i)).toBeTruthy();
    });

    // 1. Open Create Batch modal and submit a new cohort
    fireEvent.click(screen.getByRole('button', { name: /Create Batch/i }));

    const createDialog = await screen.findByRole('dialog', {
      name: /Create Academic Batch/i,
    });
    fireEvent.change(within(createDialog).getByLabelText(/Batch Name/i), {
      target: { value: 'GST Evening Practical Cohort C1' },
    });
    fireEvent.change(within(createDialog).getByLabelText(/Lead Faculty/i), {
      target: { value: 'Ashish Verma' },
    });
    fireEvent.change(
      within(createDialog).getByLabelText(/Max Seat Capacity/i),
      {
        target: { value: '20' },
      }
    );

    fireEvent.click(
      within(createDialog).getByRole('button', { name: /^Create Batch$/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/BCH-2026-0004.*created successfully/i)
      ).toBeTruthy();
      expect(screen.getByText('GST Evening Practical Cohort C1')).toBeTruthy();
    });

    // 2. Open Batch Detail drawer for BCH-2026-0003 (Upcoming batch) & assign a student
    const manageButtons = screen.getAllByRole('button', {
      name: /Manage Batch/i,
    });
    // Click the first batch (newly created BCH-2026-0004)
    fireEvent.click(manageButtons[0]!);

    const detailDrawer = await screen.findByRole('dialog', {
      name: /Batch Details/i,
    });
    expect(
      within(detailDrawer).getByText('GST Evening Practical Cohort C1')
    ).toBeTruthy();
    expect(within(detailDrawer).getByText(/Weekly Timetable/i)).toBeTruthy();

    // Open Assign / Transfer Student modal inside drawer
    fireEvent.click(
      within(detailDrawer).getByRole('button', {
        name: /Assign \/ Transfer Student/i,
      })
    );

    const assignModal = await screen.findByRole('dialog', {
      name: /Assign or Transfer Student/i,
    });
    fireEvent.click(
      within(assignModal).getByRole('button', { name: /Confirm Assignment/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/transferred from BCH-2026-/i)).toBeTruthy();
    });
  });

  it('marks daily batch attendance and publishes an academic notice', async () => {
    render(<TestAdminHarness initialPath="/admin/academics" />);

    await waitFor(() => {
      expect(screen.getByText('BCH-2026-0001')).toBeTruthy();
    });

    // 1. Switch to Daily Attendance tab
    fireEvent.click(screen.getByRole('tab', { name: /Daily Attendance/i }));

    await waitFor(() => {
      expect(screen.getByText('Saurabh Pandey')).toBeTruthy();
      expect(screen.getByText('Ritesh Kumar')).toBeTruthy();
    });

    // Mark All Present & Save Attendance
    fireEvent.click(screen.getByRole('button', { name: /Mark All Present/i }));
    fireEvent.click(screen.getByRole('button', { name: /Save Attendance/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Attendance saved for BCH-2026-0001/i)
      ).toBeTruthy();
    });

    // 2. Switch to Academic Notices tab and publish a new notice
    fireEvent.click(screen.getByRole('tab', { name: /Academic Notices/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Monthly Practical Lab Assessment Schedule Published')
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Publish Notice/i }));
    const noticeDialog = await screen.findByRole('dialog', {
      name: /Publish Academic Notice/i,
    });

    fireEvent.change(within(noticeDialog).getByLabelText(/Notice Title/i), {
      target: { value: 'TallyPrime Lab Revision Workshop' },
    });
    fireEvent.change(within(noticeDialog).getByLabelText(/Priority/i), {
      target: { value: 'IMPORTANT' },
    });
    fireEvent.change(within(noticeDialog).getByLabelText(/Notice Details/i), {
      target: {
        value: 'Extra doubt-clearing session scheduled this Sunday at 11:00 AM.',
      },
    });

    fireEvent.click(
      within(noticeDialog).getByRole('button', { name: /^Publish Notice$/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Academic notice NTC-2026-0004 published successfully/i)
      ).toBeTruthy();
      expect(
        screen.getByText('TallyPrime Lab Revision Workshop')
      ).toBeTruthy();
    });
  });
});

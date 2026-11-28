// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AdminApp } from '../AdminApp';
import { setAdminDevPreviewTestOverride } from '../devPreview';
import { AdminHrStaffPage } from '../pages/AdminHrStaffPage';
import { AdminMarketingGrowthPage } from '../pages/AdminMarketingGrowthPage';
import { adminApi } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { getTodayIstDateString } from '../../data/hrManagementData';
import { PRESERVED_COUPON_CODES } from '../../data/marketingGrowthData';

describe('Master Admin — HR & Staff Management and Marketing & Growth Modules', () => {
  beforeEach(() => {
    setAdminDevPreviewTestOverride(true);
    devPreviewStore.reset();
  });

  afterEach(() => {
    cleanup();
    setAdminDevPreviewTestOverride(null);
  });

  it('manages HR staff profiles, batch tasks, attendance, leaves, isolated payroll, and document security', () => {
    const initialExpensesCount = devPreviewStore.listOfficeExpenses().items.length;

    const createdStaff = devPreviewStore.createHrStaff({
      fullName: 'Deepak Kumar Dubey',
      roleTitle: 'Advanced Excel & MIS Faculty',
      department: 'ACADEMICS_FACULTY',
      email: 'deepak.dubey@empowereducare.in',
      phone: '+91 98390 66512',
      qualification: 'M.Sc (IT)',
      specialization: 'Excel, Power BI & Automation',
      joiningDate: '2026-04-01',
      monthlyBaseSalaryInr: 25000,
      assignedBatchCodes: ['BATCH-2026-02'],
      assignedResponsibilities: ['Evening Excel Practical Batch', 'Weekly Mock Grading'],
    });

    expect(createdStaff.staffCode).toMatch(/^EE-STF-\d{3}$/);
    expect(createdStaff.assignedBatchCodes).toContain('BATCH-2026-02');
    expect(createdStaff.documents.length).toBeGreaterThan(0);

    // Privacy guard: rejects sensitive government ID patterns and unsafe URLs
    expect(() =>
      devPreviewStore.addHrStaffDocument(createdStaff.id, {
        label: 'Aadhaar Card Copy',
        category: 'RESUME_CV',
      })
    ).toThrow(/Sensitive government IDs/i);

    expect(() =>
      devPreviewStore.addHrStaffDocument(createdStaff.id, {
        label: 'Faculty Certification',
        category: 'TRAINING_CERTIFICATE',
        linkUrl: 'javascript:alert(1)',
      })
    ).toThrow(/HTTPS/i);

    const withSafeDoc = devPreviewStore.addHrStaffDocument(createdStaff.id, {
      label: 'Microsoft Excel Trainer Certificate',
      category: 'TRAINING_CERTIFICATE',
      status: 'VERIFIED',
      linkUrl: 'https://records.empowereducare.in/hr/excel-cert',
      notes: 'Verified by Academic Director',
    });
    expect(
      withSafeDoc.documents.some(
        (d) =>
          d.label === 'Microsoft Excel Trainer Certificate' &&
          d.status === 'VERIFIED' &&
          d.linkUrl === 'https://records.empowereducare.in/hr/excel-cert'
      )
    ).toBe(true);

    // Attendance marking & leave approval sync
    const today = getTodayIstDateString();
    const att = devPreviewStore.markHrAttendance({
      staffId: createdStaff.id,
      attendanceDate: today,
      status: 'PRESENT',
      checkInTime: '09:00',
      checkOutTime: '17:30',
      remarks: 'On-time lab start',
    });
    expect(att.status).toBe('PRESENT');

    const leave = devPreviewStore.createHrLeaveRequest({
      staffId: createdStaff.id,
      leaveType: 'CASUAL',
      fromDate: today,
      toDate: today,
      reason: 'Personal work in Varanasi',
    });
    expect(leave.status).toBe('PENDING');
    const approvedLeave = devPreviewStore.reviewHrLeaveRequest(
      leave.id,
      'APPROVED',
      'Lab covered by Ankit Pandey'
    );
    expect(approvedLeave.status).toBe('APPROVED');

    // Today's attendance reflects approved leave
    const updatedTodayAtt = devPreviewStore
      .listHrAttendance({ attendanceDate: today, staffId: createdStaff.id })
      .at(0);
    expect(updatedTodayAtt?.status).toBe('ON_LEAVE');

    // Payroll ledger lifecycle (DRAFT -> APPROVED -> PAID) & separation from Finance Office Expenses
    const draftPayroll = devPreviewStore.createHrPayrollRecord({
      staffId: createdStaff.id,
      payMonth: '2026-04',
      workingDays: 26,
      presentDays: 25,
      allowancesInr: 1500,
      deductionsInr: 500,
      paymentMode: 'BANK_TRANSFER',
    });
    expect(draftPayroll.netPayableInr).toBe(26000);
    expect(draftPayroll.status).toBe('DRAFT');

    const approvedPayroll = devPreviewStore.updateHrPayrollStatus(
      draftPayroll.id,
      'APPROVED'
    );
    expect(approvedPayroll.status).toBe('APPROVED');

    const paidPayroll = devPreviewStore.updateHrPayrollStatus(
      draftPayroll.id,
      'PAID',
      'NEFT-HR-9901'
    );
    expect(paidPayroll.status).toBe('PAID');
    expect(paidPayroll.paymentReference).toBe('NEFT-HR-9901');
    expect(() =>
      devPreviewStore.updateHrPayrollStatus(draftPayroll.id, 'APPROVED')
    ).toThrow(/locked/i);

    // Finance Office Expense ledger remains untouched
    expect(devPreviewStore.listOfficeExpenses().items.length).toBe(initialExpensesCount);

    // Performance evaluation
    const perf = devPreviewStore.addHrPerformanceNote({
      staffId: createdStaff.id,
      reviewPeriod: 'Q2 2026',
      rating: 5,
      category: 'TEACHING_QUALITY',
      strengths: 'Strong practical Excel dashboard walkthroughs.',
      improvementArea: 'Add 1 Power Query case study.',
    });
    expect(perf.rating).toBe(5);
  });

  it('preserves EMPOWER10, STUDENT50, CAREER15, and EMPOWER500 and tracks campaigns, referrals, payouts & live analytics', () => {
    const seededCoupons = devPreviewStore.listMarketingCoupons();
    for (const preserved of PRESERVED_COUPON_CODES) {
      expect(seededCoupons.some((c) => c.code === preserved && c.isActive)).toBe(true);
    }

    // Create UTM campaign & verify landing path guard
    expect(() =>
      devPreviewStore.createMarketingCampaign({
        name: 'Unsafe Redirect Test',
        channelSource: 'CAMPAIGN_LINKS_UTM',
        utmSource: 'test',
        utmMedium: 'cpc',
        utmCampaign: 'bad_path',
        landingPagePath: '//evil.example.com',
        budgetInr: 1000,
        startDate: '2026-04-01',
      })
    ).toThrow(/internal route/i);

    const campaign = devPreviewStore.createMarketingCampaign({
      name: 'Summer ADCA Search Intake',
      channelSource: 'CAMPAIGN_LINKS_UTM',
      utmSource: 'google',
      utmMedium: 'cpc',
      utmCampaign: 'summer_adca_2026',
      landingPagePath: '/admission',
      budgetInr: 15000,
      spentInr: 4500,
      startDate: '2026-04-01',
      targetAdmissions: 20,
    });
    expect(campaign.campaignCode).toMatch(/^MKT-2026-\d{2}$/);

    // Log a CRM lead matching this campaign's channel & verify attribution updates live
    devPreviewStore.createCrmLead({
      fullName: 'Shubham Maurya',
      mobile: '9839011223',
      source: 'CAMPAIGN_LINKS_UTM',
      courseTitle: 'ADCA',
      remarks: 'Arrived via summer_adca_2026',
    });
    const enrichedCamp = devPreviewStore
      .listMarketingCampaigns()
      .find((c) => c.id === campaign.id);
    expect(enrichedCamp?.attributedLeadsCount).toBeGreaterThanOrEqual(1);
    expect(enrichedCamp?.trackingUrl).toContain('utm_campaign=summer_adca_2026');

    // E-book checkout with preserved EMPOWER10 logs into central coupon redemptions & online sales
    const firstBook = devPreviewStore.listPublicEbooks()[0]!;
    const order = devPreviewStore.completeEbookOrder({
      buyerName: 'Ritu Verma',
      buyerMobile: '9839055441',
      buyerEmail: 'ritu.verma@example.com',
      paymentMethod: 'UPI_QR',
      couponCode: 'EMPOWER10',
      items: [{ bookId: firstBook.id, quantity: 1 }],
    });
    expect(order.couponCode).toBe('EMPOWER10');
    expect(
      devPreviewStore
        .listMarketingCouponRedemptions('EMPOWER10')
        .some((r) => r.orderOrAdmissionRef === order.orderNumber)
    ).toBe(true);

    // Custom scholarship + referral + approval-based payout lifecycle
    const customOffer = devPreviewStore.upsertMarketingCoupon({
      code: 'VARANASI25',
      title: 'Varanasi Merit Grant 25%',
      offerKind: 'SCHOLARSHIP',
      discountType: 'PERCENT',
      discountValue: 25,
      minOrderInr: 4000,
      validFrom: '2026-04-01',
      validUntil: '2026-12-31',
      eligibilityScope: 'COURSES',
      description: 'Merit scholarship for eligible Varanasi graduates.',
    });
    expect(customOffer.code).toBe('VARANASI25');

    const referral = devPreviewStore.createMarketingReferral({
      referrerName: 'Meenakshi Dubey (Alumni)',
      referrerType: 'ALUMNI',
      contactPhone: '+91 98390 77889',
      commissionPerConversionInr: 500,
    });
    const updatedRef = devPreviewStore.recordReferralActivity(referral.id, {
      addedLeads: 2,
      addedConversions: 2,
    });
    expect(updatedRef.totalEarnedInr).toBe(1000);

    // Cannot request payout above verified earned balance
    expect(() =>
      devPreviewStore.createReferralPayoutRequest({
        referralId: referral.id,
        amountInr: 1500,
        conversionsCovered: 3,
        paymentMode: 'UPI',
      })
    ).toThrow(/exceeds verified unpaid referral balance/i);

    const payoutReq = devPreviewStore.createReferralPayoutRequest({
      referralId: referral.id,
      amountInr: 500,
      conversionsCovered: 1,
      paymentMode: 'UPI',
    });
    expect(payoutReq.status).toBe('PENDING_APPROVAL');
    devPreviewStore.reviewReferralPayout(payoutReq.id, 'APPROVED');
    const settledPayout = devPreviewStore.reviewReferralPayout(
      payoutReq.id,
      'PAID',
      'UPI-778812'
    );
    expect(settledPayout.status).toBe('PAID');

    const refreshedRef = devPreviewStore
      .listMarketingReferrals()
      .find((r) => r.id === referral.id);
    expect(refreshedRef?.totalPaidInr).toBe(500);

    // Live marketing analytics reflects e-book revenue & referral payout
    const analytics = devPreviewStore.getMarketingAnalyticsSummary();
    expect(analytics.onlineEbookOrdersCount).toBeGreaterThanOrEqual(1);
    expect(analytics.onlineEbookRevenueInr).toBeGreaterThanOrEqual(order.netPayableInr);
    expect(analytics.totalReferralPayoutsPaidInr).toBeGreaterThanOrEqual(500);
    expect(analytics.leadSourcePerformance.length).toBeGreaterThan(0);
  });

  it('round-trips HR and Marketing data through JSON Backup Export and Restore cleanly', () => {
    devPreviewStore.createHrStaff({
      fullName: 'Backup Test Faculty',
      roleTitle: 'Python Lab Trainer',
      department: 'ACADEMICS_FACULTY',
      email: 'backup.faculty@empowereducare.in',
      phone: '+91 98390 44332',
      qualification: 'B.Tech',
      joiningDate: '2026-04-10',
      monthlyBaseSalaryInr: 24000,
    });
    devPreviewStore.upsertMarketingCoupon({
      code: 'BACKUP300',
      title: 'Backup Roundtrip Voucher',
      offerKind: 'COUPON',
      discountType: 'FLAT_INR',
      discountValue: 300,
      minOrderInr: 2000,
      validFrom: '2026-04-01',
      validUntil: '2026-12-31',
      eligibilityScope: 'COURSES',
      description: 'Test backup persistence.',
    });

    const exported = adminApi.exportDevPreviewBackup();
    devPreviewStore.reset();
    expect(
      devPreviewStore.listHrStaff().some((s) => s.fullName === 'Backup Test Faculty')
    ).toBe(false);
    expect(
      devPreviewStore.listMarketingCoupons().some((c) => c.code === 'BACKUP300')
    ).toBe(false);

    adminApi.importDevPreviewBackup(exported.json);
    expect(
      devPreviewStore.listHrStaff().some((s) => s.fullName === 'Backup Test Faculty')
    ).toBe(true);
    expect(
      devPreviewStore.listMarketingCoupons().some((c) => c.code === 'BACKUP300')
    ).toBe(true);
    for (const preserved of PRESERVED_COUPON_CODES) {
      expect(
        devPreviewStore.listMarketingCoupons().some((c) => c.code === preserved)
      ).toBe(true);
    }
  });

  it('renders AdminHrStaffPage, AdminMarketingGrowthPage, and /admin/hr & /admin/marketing routes with zero NSDC mentions', () => {
    const { container: hrContainer } = render(<AdminHrStaffPage />);
    expect(screen.getByText('HR & Staff Management')).toBeTruthy();
    expect(screen.getByText('Ramesh Chandra Mishra')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /Payroll Ledger/i }));
    expect(screen.getByText(/Audit Separation Guard/i)).toBeTruthy();
    expect(hrContainer.textContent?.toUpperCase()).not.toContain('NSDC');
    cleanup();

    const { container: mktContainer } = render(<AdminMarketingGrowthPage />);
    expect(screen.getByText('Marketing & Growth Hub')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /Offers, Coupons & Scholarships/i }));
    expect(screen.getAllByText('EMPOWER10').length).toBeGreaterThan(0);
    expect(screen.getAllByText('STUDENT50').length).toBeGreaterThan(0);
    expect(screen.getAllByText('CAREER15').length).toBeGreaterThan(0);
    expect(screen.getAllByText('EMPOWER500').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: /Marketing Analytics/i }));
    expect(screen.getByText(/Lead Source Performance/i)).toBeTruthy();
    expect(mktContainer.textContent?.toUpperCase()).not.toContain('NSDC');
    cleanup();

    render(<AdminApp currentPath="/admin/hr" navigate={() => {}} />);
    expect(screen.getByRole('button', { name: /HR & Staff/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Marketing & Growth/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Fees & Finance/i })).toBeTruthy();
  });
});

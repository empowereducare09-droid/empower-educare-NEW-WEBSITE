import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  Gift,
  Link2,
  Megaphone,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import {
  buildUtmTrackingUrl,
  MARKETING_CAMPAIGN_STATUS_LABELS,
  MARKETING_LANDING_PAGE_OPTIONS,
  MARKETING_OFFER_KIND_LABELS,
  MARKETING_REFERRER_TYPE_LABELS,
  MARKETING_SCOPE_LABELS,
  PRESERVED_COUPON_CODES,
  type MarketingCampaignStatus,
  type MarketingDiscountType,
  type MarketingEligibilityScope,
  type MarketingOfferKind,
  type MarketingPayoutPaymentMode,
  type MarketingReferralPayoutStatus,
  type MarketingReferrerType,
} from '../../data/marketingGrowthData';
import { getTodayIstDateString } from '../../data/hrManagementData';
import { exportStructuredDocumentPdf } from '../../utils/pdfExport';
import { devPreviewStore } from '../services/devPreviewData';
import {
  CRM_LEAD_SOURCES,
  formatCrmSourceLabel,
  type CrmLeadSource,
} from '../types';
import { formatDateTime } from '../utils/formatters';

type MarketingTab = 'campaigns' | 'coupons' | 'referrals' | 'analytics';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function getCampaignStatusClass(status: MarketingCampaignStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'PAUSED':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'PLANNED':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'COMPLETED':
      return 'border-slate-300 bg-slate-100 text-slate-700';
  }
}

function getPayoutStatusClass(status: MarketingReferralPayoutStatus): string {
  switch (status) {
    case 'PAID':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'APPROVED':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'PENDING_APPROVAL':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'REJECTED':
      return 'border-rose-200 bg-rose-50 text-rose-800';
  }
}

export function AdminMarketingGrowthPage() {
  const [activeTab, setActiveTab] = useState<MarketingTab>('campaigns');
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Campaign state
  const [campSearch, setCampSearch] = useState('');
  const [campStatusFilter, setCampStatusFilter] = useState<
    MarketingCampaignStatus | 'ALL'
  >('ALL');
  const [campName, setCampName] = useState('');
  const [campSource, setCampSource] = useState<CrmLeadSource>('CAMPAIGN_LINKS_UTM');
  const [utmSource, setUtmSource] = useState('google');
  const [utmMedium, setUtmMedium] = useState('cpc');
  const [utmCampaign, setUtmCampaign] = useState('varanasi_summer_intake_2026');
  const [landingPath, setLandingPath] = useState('/courses');
  const [campBudget, setCampBudget] = useState('10000');
  const [campSpent, setCampSpent] = useState('0');
  const [campTargetAdm, setCampTargetAdm] = useState('15');
  const [campStartDate, setCampStartDate] = useState(getTodayIstDateString());
  const [campEndDate, setCampEndDate] = useState('');
  const [campNotes, setCampNotes] = useState('');

  // Coupons & Scholarships state
  const [couponScopeFilter, setCouponScopeFilter] = useState<
    MarketingEligibilityScope | 'ALL'
  >('ALL');
  const [couponSearch, setCouponSearch] = useState('');
  const [cpnCode, setCpnCode] = useState('');
  const [cpnTitle, setCpnTitle] = useState('');
  const [cpnKind, setCpnKind] = useState<MarketingOfferKind>('COUPON');
  const [cpnDiscountType, setCpnDiscountType] =
    useState<MarketingDiscountType>('PERCENT');
  const [cpnDiscountValue, setCpnDiscountValue] = useState('10');
  const [cpnMinOrder, setCpnMinOrder] = useState('0');
  const [cpnMinQty, setCpnMinQty] = useState('1');
  const [cpnValidFrom, setCpnValidFrom] = useState(getTodayIstDateString());
  const [cpnValidUntil, setCpnValidUntil] = useState('2026-12-31');
  const [cpnUsageLimit, setCpnUsageLimit] = useState('100');
  const [cpnScope, setCpnScope] = useState<MarketingEligibilityScope>('COURSES');
  const [cpnDescription, setCpnDescription] = useState('');

  // Manual redemption logger
  const [redCouponCode, setRedCouponCode] = useState('EMPOWER500');
  const [redRef, setRedRef] = useState('');
  const [redCustomer, setRedCustomer] = useState('');
  const [redSubtotal, setRedSubtotal] = useState('10000');
  const [redScope, setRedScope] = useState<'EBOOKS' | 'COURSES'>('COURSES');

  // Referrals & Payouts state
  const [refSearch, setRefSearch] = useState('');
  const [refCodeInput, setRefCodeInput] = useState('');
  const [refName, setRefName] = useState('');
  const [refType, setRefType] = useState<MarketingReferrerType>('ALUMNI');
  const [refPhone, setRefPhone] = useState('');
  const [refCommission, setRefCommission] = useState('400');

  const [payoutRefId, setPayoutRefId] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('400');
  const [payoutConversions, setPayoutConversions] = useState('1');
  const [payoutMode, setPayoutMode] = useState<MarketingPayoutPaymentMode>('UPI');
  const [payoutNotes, setPayoutNotes] = useState('');
  const [payoutSettleRefMap, setPayoutSettleRefMap] = useState<Record<string, string>>({});

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const flashNotice = useCallback((msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
  }, []);

  const flashError = useCallback((err: unknown) => {
    setNotice(null);
    setErrorMsg(
      err instanceof Error ? err.message : 'Unable to save marketing change.'
    );
  }, []);

  const campaigns = useMemo(() => {
    void version;
    return devPreviewStore.listMarketingCampaigns({
      status: campStatusFilter,
      search: campSearch,
    });
  }, [version, campStatusFilter, campSearch]);

  const coupons = useMemo(() => {
    void version;
    return devPreviewStore.listMarketingCoupons({
      scope: couponScopeFilter,
      search: couponSearch,
    });
  }, [version, couponScopeFilter, couponSearch]);

  const redemptions = useMemo(() => {
    void version;
    return devPreviewStore.listMarketingCouponRedemptions();
  }, [version]);

  const referrals = useMemo(() => {
    void version;
    return devPreviewStore.listMarketingReferrals(refSearch);
  }, [version, refSearch]);

  const referralPayouts = useMemo(() => {
    void version;
    return devPreviewStore.listMarketingReferralPayouts();
  }, [version]);

  const analytics = useMemo(() => {
    void version;
    return devPreviewStore.getMarketingAnalyticsSummary();
  }, [version]);

  const liveUtmPreview = useMemo(
    () =>
      buildUtmTrackingUrl({
        landingPagePath: landingPath,
        utmSource,
        utmMedium,
        utmCampaign,
      }),
    [landingPath, utmSource, utmMedium, utmCampaign]
  );

  const handleCreateCampaign = (event: FormEvent) => {
    event.preventDefault();
    try {
      const created = devPreviewStore.createMarketingCampaign({
        name: campName,
        channelSource: campSource,
        utmSource,
        utmMedium,
        utmCampaign,
        landingPagePath: landingPath,
        budgetInr: Number(campBudget),
        spentInr: Number(campSpent),
        startDate: campStartDate,
        endDate: campEndDate || null,
        targetAdmissions: Number(campTargetAdm),
        notes: campNotes || null,
      });
      setCampName('');
      setCampNotes('');
      flashNotice(`Created campaign ${created.campaignCode} (${created.name}).`);
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleCopyUrl = async (url: string, label: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      flashNotice(`Copied UTM tracking URL for ${label}.`);
    } catch {
      flashNotice(`Tracking URL ready: ${url}`);
    }
  };

  const handleUpsertCoupon = (event: FormEvent) => {
    event.preventDefault();
    try {
      const saved = devPreviewStore.upsertMarketingCoupon({
        code: cpnCode,
        title: cpnTitle,
        offerKind: cpnKind,
        discountType: cpnDiscountType,
        discountValue: Number(cpnDiscountValue),
        minOrderInr: Number(cpnMinOrder),
        minQuantity: Number(cpnMinQty),
        validFrom: cpnValidFrom,
        validUntil: cpnValidUntil,
        usageLimit: cpnUsageLimit.trim() ? Number(cpnUsageLimit) : null,
        eligibilityScope: cpnScope,
        description: cpnDescription || cpnTitle,
      });
      setCpnCode('');
      setCpnTitle('');
      setCpnDescription('');
      flashNotice(`Saved offer code ${saved.code} (${MARKETING_SCOPE_LABELS[saved.eligibilityScope]}).`);
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleLogRedemption = (event: FormEvent) => {
    event.preventDefault();
    try {
      const rec = devPreviewStore.recordMarketingCouponRedemption({
        couponCode: redCouponCode,
        orderOrAdmissionRef: redRef || `ADM-${Date.now().toString().slice(-4)}`,
        customerName: redCustomer,
        scope: redScope,
        orderSubtotalInr: Number(redSubtotal),
        sourceChannel: 'Master Admin Offer Desk',
      });
      setRedRef('');
      setRedCustomer('');
      flashNotice(
        `Logged ${rec.couponCode} redemption (${formatInr(rec.discountInr)} saved for ${rec.customerName}).`
      );
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleCreateReferral = (event: FormEvent) => {
    event.preventDefault();
    try {
      const created = devPreviewStore.createMarketingReferral({
        referralCode: refCodeInput || undefined,
        referrerName: refName,
        referrerType: refType,
        contactPhone: refPhone,
        commissionPerConversionInr: Number(refCommission),
      });
      setRefCodeInput('');
      setRefName('');
      setRefPhone('');
      flashNotice(`Generated referral code ${created.referralCode} for ${created.referrerName}.`);
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleCreatePayoutRequest = (event: FormEvent) => {
    event.preventDefault();
    try {
      const targetId = payoutRefId || referrals[0]?.id || '';
      const created = devPreviewStore.createReferralPayoutRequest({
        referralId: targetId,
        amountInr: Number(payoutAmount),
        conversionsCovered: Number(payoutConversions),
        paymentMode: payoutMode,
        notes: payoutNotes || undefined,
      });
      setPayoutNotes('');
      flashNotice(
        `Created payout request ${created.payoutRef} (${formatInr(created.amountInr)}) awaiting approval.`
      );
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleReviewPayout = (
    payoutId: string,
    decision: 'APPROVED' | 'PAID' | 'REJECTED'
  ) => {
    try {
      const updated = devPreviewStore.reviewReferralPayout(
        payoutId,
        decision,
        payoutSettleRefMap[payoutId]
      );
      flashNotice(`Referral payout ${updated.payoutRef} marked ${decision}.`);
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleExportMarketingReport = () => {
    void exportStructuredDocumentPdf({
      fileName: `empower-educare-marketing-analytics-${getTodayIstDateString()}.pdf`,
      documentType: 'Marketing & Growth Report',
      title: 'Marketing & Growth Performance Report',
      subtitle: 'Empower Educare Varanasi (Since 2003) — Verified Attribution & Revenue',
      metadataPairs: [
        ['Report Date (IST)', getTodayIstDateString()],
        [
          'Total CRM Leads / Converted',
          `${analytics.totalLeads} leads / ${analytics.convertedLeads} converted (${analytics.overallConversionRatePct}%)`,
        ],
        [
          'Active Campaigns & Spend',
          `${analytics.activeCampaignsCount} active · ${formatInr(analytics.totalCampaignSpentInr)} spent`,
        ],
        [
          'Online Sales (e-Books + Online Receipts)',
          `${formatInr(analytics.onlineEbookRevenueInr + analytics.onlineFeeRevenueInr)} (${analytics.onlineEbookOrdersCount} e-book orders, ${analytics.onlineFeeReceiptsCount} online fee receipts)`,
        ],
        [
          'Marketing Cost vs Tracked Revenue',
          `Cost ${formatInr(analytics.totalMarketingCostInr)} vs Revenue ${formatInr(analytics.totalCombinedRevenueInr)}`,
        ],
      ],
      sections: [
        {
          heading: 'Lead Source Attribution Breakdown',
          lines: analytics.leadSourcePerformance.map(
            (row) =>
              `${formatCrmSourceLabel(row.source)}: ${row.leadsCount} leads · ${row.convertedCount} converted (${row.conversionRatePct}%)`
          ),
        },
        {
          heading: 'Campaign Tracking Summary',
          lines: campaigns.map(
            (c) =>
              `${c.campaignCode} (${c.name}) · UTM: ${c.utmSource}/${c.utmMedium}/${c.utmCampaign} · Spend ${formatInr(c.spentInr)} · Attributed Leads: ${c.attributedLeadsCount}`
          ),
        },
      ],
      footerNote:
        'Computed directly from validated Empower Educare CRM leads, admissions, receipts, and e-Book order records.',
    });
    flashNotice('Exported Marketing & Growth Analytics PDF report.');
  };

  const netContributionInr =
    analytics.totalCombinedRevenueInr - analytics.totalMarketingCostInr;
  const roasRatio =
    analytics.totalMarketingCostInr > 0
      ? (analytics.totalCombinedRevenueInr / analytics.totalMarketingCostInr).toFixed(1)
      : '—';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#174A85]">
            Acquisition, Offers & Attribution
          </p>
          <h2 className="mt-0.5 text-xl font-bold tracking-tight text-[#0B1F3A]">
            Marketing & Growth Hub
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Track UTM campaigns, manage promo coupons & scholarships, run approval-based referrals, and monitor validated revenue attribution.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportMarketingReport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer self-start sm:self-auto"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export Analytics PDF
        </button>
      </div>

      {/* Feedback */}
      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error"
            className="text-rose-700 hover:text-rose-950 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Active Campaigns
            </p>
            <Megaphone className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {analytics.activeCampaignsCount}
            <span className="ml-1.5 text-sm font-medium text-[#64748B]">
              / {campaigns.length} tracked
            </span>
          </p>
          <p className="mt-1 text-xs tabular-nums text-[#64748B]">
            Spent {formatInr(analytics.totalCampaignSpentInr)} of{' '}
            {formatInr(analytics.totalCampaignBudgetInr)} budget
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              CRM Leads & Conversion
            </p>
            <TrendingUp className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {analytics.totalLeads}
            <span className="ml-1.5 text-sm font-semibold text-emerald-700">
              ({analytics.overallConversionRatePct}% conv.)
            </span>
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {analytics.convertedLeads} confirmed admissions attributed
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Online & Digital Sales
            </p>
            <BarChart3 className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {formatInr(analytics.onlineEbookRevenueInr + analytics.onlineFeeRevenueInr)}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {analytics.onlineEbookOrdersCount} e-book orders · {analytics.onlineFeeReceiptsCount} online fee receipts
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Offers & Redemptions
            </p>
            <Tag className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {coupons.filter((c) => c.isActive).length}
            <span className="ml-1.5 text-sm font-medium text-[#64748B]">
              active codes
            </span>
          </p>
          <p className="mt-1 text-xs tabular-nums text-[#64748B]">
            {redemptions.length} redemptions ({formatInr(analytics.totalCouponDiscountsGrantedInr)} saved)
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Marketing & Growth Sections"
        className="flex flex-wrap gap-1 border-b border-[#E2E8F0]"
      >
        {(
          [
            { id: 'campaigns', label: 'Campaigns & UTM Tracking', icon: Megaphone },
            { id: 'coupons', label: 'Offers, Coupons & Scholarships', icon: Gift },
            { id: 'referrals', label: 'Referrals & Payouts', icon: Share2 },
            { id: 'analytics', label: 'Marketing Analytics', icon: BarChart3 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'border-[#174A85] text-[#174A85]'
                  : 'border-transparent text-[#475569] hover:text-[#0B1F3A]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: CAMPAIGN MANAGEMENT & UTM TRACKING */}
      {activeTab === 'campaigns' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateCampaign}
            className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3 h-fit"
          >
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0B1F3A]">Create UTM Campaign</h3>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Campaign Name *
              </label>
              <input
                type="text"
                required
                value={campName}
                onChange={(e) => setCampName(e.target.value)}
                placeholder="e.g., Summer ADCA & O-Level Drive"
                className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0B1F3A]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  CRM Attribution Source
                </label>
                <select
                  value={campSource}
                  onChange={(e) => setCampSource(e.target.value as CrmLeadSource)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs text-[#0B1F3A]"
                >
                  {CRM_LEAD_SOURCES.map((src) => (
                    <option key={src} value={src}>
                      {formatCrmSourceLabel(src)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Landing Page
                </label>
                <select
                  value={landingPath}
                  onChange={(e) => setLandingPath(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs text-[#0B1F3A]"
                >
                  {MARKETING_LANDING_PAGE_OPTIONS.map((opt) => (
                    <option key={opt.path} value={opt.path}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  utm_source *
                </label>
                <input
                  type="text"
                  required
                  value={utmSource}
                  onChange={(e) => setUtmSource(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono text-[11px] text-[#0B1F3A]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  utm_medium *
                </label>
                <input
                  type="text"
                  required
                  value={utmMedium}
                  onChange={(e) => setUtmMedium(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono text-[11px] text-[#0B1F3A]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  utm_campaign *
                </label>
                <input
                  type="text"
                  required
                  value={utmCampaign}
                  onChange={(e) => setUtmCampaign(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono text-[11px] text-[#0B1F3A]"
                />
              </div>
            </div>
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Live UTM Link Preview
              </p>
              <p className="break-all font-mono text-[11px] text-[#174A85]">
                {liveUtmPreview}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Budget (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={campBudget}
                  onChange={(e) => setCampBudget(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Spent (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={campSpent}
                  onChange={(e) => setCampSpent(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Target Adm.
                </label>
                <input
                  type="number"
                  min={1}
                  value={campTargetAdm}
                  onChange={(e) => setCampTargetAdm(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 text-xs tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={campStartDate}
                  onChange={(e) => setCampStartDate(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={campEndDate}
                  onChange={(e) => setCampEndDate(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 text-xs"
                />
              </div>
            </div>
            <input
              type="text"
              value={campNotes}
              onChange={(e) => setCampNotes(e.target.value)}
              placeholder="Campaign objective / audience notes"
              className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="w-full rounded-md bg-[#174A85] py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
            >
              Launch Tracked Campaign
            </button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            <div className="flex flex-col gap-2 rounded-lg border border-[#E2E8F0] bg-white p-3.5 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={campSearch}
                  onChange={(e) => setCampSearch(e.target.value)}
                  placeholder="Search campaigns or UTM tags..."
                  className="w-full rounded border border-[#CBD5E1] py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
              <select
                aria-label="Filter campaign status"
                value={campStatusFilter}
                onChange={(e) =>
                  setCampStatusFilter(e.target.value as MarketingCampaignStatus | 'ALL')
                }
                className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Statuses</option>
                {(
                  Object.keys(MARKETING_CAMPAIGN_STATUS_LABELS) as MarketingCampaignStatus[]
                ).map((s) => (
                  <option key={s} value={s}>
                    {MARKETING_CAMPAIGN_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-3">
              {campaigns.map((camp) => (
                <div
                  key={camp.id}
                  className="rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] font-semibold text-[#174A85]">
                        {camp.campaignCode} · {formatCrmSourceLabel(camp.channelSource)} ·{' '}
                        {camp.landingPagePath}
                      </p>
                      <h4 className="text-sm font-bold text-[#0B1F3A]">{camp.name}</h4>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Campaign status for ${camp.name}`}
                        value={camp.status}
                        onChange={(e) => {
                          try {
                            devPreviewStore.updateMarketingCampaign(camp.id, {
                              status: e.target.value as MarketingCampaignStatus,
                            });
                            flashNotice(`Updated ${camp.campaignCode} status.`);
                            refresh();
                          } catch (err) {
                            flashError(err);
                          }
                        }}
                        className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${getCampaignStatusClass(
                          camp.status
                        )}`}
                      >
                        {(
                          Object.keys(
                            MARKETING_CAMPAIGN_STATUS_LABELS
                          ) as MarketingCampaignStatus[]
                        ).map((st) => (
                          <option key={st} value={st}>
                            {MARKETING_CAMPAIGN_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs sm:grid-cols-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                        Attributed Leads
                      </p>
                      <p className="mt-0.5 font-bold tabular-nums text-[#0B1F3A]">
                        {camp.attributedLeadsCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                        Converted
                      </p>
                      <p className="mt-0.5 font-bold tabular-nums text-emerald-700">
                        {camp.convertedAdmissionsCount} ({camp.conversionRatePct}%)
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                        Spend / Budget
                      </p>
                      <p className="mt-0.5 font-bold tabular-nums text-[#0B1F3A]">
                        {formatInr(camp.spentInr)} / {formatInr(camp.budgetInr)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                        Cost / Lead
                      </p>
                      <p className="mt-0.5 font-bold tabular-nums text-[#0B1F3A]">
                        {camp.costPerLeadInr !== null ? formatInr(camp.costPerLeadInr) : '—'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 font-mono text-[#475569] min-w-0">
                      <Link2 className="h-3.5 w-3.5 shrink-0 text-[#174A85]" aria-hidden="true" />
                      <span className="truncate">
                        utm_source={camp.utmSource}&utm_medium={camp.utmMedium}
                        &utm_campaign={camp.utmCampaign}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl(camp.trackingUrl, camp.campaignCode)}
                      className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy UTM URL
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CENTRAL OFFERS, COUPONS & SCHOLARSHIPS */}
      {activeTab === 'coupons' && (
        <div className="space-y-6">
          <div className="flex items-start gap-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3 text-xs text-[#334155]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#174A85] mt-0.5" aria-hidden="true" />
            <span>
              <strong>Preserved Promo Codes Active:</strong>{' '}
              {PRESERVED_COUPON_CODES.join(', ')} remain intact and synchronized with Our e-Books storefront checkouts and course admission fee concessions.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-4">
              <form
                onSubmit={handleUpsertCoupon}
                className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Create / Update Offer or Scholarship
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Offer Code *
                    </label>
                    <input
                      type="text"
                      required
                      value={cpnCode}
                      onChange={(e) => setCpnCode(e.target.value.toUpperCase())}
                      placeholder="e.g., VARANASI15"
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-xs uppercase text-[#0B1F3A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Category
                    </label>
                    <select
                      value={cpnKind}
                      onChange={(e) => setCpnKind(e.target.value as MarketingOfferKind)}
                      className="w-full rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs"
                    >
                      {(Object.keys(MARKETING_OFFER_KIND_LABELS) as MarketingOfferKind[]).map(
                        (k) => (
                          <option key={k} value={k}>
                            {MARKETING_OFFER_KIND_LABELS[k]}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={cpnTitle}
                    onChange={(e) => setCpnTitle(e.target.value)}
                    placeholder="e.g., Early-Bird Summer Batch Concession"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Discount Type
                    </label>
                    <select
                      value={cpnDiscountType}
                      onChange={(e) =>
                        setCpnDiscountType(e.target.value as MarketingDiscountType)
                      }
                      className="w-full rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs"
                    >
                      <option value="PERCENT">Percentage (%)</option>
                      <option value="FLAT_INR">Flat Amount (₹)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Value *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={cpnDiscountValue}
                      onChange={(e) => setCpnDiscountValue(e.target.value)}
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Min Order (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={cpnMinOrder}
                      onChange={(e) => setCpnMinOrder(e.target.value)}
                      className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Min Qty
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={cpnMinQty}
                      onChange={(e) => setCpnMinQty(e.target.value)}
                      className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Usage Limit
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={cpnUsageLimit}
                      onChange={(e) => setCpnUsageLimit(e.target.value)}
                      placeholder="Unlimited"
                      className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Eligibility Scope
                  </label>
                  <select
                    value={cpnScope}
                    onChange={(e) =>
                      setCpnScope(e.target.value as MarketingEligibilityScope)
                    }
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
                  >
                    {(Object.keys(MARKETING_SCOPE_LABELS) as MarketingEligibilityScope[]).map(
                      (sc) => (
                        <option key={sc} value={sc}>
                          {MARKETING_SCOPE_LABELS[sc]}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Valid From
                    </label>
                    <input
                      type="date"
                      value={cpnValidFrom}
                      onChange={(e) => setCpnValidFrom(e.target.value)}
                      className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Valid Until
                    </label>
                    <input
                      type="date"
                      value={cpnValidUntil}
                      onChange={(e) => setCpnValidUntil(e.target.value)}
                      className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={cpnDescription}
                  onChange={(e) => setCpnDescription(e.target.value)}
                  placeholder="Eligibility terms or scholarship criteria"
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-md bg-[#174A85] py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                >
                  Save Offer / Scholarship
                </button>
              </form>

              {/* Quick Redemption Logger */}
              <form
                onSubmit={handleLogRedemption}
                className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Record Offer Redemption
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={redCouponCode}
                    onChange={(e) => setRedCouponCode(e.target.value)}
                    className="rounded border border-[#CBD5E1] bg-white px-2 py-1.5 font-mono text-xs"
                  >
                    {coupons.map((c) => (
                      <option key={c.id} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                  <select
                    value={redScope}
                    onChange={(e) =>
                      setRedScope(e.target.value as 'EBOOKS' | 'COURSES')
                    }
                    className="rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="COURSES">Course Admission</option>
                    <option value="EBOOKS">e-Book Order</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={redCustomer}
                  onChange={(e) => setRedCustomer(e.target.value)}
                  placeholder="Student / Buyer Name"
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={redRef}
                    onChange={(e) => setRedRef(e.target.value)}
                    placeholder="Ref # (e.g., ADM-2026-0115)"
                    className="rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={redSubtotal}
                    onChange={(e) => setRedSubtotal(e.target.value)}
                    placeholder="Subtotal ₹"
                    className="rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded border border-[#174A85] bg-[#F0F7FF] py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#E0EFFF] cursor-pointer"
                >
                  Apply & Log Redemption
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 space-y-5">
              {/* Offers Table */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="flex flex-col gap-2 border-b border-[#E2E8F0] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <h3 className="text-sm font-bold text-[#0B1F3A]">
                    Central Coupons & Scholarships ({coupons.length})
                  </h3>
                  <div className="flex items-center gap-2">
                    <input
                      type="search"
                      value={couponSearch}
                      onChange={(e) => setCouponSearch(e.target.value)}
                      placeholder="Search code..."
                      className="rounded border border-[#CBD5E1] px-2.5 py-1 text-xs"
                    />
                    <select
                      aria-label="Filter offer eligibility"
                      value={couponScopeFilter}
                      onChange={(e) =>
                        setCouponScopeFilter(
                          e.target.value as MarketingEligibilityScope | 'ALL'
                        )
                      }
                      className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs"
                    >
                      <option value="ALL">All Scopes</option>
                      <option value="EBOOKS">e-Books</option>
                      <option value="COURSES">Courses</option>
                    </select>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                    <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      <tr>
                        <th className="px-4 py-2.5">Code & Title</th>
                        <th className="px-4 py-2.5">Discount</th>
                        <th className="px-4 py-2.5">Eligibility & Validity</th>
                        <th className="px-4 py-2.5 text-right">Usage</th>
                        <th className="px-4 py-2.5 text-right">State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {coupons.map((cpn) => (
                        <tr key={cpn.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3 align-top">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-[#174A85]">
                                {cpn.code}
                              </span>
                              {cpn.isSystemPreserved && (
                                <span className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-semibold text-[#475569]">
                                  Preserved
                                </span>
                              )}
                            </div>
                            <p className="font-medium text-[#0B1F3A]">{cpn.title}</p>
                            <p className="text-[11px] text-[#64748B]">
                              {MARKETING_OFFER_KIND_LABELS[cpn.offerKind]}
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top font-semibold tabular-nums text-[#0B1F3A]">
                            {cpn.discountType === 'PERCENT'
                              ? `${cpn.discountValue}% OFF`
                              : `${formatInr(cpn.discountValue)} OFF`}
                            <p className="text-[11px] font-normal text-[#64748B]">
                              {cpn.minOrderInr > 0
                                ? `Min ${formatInr(cpn.minOrderInr)}`
                                : cpn.minQuantity > 1
                                  ? `Min ${cpn.minQuantity} items`
                                  : 'No min order'}
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top text-[11px] text-[#475569]">
                            <p className="font-medium text-[#0B1F3A]">
                              {MARKETING_SCOPE_LABELS[cpn.eligibilityScope]}
                            </p>
                            <p className="tabular-nums text-[#64748B]">
                              {cpn.validFrom} → {cpn.validUntil}
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top text-right tabular-nums text-[#0B1F3A]">
                            {cpn.usedCount}
                            {cpn.usageLimit ? ` / ${cpn.usageLimit}` : ' / ∞'}
                          </td>
                          <td className="px-4 py-3 align-top text-right">
                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  devPreviewStore.toggleMarketingCouponActive(
                                    cpn.id,
                                    !cpn.isActive
                                  );
                                  flashNotice(
                                    `${cpn.code} is now ${!cpn.isActive ? 'active' : 'paused'}.`
                                  );
                                  refresh();
                                } catch (err) {
                                  flashError(err);
                                }
                              }}
                              className={`rounded border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                cpn.isActive
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {cpn.isActive ? 'Active' : 'Paused'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Redemption History */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Coupon & Scholarship Redemption History ({redemptions.length})
                </h3>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                    <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      <tr>
                        <th className="px-3 py-2">Code & Ref</th>
                        <th className="px-3 py-2">Student / Buyer</th>
                        <th className="px-3 py-2">Channel</th>
                        <th className="px-3 py-2 text-right">Discount</th>
                        <th className="px-3 py-2 text-right">Redeemed At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {redemptions.map((r) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2">
                            <span className="font-mono font-bold text-[#174A85]">
                              {r.couponCode}
                            </span>
                            <p className="font-mono text-[10px] text-[#64748B]">
                              {r.orderOrAdmissionRef}
                            </p>
                          </td>
                          <td className="px-3 py-2 font-medium text-[#0B1F3A]">
                            {r.customerName}
                          </td>
                          <td className="px-3 py-2 text-[#475569]">{r.sourceChannel}</td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-700">
                            −{formatInr(r.discountInr)}
                          </td>
                          <td className="px-3 py-2 text-right text-[11px] text-[#64748B]">
                            {formatDateTime(r.redeemedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: REFERRAL MANAGEMENT & APPROVAL-BASED PAYOUTS */}
      {activeTab === 'referrals' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-4">
              <form
                onSubmit={handleCreateReferral}
                className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Generate Referral Code
                </h3>
                <input
                  type="text"
                  required
                  value={refName}
                  onChange={(e) => setRefName(e.target.value)}
                  placeholder="Referrer Full Name / Partner Center *"
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={refType}
                    onChange={(e) =>
                      setRefType(e.target.value as MarketingReferrerType)
                    }
                    className="rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs"
                  >
                    {(
                      Object.keys(
                        MARKETING_REFERRER_TYPE_LABELS
                      ) as MarketingReferrerType[]
                    ).map((rt) => (
                      <option key={rt} value={rt}>
                        {MARKETING_REFERRER_TYPE_LABELS[rt]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={refCodeInput}
                    onChange={(e) => setRefCodeInput(e.target.value.toUpperCase())}
                    placeholder="Auto REF-EMP-XXX"
                    className="rounded border border-[#CBD5E1] px-2 py-1.5 font-mono text-xs uppercase"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="tel"
                    required
                    value={refPhone}
                    onChange={(e) => setRefPhone(e.target.value)}
                    placeholder="+91 98390 00000"
                    className="rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={refCommission}
                    onChange={(e) => setRefCommission(e.target.value)}
                    placeholder="₹ / admission"
                    className="rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-md bg-[#174A85] py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                >
                  Create Referral Code
                </button>
              </form>

              <form
                onSubmit={handleCreatePayoutRequest}
                className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Request Commission Payout (Approval-Based)
                </h3>
                <select
                  value={payoutRefId || referrals[0]?.id || ''}
                  onChange={(e) => setPayoutRefId(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
                >
                  {referrals.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.referralCode} — {r.referrerName} (Bal:{' '}
                      {formatInr(Math.max(0, r.totalEarnedInr - r.totalPaidInr))})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={1}
                    required
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                    placeholder="Amount ₹"
                    className="rounded border border-[#CBD5E1] px-2 py-1.5 text-xs tabular-nums"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={payoutConversions}
                    onChange={(e) => setPayoutConversions(e.target.value)}
                    placeholder="Adm. #"
                    className="rounded border border-[#CBD5E1] px-2 py-1.5 text-xs tabular-nums"
                  />
                  <select
                    value={payoutMode}
                    onChange={(e) =>
                      setPayoutMode(e.target.value as MarketingPayoutPaymentMode)
                    }
                    className="rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank</option>
                    <option value="ADJUSTMENT">Fee Adj.</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={payoutNotes}
                  onChange={(e) => setPayoutNotes(e.target.value)}
                  placeholder="Verification note / admission numbers"
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded border border-[#174A85] bg-[#F0F7FF] py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#E0EFFF] cursor-pointer"
                >
                  Submit for Approval
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 space-y-5">
              {/* Referrals Directory */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] p-4">
                  <h3 className="text-sm font-bold text-[#0B1F3A]">
                    Active Referral Codes & Conversions
                  </h3>
                  <input
                    type="search"
                    value={refSearch}
                    onChange={(e) => setRefSearch(e.target.value)}
                    placeholder="Search code or referrer..."
                    className="rounded border border-[#CBD5E1] px-2.5 py-1 text-xs"
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                    <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      <tr>
                        <th className="px-4 py-2.5">Code & Referrer</th>
                        <th className="px-4 py-2.5 text-right">Leads / Adm.</th>
                        <th className="px-4 py-2.5 text-right">Earned / Paid</th>
                        <th className="px-4 py-2.5 text-right">Quick Log</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {referrals.map((r) => (
                        <tr key={r.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3 align-top">
                            <p className="font-mono font-bold text-[#174A85]">
                              {r.referralCode}
                            </p>
                            <p className="font-semibold text-[#0B1F3A]">{r.referrerName}</p>
                            <p className="text-[11px] text-[#64748B]">
                              {MARKETING_REFERRER_TYPE_LABELS[r.referrerType]} ·{' '}
                              {formatInr(r.commissionPerConversionInr)}/conversion
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top text-right tabular-nums">
                            <p className="font-semibold text-[#0B1F3A]">
                              {r.referredLeadsCount} leads
                            </p>
                            <p className="text-[11px] text-emerald-700">
                              {r.convertedAdmissionsCount} admissions
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top text-right tabular-nums">
                            <p className="font-semibold text-[#0B1F3A]">
                              {formatInr(r.totalEarnedInr)}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              Paid {formatInr(r.totalPaidInr)} · Bal{' '}
                              {formatInr(Math.max(0, r.totalEarnedInr - r.totalPaidInr))}
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => {
                                devPreviewStore.recordReferralActivity(r.id, {
                                  addedLeads: 1,
                                });
                                flashNotice(`Logged +1 referred lead for ${r.referralCode}.`);
                                refresh();
                              }}
                              className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                            >
                              +1 Lead
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                devPreviewStore.recordReferralActivity(r.id, {
                                  addedConversions: 1,
                                });
                                flashNotice(
                                  `Logged +1 confirmed admission for ${r.referralCode}.`
                                );
                                refresh();
                              }}
                              className="rounded bg-[#174A85] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                            >
                              +1 Adm.
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Approval-Based Payout Ledger */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Referral Payout Queue ({referralPayouts.length})
                </h3>
                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md">
                  {referralPayouts.map((pay) => (
                    <div
                      key={pay.id}
                      className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#174A85]">
                            {pay.payoutRef}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${getPayoutStatusClass(
                              pay.status
                            )}`}
                          >
                            {pay.status.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#0B1F3A]">
                          {pay.referrerName} ({pay.referralCode}) ·{' '}
                          <span className="tabular-nums">{formatInr(pay.amountInr)}</span>
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {pay.conversionsCovered} verified conversion(s) ·{' '}
                          {pay.paymentMode.replace('_', ' ')}
                          {pay.paymentReference ? ` · Ref: ${pay.paymentReference}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {pay.status === 'PENDING_APPROVAL' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleReviewPayout(pay.id, 'APPROVED')}
                              className="rounded border border-[#174A85] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#F0F7FF] cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewPayout(pay.id, 'REJECTED')}
                              className="rounded border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {pay.status === 'APPROVED' && (
                          <>
                            <input
                              type="text"
                              value={payoutSettleRefMap[pay.id] ?? ''}
                              onChange={(e) =>
                                setPayoutSettleRefMap((prev) => ({
                                  ...prev,
                                  [pay.id]: e.target.value,
                                }))
                              }
                              placeholder="UPI / UTR Ref"
                              className="w-28 rounded border border-[#CBD5E1] px-2 py-1 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => handleReviewPayout(pay.id, 'PAID')}
                              className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MARKETING ANALYTICS (LIVE FROM CRM, RECEIPTS & E-BOOKS) */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Cost vs Revenue Overview */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Total Tracked Marketing Cost
              </p>
              <p className="text-2xl font-bold tabular-nums text-[#0B1F3A]">
                {formatInr(analytics.totalMarketingCostInr)}
              </p>
              <p className="text-xs text-[#64748B]">
                Campaign Spend: {formatInr(analytics.totalCampaignSpentInr)} · Paid
                Referrals: {formatInr(analytics.totalReferralPayoutsPaidInr)}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Verified Institutional & Online Revenue
              </p>
              <p className="text-2xl font-bold tabular-nums text-emerald-700">
                {formatInr(analytics.totalCombinedRevenueInr)}
              </p>
              <p className="text-xs text-[#64748B]">
                Fee Receipts: {formatInr(analytics.totalTrackedFeeRevenueInr)} · e-Books:{' '}
                {formatInr(analytics.onlineEbookRevenueInr)}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Net Contribution & Revenue Ratio
              </p>
              <p className="text-2xl font-bold tabular-nums text-[#0B1F3A]">
                {formatInr(netContributionInr)}
              </p>
              <p className="text-xs text-[#64748B]">
                Return Ratio: {roasRatio}x · Online UPI/Card Receipts:{' '}
                {formatInr(analytics.onlineFeeRevenueInr)}
              </p>
            </div>
          </div>

          {/* Lead Source Performance Table */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Lead Source Performance (Live CRM Attribution)
                </h3>
                <p className="text-xs text-[#64748B]">
                  Computed directly from central CRM enquiries and verified admissions.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportMarketingReport}
                className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
              >
                Export PDF Summary
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <tr>
                    <th className="px-4 py-2.5">Enquiry Source</th>
                    <th className="px-4 py-2.5 text-right">Total Leads</th>
                    <th className="px-4 py-2.5 text-right">Converted Admissions</th>
                    <th className="px-4 py-2.5 w-48">Conversion Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {analytics.leadSourcePerformance.map((row) => (
                    <tr key={row.source} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-2.5 font-medium text-[#0B1F3A]">
                        {formatCrmSourceLabel(row.source)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#334155]">
                        {row.leadsCount}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-emerald-700">
                        {row.convertedCount}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E2E8F0]">
                            <div
                              className="h-full bg-[#174A85]"
                              style={{ width: `${Math.min(100, row.conversionRatePct)}%` }}
                            />
                          </div>
                          <span className="w-10 text-right font-semibold tabular-nums text-[#0B1F3A]">
                            {row.conversionRatePct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {analytics.leadSourcePerformance.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-xs text-[#64748B]">
                        No CRM leads recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

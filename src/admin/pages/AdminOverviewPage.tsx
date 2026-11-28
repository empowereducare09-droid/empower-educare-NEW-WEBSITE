import {
  Activity,
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  FileSpreadsheet,
  Globe,
  GraduationCap,
  IndianRupee,
  Landmark,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import type {
  AcademicsOverviewKpisDto,
  AdminOverviewResponse,
  CrmDashboardKpisDto,
  FinanceSummaryKpisDto,
} from '../types';
import { formatRoleLabel } from '../utils/formatters';

export interface AdminOverviewPageProps {
  readonly navigate: (path: string) => void;
}

interface AcademyOverviewSnapshot {
  readonly securityOverview: AdminOverviewResponse;
  readonly crmKpis: CrmDashboardKpisDto | null;
  readonly activeStudentsCount: number | null;
  readonly confirmedAdmissionsCount: number | null;
  readonly financeSummary: FinanceSummaryKpisDto | null;
  readonly academicsKpis: AcademicsOverviewKpisDto | null;
  readonly pendingCertificatesCount: number | null;
  readonly issuedCertificatesCount: number | null;
}

function formatInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  return `₹${amount.toLocaleString('en-IN')}`;
}

function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return value.toLocaleString('en-IN');
}

export function AdminOverviewPage({ navigate }: AdminOverviewPageProps) {
  const { user, hasPermission, hasAnyPermission } = useAdminAuth();
  const [snapshot, setSnapshot] = useState<AcademyOverviewSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canViewCrm = hasPermission('crm.leads.view');
  const canViewStudents = hasPermission('students.view');
  const canViewAdmissions = hasPermission('admissions.view');
  const canViewFinance = hasAnyPermission([
    'finance.view',
    'fees.view',
    'expenses.manage',
    'expenses.approve',
  ]);
  const canViewAcademics = hasAnyPermission([
    'academics.view',
    'batches.view',
    'batches.manage',
    'attendance.view',
    'attendance.mark',
  ]);
  const canViewCertificates = hasAnyPermission([
    'certificates.view',
    'certificates.manage',
  ]);
  const canViewWebsite = hasAnyPermission([
    'cms.view',
    'website.view',
    'courses.view',
  ]);
  const canViewStaff = hasAnyPermission([
    'admins.view',
    'admins.manage',
    'settings.manage',
  ]);
  const canViewReports = hasAnyPermission(['reports.view', 'dashboard.view']);
  const [execSignals, setExecSignals] = useState(() =>
    devPreviewStore.getExecutiveOverviewSignals()
  );

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const securityOverview = await adminApi.getOverview();

      const [
        crmRes,
        studentsRes,
        admissionsRes,
        financeRes,
        academicsRes,
        certificatesRes,
      ] = await Promise.allSettled([
        canViewCrm ? adminApi.getCrmKpis() : Promise.resolve(null),
        canViewStudents
          ? adminApi.listStudents({ page: 1, pageSize: 1 })
          : Promise.resolve(null),
        canViewAdmissions
          ? adminApi.listAdmissions({ status: 'CONFIRMED', page: 1, pageSize: 1 })
          : Promise.resolve(null),
        canViewFinance ? adminApi.getFinanceSummary() : Promise.resolve(null),
        canViewAcademics
          ? adminApi.getAcademicsOverview()
          : Promise.resolve(null),
        canViewCertificates
          ? adminApi.listCertificates()
          : Promise.resolve(null),
      ]);

      const crmKpis =
        crmRes.status === 'fulfilled' && crmRes.value ? crmRes.value.kpis : null;
      const activeStudentsCount =
        studentsRes.status === 'fulfilled' && studentsRes.value
          ? studentsRes.value.total
          : null;
      const confirmedAdmissionsCount =
        admissionsRes.status === 'fulfilled' && admissionsRes.value
          ? admissionsRes.value.total
          : null;
      const financeSummary =
        financeRes.status === 'fulfilled' && financeRes.value
          ? financeRes.value.summary
          : null;
      const academicsKpis =
        academicsRes.status === 'fulfilled' && academicsRes.value
          ? academicsRes.value.kpis
          : null;
      const pendingCertificatesCount =
        certificatesRes.status === 'fulfilled' && certificatesRes.value
          ? certificatesRes.value.eligibilityCandidates.length
          : null;
      const issuedCertificatesCount =
        certificatesRes.status === 'fulfilled' && certificatesRes.value
          ? certificatesRes.value.certificates.filter((c) => c.status === 'VALID')
              .length
          : null;

      setExecSignals(devPreviewStore.getExecutiveOverviewSignals());
      setSnapshot({
        securityOverview,
        crmKpis,
        activeStudentsCount,
        confirmedAdmissionsCount,
        financeSummary,
        academicsKpis,
        pendingCertificatesCount,
        issuedCertificatesCount,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load dashboard overview.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    canViewCrm,
    canViewStudents,
    canViewAdmissions,
    canViewFinance,
    canViewAcademics,
    canViewCertificates,
  ]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading overview">
        <div className="h-24 rounded-xl border border-[#E2E8F0] bg-white p-5 animate-pulse" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 rounded-xl border border-[#E2E8F0] bg-white p-5 animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="h-64 rounded-xl border border-[#E2E8F0] bg-white p-5 animate-pulse" />
          <div className="h-64 rounded-xl border border-[#E2E8F0] bg-white p-5 animate-pulse" />
          <div className="h-64 rounded-xl border border-[#E2E8F0] bg-white p-5 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-200 bg-white p-6 space-y-3"
      >
        <div className="flex items-center gap-2.5 text-red-700 font-semibold text-sm">
          <AlertCircle className="h-4 w-4" />
          <span>Unable to Load Dashboard Overview</span>
        </div>
        <p className="text-sm text-[#475569]">{error}</p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  if (!snapshot) return null;

  const {
    securityOverview,
    crmKpis,
    activeStudentsCount,
    confirmedAdmissionsCount,
    financeSummary,
    academicsKpis,
    pendingCertificatesCount,
    issuedCertificatesCount,
  } = snapshot;

  const topHeroKpis = [
    ...(canViewStudents || canViewAdmissions
      ? [
          {
            label: 'Active Students',
            value: formatCount(activeStudentsCount ?? execSignals.activeStudents),
            sublabel: `${(confirmedAdmissionsCount ?? execSignals.totalAdmissions).toLocaleString('en-IN')} total admissions`,
            icon: GraduationCap,
            accent: 'border-t-[#174A85]',
            href: canViewStudents ? '/admin/students' : '/admin/admissions',
          },
        ]
      : []),
    ...(canViewFinance
      ? [
          {
            label: 'Monthly Revenue',
            value: formatInr(financeSummary?.monthlyRevenueInr ?? execSignals.monthlyRevenueInr),
            sublabel: `Net Operating: ${formatInr(execSignals.netOperatingPerformanceInr)}`,
            icon: IndianRupee,
            accent: 'border-t-emerald-600',
            href: '/admin/finance',
          },
        ]
      : []),
    ...(canViewAcademics
      ? [
          {
            label: 'Batches & Attendance',
            value: `${formatCount(academicsKpis?.activeBatches ?? execSignals.activeBatchesCount)} Active`,
            sublabel: `${execSignals.upcomingBatchesCount} upcoming · Attendance ${academicsKpis?.todayAttendancePercent ?? execSignals.attendanceSummary.studentPresentRatePct}%`,
            icon: CalendarDays,
            accent: 'border-t-[#1E5BB0]',
            href: '/admin/academics',
          },
        ]
      : []),
    ...(canViewCertificates
      ? [
          {
            label: 'Pending Certificates',
            value: formatCount(pendingCertificatesCount),
            sublabel:
              issuedCertificatesCount !== null
                ? `${issuedCertificatesCount.toLocaleString('en-IN')} valid QR certificates issued`
                : 'Certificate issuance queue',
            icon: Award,
            accent: 'border-t-[#F97316]',
            href: '/admin/exams',
          },
        ]
      : []),
    ...(canViewWebsite && !canViewFinance
      ? [
          {
            label: 'Website CMS & SEO',
            value: `${execSignals.websitePerformance.publishedCmsBlocks}/${execSignals.websitePerformance.totalCmsBlocks}`,
            sublabel: `Published blocks · ${execSignals.websitePerformance.activeCampaignsCount} active campaigns`,
            icon: Globe,
            accent: 'border-t-[#174A85]',
            href: '/admin/cms',
          },
        ]
      : []),
  ];

  const quickActions = [
    ...(canViewCrm
      ? [
          {
            label: '+ New Enquiry',
            path: '/admin/crm',
            icon: UserPlus,
            primary: true,
          },
        ]
      : []),
    ...(canViewFinance
      ? [
          {
            label: '+ Collect Fee',
            path: '/admin/finance?tab=fee_plans',
            icon: Wallet,
            primary: false,
          },
          {
            label: '+ Record Bank Deposit',
            path: '/admin/finance?tab=bank_deposits',
            icon: Landmark,
            primary: false,
          },
        ]
      : []),
    ...(canViewCertificates
      ? [
          {
            label: '+ Bulk Import MCQs',
            path: '/admin/exams',
            icon: FileSpreadsheet,
            primary: false,
          },
        ]
      : []),
    ...(canViewReports
      ? [
          {
            label: 'Reports & Support',
            path: '/admin/reports',
            icon: BarChart3,
            primary: !canViewCrm,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Academy Operations Header + Quick-Action Shortcuts */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#64748B]">
              Signed in as {user?.email}
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-[#102A43]">
              {user?.displayName || 'Master Administrator'}
            </h2>
            <p className="mt-1 text-xs text-[#475569]">
              Assigned Roles:{' '}
              <span className="font-medium text-[#174A85]">
                {user?.roles.map(formatRoleLabel).join(', ') || 'None'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 self-start rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#102A43] hover:bg-[#F8FAFC] sm:self-center cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh Data
          </button>
        </div>

        <div className="border-t border-[#E2E8F0] pt-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
            <Plus className="h-3.5 w-3.5 text-[#F97316]" aria-hidden="true" />
            Quick Operations
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => navigate(action.path)}
                  className={
                    action.primary
                      ? 'inline-flex items-center gap-1.5 rounded-lg bg-[#174A85] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#102A43] transition-colors cursor-pointer whitespace-nowrap'
                      : 'inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap'
                  }
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {action.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Top Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {topHeroKpis.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`rounded-xl border border-[#E2E8F0] border-t-2 ${card.accent} bg-white p-5 flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  {card.label}
                </p>
                <Icon className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
              </div>
              <div className="mt-3">
                <p className="text-2xl font-bold font-mono text-[#0B1F3A] tabular-nums">
                  {card.value}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">{card.sublabel}</p>
              </div>
              {card.href && (
                <button
                  type="button"
                  onClick={() => navigate(card.href!)}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#174A85] hover:text-[#EA580C] cursor-pointer transition-colors"
                >
                  Open view
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* 3 Practical Academy Operations Sections (Permission-Filtered) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 1. Admissions & Leads Funnel */}
        {(canViewCrm || canViewAdmissions || canViewStudents) && (
          <section
            aria-label="Admissions & Leads Funnel"
            className="rounded-xl border border-[#E2E8F0] bg-white flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#102A43]">
                    Admissions &amp; Leads Funnel
                  </h3>
                </div>
                {canViewCrm && (
                  <button
                    type="button"
                    onClick={() => navigate('/admin/crm')}
                    className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
                  >
                    Open CRM →
                  </button>
                )}
              </div>

              <dl className="divide-y divide-[#E2E8F0] px-5">
                {canViewCrm && (
                  <>
                    <div className="flex items-center justify-between py-2.5 text-xs">
                      <dt className="text-[#475569]">Total Enquiries / New Leads</dt>
                      <dd className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                        {formatCount(execSignals.totalEnquiries)} /{' '}
                        {formatCount(crmKpis?.newLeads ?? execSignals.newLeads)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5 text-xs">
                      <dt className="text-[#475569]">Follow-ups Pending / Hot Leads</dt>
                      <dd className="font-mono font-bold text-[#C2410C] tabular-nums">
                        {formatCount(execSignals.followUpsPending)} /{' '}
                        {formatCount(crmKpis?.hotLeads ?? execSignals.hotLeads)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5 text-xs">
                      <dt className="text-[#475569]">Admissions in Progress</dt>
                      <dd className="font-mono font-bold text-[#174A85] tabular-nums">
                        {formatCount(execSignals.admissionsInProgress)}
                      </dd>
                    </div>
                  </>
                )}
                {(canViewAdmissions || canViewStudents) && (
                  <div className="flex items-center justify-between py-2.5 text-xs">
                    <dt className="text-[#475569]">Total Admissions / Active Students</dt>
                    <dd className="font-mono font-bold text-emerald-700 tabular-nums">
                      {formatCount(confirmedAdmissionsCount ?? execSignals.totalAdmissions)} /{' '}
                      {formatCount(activeStudentsCount ?? execSignals.activeStudents)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 rounded-b-xl flex items-center justify-between gap-2 text-xs">
              <span className="text-[#64748B]">
                {crmKpis
                  ? `Today's follow-ups: ${crmKpis.todayFollowUps} · Overdue: ${crmKpis.overdueFollowUps}`
                  : 'CRM metrics scoped to role permissions'}
              </span>
              {canViewAdmissions && (
                <button
                  type="button"
                  onClick={() => navigate('/admin/admissions')}
                  className="font-semibold text-[#174A85] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Admissions Register
                </button>
              )}
            </div>
          </section>
        )}

        {/* 2. Financial & Net Operating Performance */}
        {canViewFinance && (
          <section
            aria-label="Financial Snapshot"
            className="rounded-xl border border-[#E2E8F0] bg-white flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#102A43]">
                    Financial &amp; Net Performance
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/admin/finance')}
                  className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
                >
                  Open Ledger →
                </button>
              </div>

              <dl className="divide-y divide-[#E2E8F0] px-5">
                <div className="flex items-center justify-between py-2.5 text-xs">
                  <dt className="text-[#475569]">Fee Collections / Monthly Revenue</dt>
                  <dd className="font-mono font-bold text-emerald-700 tabular-nums">
                    {formatInr(execSignals.feeCollectionsInr)} /{' '}
                    {formatInr(financeSummary?.monthlyRevenueInr ?? execSignals.monthlyRevenueInr)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5 text-xs">
                  <dt className="text-[#475569]">Outstanding Fees</dt>
                  <dd className="font-mono font-bold text-[#C2410C] tabular-nums">
                    {formatInr(financeSummary?.outstandingDuesInr ?? execSignals.outstandingFeesInr)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5 text-xs">
                  <dt className="text-[#475569]">Approved Expenses (Pending)</dt>
                  <dd className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                    {formatInr(execSignals.approvedExpensesInr)}{' '}
                    <span className="font-normal text-[#64748B]">
                      ({formatInr(execSignals.pendingExpensesInr)})
                    </span>
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5 text-xs">
                  <dt className="text-[#475569]">Net Operating Performance</dt>
                  <dd
                    className={`font-mono font-bold tabular-nums ${
                      execSignals.netOperatingPerformanceInr >= 0
                        ? 'text-emerald-700'
                        : 'text-red-700'
                    }`}
                  >
                    {formatInr(execSignals.netOperatingPerformanceInr)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 rounded-b-xl flex items-center justify-between gap-2 text-xs">
              <span className="text-[#64748B]">
                Cash: {formatInr(financeSummary?.cashInHandInr)} · Bank:{' '}
                {formatInr(financeSummary?.bankBalanceInr)}
              </span>
              <button
                type="button"
                onClick={() => navigate('/admin/finance?tab=expenses')}
                className="font-semibold text-[#174A85] hover:underline cursor-pointer whitespace-nowrap"
              >
                Expenses &amp; Cashbook
              </button>
            </div>
          </section>
        )}

        {/* 3. Academic & Batches + Attendance */}
        {canViewAcademics && (
          <section
            aria-label="Academic Batches and Certificates"
            className="rounded-xl border border-[#E2E8F0] bg-white flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-[#1E5BB0]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#102A43]">
                    Academic, Batches &amp; Attendance
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/admin/academics')}
                  className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
                >
                  Open Batches →
                </button>
              </div>

              <dl className="divide-y divide-[#E2E8F0] px-5">
                <div className="flex items-center justify-between py-2.5 text-xs">
                  <dt className="text-[#475569]">Active / Upcoming Batches</dt>
                  <dd className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                    {formatCount(academicsKpis?.activeBatches ?? execSignals.activeBatchesCount)} /{' '}
                    {formatCount(execSignals.upcomingBatchesCount)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5 text-xs">
                  <dt className="text-[#475569]">Student Attendance Summary</dt>
                  <dd className="font-mono font-bold text-emerald-700 tabular-nums">
                    {academicsKpis?.todayAttendancePercent ??
                      execSignals.attendanceSummary.studentPresentRatePct}
                    %
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5 text-xs">
                  <dt className="text-[#475569]">Faculty Attendance Today</dt>
                  <dd className="font-mono font-bold text-[#174A85] tabular-nums">
                    {execSignals.attendanceSummary.facultyPresentRatePct}% (
                    {execSignals.attendanceSummary.facultyRecordsToday} marked)
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5 text-xs">
                  <dt className="text-[#475569]">Seat Utilization / Pending Certs</dt>
                  <dd className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                    {academicsKpis ? `${academicsKpis.seatUtilizationPercent}%` : '—'} ·{' '}
                    <span className="text-[#C2410C]">
                      {formatCount(pendingCertificatesCount)}
                    </span>
                  </dd>
                </div>
              </dl>
            </div>

            <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 rounded-b-xl flex items-center justify-between gap-2 text-xs">
              <span className="text-[#64748B]">
                {academicsKpis
                  ? `${academicsKpis.todayPresentOrLateCount}/${academicsKpis.todayAttendanceMarkedCount} students marked today`
                  : 'Attendance & batch intelligence'}
              </span>
              {canViewCertificates && (
                <button
                  type="button"
                  onClick={() => navigate('/admin/exams')}
                  className="font-semibold text-[#174A85] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Exams &amp; Certificates
                </button>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Section 4 Extended Executive Intelligence (Permission-Filtered) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Course-wise Enrolments */}
        {(canViewAdmissions || canViewStudents || hasPermission('courses.view')) && (
          <section
            aria-label="Course-wise Enrolments"
            className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[#102A43]">
                  Course-wise Enrolments
                </h3>
              </div>
              <button
                type="button"
                onClick={() => navigate('/admin/courses')}
                className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
              >
                Course Master →
              </button>
            </div>
            {execSignals.courseWiseEnrolments.length === 0 ? (
              <p className="text-xs text-[#64748B]">No active course enrolments recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {execSignals.courseWiseEnrolments.slice(0, 6).map((row) => (
                  <div
                    key={row.courseSlug || row.courseTitle}
                    className="flex items-center justify-between text-xs gap-3"
                  >
                    <span className="text-[#334155] truncate">{row.courseTitle}</span>
                    <span className="font-mono font-bold text-[#0B1F3A] tabular-nums shrink-0">
                      {row.count} {row.count === 1 ? 'enrolment' : 'enrolments'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Staff Activity, Online Course Sales, Website & Partner Performance */}
        <section
          aria-label="Operations, Online Sales, Website and Partner Performance"
          className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3"
        >
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#102A43]">
                Growth, Staff, Online Sales &amp; Partner Pulse
              </h3>
            </div>
            {canViewReports && (
              <button
                type="button"
                onClick={() => navigate('/admin/reports')}
                className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
              >
                Reports Center →
              </button>
            )}
          </div>

          <dl className="divide-y divide-[#E2E8F0] text-xs">
            {canViewFinance && (
              <div className="flex items-center justify-between py-2">
                <dt className="flex items-center gap-1.5 text-[#475569]">
                  <ShoppingBag className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  Online Course &amp; E-Book Sales
                </dt>
                <dd className="font-mono font-bold text-emerald-700 tabular-nums">
                  {formatInr(execSignals.onlineCourseAndBookSales.totalOnlineSalesInr)}{' '}
                  <span className="font-normal text-[#64748B]">
                    ({execSignals.onlineCourseAndBookSales.ebookOrdersCount} e-book orders)
                  </span>
                </dd>
              </div>
            )}
            {canViewStaff && (
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#475569]">Staff Activity &amp; HR Leaves</dt>
                <dd className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                  {execSignals.staffActivity.activeStaffCount} staff ·{' '}
                  {execSignals.staffActivity.pendingLeaveRequests} pending leaves ·{' '}
                  {execSignals.staffActivity.recentAdminActions24h} actions (24h)
                </dd>
              </div>
            )}
            {canViewWebsite && (
              <div className="flex items-center justify-between py-2">
                <dt className="flex items-center gap-1.5 text-[#475569]">
                  <Globe className="h-3.5 w-3.5 text-[#174A85]" aria-hidden="true" />
                  Website &amp; SEO Performance
                </dt>
                <dd className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                  {execSignals.websitePerformance.publishedCmsBlocks}/
                  {execSignals.websitePerformance.totalCmsBlocks} CMS live ·{' '}
                  {execSignals.websitePerformance.activeCampaignsCount} campaigns ·{' '}
                  {execSignals.websitePerformance.activeRedirectsCount} redirects
                </dd>
              </div>
            )}
            {(canViewStaff || canViewFinance || hasPermission('courses.view')) && (
              <div className="flex items-center justify-between py-2">
                <dt className="flex items-center gap-1.5 text-[#475569]">
                  <Building2 className="h-3.5 w-3.5 text-[#1E5BB0]" aria-hidden="true" />
                  Partner Performance
                </dt>
                <dd className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                  {execSignals.partnerPerformance.activePartnersCount} active ·{' '}
                  {execSignals.partnerPerformance.partnerOrdersCount} orders ·{' '}
                  {execSignals.partnerPerformance.openPartnerTicketsCount} open tickets
                </dd>
              </div>
            )}
          </dl>
        </section>
      </div>

      {/* Subtle System & Governance Summary Footer Strip */}
      <section
        aria-label="System Governance Summary"
        className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#475569]"
      >
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#102A43]">
            <ShieldCheck className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
            Governance Status
          </span>
          <span className="tabular-nums">
            Admin Accounts:{' '}
            <strong className="font-mono text-[#0B1F3A]">
              {securityOverview.counts.activeAdmins ?? securityOverview.counts.totalAdmins ?? '—'}
            </strong>
          </span>
          <span className="tabular-nums">
            Roles:{' '}
            <strong className="font-mono text-[#0B1F3A]">
              {securityOverview.counts.availableRoles ?? '—'}
            </strong>
          </span>
          <span className="tabular-nums">
            Active Sessions:{' '}
            <strong className="font-mono text-[#0B1F3A]">
              {securityOverview.counts.activeSessions ?? '—'}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {securityOverview.access.canViewAdmins && (
            <button
              type="button"
              onClick={() => navigate('/admin/users')}
              className="font-semibold text-[#174A85] hover:underline cursor-pointer"
            >
              Manage Admins
            </button>
          )}
          {securityOverview.access.canViewAudit ? (
            <button
              type="button"
              onClick={() => navigate('/admin/audit-logs')}
              className="font-semibold text-[#174A85] hover:underline cursor-pointer"
            >
              Audit Logs
            </button>
          ) : (
            <span className="text-[#64748B]">
              Audit log visibility scoped to authorized administrators.
            </span>
          )}
        </div>
      </section>
    </div>
  );
}

import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { devPreviewExamsStore } from '../services/devPreviewExamsStore';
import { buildSafeCsvContent } from '../services/section4Governance';
import type {
  AuditFilterMetaResponse,
  AuditOutcome,
  SafeAuditLogSummary,
} from '../types';
import { formatDateTime } from '../utils/formatDateTime';
import {
  formatRoleLabel,
  getAuditOutcomeBadgeClass,
} from '../utils/formatters';

type AuditViewTab = 'audit_logs' | 'controlled_reports';

interface ControlledReportDefinition {
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly requiredAnyPermission: readonly string[];
  readonly buildDataset: () => {
    readonly headers: readonly string[];
    readonly rows: readonly (readonly unknown[])[];
  };
}

function triggerCsvDownload(filename: string, csvContent: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return;
  }
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function AdminAuditLogsPage() {
  const { user, hasPermission, hasAnyPermission } = useAdminAuth();
  const canExportReports = hasPermission('reports.export');
  const [activeTab, setActiveTab] = useState<AuditViewTab>('audit_logs');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastCsvPreview, setLastCsvPreview] = useState<{
    readonly reportKey: string;
    readonly rowCount: number;
    readonly sampleLines: string;
  } | null>(null);

  const [events, setEvents] = useState<readonly SafeAuditLogSummary[]>([]);
  const [meta, setMeta] = useState<AuditFilterMetaResponse | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  // Filter inputs
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<AuditOutcome | ''>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] =
    useState<SafeAuditLogSummary | null>(null);

  const reportDefinitions = useMemo<readonly ControlledReportDefinition[]>(
    () => [
      {
        key: 'crm_leads_report',
        title: 'CRM Leads & Follow-Up Pipeline',
        description:
          'Permission-scoped lead register with source attribution, status, priority, and counseling stage.',
        requiredAnyPermission: ['crm.leads.view'],
        buildDataset: () => {
          const res = devPreviewStore.listCrmLeads({ page: 1, pageSize: 500 });
          return {
            headers: [
              'Lead Ref',
              'Full Name',
              'Mobile',
              'Source',
              'Course Interest',
              'Status',
              'Priority',
              'Created At',
            ],
            rows: res.items.map((item) => [
              item.leadRef,
              item.fullName,
              item.mobile,
              item.source,
              item.courseTitle ?? item.courseSlug ?? 'General',
              item.status,
              item.priority,
              item.createdAt,
            ]),
          };
        },
      },
      {
        key: 'admissions_register',
        title: 'Admissions & Enrolment Register',
        description:
          'Verified admission numbers, student codes, learning modes, and course enrollment records.',
        requiredAnyPermission: ['admissions.view', 'students.view'],
        buildDataset: () => {
          const res = devPreviewStore.listAdmissions({ page: 1, pageSize: 500 });
          return {
            headers: [
              'Admission #',
              'Student Code',
              'Student Name',
              'Course',
              'Mode',
              'Status',
              'Created At',
            ],
            rows: res.items.map((a) => [
              a.admissionNumber,
              a.studentCode,
              a.studentName,
              a.courseTitle,
              a.learningMode,
              a.admissionStatus,
              a.createdAt,
            ]),
          };
        },
      },
      {
        key: 'fee_collections_receipts',
        title: 'Fee Collections & Official Receipts Ledger',
        description:
          'Immutable receipt numbers, payment modes, amounts paid, and refund adjustments.',
        requiredAnyPermission: ['finance.view', 'fees.view'],
        buildDataset: () => {
          const receipts = devPreviewStore.listFeeReceipts({
            page: 1,
            pageSize: 500,
          }).items;
          return {
            headers: [
              'Receipt #',
              'Student Code',
              'Student Name',
              'Course',
              'Amount (INR)',
              'Mode',
              'Payment Date',
              'Status',
            ],
            rows: receipts.map((r) => [
              r.receiptNumber,
              r.studentCode,
              r.studentName,
              r.courseTitle,
              r.amountInr,
              r.paymentMode,
              r.paymentDate,
              r.isVoided ? 'VOIDED' : 'VALID',
            ]),
          };
        },
      },
      {
        key: 'office_expenses_ledger',
        title: 'Office Expenses & Approval Ledger',
        description:
          'Category-wise and vendor-wise expenses with approval states and voucher attachment indicators.',
        requiredAnyPermission: [
          'expenses.manage',
          'expenses.approve',
          'finance.view',
        ],
        buildDataset: () => {
          const expenses = devPreviewStore.listOfficeExpenses({
            page: 1,
            pageSize: 500,
          }).items;
          return {
            headers: [
              'Expense #',
              'Date',
              'Category',
              'Vendor',
              'Description',
              'Amount (INR)',
              'Approval Status',
              'Voucher Attached',
            ],
            rows: expenses.map((e) => [
              e.expenseNumber,
              e.expenseDate,
              e.category,
              e.vendorName,
              e.description,
              e.amountInr,
              e.approvalStatus,
              e.voucherAttachmentUrl ? 'Yes' : 'No',
            ]),
          };
        },
      },
      {
        key: 'academics_attendance',
        title: 'Faculty & Academic Attendance Log',
        description:
          'Daily faculty attendance status, assigned batch codes, and classroom sessions.',
        requiredAnyPermission: ['attendance.view', 'academics.view'],
        buildDataset: () => {
          const records = devPreviewStore.listFacultyAttendance();
          return {
            headers: [
              'Date',
              'Staff Code',
              'Faculty Name',
              'Department',
              'Batch Code',
              'Classroom',
              'Status',
              'Remarks',
            ],
            rows: records.map((r) => [
              r.date,
              r.staffCode,
              r.staffName,
              r.department,
              r.batchCode ?? '',
              r.classroomName ?? '',
              r.status,
              r.remarks ?? '',
            ]),
          };
        },
      },
      {
        key: 'certificates_register',
        title: 'Issued & Revoked Certificates Register',
        description:
          'QR-verifiable institutional certificates with aggregate percentages, status, and revocation notes.',
        requiredAnyPermission: [
          'certificates.view',
          'certificates.manage',
          'assessments.manage',
        ],
        buildDataset: () => {
          const certs = devPreviewExamsStore.listCertificates({}).certificates;
          return {
            headers: [
              'Certificate #',
              'Student Code',
              'Student Name',
              'Course',
              'Overall %',
              'Grade',
              'Status',
              'Issued At',
            ],
            rows: certs.map((c) => [
              c.certificateNumber,
              c.studentCode,
              c.studentName,
              c.courseTitle,
              c.percentage,
              c.grade,
              c.status,
              c.issuedAt,
            ]),
          };
        },
      },
    ],
    []
  );

  const permittedReports = useMemo(
    () =>
      reportDefinitions.filter((def) =>
        hasAnyPermission([...def.requiredAnyPermission])
      ),
    [reportDefinitions, hasAnyPermission]
  );

  useEffect(() => {
    adminApi
      .getAuditFilterMeta()
      .then((res) => setMeta(res))
      .catch(() => {
        // Filter dropdown options are supplemental; table query still runs.
      });
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listAuditLogs({
        page,
        pageSize: 25,
        action: actionFilter || undefined,
        resourceType: resourceFilter || undefined,
        outcome: outcomeFilter || undefined,
        dateFrom: dateFrom ? new Date(`${dateFrom}T00:00:00.000+05:30`).toISOString() : undefined,
        dateTo: dateTo ? new Date(`${dateTo}T23:59:59.999+05:30`).toISOString() : undefined,
        search: appliedSearch || undefined,
      });
      setEvents(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load audit logs.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    page,
    actionFilter,
    resourceFilter,
    outcomeFilter,
    dateFrom,
    dateTo,
    appliedSearch,
  ]);

  useEffect(() => {
    void loadAuditLogs();
  }, [loadAuditLogs]);

  const handleControlledCsvExport = (def: ControlledReportDefinition) => {
    setExportNotice(null);
    setExportError(null);
    if (!canExportReports) {
      setExportError(
        'Export blocked: "reports.export" permission is required for controlled downloads.'
      );
      return;
    }
    try {
      const { headers, rows } = def.buildDataset();
      const csv = buildSafeCsvContent(headers, rows);
      devPreviewStore.recordReportExportAudit({
        reportKey: def.key,
        format: 'CSV',
        rowCount: rows.length,
        actorPermissions: user?.permissions,
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      triggerCsvDownload(`empower-${def.key}-${dateStamp}.csv`, csv);
      setLastCsvPreview({
        reportKey: def.key,
        rowCount: rows.length,
        sampleLines: csv.split('\n').slice(0, 4).join('\n'),
      });
      setExportNotice(
        `Exported ${def.title} (${rows.length} rows) with CSV formula neutralization and immutable audit trail.`
      );
      void loadAuditLogs();
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Unable to export report.'
      );
    }
  };

  const handleApplySearch = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const resetFilters = () => {
    setSearchInput('');
    setAppliedSearch('');
    setActionFilter('');
    setResourceFilter('');
    setOutcomeFilter('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const hasFilters = Boolean(
    appliedSearch ||
      actionFilter ||
      resourceFilter ||
      outcomeFilter ||
      dateFrom ||
      dateTo
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-[#102A43]">
              Immutable Audit Logs
            </h2>
            <span className="inline-flex items-center gap-1 rounded border border-[#174A85]/30 bg-[#174A85]/10 px-2 py-0.5 text-[11px] font-semibold text-[#174A85]">
              <Lock className="h-3 w-3" />
              Append-Only
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Read-only security and governance trail enforced by PostgreSQL append-only triggers, plus permission-filtered report exports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <div
            role="tablist"
            aria-label="Audit and Reporting views"
            className="inline-flex rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'audit_logs'}
              onClick={() => setActiveTab('audit_logs')}
              className={`rounded px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                activeTab === 'audit_logs'
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-[#475569] hover:text-[#0B1F3A]'
              }`}
            >
              Audit Trail
            </button>
            <button
              type="button"
              role="tab"
              data-testid="tab-controlled-reports"
              aria-selected={activeTab === 'controlled_reports'}
              onClick={() => setActiveTab('controlled_reports')}
              className={`rounded px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                activeTab === 'controlled_reports'
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-[#475569] hover:text-[#0B1F3A]'
              }`}
            >
              Controlled Reports ({permittedReports.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadAuditLogs()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {activeTab === 'controlled_reports' ? (
        <section
          aria-label="Permission-Filtered Reports and Controlled Export"
          data-testid="controlled-reports-panel"
          className="space-y-4"
        >
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0B1F3A] flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-[#174A85]" />
                Permission-Filtered Reports &amp; Controlled CSV Export
              </h3>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Only datasets authorized by your active RBAC role are listed. Every CSV cell is neutralized against spreadsheet formula injection and every download is logged to the immutable audit trail.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                canExportReports
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {canExportReports
                ? 'Export Authorized (reports.export)'
                : 'Export Restricted (Read-Only)'}
            </span>
          </div>

          {exportNotice && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>{exportNotice}</span>
            </div>
          )}

          {exportError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{exportError}</span>
            </div>
          )}

          {permittedReports.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white p-8 text-center text-xs text-[#64748B]">
              Your active role does not have view permissions for any exportable operational datasets.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {permittedReports.map((def) => {
                const { rows } = def.buildDataset();
                return (
                  <div
                    key={def.key}
                    data-testid={`report-card-${def.key}`}
                    className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-bold text-[#0B1F3A]">
                          {def.title}
                        </h4>
                        <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#174A85]">
                          {rows.length} rows
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#475569] leading-relaxed">
                        {def.description}
                      </p>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3">
                      <span className="font-mono text-[10px] text-[#64748B]">
                        {def.requiredAnyPermission.join(' | ')}
                      </span>
                      <button
                        type="button"
                        disabled={!canExportReports}
                        data-testid={`export-report-${def.key}`}
                        onClick={() => handleControlledCsvExport(def)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Export Safe CSV
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {lastCsvPreview && (
            <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-2">
              <p className="text-xs font-bold text-[#0B1F3A]">
                Last Formula-Safe CSV Export Preview ({lastCsvPreview.reportKey} · {lastCsvPreview.rowCount} rows)
              </p>
              <pre className="overflow-x-auto rounded border border-[#E2E8F0] bg-white p-3 font-mono text-[11px] text-[#334155]">
                {lastCsvPreview.sampleLines}
              </pre>
            </div>
          )}
        </section>
      ) : (
        <>

      {/* Filters Bar */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
        <form
          onSubmit={handleApplySearch}
          className="grid grid-cols-1 gap-3 md:grid-cols-12"
        >
          <div className="md:col-span-4 relative">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search actor email, action, resource or request ID…"
              aria-label="Search audit logs"
              className="w-full rounded-md border border-[#CBD5E1] py-2 pl-9 pr-3 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by action"
              value={actionFilter}
              onChange={(e) => {
                setPage(1);
                setActionFilter(e.target.value);
              }}
              className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
            >
              <option value="">All Actions</option>
              {(meta?.actions ?? []).map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by resource type"
              value={resourceFilter}
              onChange={(e) => {
                setPage(1);
                setResourceFilter(e.target.value);
              }}
              className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
            >
              <option value="">All Resources</option>
              {(meta?.resourceTypes ?? []).map((resType) => (
                <option key={resType} value={resType}>
                  {resType}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by outcome"
              value={outcomeFilter}
              onChange={(e) => {
                setPage(1);
                setOutcomeFilter(e.target.value as AuditOutcome | '');
              }}
              className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
            >
              <option value="">All Outcomes</option>
              <option value="success">Success</option>
              <option value="failure">Failure</option>
              <option value="denied">Denied</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
              Date From (IST)
            </label>
            <input
              type="date"
              aria-label="Filter from date"
              value={dateFrom}
              onChange={(e) => {
                setPage(1);
                setDateFrom(e.target.value);
              }}
              className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
              Date To (IST)
            </label>
            <input
              type="date"
              aria-label="Filter to date"
              value={dateTo}
              onChange={(e) => {
                setPage(1);
                setDateTo(e.target.value);
              }}
              className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
            />
          </div>

          <div className="md:col-span-6 flex items-end justify-end gap-2">
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Reset Filters
              </button>
            )}
            <button
              type="submit"
              className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] cursor-pointer"
            >
              Search Logs
            </button>
          </div>
        </form>
      </div>

      {/* Audit Table */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#64748B]" aria-busy="true">
            Loading audit events…
          </div>
        ) : error ? (
          <div role="alert" className="p-6 text-sm text-red-700">
            {error}
          </div>
        ) : events.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            No audit events match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3 text-[#475569] tabular-nums whitespace-nowrap">
                      {formatDateTime(ev.occurredAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#102A43]">
                        {ev.actorEmail || 'System / Unauthenticated'}
                      </p>
                      {ev.actorRoleSnapshot.length > 0 && (
                        <p className="text-[11px] text-[#64748B]">
                          {ev.actorRoleSnapshot.map(formatRoleLabel).join(', ')}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono font-medium text-[#102A43]">
                      {ev.action}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[#334155]">{ev.resourceType}</p>
                      {ev.resourceId && (
                        <p className="font-mono text-[11px] text-[#64748B] truncate max-w-[160px]">
                          {ev.resourceId}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium capitalize ${getAuditOutcomeBadgeClass(
                          ev.outcome
                        )}`}
                      >
                        {ev.outcome}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedEvent(ev)}
                        className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#174A85] hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && total > 0 && (
          <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569]">
            <p className="tabular-nums">
              Page {page} of {Math.max(1, totalPages)} ({total} event
              {total === 1 ? '' : 's'})
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-medium text-[#102A43] hover:bg-[#F1F5F9] disabled:opacity-50 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-medium text-[#102A43] hover:bg-[#F1F5F9] disabled:opacity-50 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
        </>
      )}

      {/* Audit Event Safe Detail Modal */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="audit-detail-title"
        >
          <div className="w-full max-w-xl rounded-lg border border-[#E2E8F0] bg-white shadow-lg max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h3
                  id="audit-detail-title"
                  className="text-base font-semibold text-[#102A43]"
                >
                  Audit Event Record
                </h3>
                <p className="font-mono text-[11px] text-[#64748B]">
                  {selectedEvent.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                aria-label="Close audit detail"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div>
                  <p className="text-[11px] text-[#64748B]">Timestamp</p>
                  <p className="font-medium text-[#102A43] tabular-nums">
                    {formatDateTime(selectedEvent.occurredAt)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#64748B]">Outcome</p>
                  <span
                    className={`mt-0.5 inline-block rounded border px-2 py-0.5 text-[11px] font-medium capitalize ${getAuditOutcomeBadgeClass(
                      selectedEvent.outcome
                    )}`}
                  >
                    {selectedEvent.outcome}
                  </span>
                </div>
                <div>
                  <p className="text-[11px] text-[#64748B]">Action</p>
                  <p className="font-mono font-semibold text-[#102A43]">
                    {selectedEvent.action}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#64748B]">Resource</p>
                  <p className="text-[#102A43]">
                    {selectedEvent.resourceType}{' '}
                    {selectedEvent.resourceId ? `(${selectedEvent.resourceId})` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#64748B]">Actor</p>
                  <p className="text-[#102A43]">
                    {selectedEvent.actorEmail || 'Unauthenticated / System'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#64748B]">Request Correlation ID</p>
                  <p className="font-mono text-[#334155]">
                    {selectedEvent.requestId || '—'}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                  Sanitized Event Metadata
                </p>
                {Object.keys(selectedEvent.metadata).length === 0 ? (
                  <p className="rounded border border-[#E2E8F0] p-3 text-[#64748B]">
                    No additional metadata recorded.
                  </p>
                ) : (
                  <dl className="divide-y divide-[#E2E8F0] rounded border border-[#E2E8F0]">
                    {Object.entries(selectedEvent.metadata).map(([k, v]) => (
                      <div
                        key={k}
                        className="flex items-center justify-between gap-4 px-3.5 py-2"
                      >
                        <dt className="font-mono text-[#475569]">{k}</dt>
                        <dd className="font-mono font-medium text-[#102A43]">
                          {String(v ?? 'null')}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

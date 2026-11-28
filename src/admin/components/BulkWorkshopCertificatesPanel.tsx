/**
 * Bulk Workshop Certificate Generator & Registry (Excel .xlsx/.xls & CSV)
 * Empower Educare India Pvt. Ltd. (Since 2003 · Nichibagh, Varanasi)
 *
 * Tailored for college workshops (such as SMS Varanasi), campus bootcamps,
 * and institutional seminars. Supports:
 *  - Sample `.xlsx` and `.csv` template downloads
 *  - Excel/CSV upload with row-by-row validation preview
 *  - One-click batch generation with unique QR-verifiable IDs (`EE-WS-YYYY-XXXXX`)
 *  - Individual and full-batch Print & Save PDF export with Ashish Verma Founder
 *    signature and ISO 9001:2015 · IAF · MCA · MSME institutional badges
 *  - Revocation control with mandatory reason
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Ban,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Printer,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { WorkshopCertificateModal } from '../../components/certificates/WorkshopCertificateModal';
import { formatDateTime } from '../utils/formatDateTime';
import { exportWorkshopBatchPdf, exportWorkshopCertificatePdf } from '../../utils/pdfExport';
import { adminApi } from '../services/adminApi';
import type { CertificateStatus, WorkshopCertificateDto } from '../types';
import {
  downloadSampleWorkshopTemplate,
  parseWorkshopCertFile,
  WORKSHOP_CERT_TEMPLATE_COLUMNS,
  type ParsedWorkshopCertFileResult,
} from '../utils/workshopCertificateBulk';

interface BulkWorkshopCertificatesPanelProps {
  canManage: boolean;
}

export const BulkWorkshopCertificatesPanel: React.FC<
  BulkWorkshopCertificatesPanelProps
> = ({ canManage }) => {
  const [certificates, setCertificates] = useState<
    readonly WorkshopCertificateDto[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<CertificateStatus | ''>('');
  const [batchFilter, setBatchFilter] = useState('');

  // Upload & Parse Preview State
  const [batchLabel, setBatchLabel] = useState('SMS-VARANASI');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [parsedResult, setParsedResult] =
    useState<ParsedWorkshopCertFileResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [lastGeneratedBatch, setLastGeneratedBatch] = useState<
    readonly WorkshopCertificateDto[]
  >([]);

  // Preview / Print Modal & Revoke Modal State
  const [previewCerts, setPreviewCerts] = useState<
    readonly WorkshopCertificateDto[] | null
  >(null);
  const [previewTitle, setPreviewTitle] = useState<string | undefined>(undefined);
  const [revokeTarget, setRevokeTarget] =
    useState<WorkshopCertificateDto | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);
  const [exportingBatchPdf, setExportingBatchPdf] = useState(false);

  const loadCertificates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listWorkshopCertificates({
        search: search || undefined,
        status: statusFilter || undefined,
        batchId: batchFilter || undefined,
      });
      setCertificates(res.certificates);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load workshop certificates.'
      );
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, batchFilter]);

  useEffect(() => {
    void loadCertificates();
  }, [loadCertificates]);

  const distinctBatches = useMemo(() => {
    const ids = new Set<string>();
    certificates.forEach((c) => ids.add(c.batchId));
    return Array.from(ids);
  }, [certificates]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setParsedResult(null);
    setUploadedFileName(file.name);
    setNotice(null);
    try {
      const parsed = await parseWorkshopCertFile(file);
      setParsedResult(parsed);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Unable to parse uploaded file.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleGenerateBatch = async () => {
    if (!parsedResult || parsedResult.validRows.length === 0) return;
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await adminApi.bulkGenerateWorkshopCertificates({
        batchLabel: batchLabel.trim() || undefined,
        rows: parsedResult.validRows.map((row) => ({
          participantName: row.participantName,
          workshopTitle: row.workshopTitle,
          institutionName: row.institutionName,
          workshopDate: row.workshopDate,
          durationOrCredits: row.durationOrCredits,
          remarks: row.remarks,
        })),
      });
      setLastGeneratedBatch(res.certificates);
      setNotice(
        `Generated ${res.generatedCount} QR-verifiable workshop certificate(s) under Batch ${res.batchId}.`
      );
      setParsedResult(null);
      setUploadedFileName(null);
      await loadCertificates();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to generate workshop certificates.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleRevokeConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    setRevoking(true);
    setError(null);
    try {
      await adminApi.revokeWorkshopCertificate(revokeTarget.id, {
        revocationReason: revokeReason.trim(),
      });
      setNotice(
        `Workshop certificate ${revokeTarget.certificateNumber} has been revoked.`
      );
      setRevokeTarget(null);
      setRevokeReason('');
      await loadCertificates();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to revoke workshop certificate.'
      );
    } finally {
      setRevoking(false);
    }
  };

  const handleExportBatchPdf = async (
    batch: readonly WorkshopCertificateDto[]
  ) => {
    if (batch.length === 0) return;
    setExportingBatchPdf(true);
    try {
      await exportWorkshopBatchPdf(batch);
    } finally {
      setExportingBatchPdf(false);
    }
  };

  const validFilteredCertificates = useMemo(
    () => certificates.filter((c) => c.status === 'VALID'),
    [certificates]
  );

  return (
    <div className="space-y-6" data-testid="bulk-workshop-certificates-panel">
      {/* Feedback Banners */}
      {notice && (
        <div
          role="status"
          data-testid="workshop-bulk-success-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-950"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            {notice}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {lastGeneratedBatch.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewTitle(
                      `Newly Generated Workshop Batch (${lastGeneratedBatch.length})`
                    );
                    setPreviewCerts(lastGeneratedBatch);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#174A85] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Preview & Print Batch ({lastGeneratedBatch.length})
                </button>
                <button
                  type="button"
                  disabled={exportingBatchPdf}
                  onClick={() => void handleExportBatchPdf(lastGeneratedBatch)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400 bg-white px-3 py-1.5 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Save Batch PDF
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notice"
              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-700 hover:text-rose-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Bulk Excel / CSV Upload Card */}
      <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden">
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0B1F3A] flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[#174A85]" />
              Bulk Workshop Certificate Generator (Excel / CSV)
            </h3>
            <p className="mt-1 text-xs text-[#475569]">
              Upload college or campus workshop participant lists (e.g.,{' '}
              <span className="font-semibold text-[#0B1F3A]">SMS Varanasi</span>
              ) to generate QR-verifiable certificates with Founder signature and
              ISO 9001:2015 · IAF · MCA · MSME badges in one batch.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadSampleWorkshopTemplate('xlsx')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#174A85]" />
              Sample Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => downloadSampleWorkshopTemplate('csv')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#174A85]" />
              Sample CSV (.csv)
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Expected Columns Reference */}
          <div className="rounded-lg border border-[#E2E8F0] bg-[#FCF9F2] px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8C6823]">
              Template Columns (Required & Optional)
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {WORKSHOP_CERT_TEMPLATE_COLUMNS.map((col, idx) => (
                <span
                  key={col}
                  className="rounded border border-[#C69C47]/50 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0B1F3A]"
                >
                  {col}
                  {idx < 4 ? (
                    <span className="ml-1 text-rose-600">*</span>
                  ) : (
                    <span className="ml-1 text-[10px] font-sans text-[#64748B]">
                      (opt)
                    </span>
                  )}
                </span>
              ))}
            </div>
          </div>

          {/* Batch Label + File Uploader */}
          {canManage ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label
                  htmlFor="workshop-batch-label-input"
                  className="block text-xs font-bold text-[#0B1F3A] mb-1"
                >
                  Batch Tag / Campus Code (Optional)
                </label>
                <input
                  id="workshop-batch-label-input"
                  type="text"
                  value={batchLabel}
                  onChange={(e) => setBatchLabel(e.target.value)}
                  placeholder="e.g. SMS-VARANASI"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="workshop-bulk-file-input"
                  className="block text-xs font-bold text-[#0B1F3A] mb-1"
                >
                  Upload Participant Roster (.xlsx, .xls, or .csv · max 500 rows)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#174A85] cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    Choose Excel / CSV File
                    <input
                      id="workshop-bulk-file-input"
                      data-testid="workshop-bulk-file-input"
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => void handleFileChange(e)}
                      className="sr-only"
                    />
                  </label>
                  {uploadedFileName && (
                    <span className="text-xs font-medium text-[#334155]">
                      Selected:{' '}
                      <span className="font-mono font-semibold text-[#0B1F3A]">
                        {uploadedFileName}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#64748B]">
              You have view-only access. Contact the Owner or Examination
              Manager to bulk-generate workshop certificates.
            </p>
          )}

          {parseError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800"
            >
              {parseError}
            </div>
          )}

          {/* Parsed Row Preview & Validation Errors */}
          {parsedResult && (
            <div
              data-testid="workshop-bulk-preview"
              className="space-y-3 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-bold text-[#0B1F3A]">
                    Parsed {parsedResult.totalRows} row(s) (.{parsedResult.fileType})
                  </span>
                  <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-bold text-emerald-800">
                    {parsedResult.validRows.length} Valid Ready
                  </span>
                  {parsedResult.errors.length > 0 && (
                    <span className="rounded bg-rose-50 border border-rose-200 px-2 py-0.5 font-bold text-rose-800">
                      {parsedResult.errors.length} Row Error(s)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setParsedResult(null);
                      setUploadedFileName(null);
                    }}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    Clear Preview
                  </button>
                  <button
                    type="button"
                    data-testid="confirm-workshop-bulk-generate"
                    disabled={generating || parsedResult.validRows.length === 0}
                    onClick={() => void handleGenerateBatch()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#EA580C] disabled:opacity-50 cursor-pointer"
                  >
                    <Award className="h-3.5 w-3.5" />
                    {generating
                      ? 'Generating Certificates…'
                      : `Generate ${parsedResult.validRows.length} Workshop Certificate(s)`}
                  </button>
                </div>
              </div>

              {parsedResult.errors.length > 0 && (
                <div className="rounded-lg border border-rose-200 bg-white p-3">
                  <p className="text-[11px] font-bold text-rose-800 mb-1">
                    Skipped Invalid Rows (fix in spreadsheet if needed):
                  </p>
                  <ul className="space-y-1 text-[11px] text-rose-700 list-disc pl-4 max-h-28 overflow-y-auto">
                    {parsedResult.errors.map((rowErr) => (
                      <li key={rowErr.rowNumber}>
                        Row {rowErr.rowNumber}: {rowErr.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {parsedResult.validRows.length > 0 && (
                <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white max-h-64 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[#0B1F3A] text-white">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Row</th>
                        <th className="px-3 py-2 font-semibold">Participant</th>
                        <th className="px-3 py-2 font-semibold">Workshop Title</th>
                        <th className="px-3 py-2 font-semibold">Institution</th>
                        <th className="px-3 py-2 font-semibold">Date</th>
                        <th className="px-3 py-2 font-semibold">Duration / Credits</th>
                        <th className="px-3 py-2 font-semibold">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {parsedResult.validRows.map((row) => (
                        <tr key={row.rowNumber} className="hover:bg-[#F8FAFC]">
                          <td className="px-3 py-2 font-mono text-[#64748B]">
                            #{row.rowNumber}
                          </td>
                          <td className="px-3 py-2 font-bold text-[#0B1F3A]">
                            {row.participantName}
                          </td>
                          <td className="px-3 py-2 text-[#174A85] font-medium">
                            {row.workshopTitle}
                          </td>
                          <td className="px-3 py-2 text-[#334155]">
                            {row.institutionName}
                          </td>
                          <td className="px-3 py-2 font-mono text-[#334155]">
                            {row.workshopDate}
                          </td>
                          <td className="px-3 py-2 text-[#475569]">
                            {row.durationOrCredits}
                          </td>
                          <td className="px-3 py-2 text-[#64748B]">
                            {row.remarks || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Issued Workshop Certificates Register */}
      <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden">
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0B1F3A]">
              Issued Workshop Certificates Register ({certificates.length})
            </h3>
            <p className="text-xs text-[#64748B]">
              Every workshop certificate is QR-verifiable on{' '}
              <span className="font-mono font-semibold text-[#174A85]">
                /verify/&lt;code&gt;
              </span>{' '}
              with zero PII exposed.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search EE-WS, SMS Varanasi, name…"
                className="rounded-lg border border-[#CBD5E1] bg-white pl-8 pr-3 py-1.5 text-xs text-[#0B1F3A]"
              />
            </div>
            <select
              aria-label="Filter workshop batch"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A]"
            >
              <option value="">All Batches</option>
              {distinctBatches.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter workshop certificate status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as CertificateStatus | '')
              }
              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A]"
            >
              <option value="">All Statuses</option>
              <option value="VALID">VALID</option>
              <option value="REVOKED">REVOKED</option>
            </select>
            {validFilteredCertificates.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewTitle(
                      `Workshop Batch Print (${validFilteredCertificates.length})`
                    );
                    setPreviewCerts(validFilteredCertificates);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 text-[#174A85]" />
                  Print All ({validFilteredCertificates.length})
                </button>
                <button
                  type="button"
                  disabled={exportingBatchPdf}
                  onClick={() =>
                    void handleExportBatchPdf(validFilteredCertificates)
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F3A] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#174A85] disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Batch PDF
                </button>
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
              <tr>
                <th className="px-4 py-3 font-semibold">Certificate No.</th>
                <th className="px-4 py-3 font-semibold">Participant</th>
                <th className="px-4 py-3 font-semibold">Workshop & Institution</th>
                <th className="px-4 py-3 font-semibold">Date & Duration</th>
                <th className="px-4 py-3 font-semibold">Issued (IST)</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">
                  Certificate & Control
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-xs text-[#64748B]"
                  >
                    Loading workshop certificates…
                  </td>
                </tr>
              )}
              {!loading &&
                certificates.map((cert) => (
                  <tr key={cert.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3">
                      <p className="font-mono font-bold text-[#174A85]">
                        {cert.certificateNumber}
                      </p>
                      <p className="font-mono text-[10px] text-[#64748B]">
                        {cert.batchId}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-bold text-[#0B1F3A]">
                      {cert.participantName}
                      {cert.remarks && (
                        <p className="mt-0.5 text-[10px] font-normal text-[#64748B] max-w-[180px] truncate">
                          {cert.remarks}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0B1F3A]">
                        {cert.workshopTitle}
                      </p>
                      <p className="text-[11px] text-[#475569]">
                        {cert.institutionName}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[#334155]">
                      <p className="font-mono text-[11px] font-semibold">
                        {cert.workshopDate}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {cert.durationOrCredits}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[#475569]">
                      {formatDateTime(cert.issuedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold ${
                          cert.status === 'VALID'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {cert.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewTitle(undefined);
                            setPreviewCerts([cert]);
                          }}
                          className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-[#F1F5F9] cursor-pointer"
                        >
                          Preview / Print
                        </button>
                        <button
                          type="button"
                          onClick={() => void exportWorkshopCertificatePdf(cert)}
                          className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#F0F7FF] cursor-pointer"
                        >
                          Save PDF
                        </button>
                        {cert.status === 'VALID' && canManage && (
                          <button
                            type="button"
                            onClick={() => {
                              setRevokeTarget(cert);
                              setRevokeReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                          >
                            <Ban className="h-3 w-3" />
                            Revoke
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              {!loading && certificates.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-xs text-[#64748B]"
                  >
                    No workshop certificates match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Preview / Batch Print Modal */}
      {previewCerts && (
        <WorkshopCertificateModal
          certificates={previewCerts}
          title={previewTitle}
          onClose={() => setPreviewCerts(null)}
        />
      )}

      {/* Revoke Workshop Certificate Modal */}
      {revokeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Revoke Workshop Certificate"
        >
          <form
            onSubmit={(e) => void handleRevokeConfirm(e)}
            className="w-full max-w-md rounded-xl border border-[#CBD5E1] bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-[#0B1F3A]">
                  Revoke Workshop Certificate
                </h4>
                <p className="text-xs text-[#64748B]">
                  {revokeTarget.certificateNumber} · {revokeTarget.participantName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label
                htmlFor="ws-revoke-reason"
                className="block text-xs font-bold text-[#0B1F3A] mb-1"
              >
                Mandatory Revocation Reason (min 8 characters)
              </label>
              <textarea
                id="ws-revoke-reason"
                required
                minLength={8}
                rows={3}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="e.g., Duplicate participant entry submitted in college roster"
                className="w-full rounded-lg border border-[#CBD5E1] p-2.5 text-xs text-[#0B1F3A]"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={revoking || revokeReason.trim().length < 8}
                className="rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
              >
                {revoking ? 'Revoking…' : 'Confirm Revocation'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

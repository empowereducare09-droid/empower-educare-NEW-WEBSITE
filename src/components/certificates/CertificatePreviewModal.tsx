import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Award,
  CheckCircle2,
  Download,
  FileText,
  Printer,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { CertificateDetailDto } from '../../admin/types';
import { formatDateOnly, formatDateTime } from '../../admin/utils/formatDateTime';
import {
  EMPOWER_INSTITUTE_INVOICE_META,
  exportOfficialCertificatePdf,
  exportOfficialMarksheetPdf,
  triggerIsolatedPrint,
} from '../../utils/pdfExport';
import {
  FounderSignatureMark,
  InstitutionalAuthorityBadges,
  InstitutionalEmblemSeal,
} from './CertificateBrandElements';

interface CertificatePreviewModalProps {
  certificate: CertificateDetailDto;
  initialDocumentTab?: 'certificate' | 'marksheet';
  initialTab?: 'certificate' | 'marksheet';
  onClose: () => void;
}

/**
 * EMPOWER EDUCARE — PREMIUM OFFICIAL CERTIFICATE & STATEMENT OF MARKS MODAL
 *
 * Upgraded institutional diploma & marksheet design for Empower Educare India Pvt. Ltd.
 * (Since 2003 · Nichibagh, Varanasi) featuring:
 *  - Authentic institutional badges: ISO 9001:2015, IAF, MCA, MSME
 *  - Founder & Director Ashish Verma calligraphic signature block & scalloped emblem seal
 *  - Module-wise marks/percentage/grade breakdown with IST timestamps
 *  - Scannable QR code pointing to `/verify/<certificateNumber>`
 *  - Print-isolated (`body.ee-print-isolated`) and vector Save PDF export
 */
export const CertificatePreviewModal: React.FC<CertificatePreviewModalProps> = ({
  certificate,
  initialDocumentTab,
  initialTab,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'certificate' | 'marksheet'>(
    initialDocumentTab ?? initialTab ?? 'certificate'
  );
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const verifyUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : EMPOWER_INSTITUTE_INVOICE_META.verifyOriginFallback;
    return `${origin}/verify/${encodeURIComponent(certificate.certificateNumber)}`;
  }, [certificate.certificateNumber]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(verifyUrl, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 180,
      color: { dark: '#0B1F3A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [verifyUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const stageRows =
    certificate.stageScores.length > 0
      ? certificate.stageScores
      : [
          {
            assessmentId: 'overall',
            title: `${certificate.courseTitle} — Final Certification Examination`,
            assessmentType: 'FINAL_EXAM' as const,
            scoreObtained: Math.round(certificate.percentage),
            maxScore: 100,
            percentage: certificate.percentage,
            passingPercentage: 33,
            passed: true,
          },
        ];

  const handleSavePdf = async () => {
    setExportingPdf(true);
    try {
      if (activeTab === 'certificate') {
        await exportOfficialCertificatePdf(certificate);
      } else {
        await exportOfficialMarksheetPdf(certificate);
      }
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={
        activeTab === 'certificate'
          ? 'Official Certificate Preview'
          : 'Statement of Marks Preview'
      }
    >
      <div className="relative flex w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl max-h-[94vh]">
        {/* Non-printable Action Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#0B1F3A] px-5 py-3.5 text-white">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('certificate')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'certificate'
                  ? 'bg-[#C69C47] text-[#0B1F3A]'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
              Official Certificate
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('marksheet')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'marksheet'
                  ? 'bg-[#C69C47] text-[#0B1F3A]'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Statement of Marks
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => triggerIsolatedPrint()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={() => void handleSavePdf()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C69C47] px-3.5 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-[#d8b15f] disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {exportingPdf ? 'Generating PDF…' : 'Save PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate preview"
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Viewport */}
        <div className="overflow-y-auto bg-[#ECEFF4] p-4 sm:p-6">
          <div className="ee-printable-document">
            {activeTab === 'certificate' ? (
              <article
                data-testid="official-certificate-sheet"
                className="relative mx-auto max-w-[900px] border-[6px] border-[#0B1F3A] bg-[#FFFEFA] p-5 sm:p-7 shadow-xl"
              >
                {/* Ornamental Antique Gold Inner Frame */}
                <div className="relative border-2 border-[#C69C47] p-5 sm:p-7">
                  {/* Corner Flourishes */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 left-1.5 h-5 w-5 border-t-2 border-l-2 border-[#0B1F3A]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 right-1.5 h-5 w-5 border-t-2 border-r-2 border-[#0B1F3A]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1.5 left-1.5 h-5 w-5 border-b-2 border-l-2 border-[#0B1F3A]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1.5 right-1.5 h-5 w-5 border-b-2 border-r-2 border-[#0B1F3A]"
                  />

                  {/* Revoked Overlay */}
                  {certificate.status === 'REVOKED' && (
                    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                      <div className="-rotate-12 rounded-xl border-4 border-rose-700/80 bg-white/92 px-8 py-4 text-center shadow-lg">
                        <p className="text-3xl font-black tracking-[0.26em] text-rose-700">
                          REVOKED
                        </p>
                        {certificate.revocationReason && (
                          <p className="mt-1 max-w-xs text-xs font-semibold text-rose-800">
                            {certificate.revocationReason}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Top Institutional Masthead */}
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#C69C47]/50 pb-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#8C6823]">
                        Certificate Serial No.
                      </p>
                      <p className="font-mono text-xs font-extrabold text-[#0B1F3A]">
                        {certificate.certificateNumber}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-[#475569]">
                        Roll / ID: {certificate.studentCode}
                      </p>
                    </div>

                    <div className="flex-1 min-w-[240px] text-center">
                      <img
                        src="/empower-logo.png"
                        alt="Empower Educare India Pvt. Ltd. Logo"
                        className="mx-auto mb-1.5 h-11 w-auto object-contain"
                      />
                      <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#0B1F3A]">
                        {EMPOWER_INSTITUTE_INVOICE_META.legalName}
                      </p>
                      <p className="text-[11px] font-semibold text-[#174A85]">
                        Empowering Careers Since 2003 · Nichibagh, Varanasi (U.P.)
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8C6823]">
                        Date of Issue (IST)
                      </p>
                      <p className="text-xs font-bold text-[#0B1F3A]">
                        {formatDateOnly(certificate.issuedAt)}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#475569]">
                        Enr: <span className="font-mono">{certificate.enrollmentCode}</span>
                      </p>
                    </div>
                  </div>

                  {/* Institutional Accreditations & Registrations (ISO 9001:2015, IAF, MCA, MSME) */}
                  <div className="mt-4">
                    <InstitutionalAuthorityBadges compact />
                  </div>

                  {/* Certificate Citation Body */}
                  <div className="my-6 text-center space-y-2.5">
                    <h2 className="font-serif text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1F3A]">
                      Certificate of Completion
                    </h2>
                    <div className="mx-auto h-0.5 w-32 bg-[#C69C47]" />

                    <p className="pt-1 text-xs uppercase tracking-[0.22em] text-[#475569]">
                      This is to proudly certify that
                    </p>
                    <p className="inline-block border-b-2 border-[#C69C47]/65 px-8 pb-1 font-serif text-3xl sm:text-4xl font-bold text-[#174A85]">
                      {certificate.studentName}
                    </p>

                    <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[#334155]">
                      bearing Student ID{' '}
                      <span className="font-mono font-semibold text-[#0B1F3A]">
                        {certificate.studentCode}
                      </span>{' '}
                      (Enrollment{' '}
                      <span className="font-mono font-semibold text-[#0B1F3A]">
                        {certificate.enrollmentCode}
                      </span>
                      ) has fulfilled all curriculum, practical assessment, and examination requirements for
                    </p>

                    <p className="mx-auto max-w-2xl font-serif text-xl sm:text-2xl font-extrabold text-[#0B1F3A]">
                      {certificate.courseTitle}
                    </p>

                    {/* Formal Performance Summary Band */}
                    <div className="mx-auto mt-4 grid max-w-2xl grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg border border-[#C69C47]/50 bg-[#FCF9F2] px-4 py-3">
                      <div>
                        <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#8C6823]">
                          Aggregate Score
                        </p>
                        <p className="text-sm font-extrabold text-[#0B1F3A]">
                          {certificate.percentage.toFixed(2)}%
                        </p>
                      </div>
                      <div>
                        <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#8C6823]">
                          Final Grade
                        </p>
                        <p className="text-sm font-extrabold text-[#174A85]">
                          Grade {certificate.grade}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#8C6823]">
                          Result
                        </p>
                        <p className="inline-flex items-center gap-1 text-sm font-extrabold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {certificate.resultLabel}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#8C6823]">
                          Registry Status
                        </p>
                        <p
                          className={`text-sm font-extrabold ${
                            certificate.status === 'VALID'
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {certificate.status}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Footer Row: QR Verification + Official Seal + Ashish Verma Founder Signature */}
                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 items-end gap-5 border-t border-[#C69C47]/45 pt-4">
                    {/* Left: QR Verification */}
                    <div className="flex items-center gap-3">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt={`QR code to verify ${certificate.certificateNumber}`}
                          className="h-20 w-20 rounded border border-[#C69C47]/60 bg-white p-1 shrink-0"
                        />
                      ) : (
                        <div className="flex h-20 w-20 items-center justify-center rounded border border-[#CBD5E1] bg-[#F8FAFC] text-[10px] font-mono text-[#64748B]">
                          QR
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#0B1F3A]">
                          Scan to Verify Online
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] font-semibold text-[#174A85] break-all">
                          /verify/{certificate.certificateNumber}
                        </p>
                        <p className="mt-1 text-[9.5px] text-[#64748B]">
                          Issued: {formatDateTime(certificate.issuedAt)}
                        </p>
                      </div>
                    </div>

                    {/* Center: Scalloped Medallion Seal */}
                    <div className="flex justify-center">
                      <InstitutionalEmblemSeal size={78} label="OFFICIAL SEAL" />
                    </div>

                    {/* Right: Founder Signature Block */}
                    <div className="flex justify-center sm:justify-end">
                      <FounderSignatureMark compact align="center" />
                    </div>
                  </div>

                  {certificate.status === 'REVOKED' && (
                    <div className="mt-3 flex items-center justify-center gap-1.5 rounded border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-800">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                      This certificate has been formally revoked and is invalid for employment verification.
                    </div>
                  )}
                </div>
              </article>
            ) : (
              /* PREMIUM STATEMENT OF MARKS (MARKSHEET) */
              <article
                data-testid="official-marksheet-sheet"
                className="relative mx-auto max-w-[820px] border-[5px] border-[#0B1F3A] bg-[#FFFEFA] p-5 sm:p-7 shadow-xl"
              >
                <div className="relative border-2 border-[#C69C47] p-5 sm:p-6">
                  {/* Marksheet Header */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#0B1F3A] pb-4">
                    <div className="flex items-center gap-3">
                      <img
                        src="/empower-logo.png"
                        alt="Empower Educare India Pvt. Ltd. Logo"
                        className="h-12 w-auto object-contain"
                      />
                      <div>
                        <p className="text-sm font-extrabold uppercase tracking-wider text-[#0B1F3A]">
                          {EMPOWER_INSTITUTE_INVOICE_META.legalName}
                        </p>
                        <p className="text-[11px] font-semibold text-[#174A85]">
                          Empowering Careers Since 2003 · Nichibagh, Varanasi (U.P.)
                        </p>
                        <p className="text-[10px] text-[#64748B]">
                          {EMPOWER_INSTITUTE_INVOICE_META.website} · Examination & Academic Council
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <h2 className="font-serif text-xl font-extrabold text-[#0B1F3A]">
                        Statement of Marks
                      </h2>
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8C6823]">
                        Official Academic Marksheet
                      </p>
                      <p className="mt-1 font-mono text-xs font-bold text-[#174A85]">
                        {certificate.certificateNumber}
                      </p>
                    </div>
                  </div>

                  {/* Institutional Authority Badges */}
                  <div className="mt-3.5">
                    <InstitutionalAuthorityBadges compact />
                  </div>

                  {/* Candidate Particulars Grid */}
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#C69C47]/45 bg-[#FCF9F2] p-4 text-xs">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C6823]">
                        Candidate Name
                      </p>
                      <p className="font-serif text-base font-bold text-[#0B1F3A]">
                        {certificate.studentName}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C6823]">
                        Course / Program Title
                      </p>
                      <p className="font-bold text-[#0B1F3A]">
                        {certificate.courseTitle}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C6823]">
                        Student Roll / Code & Enrollment
                      </p>
                      <p className="font-mono font-semibold text-[#0B1F3A]">
                        {certificate.studentCode} · {certificate.enrollmentCode}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C6823]">
                        Date of Issue (IST)
                      </p>
                      <p className="font-semibold text-[#0B1F3A]">
                        {formatDateTime(certificate.issuedAt)}
                      </p>
                    </div>
                  </div>

                  {/* Module-wise Marks Table */}
                  <div className="mt-5 overflow-x-auto rounded-lg border border-[#CBD5E1]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#0B1F3A] text-white">
                        <tr>
                          <th className="px-3.5 py-2.5 font-semibold">S.No.</th>
                          <th className="px-3.5 py-2.5 font-semibold">
                            Module / Examination Stage
                          </th>
                          <th className="px-3.5 py-2.5 font-semibold">Stage Type</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">
                            Marks Obtained
                          </th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">
                            Percentage
                          </th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">
                            Result
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] bg-white">
                        {stageRows.map((stage, idx) => (
                          <tr key={stage.assessmentId} className="even:bg-[#F8FAFC]">
                            <td className="px-3.5 py-2.5 font-mono text-[#475569]">
                              {idx + 1}
                            </td>
                            <td className="px-3.5 py-2.5 font-semibold text-[#0B1F3A]">
                              {stage.title}
                            </td>
                            <td className="px-3.5 py-2.5 text-[#475569]">
                              {stage.assessmentType === 'FINAL_EXAM'
                                ? 'Final Certification Exam'
                                : 'Module Assessment'}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-[#0B1F3A]">
                              {stage.scoreObtained} / {stage.maxScore}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono font-bold text-[#174A85]">
                              {stage.percentage.toFixed(1)}%
                            </td>
                            <td className="px-3.5 py-2.5 text-right">
                              <span
                                className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold ${
                                  stage.passed
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                                }`}
                              >
                                {stage.passed ? 'PASS' : 'FAIL'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-[#0B1F3A] bg-[#FCF9F2] font-bold text-[#0B1F3A]">
                          <td colSpan={3} className="px-3.5 py-3">
                            OVERALL AGGREGATE & FINAL GRADE
                          </td>
                          <td className="px-3.5 py-3 text-right font-mono">
                            Grade {certificate.grade}
                          </td>
                          <td className="px-3.5 py-3 text-right font-mono text-[#174A85]">
                            {certificate.percentage.toFixed(2)}%
                          </td>
                          <td className="px-3.5 py-3 text-right text-emerald-800">
                            {certificate.resultLabel}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Grading Criteria Note */}
                  <p className="mt-3 text-[10.5px] leading-relaxed text-[#475569]">
                    <span className="font-bold text-[#0B1F3A]">Grading Scale:</span>{' '}
                    Grade A (&ge;85%) · Grade B (70–84.99%) · Grade C (55–69.99%) · Grade D (40–54.99%) · Grade E (33–39.99%). Minimum 33% required in every mandatory stage and overall aggregate.
                  </p>

                  {/* Footer: QR + Seal + Founder Signature */}
                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 items-end gap-5 border-t border-[#C69C47]/45 pt-4">
                    <div className="flex items-center gap-3">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt={`QR code to verify ${certificate.certificateNumber}`}
                          className="h-20 w-20 rounded border border-[#C69C47]/60 bg-white p-1 shrink-0"
                        />
                      ) : (
                        <div className="flex h-20 w-20 items-center justify-center rounded border border-[#CBD5E1] bg-[#F8FAFC] text-[10px] font-mono text-[#64748B]">
                          QR
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#0B1F3A]">
                          Online Verification
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] font-semibold text-[#174A85] break-all">
                          /verify/{certificate.certificateNumber}
                        </p>
                      </div>
                    </div>

                    <div className="flex justify-center">
                      <InstitutionalEmblemSeal size={72} label="MARKSHEET SEAL" />
                    </div>

                    <div className="flex justify-center sm:justify-end">
                      <FounderSignatureMark compact align="center" />
                    </div>
                  </div>
                </div>
              </article>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

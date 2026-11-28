/**
 * Premium Workshop Certificate Preview, Print & Batch PDF Modal
 * Empower Educare India Pvt. Ltd. (Since 2003 · Nichibagh, Varanasi)
 *
 * Features:
 *  - Authentic institutional double-bordered parchment diploma presentation
 *  - Institutional authority badges: ISO 9001:2015, IAF, MCA, MSME
 *  - Founder & Director Ashish Verma calligraphic signature block
 *  - Scannable QR code linking to `/verify/<certificateNumber>`
 *  - Supports single certificate preview or full batch print & multi-page Save PDF export
 */

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Award, Download, Printer, ShieldAlert, X } from 'lucide-react';
import type { WorkshopCertificateDto } from '../../admin/types';
import { formatDateOnly, formatDateTime } from '../../admin/utils/formatDateTime';
import {
  EMPOWER_INSTITUTE_INVOICE_META,
  exportWorkshopBatchPdf,
  exportWorkshopCertificatePdf,
  triggerIsolatedPrint,
} from '../../utils/pdfExport';
import {
  FounderSignatureMark,
  InstitutionalAuthorityBadges,
  InstitutionalEmblemSeal,
} from './CertificateBrandElements';

interface WorkshopCertificateModalProps {
  certificates: readonly WorkshopCertificateDto[];
  title?: string;
  onClose: () => void;
}

export const WorkshopCertificateModal: React.FC<WorkshopCertificateModalProps> = ({
  certificates,
  title,
  onClose,
}) => {
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : EMPOWER_INSTITUTE_INVOICE_META.verifyOriginFallback;

    const buildQrs = async () => {
      const next: Record<string, string> = {};
      for (const cert of certificates) {
        const url = `${origin}/verify/${encodeURIComponent(cert.certificateNumber)}`;
        try {
          next[cert.id] = await QRCode.toDataURL(url, {
            width: 168,
            margin: 1,
            color: { dark: '#0B1F3A', light: '#FFFFFF' },
          });
        } catch {
          next[cert.id] = '';
        }
      }
      if (active) setQrMap(next);
    };

    void buildQrs();
    return () => {
      active = false;
    };
  }, [certificates]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isBatch = certificates.length > 1;

  const handlePrint = () => {
    triggerIsolatedPrint();
  };

  const handleSavePdf = async () => {
    if (certificates.length === 0) return;
    setExporting(true);
    try {
      if (certificates.length === 1) {
        await exportWorkshopCertificatePdf(certificates[0]!);
      } else {
        await exportWorkshopBatchPdf(certificates);
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title ?? 'Workshop Certificate Preview'}
    >
      <div className="relative w-full max-w-5xl rounded-2xl bg-white shadow-2xl border border-[#CBD5E1] overflow-hidden max-h-[94vh] flex flex-col">
        {/* Non-printable Action Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#0B1F3A] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Award className="h-4 w-4 text-[#E6C983]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-bold leading-tight">
                {title ??
                  (isBatch
                    ? `Batch Workshop Certificates (${certificates.length} Ready)`
                    : 'Official Workshop Certificate Preview')}
              </h2>
              <p className="text-[11px] text-slate-300">
                {isBatch
                  ? `${certificates[0]?.institutionName ?? ''} · Batch ${certificates[0]?.batchId ?? ''}`
                  : `${certificates[0]?.certificateNumber ?? ''} · ${certificates[0]?.participantName ?? ''}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              {isBatch ? `Print All (${certificates.length})` : 'Print'}
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleSavePdf()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C69C47] px-3.5 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-[#d8b15f] disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {exporting
                ? 'Generating PDF…'
                : isBatch
                  ? `Save Batch PDF (${certificates.length})`
                  : 'Save PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close workshop certificate preview"
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Canvas */}
        <div className="overflow-y-auto bg-[#ECEFF4] p-4 sm:p-6 space-y-6">
          <div className="ee-printable-document space-y-6">
            {certificates.map((cert, idx) => {
              const isRevoked = cert.status === 'REVOKED';
              const qrUrl = qrMap[cert.id];
              return (
                <article
                  key={cert.id}
                  data-testid="workshop-certificate-sheet"
                  style={
                    idx > 0 ? { pageBreakBefore: 'always' } : undefined
                  }
                  className="relative mx-auto max-w-[900px] bg-[#FFFEFA] p-5 sm:p-7 shadow-lg border-[6px] border-[#0B1F3A]"
                >
                  {/* Ornamental Gold Inner Frame */}
                  <div className="relative border-2 border-[#C69C47] p-5 sm:p-7">
                    {/* Corner flourishes */}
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

                    {/* Revoked Watermark */}
                    {isRevoked && (
                      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                        <div className="-rotate-18 rounded-xl border-4 border-rose-700/75 bg-white/90 px-8 py-3 text-center shadow-md">
                          <p className="text-3xl font-black tracking-[0.25em] text-rose-700">
                            REVOKED
                          </p>
                          {cert.revocationReason && (
                            <p className="mt-1 text-xs font-semibold text-rose-800 max-w-xs">
                              {cert.revocationReason}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Top Metadata & Institutional Header */}
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#C69C47]/45 pb-4">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#8C6823]">
                          Certificate No.
                        </p>
                        <p className="font-mono text-xs font-extrabold text-[#0B1F3A]">
                          {cert.certificateNumber}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[#64748B]">
                          Batch: <span className="font-mono">{cert.batchId}</span>
                        </p>
                      </div>

                      <div className="text-center flex-1 min-w-[240px]">
                        <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#8C6823]">
                          EMPOWER EDUCARE INDIA PVT. LTD.
                        </p>
                        <p className="text-[11px] font-semibold text-[#174A85]">
                          Empowering Careers Since 2003 · Nichibagh, Varanasi (U.P.)
                        </p>
                        <h3 className="mt-2 font-serif text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1F3A]">
                          Certificate of Participation
                        </h3>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8C6823]">
                          Institutional Workshop & Career Skill Program
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8C6823]">
                          Issued Date (IST)
                        </p>
                        <p className="text-xs font-semibold text-[#0B1F3A]">
                          {formatDateOnly(cert.issuedAt)}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[#64748B]">
                          {formatDateTime(cert.issuedAt)}
                        </p>
                      </div>
                    </div>

                    {/* Institutional Accreditations Bar (ISO 9001:2015, IAF, MCA, MSME) */}
                    <div className="mt-4">
                      <InstitutionalAuthorityBadges compact />
                    </div>

                    {/* Main Citation Body */}
                    <div className="my-6 text-center space-y-2.5">
                      <p className="text-xs uppercase tracking-[0.22em] text-[#475569]">
                        This is proudly presented to
                      </p>
                      <p className="font-serif text-3xl sm:text-4xl font-bold text-[#0B1F3A] border-b-2 border-[#C69C47]/60 inline-block px-6 pb-1">
                        {cert.participantName}
                      </p>
                      <p className="mx-auto max-w-2xl text-sm text-[#334155] leading-relaxed">
                        in recognition of active participation and successful completion of the workshop on
                      </p>
                      <p className="mx-auto max-w-2xl font-serif text-lg sm:text-xl font-bold text-[#174A85]">
                        “{cert.workshopTitle}”
                      </p>
                      <p className="text-sm text-[#334155]">
                        conducted in association with{' '}
                        <span className="font-bold text-[#0B1F3A]">
                          {cert.institutionName}
                        </span>
                      </p>

                      {/* Workshop Detail Strip */}
                      <div className="mx-auto mt-4 grid max-w-2xl grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-lg border border-[#C69C47]/40 bg-[#FCF9F2] px-4 py-2.5 text-left">
                        <div>
                          <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#8C6823]">
                            Workshop Date
                          </p>
                          <p className="text-xs font-bold text-[#0B1F3A]">
                            {cert.workshopDate}
                          </p>
                        </div>
                        <div>
                          <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#8C6823]">
                            Duration / Credits
                          </p>
                          <p className="text-xs font-bold text-[#0B1F3A]">
                            {cert.durationOrCredits}
                          </p>
                        </div>
                        <div>
                          <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#8C6823]">
                            Remarks / Distinction
                          </p>
                          <p className="text-xs font-semibold text-[#0B1F3A]">
                            {cert.remarks || 'Successful Participation'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Footer: QR Verification + Official Seal + Founder Signature */}
                    <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 items-end gap-5 border-t border-[#C69C47]/40 pt-4">
                      {/* Left: QR Verification */}
                      <div className="flex items-center gap-3">
                        {qrUrl ? (
                          <img
                            src={qrUrl}
                            alt={`QR verification code for ${cert.certificateNumber}`}
                            className="h-20 w-20 rounded border border-[#CBD5E1] bg-white p-1 shrink-0"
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
                            /verify/{cert.certificateNumber}
                          </p>
                          <p className="mt-1 text-[9.5px] text-[#64748B]">
                            Zero-PII authenticity verification powered by Empower Educare Registry.
                          </p>
                        </div>
                      </div>

                      {/* Center: Scalloped Institutional Seal */}
                      <div className="flex flex-col items-center justify-center">
                        <InstitutionalEmblemSeal size={76} label="WORKSHOP SEAL" />
                      </div>

                      {/* Right: Ashish Verma Founder Signature */}
                      <div className="flex justify-center sm:justify-end">
                        <FounderSignatureMark compact align="center" />
                      </div>
                    </div>

                    {isRevoked && (
                      <div className="mt-3 flex items-center justify-center gap-1.5 rounded bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-800 border border-rose-200">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                        This workshop certificate has been revoked and is no longer valid.
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

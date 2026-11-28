import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { isAdminDevPreviewEnabled } from '../admin/devPreview';
import type { PublicCertificateVerificationResult } from '../admin/types';
import { formatDateTime } from '../admin/utils/formatDateTime';
import { verifyPublicCertificateByNumber } from '../services/publicVerifyService';
import {
  buildCertificateVerifyUrl,
  EMPOWER_INSTITUTE_INVOICE_META,
  generateQrCodeDataUrl,
} from '../utils/pdfExport';

export interface VerifyCertificatePageProps {
  readonly initialCertificateNumber?: string;
  readonly navigate: (path: string) => void;
}

export function VerifyCertificatePage({
  initialCertificateNumber = '',
  navigate,
}: VerifyCertificatePageProps) {
  const [query, setQuery] = useState(initialCertificateNumber.toUpperCase());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] =
    useState<PublicCertificateVerificationResult | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const isDevPreview = isAdminDevPreviewEnabled();

  const runLookup = useCallback(async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) {
      setError('Please enter an official Certificate Number (e.g. EE-CERT-2026-00001).');
      setResult(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await verifyPublicCertificateByNumber(clean);
      setResult(response);
      if (response.certificate) {
        const url = buildCertificateVerifyUrl(
          response.certificate.certificateNumber
        );
        const qr = await generateQrCodeDataUrl(url);
        setQrDataUrl(qr);
      } else {
        setQrDataUrl(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to verify certificate right now. Please try again.'
      );
      setResult(null);
      setQrDataUrl(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCertificateNumber.trim()) {
      const upper = initialCertificateNumber.trim().toUpperCase();
      setQuery(upper);
      void runLookup(upper);
    }
  }, [initialCertificateNumber, runLookup]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = query.trim().toUpperCase();
    if (clean) {
      navigate(`/verify/${encodeURIComponent(clean)}`);
      void runLookup(clean);
    } else {
      setError('Enter a Certificate Number such as EE-CERT-2026-00001.');
    }
  };

  return (
    <section className="bg-[#F8FAFC] py-12 sm:py-16">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Header Card */}
        <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden shadow-xs">
          <div className="bg-[#0B1F3A] px-6 py-6 text-white border-b-4 border-[#F97316]">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/10 border border-white/20 text-[#FDBA74] shrink-0">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#FDBA74]">
                  {EMPOWER_INSTITUTE_INVOICE_META.legalName}
                </p>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  Official QR Certificate Verification
                </h1>
              </div>
            </div>
            <p className="mt-3 text-xs sm:text-sm text-slate-200 max-w-2xl">
              Employers, institutions, and learners can verify the authenticity
              of any Empower Educare certificate using its unique Certificate
              Number or printed QR code.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label
                htmlFor="certificate-number-input"
                className="block text-xs font-bold uppercase tracking-wider text-[#334155] mb-1.5"
              >
                Certificate Number
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <QrCode className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#64748B]" />
                  <input
                    id="certificate-number-input"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value.toUpperCase())}
                    placeholder="EE-CERT-2026-00001"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 py-2.5 font-mono text-sm font-semibold text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F97316] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#EA580C] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  {loading ? 'Verifying…' : 'Verify Certificate'}
                </button>
              </div>
            </div>

            {isDevPreview && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                <span>Preview sample certificates:</span>
                {[
                  'EE-CERT-2026-00001',
                  'EE-CERT-2026-00002',
                  'EE-WS-2026-00001',
                ].map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => {
                      setQuery(code);
                      navigate(`/verify/${code}`);
                      void runLookup(code);
                    }}
                    className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#174A85] hover:bg-[#F0F7FF] cursor-pointer"
                  >
                    {code}
                  </button>
                ))}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800"
              >
                {error}
              </div>
            )}
          </form>
        </div>

        {/* Verification Result */}
        {result && (
          <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden shadow-xs">
            {result.status === 'VALID' && result.certificate ? (
              <>
                <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-white shrink-0">
                      <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-emerald-950">
                        Verified Authentic Certificate
                      </p>
                      <p className="text-xs text-emerald-800">
                        Issued officially by Empower Educare India Pvt. Ltd.,
                        Varanasi.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    STATUS: VALID
                  </span>
                </div>

                <div className="p-6 grid grid-cols-1 sm:grid-cols-3 gap-6 items-center">
                  <dl className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Certificate Number
                      </dt>
                      <dd className="mt-0.5 font-mono font-bold text-[#174A85]">
                        {result.certificate.certificateNumber}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        {result.certificate.certificateKind === 'WORKSHOP'
                          ? 'Participant Name'
                          : 'Candidate Name'}
                      </dt>
                      <dd className="mt-0.5 font-bold text-[#0B1F3A]">
                        {result.certificate.studentName}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        {result.certificate.certificateKind === 'WORKSHOP'
                          ? 'Workshop / Seminar Title'
                          : 'Course / Program Completed'}
                      </dt>
                      <dd className="mt-0.5 font-bold text-[#0B1F3A]">
                        {result.certificate.courseName}
                      </dd>
                    </div>
                    {result.certificate.certificateKind === 'WORKSHOP' ? (
                      <>
                        <div className="sm:col-span-2">
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                            Host Institution / College
                          </dt>
                          <dd className="mt-0.5 font-semibold text-[#0B1F3A]">
                            {result.certificate.institutionName}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                            Workshop Date & Duration
                          </dt>
                          <dd className="mt-0.5 font-semibold text-[#0B1F3A]">
                            {result.certificate.workshopDate}
                            {result.certificate.durationOrCredits
                              ? ` · ${result.certificate.durationOrCredits}`
                              : ''}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                            Issue Date (IST)
                          </dt>
                          <dd className="mt-0.5 font-semibold text-[#0B1F3A]">
                            {formatDateTime(result.certificate.issuedAt)}
                          </dd>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                            Grade & Result
                          </dt>
                          <dd className="mt-0.5 font-bold text-emerald-700">
                            Grade {result.certificate.grade} ·{' '}
                            {result.certificate.result}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                            Issue Date (IST)
                          </dt>
                          <dd className="mt-0.5 font-semibold text-[#0B1F3A]">
                            {formatDateTime(result.certificate.issuedAt)}
                          </dd>
                        </div>
                      </>
                    )}
                  </dl>

                  <div className="flex flex-col items-center justify-center border-t sm:border-t-0 sm:border-l border-[#E2E8F0] pt-4 sm:pt-0 sm:pl-6">
                    {qrDataUrl && (
                      <div className="rounded-lg border border-[#CBD5E1] bg-white p-2 shadow-2xs">
                        <img
                          src={qrDataUrl}
                          alt={`QR verification code for ${result.certificate.certificateNumber}`}
                          className="h-28 w-28 object-contain"
                        />
                      </div>
                    )}
                    <p className="mt-2 text-[11px] font-semibold text-[#174A85] text-center">
                      Official Verification QR
                    </p>
                  </div>
                </div>
              </>
            ) : result.status === 'REVOKED' && result.certificate ? (
              <>
                <div className="bg-rose-50 border-b border-rose-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-600 text-white shrink-0">
                      <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-rose-950">
                        Certificate Revoked
                      </p>
                      <p className="text-xs text-rose-800">
                        This certificate is no longer valid for academic or
                        employment verification.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-md bg-rose-700 px-3 py-1 text-xs font-bold text-white">
                    STATUS: REVOKED
                  </span>
                </div>

                <div className="p-6 space-y-4">
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Certificate Number
                      </dt>
                      <dd className="mt-0.5 font-mono font-bold text-[#0B1F3A]">
                        {result.certificate.certificateNumber}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Candidate Name
                      </dt>
                      <dd className="mt-0.5 font-bold text-[#0B1F3A]">
                        {result.certificate.studentName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Course / Program
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#0B1F3A]">
                        {result.certificate.courseName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Original Issue Date (IST)
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#0B1F3A]">
                        {formatDateTime(result.certificate.issuedAt)}
                      </dd>
                    </div>
                  </dl>
                  {result.certificate.revocationReason && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
                      <span className="font-bold">Revocation Note:</span>{' '}
                      {result.certificate.revocationReason}
                      {result.certificate.revokedAt
                        ? ` (Revoked: ${formatDateTime(result.certificate.revokedAt)})`
                        : ''}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="p-8 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                  <AlertTriangle className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="text-lg font-bold text-[#0B1F3A]">
                  Certificate Record Not Found
                </h2>
                <p className="mx-auto max-w-md text-xs sm:text-sm text-[#475569]">
                  No certificate matching{' '}
                  <span className="font-mono font-bold text-[#0B1F3A]">
                    {query.trim().toUpperCase()}
                  </span>{' '}
                  was found in the Empower Educare registry. Verify the exact
                  certificate number or contact our Varanasi campus desk.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Institutional Accreditation Strip & Privacy Notice */}
        <div className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 text-center text-[11px] font-semibold text-[#475569]">
          Empower Educare India Pvt. Ltd. (Since 2003 · Varanasi) · ISO 9001:2015 Certified · IAF Accredited · MCA Registered · MSME (Udyam) Registered
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
          <p>
            Privacy Protected: Public verification displays only official
            credential status and never exposes personal contact, government ID,
            or financial information.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 font-semibold text-[#174A85] hover:text-[#0B1F3A] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Home
          </button>
        </div>
      </div>
    </section>
  );
}

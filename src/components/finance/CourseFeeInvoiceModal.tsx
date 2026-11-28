import {
  CalendarClock,
  CheckCircle2,
  Download,
  MessageCircle,
  Printer,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { adminApi } from '../../admin/services/adminApi';
import type {
  AdmissionDto,
  FeePaymentReceiptDto,
  Student360Dto,
  StudentFeePlanDto,
  StudentSummaryDto,
} from '../../admin/types';
import { formatDateTime } from '../../admin/utils/formatters';
import {
  buildReceiptVerificationUrl,
  computeReceiptVerificationCode,
  deriveInstallmentSummaryFromFeePlan,
  resolveCourseCodeForReceipt,
  type ReceiptInstallmentSummary,
} from '../../utils/feeReceiptBuilder';
import {
  amountToIndianWords,
  buildWhatsAppReceiptShareUrl,
  deriveAcademicSession,
  deriveInvoiceReference,
  EMPOWER_INSTITUTE_INVOICE_META,
  exportCourseFeeInvoicePdf,
  formatInrSymbol,
  generateQrCodeDataUrl,
  triggerIsolatedPrint,
} from '../../utils/pdfExport';

export interface CourseFeeInvoiceModalProps {
  readonly receipt: FeePaymentReceiptDto;
  readonly feePlan?: StudentFeePlanDto | null;
  readonly student?: StudentSummaryDto | null;
  readonly admission?: AdmissionDto | null;
  readonly studentEmail?: string | null;
  readonly batchName?: string | null;
  readonly courseCode?: string | null;
  readonly installmentSummaryOverride?: ReceiptInstallmentSummary | null;
  readonly paymentStatusOverride?: string | null;
  /**
   * Set to false in Public Confirmation (/admissions, /pay-now) and Student Portal
   * contexts so no admin-only Student 360 API calls are triggered.
   */
  readonly allowAdminLookup?: boolean;
  readonly onClose: () => void;
}

function formatEnumLabel(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

function getInstallmentStatusTextClass(status: string): string {
  switch (status.toUpperCase()) {
    case 'PAID':
      return 'text-[#15803D] font-bold';
    case 'PARTIAL':
      return 'text-[#B45309] font-bold';
    case 'OVERDUE':
      return 'text-rose-700 font-bold';
    default:
      return 'text-[#475569] font-semibold';
  }
}

export function CourseFeeInvoiceModal({
  receipt,
  feePlan,
  student,
  admission,
  studentEmail,
  batchName,
  courseCode,
  installmentSummaryOverride,
  paymentStatusOverride,
  allowAdminLookup = true,
  onClose,
}: CourseFeeInvoiceModalProps) {
  const printableRef = useRef<HTMLDivElement | null>(null);
  const [gstApplicable, setGstApplicable] = useState(false);
  const [savingPdf, setSavingPdf] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);
  const [student360, setStudent360] = useState<Student360Dto | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  // Enrich guardian name, address, mobile, email, batch, and admission number in Admin contexts
  useEffect(() => {
    if (!allowAdminLookup) {
      setStudent360(null);
      return;
    }
    let active = true;
    adminApi
      .getStudent360(receipt.studentId)
      .then((res) => {
        if (active) setStudent360(res);
      })
      .catch(() => {
        // Finance-only roles or public/student viewers gracefully use provided props.
      });
    return () => {
      active = false;
    };
  }, [allowAdminLookup, receipt.studentId]);

  const resolvedFeePlan = useMemo(() => {
    if (feePlan) return feePlan;
    return (
      student360?.feePlans.find((fp) => fp.id === receipt.feePlanId) ?? null
    );
  }, [feePlan, receipt.feePlanId, student360]);

  const resolvedEnrollment = useMemo(() => {
    if (!student360) return null;
    if (resolvedFeePlan) {
      return (
        student360.enrollments.find(
          (e) => e.id === resolvedFeePlan.enrollmentId
        ) ??
        student360.enrollments[0] ??
        null
      );
    }
    return student360.enrollments[0] ?? null;
  }, [resolvedFeePlan, student360]);

  const studentName =
    student360?.student.fullName ?? student?.fullName ?? receipt.studentName;
  const guardianName =
    student360?.profile.guardianName ??
    student360?.student.guardianName ??
    student?.guardianName ??
    null;
  const studentAddress =
    student360?.profile.address ??
    student360?.student.cityOrArea ??
    student?.cityOrArea ??
    null;
  const studentMobile =
    student360?.student.mobile ??
    student?.mobile ??
    admission?.studentMobile ??
    null;
  const resolvedEmail =
    studentEmail ??
    student360?.student.email ??
    student?.email ??
    admission?.studentEmail ??
    null;
  const resolvedBatchName =
    batchName ??
    resolvedEnrollment?.batchCode ??
    admission?.batchCode ??
    null;
  const admissionNumber =
    resolvedEnrollment?.admissionNumber ??
    admission?.admissionNumber ??
    resolvedFeePlan?.enrollmentCode ??
    null;

  const resolvedCourseCode = useMemo(
    () =>
      courseCode ??
      resolveCourseCodeForReceipt(
        receipt.courseTitle,
        resolvedFeePlan?.courseId ?? resolvedEnrollment?.courseId ?? null
      ),
    [
      courseCode,
      receipt.courseTitle,
      resolvedFeePlan?.courseId,
      resolvedEnrollment?.courseId,
    ]
  );

  const onlineFeeInr = resolvedFeePlan?.onlineFeeInr ?? receipt.amountInr;
  const optionalClassroomOpted =
    resolvedFeePlan?.optionalClassroomOpted ?? false;
  const optionalClassroomFeeInr =
    resolvedFeePlan?.optionalClassroomFeeInr ?? 0;
  const grossFeeInr =
    resolvedFeePlan?.grossFeeInr ??
    onlineFeeInr + (optionalClassroomOpted ? optionalClassroomFeeInr : 0);
  const discountInr = resolvedFeePlan?.discountInr ?? 0;
  const netPayableInr =
    resolvedFeePlan?.netPayableInr ?? Math.max(0, grossFeeInr - discountInr);
  const totalPaidToDateInr =
    resolvedFeePlan?.paidAmountInr ?? receipt.amountInr;
  const balanceDueInr =
    resolvedFeePlan?.balanceDueInr ??
    Math.max(0, netPayableInr - totalPaidToDateInr);

  const installmentSummary = useMemo(
    () =>
      installmentSummaryOverride ??
      deriveInstallmentSummaryFromFeePlan(resolvedFeePlan, receipt),
    [installmentSummaryOverride, resolvedFeePlan, receipt]
  );

  const invoiceNumber = deriveInvoiceReference(receipt.receiptNumber);
  const sessionLabel = deriveAcademicSession(receipt.paymentDate);
  const paymentModeLabel = formatEnumLabel(receipt.paymentMode);
  const feeComponentLabel = formatEnumLabel(receipt.feeComponent);

  const paymentStatusLabel = useMemo(() => {
    if (receipt.isVoided) return 'VOIDED';
    if (paymentStatusOverride) return paymentStatusOverride;
    if (balanceDueInr <= 0) return 'PAID IN FULL';
    if (installmentSummary.isInstallmentPlan) return 'INSTALLMENT PAID';
    return 'PARTIAL / VERIFIED';
  }, [
    receipt.isVoided,
    paymentStatusOverride,
    balanceDueInr,
    installmentSummary.isInstallmentPlan,
  ]);

  const verificationCode = useMemo(
    () =>
      computeReceiptVerificationCode(
        receipt.receiptNumber,
        receipt.studentCode,
        receipt.amountInr
      ),
    [receipt.receiptNumber, receipt.studentCode, receipt.amountInr]
  );

  const verificationUrl = useMemo(
    () => buildReceiptVerificationUrl(receipt.receiptNumber, verificationCode),
    [receipt.receiptNumber, verificationCode]
  );

  useEffect(() => {
    let active = true;
    generateQrCodeDataUrl(verificationUrl)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [verificationUrl]);

  const gstRatePercent = 18;
  const taxableValue = gstApplicable
    ? Math.round((netPayableInr / (1 + gstRatePercent / 100)) * 100) / 100
    : netPayableInr;
  const totalGstAmount = gstApplicable
    ? Math.round((netPayableInr - taxableValue) * 100) / 100
    : 0;
  const halfGstAmount = Math.round((totalGstAmount / 2) * 100) / 100;

  const amountInWords = amountToIndianWords(receipt.amountInr);
  const recordedByLabel = receipt.recordedByLabel ?? 'Authorized Officer';

  const whatsAppShareUrl = buildWhatsAppReceiptShareUrl({
    studentMobile,
    receiptNumber: receipt.receiptNumber,
    invoiceNumber,
    studentName,
    studentCode: receipt.studentCode,
    courseTitle: receipt.courseTitle,
    amountPaidInr: receipt.amountInr,
    balanceDueInr,
    paymentModeLabel,
    paymentDateIso: receipt.paymentDate,
    transactionRef: receipt.transactionRef,
    isVoided: receipt.isVoided,
  });

  const handlePrint = () => {
    triggerIsolatedPrint(printableRef.current);
  };

  const handleSavePdf = async () => {
    setSavingPdf(true);
    setPdfFeedback(null);
    try {
      await exportCourseFeeInvoicePdf({
        receiptNumber: receipt.receiptNumber,
        invoiceNumber,
        paymentDateIso: receipt.paymentDate,
        sessionLabel,
        studentName,
        guardianName,
        studentAddress,
        studentMobile,
        studentEmail: resolvedEmail,
        batchName: resolvedBatchName,
        admissionNumber,
        studentCode: receipt.studentCode,
        courseTitle: receipt.courseTitle,
        courseCode: resolvedCourseCode,
        paymentPlanType: installmentSummary.paymentPlanType,
        feeComponentLabel,
        paymentModeLabel,
        transactionRef: receipt.transactionRef,
        bankName: receipt.bankName,
        depositDate: receipt.depositDate,
        paymentStatusLabel,
        onlineFeeInr,
        optionalClassroomOpted,
        optionalClassroomFeeInr,
        grossFeeInr,
        discountInr,
        netPayableInr,
        amountPaidThisReceiptInr: receipt.amountInr,
        totalPaidToDateInr,
        balanceDueInr,
        gstApplicable,
        gstRatePercent,
        remarks: receipt.remarks,
        recordedByLabel,
        isVoided: receipt.isVoided,
        voidReason: receipt.voidReason,
        supersededByReceiptNumber: receipt.supersededByReceiptNumber,
        replacesReceiptNumber: receipt.replacesReceiptNumber,
        verificationCode,
        verificationUrl,
        installmentSummary,
      });
      setPdfFeedback(`Saved EmpowerEducare_Invoice_${receipt.receiptNumber}.pdf`);
    } catch {
      setPdfFeedback(
        'Unable to generate PDF automatically. Please use Print Receipt.'
      );
    } finally {
      setSavingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/75 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Fee Payment Receipt & Comprehensive Course Fee Invoice"
    >
      <div className="my-auto w-full max-w-4xl overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-2xl">
        {/* Top Interactive Control Strip (Excluded from print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A]">
              <ShieldCheck
                className="h-4 w-4 text-[#174A85]"
                aria-hidden="true"
              />
              Official Student Fee Receipt &amp; Print/PDF Preview
            </span>
            <label className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={gstApplicable}
                onChange={(e) => setGstApplicable(e.target.checked)}
                className="rounded border-[#94A3B8]"
              />
              Show 18% GST Split (CGST 9% + SGST 9%)
            </label>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invoice modal"
            className="rounded-md p-1.5 text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#0B1F3A] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Printable Isolated A4 Receipt Sheet */}
        <div
          ref={printableRef}
          data-testid="official-fee-receipt-sheet"
          className="ee-print-root max-h-[76vh] overflow-y-auto bg-white"
        >
          {/* Executive Deep Navy Institutional Header */}
          <div className="bg-[#0B1F3A] text-white px-6 py-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="rounded-lg bg-white p-1.5 shrink-0 shadow-xs">
                  <img
                    src="/images/empower-educare-logo.png"
                    alt="Empower Educare official logo"
                    className="h-14 w-14 object-contain"
                  />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold tracking-wide text-white leading-tight">
                    {EMPOWER_INSTITUTE_INVOICE_META.legalName}
                  </h3>
                  <p className="mt-0.5 text-[11px] font-medium text-[#FDBA74]">
                    {EMPOWER_INSTITUTE_INVOICE_META.tagline}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-200">
                    {EMPOWER_INSTITUTE_INVOICE_META.address} · Phone/WhatsApp:{' '}
                    <span className="font-semibold text-white font-mono">
                      {EMPOWER_INSTITUTE_INVOICE_META.phoneDisplay}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    Session:{' '}
                    <span className="font-semibold text-white">
                      {sessionLabel}
                    </span>{' '}
                    · SAC Code:{' '}
                    <span className="font-mono font-semibold text-white">
                      {EMPOWER_INSTITUTE_INVOICE_META.sacCode}
                    </span>{' '}
                    · {EMPOWER_INSTITUTE_INVOICE_META.website}
                  </p>
                </div>
              </div>

              <div className="sm:text-right shrink-0 space-y-1 border-t border-white/15 pt-3 sm:border-t-0 sm:pt-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#FDBA74]">
                  Official Fee Payment Receipt
                </p>
                <p className="font-mono text-sm font-bold text-white">
                  {receipt.receiptNumber}
                </p>
                <p className="font-mono text-xs text-slate-200">
                  Invoice: {invoiceNumber}
                </p>
                <p className="text-[11px] text-slate-300 tabular-nums">
                  {formatDateTime(receipt.paymentDate)}
                </p>
              </div>
            </div>

            {/* Institutional Accreditation Line (ISO 9001:2015 / IAF / MCA / MSME — strictly no NSDC) */}
            <div className="mt-3.5 pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[10px] tracking-wide">
              <p className="font-semibold text-[#FACC15]">
                ISO 9001:2015 Certified · IAF Accredited · MCA Registered · MSME
                (Udyam) Registered
              </p>
              <p className="font-mono font-bold uppercase text-emerald-300">
                Status: {paymentStatusLabel}
              </p>
            </div>
          </div>

          {/* Empower Educare Tri-Color Brand Accent Strip (Orange, Yellow, Green) */}
          <div className="grid grid-cols-3 h-1.5" aria-hidden="true">
            <div className="bg-[#F97316]" />
            <div className="bg-[#EAB308]" />
            <div className="bg-[#15803D]" />
          </div>

          <div className="p-6 space-y-5">
            {/* Voided / Replacement Notices */}
            {receipt.isVoided && (
              <div className="rounded-md border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-900">
                <p className="font-bold uppercase">
                  VOIDED RECEIPT
                  {receipt.supersededByReceiptNumber
                    ? ` — Superseded by ${receipt.supersededByReceiptNumber}`
                    : ''}
                </p>
                {receipt.voidReason && (
                  <p className="mt-0.5">Reason: {receipt.voidReason}</p>
                )}
              </div>
            )}

            {receipt.replacesReceiptNumber && (
              <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900">
                Correction Replacement for Voided Receipt{' '}
                <span className="font-mono">
                  {receipt.replacesReceiptNumber}
                </span>
              </div>
            )}

            {/* Two-Column Details: Student Details & Receipt Particulars */}
            <div className="ee-print-avoid-break grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-1.5 text-xs">
                <p className="border-b border-[#E2E8F0] pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                  Billed To (Student / Client)
                </p>
                <p className="pt-1 text-sm font-bold text-[#0B1F3A]">
                  {studentName}
                </p>
                <p className="text-[#334155]">
                  <span className="font-semibold text-[#475569]">
                    C/o Guardian:
                  </span>{' '}
                  {guardianName || 'On Record'}
                </p>
                <p className="text-[#334155] tabular-nums">
                  <span className="font-semibold text-[#475569]">
                    Registered Mobile:
                  </span>{' '}
                  {studentMobile || 'On Record'}
                </p>
                <p className="text-[#334155]">
                  <span className="font-semibold text-[#475569]">
                    Email Address:
                  </span>{' '}
                  {resolvedEmail || 'On Record'}
                </p>
                <p className="text-[#334155]">
                  <span className="font-semibold text-[#475569]">
                    Batch Name:
                  </span>{' '}
                  {resolvedBatchName || 'Assigned Academic Batch'}
                </p>
                <p className="text-[#334155]">
                  <span className="font-semibold text-[#475569]">Address:</span>{' '}
                  {studentAddress || 'Varanasi, Uttar Pradesh'}
                </p>
              </div>

              <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-1.5 text-xs">
                <p className="border-b border-[#E2E8F0] pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                  Invoice &amp; Payment Particulars
                </p>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-1">
                  <span className="text-[#64748B]">Admission / Enrol No.</span>
                  <span className="font-mono font-semibold text-[#0B1F3A] text-right">
                    {admissionNumber || 'Verified Enrollment'}
                  </span>

                  <span className="text-[#64748B]">Student ID</span>
                  <span className="font-mono font-semibold text-[#0B1F3A] text-right">
                    {receipt.studentCode}
                  </span>

                  <span className="text-[#64748B]">Course &amp; Code</span>
                  <span className="font-semibold text-[#0B1F3A] text-right">
                    {receipt.courseTitle}{' '}
                    <span className="font-mono text-[11px] text-[#174A85]">
                      ({resolvedCourseCode})
                    </span>
                  </span>

                  <span className="text-[#64748B]">Payment Plan Type</span>
                  <span className="font-semibold text-[#0B1F3A] text-right">
                    {installmentSummary.paymentPlanType}
                    {installmentSummary.isInstallmentPlan
                      ? ` (${installmentSummary.totalInstallments} Parts)`
                      : ''}
                  </span>

                  <span className="text-[#64748B]">Payment Mode</span>
                  <span className="font-semibold text-[#0B1F3A] text-right">
                    {paymentModeLabel} ({feeComponentLabel})
                  </span>

                  {receipt.transactionRef && (
                    <>
                      <span className="text-[#64748B]">UTR / Txn Ref ID</span>
                      <span className="font-mono font-semibold text-[#0B1F3A] text-right break-all">
                        {receipt.transactionRef}
                      </span>
                    </>
                  )}

                  {receipt.bankName && (
                    <>
                      <span className="text-[#64748B]">
                        Sender / Deposit Bank
                      </span>
                      <span className="font-medium text-[#0B1F3A] text-right">
                        {receipt.bankName}
                      </span>
                    </>
                  )}

                  {receipt.depositDate && (
                    <>
                      <span className="text-[#64748B]">Deposit Date</span>
                      <span className="font-mono font-medium text-[#0B1F3A] text-right">
                        {receipt.depositDate}
                      </span>
                    </>
                  )}

                  <span className="text-[#64748B]">Payment Status</span>
                  <span className="text-right">
                    <span
                      className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        receipt.isVoided
                          ? 'border-rose-200 bg-rose-50 text-rose-800'
                          : balanceDueInr <= 0
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-amber-200 bg-amber-50 text-amber-900'
                      }`}
                    >
                      {paymentStatusLabel}
                    </span>
                  </span>

                  <span className="text-[#64748B]">SAC Code</span>
                  <span className="font-mono font-semibold text-[#0B1F3A] text-right">
                    {EMPOWER_INSTITUTE_INVOICE_META.sacCode}
                  </span>
                </div>
              </div>
            </div>

            {/* Course & Fee Breakdown Table */}
            <div className="ee-print-avoid-break overflow-hidden rounded-lg border border-[#CBD5E1]">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-xs">
                <thead className="bg-[#0B1F3A] text-white">
                  <tr>
                    <th className="px-3.5 py-2.5 text-left font-semibold w-12">
                      #
                    </th>
                    <th className="px-3.5 py-2.5 text-left font-semibold">
                      Course &amp; Fee Breakdown Particulars
                    </th>
                    <th className="px-3.5 py-2.5 text-left font-semibold w-24">
                      SAC
                    </th>
                    <th className="px-3.5 py-2.5 text-right font-semibold w-36">
                      Amount (INR)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  <tr>
                    <td className="px-3.5 py-2.5 font-mono text-[#64748B]">
                      1
                    </td>
                    <td className="px-3.5 py-2.5 font-medium text-[#0B1F3A]">
                      Online Course Fee — {receipt.courseTitle}{' '}
                      <span className="font-mono text-[11px] text-[#64748B]">
                        [{resolvedCourseCode}]
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[#475569]">
                      {EMPOWER_INSTITUTE_INVOICE_META.sacCode}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-[#0B1F3A]">
                      {formatInrSymbol(onlineFeeInr)}
                    </td>
                  </tr>
                  {optionalClassroomOpted && optionalClassroomFeeInr > 0 && (
                    <tr>
                      <td className="px-3.5 py-2.5 font-mono text-[#64748B]">
                        2
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-[#0B1F3A]">
                        Optional Varanasi Classroom Practical Support Fee
                        (Separated)
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[#475569]">
                        {EMPOWER_INSTITUTE_INVOICE_META.sacCode}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-[#0B1F3A]">
                        {formatInrSymbol(optionalClassroomFeeInr)}
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="divide-y divide-[#E2E8F0] bg-[#F8FAFC]">
                  <tr>
                    <td
                      colSpan={3}
                      className="px-3.5 py-2 text-right text-[#475569]"
                    >
                      Total Course Fee (Gross)
                    </td>
                    <td className="px-3.5 py-2 text-right font-semibold tabular-nums text-[#0B1F3A]">
                      {formatInrSymbol(grossFeeInr)}
                    </td>
                  </tr>
                  <tr>
                    <td
                      colSpan={3}
                      className="px-3.5 py-2 text-right text-[#475569]"
                    >
                      Scholarship / Promo Discount
                    </td>
                    <td className="px-3.5 py-2 text-right font-semibold tabular-nums text-[#0B1F3A]">
                      {discountInr > 0
                        ? `− ${formatInrSymbol(discountInr)}`
                        : formatInrSymbol(0)}
                    </td>
                  </tr>
                  {gstApplicable ? (
                    <>
                      <tr>
                        <td
                          colSpan={3}
                          className="px-3.5 py-2 text-right text-[#475569]"
                        >
                          Taxable Value (Excl. {gstRatePercent}% GST)
                        </td>
                        <td className="px-3.5 py-2 text-right tabular-nums text-[#0B1F3A]">
                          ₹
                          {taxableValue.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                      <tr>
                        <td
                          colSpan={3}
                          className="px-3.5 py-2 text-right text-[#475569]"
                        >
                          CGST (9%) + SGST (9%)
                        </td>
                        <td className="px-3.5 py-2 text-right tabular-nums text-[#0B1F3A]">
                          ₹
                          {halfGstAmount.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}{' '}
                          + ₹
                          {halfGstAmount.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    </>
                  ) : (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-3.5 py-2 text-right text-[#475569]"
                      >
                        Tax / GST Treatment
                      </td>
                      <td className="px-3.5 py-2 text-right text-[11px] font-medium text-[#174A85]">
                        Exempt — Educational Receipt
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td
                      colSpan={3}
                      className="px-3.5 py-2 text-right font-bold text-[#0B1F3A]"
                    >
                      Net Payable Fee
                    </td>
                    <td className="px-3.5 py-2 text-right font-bold tabular-nums text-[#0B1F3A]">
                      {formatInrSymbol(netPayableInr)}
                    </td>
                  </tr>
                  <tr className="bg-emerald-50">
                    <td
                      colSpan={3}
                      className="px-3.5 py-2.5 text-right text-xs font-bold uppercase tracking-wide text-emerald-900"
                    >
                      Amount Paid in This Transaction
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-base font-extrabold tabular-nums text-[#15803D]">
                      {formatInrSymbol(receipt.amountInr)}
                    </td>
                  </tr>
                  <tr>
                    <td
                      colSpan={3}
                      className="px-3.5 py-2 text-right font-semibold text-[#334155]"
                    >
                      Total Paid Till Date
                    </td>
                    <td className="px-3.5 py-2 text-right font-bold tabular-nums text-[#15803D]">
                      {formatInrSymbol(totalPaidToDateInr)}
                    </td>
                  </tr>
                  <tr className={balanceDueInr > 0 ? 'bg-orange-50' : 'bg-white'}>
                    <td
                      colSpan={3}
                      className="px-3.5 py-2 text-right font-bold text-[#0B1F3A]"
                    >
                      Balance Due (INR)
                    </td>
                    <td
                      className={`px-3.5 py-2 text-right font-extrabold tabular-nums ${
                        balanceDueInr > 0 ? 'text-[#C2410C]' : 'text-[#15803D]'
                      }`}
                    >
                      {formatInrSymbol(Math.max(0, balanceDueInr))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Installment Plan & Schedule Details Section (when applicable) */}
            {installmentSummary.isInstallmentPlan && (
              <section
                data-testid="receipt-installment-section"
                className="ee-print-avoid-break rounded-lg border border-[#FDBA74] bg-[#FFF7ED]/50 overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FED7AA] bg-[#FFF7ED] px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <CalendarClock
                      className="h-4 w-4 text-[#EA580C]"
                      aria-hidden="true"
                    />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#9A3412]">
                      Installment Plan &amp; Schedule Details
                    </h4>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#0B1F3A]">
                    {installmentSummary.currentInstallmentLabel ??
                      `${installmentSummary.totalInstallments} Installments`}
                  </span>
                </div>

                {/* Key Current Installment Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 px-4 py-3 text-xs border-b border-[#FED7AA]/70 bg-white">
                  <div>
                    <p className="text-[11px] text-[#64748B]">
                      Total Installments
                    </p>
                    <p className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                      {installmentSummary.totalInstallments} Installments
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#64748B]">
                      Current Installment
                    </p>
                    <p className="font-semibold text-[#174A85]">
                      {installmentSummary.currentInstallmentLabel ?? '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#64748B]">
                      Due Date vs Paid Date
                    </p>
                    <p className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
                      {installmentSummary.dueDate ?? '—'} /{' '}
                      {installmentSummary.paidDate ??
                        receipt.paymentDate.slice(0, 10)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#64748B]">
                      Paid Towards This Installment
                    </p>
                    <p className="font-mono font-bold text-[#15803D] tabular-nums">
                      {formatInrSymbol(
                        installmentSummary.amountPaidTowardsInstallmentInr
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#64748B]">
                      Remaining in Current Installment
                    </p>
                    <p
                      className={`font-mono font-bold tabular-nums ${
                        installmentSummary.remainingInCurrentInstallmentInr > 0
                          ? 'text-[#C2410C]'
                          : 'text-[#15803D]'
                      }`}
                    >
                      {formatInrSymbol(
                        installmentSummary.remainingInCurrentInstallmentInr
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#64748B]">
                      Next Upcoming Due Date &amp; Amount
                    </p>
                    <p className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                      {installmentSummary.nextDueDate
                        ? `${installmentSummary.nextDueDate} (${formatInrSymbol(installmentSummary.nextDueAmountInr)})`
                        : 'All Installments Settled'}
                    </p>
                  </div>
                </div>

                {/* Complete Installment Schedule Table */}
                {installmentSummary.schedule.length > 0 && (
                  <div className="overflow-x-auto bg-white">
                    <table className="min-w-full divide-y divide-[#E2E8F0] text-xs">
                      <thead className="bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                        <tr>
                          <th className="px-3.5 py-2 text-left">Installment</th>
                          <th className="px-3.5 py-2 text-left">Due Date</th>
                          <th className="px-3.5 py-2 text-left">Paid Date</th>
                          <th className="px-3.5 py-2 text-right">Scheduled</th>
                          <th className="px-3.5 py-2 text-right">Paid</th>
                          <th className="px-3.5 py-2 text-right">Remaining</th>
                          <th className="px-3.5 py-2 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {installmentSummary.schedule.map((item) => {
                          const isCurrent =
                            item.installmentNumber ===
                            installmentSummary.currentInstallmentNumber;
                          return (
                            <tr
                              key={item.installmentNumber}
                              className={isCurrent ? 'bg-[#FFF7ED]/70' : ''}
                            >
                              <td className="px-3.5 py-2 font-semibold text-[#0B1F3A]">
                                {item.label}
                              </td>
                              <td className="px-3.5 py-2 font-mono tabular-nums text-[#334155]">
                                {item.dueDate}
                              </td>
                              <td className="px-3.5 py-2 font-mono tabular-nums text-[#475569]">
                                {item.paidDate ?? '—'}
                              </td>
                              <td className="px-3.5 py-2 text-right font-mono tabular-nums text-[#0B1F3A]">
                                {formatInrSymbol(item.amountInr)}
                              </td>
                              <td className="px-3.5 py-2 text-right font-mono tabular-nums text-[#15803D]">
                                {formatInrSymbol(item.paidAmountInr)}
                              </td>
                              <td
                                className={`px-3.5 py-2 text-right font-mono tabular-nums ${
                                  item.remainingAmountInr > 0
                                    ? 'text-[#C2410C] font-semibold'
                                    : 'text-[#64748B]'
                                }`}
                              >
                                {formatInrSymbol(item.remainingAmountInr)}
                              </td>
                              <td
                                className={`px-3.5 py-2 text-right text-[11px] uppercase ${getInstallmentStatusTextClass(item.status)}`}
                              >
                                {formatEnumLabel(item.status)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* Amount in Words */}
            <div className="ee-print-avoid-break rounded-lg border border-[#174A85]/20 bg-[#F0F7FF] px-4 py-3 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#174A85]">
                Amount Paid in Words
              </p>
              <p className="mt-0.5 font-bold text-[#0B1F3A]">{amountInWords}</p>
            </div>

            {receipt.remarks && (
              <p className="text-xs text-[#475569]">
                <span className="font-semibold text-[#0B1F3A]">Remarks:</span>{' '}
                {receipt.remarks}
              </p>
            )}

            {/* Verification QR Code, Official Terms & Authorized Signatory */}
            <div className="ee-print-avoid-break grid grid-cols-1 gap-4 border-t border-[#CBD5E1] pt-4 sm:grid-cols-12 items-start">
              {/* QR Verification Column */}
              <div className="sm:col-span-3 flex flex-col items-start sm:items-center text-left sm:text-center">
                <div className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 shadow-2xs">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`Receipt verification QR code for ${receipt.receiptNumber}`}
                      className="h-20 w-20 object-contain"
                    />
                  ) : (
                    <div
                      aria-label="Receipt Verification QR Placeholder"
                      className="h-20 w-20 flex flex-col items-center justify-center bg-[#F8FAFC] text-[#174A85]"
                    >
                      <QrCode className="h-8 w-8" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <p className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-[#174A85]">
                  Receipt Verification
                </p>
                <p
                  data-testid="receipt-verification-code"
                  className="font-mono text-[10px] font-semibold text-[#0B1F3A]"
                >
                  {verificationCode}
                </p>
              </div>

              {/* Institutional Terms & Audit Stamp */}
              <div className="sm:col-span-5 space-y-1.5 text-[11px] text-[#475569]">
                <p className="font-bold uppercase tracking-wider text-[#0B1F3A]">
                  Official Terms &amp; Computer-Generated Notice
                </p>
                <p>
                  1. Computer-generated official fee receipt issued by Empower
                  Educare India Pvt. Ltd. Online Course Fee and Optional
                  Varanasi Classroom Fee are billed separately.
                </p>
                <p>
                  2. Fees once paid are non-refundable except as governed by
                  official institute refund &amp; academic policy; all disputes
                  are subject to Varanasi jurisdiction.
                </p>
                <p className="font-mono text-[10px] text-[#64748B] pt-1">
                  Audit Stamp: {receipt.receiptNumber} · Recorded by:{' '}
                  {recordedByLabel} · {formatDateTime(receipt.paymentDate)}
                </p>
              </div>

              {/* Authorized Signatory */}
              <div className="sm:col-span-4 flex flex-col justify-between sm:text-right">
                <p className="text-xs font-bold text-[#0B1F3A]">
                  {EMPOWER_INSTITUTE_INVOICE_META.signatoryOrg}
                </p>
                <div className="mt-9 border-t border-dashed border-[#94A3B8] pt-1.5 sm:ml-auto sm:w-48">
                  <p className="text-xs font-bold text-[#0B1F3A]">
                    {EMPOWER_INSTITUTE_INVOICE_META.signatoryName}
                  </p>
                  <p className="text-[11px] text-[#475569]">
                    {EMPOWER_INSTITUTE_INVOICE_META.signatoryTitle}
                  </p>
                  <p className="text-[10px] text-[#64748B]">
                    Authorized Signatory
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Action Footer (Excluded from Print) */}
        <div className="no-print border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 space-y-2">
          {pdfFeedback && (
            <div
              role="status"
              className="flex items-center gap-1.5 text-xs font-medium text-emerald-800"
            >
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{pdfFeedback}</span>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <a
              href={whatsAppShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Send Receipt via WhatsApp
            </a>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => void handleSavePdf()}
                disabled={savingPdf}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#F97316] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {savingPdf ? 'Saving PDF…' : 'Save PDF'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export const OfficialFeeReceiptModal = CourseFeeInvoiceModal;

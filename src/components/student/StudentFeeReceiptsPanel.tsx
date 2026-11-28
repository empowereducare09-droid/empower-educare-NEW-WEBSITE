import {
  AlertCircle,
  CalendarClock,
  CreditCard,
  Download,
  IndianRupee,
  MessageCircle,
  Printer,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type {
  FeePaymentReceiptDto,
  Student360Dto,
} from '../../admin/types';
import { formatDateTime } from '../../admin/utils/formatters';
import {
  studentPortalService,
  StudentPortalApiError,
} from '../../services/studentPortalService';
import {
  buildReceiptVerificationUrl,
  computeReceiptVerificationCode,
  deriveInstallmentSummaryFromFeePlan,
  resolveCourseCodeForReceipt,
} from '../../utils/feeReceiptBuilder';
import {
  buildWhatsAppReceiptShareUrl,
  deriveAcademicSession,
  deriveInvoiceReference,
  exportCourseFeeInvoicePdf,
} from '../../utils/pdfExport';
import { CourseFeeInvoiceModal } from '../finance/CourseFeeInvoiceModal';

export interface StudentFeeReceiptsPanelProps {
  readonly navigate: (path: string) => void;
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

function formatEnumLabel(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

export function StudentFeeReceiptsPanel({
  navigate,
}: StudentFeeReceiptsPanelProps) {
  const [ledger, setLedger] = useState<Student360Dto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeInvoice, setActiveInvoice] =
    useState<FeePaymentReceiptDto | null>(null);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await studentPortalService.getFeeLedger();
      setLedger(data);
    } catch (err) {
      setError(
        err instanceof StudentPortalApiError
          ? err.message
          : 'Unable to load your fee plans and official receipts right now.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLedger();
  }, [loadLedger]);

  const handleQuickPdf = async (receipt: FeePaymentReceiptDto) => {
    if (!ledger) return;
    const plan =
      ledger.feePlans.find((fp) => fp.id === receipt.feePlanId) ?? null;
    const enrollment =
      (plan
        ? ledger.enrollments.find((e) => e.id === plan.enrollmentId)
        : null) ??
      ledger.enrollments[0] ??
      null;
    const onlineFeeInr = plan?.onlineFeeInr ?? receipt.amountInr;
    const optionalClassroomOpted = plan?.optionalClassroomOpted ?? false;
    const optionalClassroomFeeInr = plan?.optionalClassroomFeeInr ?? 0;
    const grossFeeInr =
      plan?.grossFeeInr ??
      onlineFeeInr + (optionalClassroomOpted ? optionalClassroomFeeInr : 0);
    const balanceDueInr = plan?.balanceDueInr ?? 0;
    const installmentSummary = deriveInstallmentSummaryFromFeePlan(
      plan,
      receipt
    );
    const paymentStatusLabel = receipt.isVoided
      ? 'VOIDED / REVERSED'
      : balanceDueInr === 0
        ? 'PAID IN FULL'
        : installmentSummary.isInstallmentPlan
          ? 'INSTALLMENT PAID'
          : 'PARTIALLY PAID';
    const verificationCode = computeReceiptVerificationCode(
      receipt.receiptNumber,
      ledger.student.studentCode,
      receipt.amountInr
    );
    const verificationUrl = buildReceiptVerificationUrl(
      receipt.receiptNumber,
      verificationCode
    );
    const courseCode = resolveCourseCodeForReceipt(
      receipt.courseTitle,
      plan?.courseId ?? enrollment?.courseId ?? null
    );

    try {
      await exportCourseFeeInvoicePdf({
        invoiceNumber: deriveInvoiceReference(receipt.receiptNumber),
        receiptNumber: receipt.receiptNumber,
        paymentDateIso: receipt.paymentDate,
        sessionLabel: deriveAcademicSession(receipt.paymentDate),
        studentName: ledger.student.fullName,
        studentCode: ledger.student.studentCode,
        guardianName: ledger.profile.guardianName,
        studentMobile: ledger.student.mobile,
        studentEmail: ledger.student.email,
        batchName: enrollment?.batchCode ?? null,
        studentAddress: ledger.profile.address ?? ledger.student.cityOrArea,
        admissionNumber:
          enrollment?.admissionNumber ?? plan?.enrollmentCode ?? null,
        courseTitle: receipt.courseTitle,
        courseCode,
        paymentPlanType: installmentSummary.paymentPlanType,
        feeComponentLabel: formatEnumLabel(receipt.feeComponent),
        paymentModeLabel: formatEnumLabel(receipt.paymentMode),
        transactionRef: receipt.transactionRef,
        bankName: receipt.bankName,
        depositDate: receipt.depositDate,
        paymentStatusLabel,
        onlineFeeInr,
        optionalClassroomOpted,
        optionalClassroomFeeInr,
        grossFeeInr,
        discountInr: plan?.discountInr ?? 0,
        netPayableInr: plan?.netPayableInr ?? receipt.amountInr,
        amountPaidThisReceiptInr: receipt.amountInr,
        totalPaidToDateInr: plan?.paidAmountInr ?? receipt.amountInr,
        balanceDueInr,
        gstApplicable: false,
        recordedByLabel: receipt.recordedByLabel ?? 'Accounts Office',
        isVoided: receipt.isVoided,
        voidReason: receipt.voidReason,
        remarks: receipt.remarks,
        verificationCode,
        verificationUrl,
        installmentSummary,
      });
      setPdfNotice(
        `Saved paperless receipt PDF: EmpowerEducare_Invoice_${receipt.receiptNumber}.pdf`
      );
      window.setTimeout(() => setPdfNotice(null), 4000);
    } catch {
      setActiveInvoice(receipt);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#0B1F3A]">
            My Fees, Installment Schedule &amp; Official Receipts
          </h2>
          <p className="text-xs text-[#64748B]">
            View your fee breakdown, installment schedule, balance due, and
            print or download verified A4 Official Fee Receipt PDFs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadLedger()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => navigate('/pay-now')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#EA580C] cursor-pointer whitespace-nowrap"
          >
            <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
            Pay Fees Online
          </button>
        </div>
      </div>

      {pdfNotice && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900"
        >
          {pdfNotice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
          Loading your official fee ledger and receipts…
        </div>
      ) : ledger ? (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Total Net Payable
              </p>
              <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#0B1F3A]">
                {formatInr(ledger.student.totalNetPayableInr)}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Total Paid
              </p>
              <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-emerald-700">
                {formatInr(ledger.student.totalPaidInr)}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Balance Due
              </p>
              <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#C2410C]">
                {formatInr(ledger.student.totalBalanceDueInr)}
              </p>
            </div>
          </div>

          {/* Official Receipts Ledger */}
          <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Official Course Fee Receipts ({ledger.receipts.length})
                </h3>
              </div>
              <span className="font-mono text-xs text-[#64748B]">
                {ledger.student.studentCode}
              </span>
            </div>

            {ledger.receipts.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                No official fee receipts have been recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {ledger.receipts.map((rcp) => {
                  const matchingPlan =
                    ledger.feePlans.find((fp) => fp.id === rcp.feePlanId) ??
                    null;
                  const instSummary = deriveInstallmentSummaryFromFeePlan(
                    matchingPlan,
                    rcp
                  );
                  return (
                    <div
                      key={rcp.id}
                      className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-mono text-xs font-bold text-[#174A85]">
                            {rcp.receiptNumber}
                          </p>
                          {instSummary.isInstallmentPlan &&
                            instSummary.currentInstallmentLabel && (
                              <span className="text-[11px] font-semibold text-[#C2410C]">
                                · {instSummary.currentInstallmentLabel}
                              </span>
                            )}
                        </div>
                        <p className="text-sm font-semibold text-[#0B1F3A]">
                          {rcp.courseTitle}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {formatEnumLabel(rcp.paymentMode)} ·{' '}
                          {formatEnumLabel(rcp.feeComponent)} ·{' '}
                          {formatDateTime(rcp.paymentDate)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="mr-2 font-mono text-base font-bold tabular-nums text-emerald-700">
                          {formatInr(rcp.amountInr)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveInvoice(rcp)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                        >
                          <Printer
                            className="h-3.5 w-3.5 text-[#174A85]"
                            aria-hidden="true"
                          />
                          View / Print Receipt
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleQuickPdf(rcp)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#F97316]/40 bg-[#FFF7ED] px-3 py-1.5 text-xs font-semibold text-[#C2410C] hover:bg-[#FFEDD5] cursor-pointer whitespace-nowrap"
                        >
                          <Download
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Download PDF
                        </button>
                        <a
                          href={buildWhatsAppReceiptShareUrl({
                            studentMobile: ledger.student.mobile,
                            receiptNumber: rcp.receiptNumber,
                            studentName: ledger.student.fullName,
                            studentCode: ledger.student.studentCode,
                            courseTitle: rcp.courseTitle,
                            amountPaidInr: rcp.amountInr,
                            balanceDueInr: matchingPlan?.balanceDueInr ?? 0,
                            paymentModeLabel: formatEnumLabel(rcp.paymentMode),
                            paymentDateIso: rcp.paymentDate,
                            transactionRef: rcp.transactionRef,
                            isVoided: rcp.isVoided,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap"
                        >
                          <MessageCircle
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          WhatsApp
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Fee Plans & Installment Schedules Breakdown */}
          {ledger.feePlans.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <IndianRupee
                  className="h-4 w-4 text-[#174A85]"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Enrolled Course Fee Plans &amp; Installment Schedules (
                  {ledger.feePlans.length})
                </h3>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {ledger.feePlans.map((plan) => {
                  const sortedInst = [...plan.installments].sort(
                    (a, b) => a.installmentNumber - b.installmentNumber
                  );
                  const nextPending = sortedInst.find(
                    (i) => i.amountInr > i.paidAmountInr
                  );
                  return (
                    <div
                      key={plan.id}
                      className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#0B1F3A]">
                            {plan.courseTitle}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            Online Fee: {formatInr(plan.onlineFeeInr)}
                            {plan.optionalClassroomOpted
                              ? ` + Optional Classroom: ${formatInr(plan.optionalClassroomFeeInr)}`
                              : ' (Online Only)'}
                            {plan.discountInr > 0
                              ? ` − Discount: ${formatInr(plan.discountInr)}`
                              : ''}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold text-[#174A85]">
                          {formatEnumLabel(plan.status)}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-4 border-t border-[#E2E8F0] pt-2.5 text-xs tabular-nums">
                        <span className="font-semibold text-[#0B1F3A]">
                          Net: {formatInr(plan.netPayableInr)}
                        </span>
                        <span className="font-semibold text-emerald-700">
                          Paid: {formatInr(plan.paidAmountInr)}
                        </span>
                        <span className="font-semibold text-[#C2410C]">
                          Due: {formatInr(plan.balanceDueInr)}
                        </span>
                      </div>

                      {sortedInst.length > 0 && (
                        <div className="border-t border-[#E2E8F0] pt-2.5 space-y-2">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="inline-flex items-center gap-1 font-bold text-[#9A3412]">
                              <CalendarClock
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Installment Plan ({sortedInst.length} Parts)
                            </span>
                            {nextPending ? (
                              <span className="font-mono font-semibold text-[#C2410C] tabular-nums">
                                Next Due: {nextPending.dueDate} (
                                {formatInr(
                                  Math.max(
                                    0,
                                    nextPending.amountInr -
                                      nextPending.paidAmountInr
                                  )
                                )}
                                )
                              </span>
                            ) : (
                              <span className="font-semibold text-emerald-700">
                                All Installments Paid
                              </span>
                            )}
                          </div>

                          <div className="divide-y divide-[#F1F5F9] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[11px]">
                            {sortedInst.map((inst) => (
                              <div
                                key={inst.id}
                                className="flex items-center justify-between gap-2 px-3 py-1.5 tabular-nums"
                              >
                                <span className="font-medium text-[#0B1F3A]">
                                  Installment {inst.installmentNumber} of{' '}
                                  {sortedInst.length} · Due {inst.dueDate}
                                </span>
                                <span className="font-mono">
                                  {formatInr(inst.paidAmountInr)} /{' '}
                                  {formatInr(inst.amountInr)}{' '}
                                  <strong
                                    className={
                                      inst.status === 'PAID'
                                        ? 'text-emerald-700'
                                        : 'text-[#C2410C]'
                                    }
                                  >
                                    ({formatEnumLabel(inst.status)})
                                  </strong>
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      ) : null}

      {activeInvoice && ledger && (() => {
        const matchedPlan =
          ledger.feePlans.find((fp) => fp.id === activeInvoice.feePlanId) ??
          null;
        const matchedEnrollment =
          (matchedPlan
            ? ledger.enrollments.find((e) => e.id === matchedPlan.enrollmentId)
            : null) ??
          ledger.enrollments[0] ??
          null;
        return (
          <CourseFeeInvoiceModal
            receipt={activeInvoice}
            feePlan={matchedPlan}
            student={ledger.student}
            studentEmail={ledger.student.email}
            batchName={matchedEnrollment?.batchCode ?? null}
            allowAdminLookup={false}
            onClose={() => setActiveInvoice(null)}
          />
        );
      })()}
    </div>
  );
}

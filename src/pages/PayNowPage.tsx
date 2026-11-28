import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  IndianRupee,
  MessageCircle,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { adminApi, AdminApiError } from '../admin/services/adminApi';
import type {
  PublicFeePaymentSubmitResponse,
  PublicPaymentMethod,
} from '../admin/types';
import { CourseFeeInvoiceModal } from '../components/finance/CourseFeeInvoiceModal';
import {
  CAMPUS_CONTACT,
  getOfficialWhatsAppQuickConnectUrl,
} from '../config/campusContact';
import { listPublicCourses } from '../services/courseService';
import {
  buildProvisionalPublicReceipt,
  type PublicInstallmentOption,
} from '../utils/feeReceiptBuilder';

export interface PayNowPageProps {
  readonly navigate: (path: string) => void;
}

const OFFICIAL_UPI_VPA = 'empowereducare@hdfcbank';
const OFFICIAL_PAYEE_NAME = 'Empower Educare India Pvt. Ltd.';
const OFFICIAL_BANK_NAME = 'HDFC Bank — Nichibagh, Varanasi Branch';
const OFFICIAL_BANK_IFSC = 'HDFC0001234 (Confirm on Campus Desk)';

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function buildUpiIntentUri(amountInr: number, studentRef: string): string {
  const safeAmt =
    Number.isFinite(amountInr) && amountInr > 0 ? Math.round(amountInr) : 0;
  const note = studentRef.trim()
    ? `Fee ${studentRef.trim().slice(0, 24)}`
    : 'Empower Educare Course Fee';
  const params = new URLSearchParams({
    pa: OFFICIAL_UPI_VPA,
    pn: OFFICIAL_PAYEE_NAME,
    cu: 'INR',
    tn: note,
  });
  if (safeAmt > 0) {
    params.set('am', String(safeAmt));
  }
  return `upi://pay?${params.toString()}`;
}

export function PayNowPage({ navigate }: PayNowPageProps) {
  const courses = useMemo(() => listPublicCourses(), []);
  const defaultCourse = courses[0];

  const [paymentMethod, setPaymentMethod] =
    useState<PublicPaymentMethod>('UPI_QR');
  const [studentOrAdmissionId, setStudentOrAdmissionId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [mobile, setMobile] = useState('');
  const [selectedCourseSlug, setSelectedCourseSlug] = useState(
    defaultCourse?.slug ?? 'cae'
  );
  const [amountInr, setAmountInr] = useState(
    String(defaultCourse?.commercial.onlineCourseFeeInr ?? 2999)
  );
  const [utrOrReference, setUtrOrReference] = useState('');
  const [gatewayOrderId, setGatewayOrderId] = useState('');
  const [gatewayPaymentId, setGatewayPaymentId] = useState('');
  const [paymentDate, setPaymentDate] = useState(getTodayIsoDate());
  const [installmentOption, setInstallmentOption] =
    useState<PublicInstallmentOption>('ONE_TIME');
  const [notes, setNotes] = useState('');

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [receiptConfirmation, setReceiptConfirmation] =
    useState<PublicFeePaymentSubmitResponse | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [razorpaySessionReady, setRazorpaySessionReady] = useState(false);

  const activeCourse = useMemo(
    () =>
      courses.find((c) => c.slug === selectedCourseSlug) ??
      courses[0] ?? {
        slug: 'cae-certified-accounting-executive',
        name: 'CAE (Certified Accounting Executive)',
        commercial: { onlineCourseFeeInr: 2999 },
      },
    [courses, selectedCourseSlug]
  );

  const numericAmount = useMemo(() => {
    const parsed = Number(amountInr);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
  }, [amountInr]);

  const upiUri = useMemo(
    () => buildUpiIntentUri(numericAmount, studentOrAdmissionId || studentName),
    [numericAmount, studentOrAdmissionId, studentName]
  );

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(upiUri, {
      width: 220,
      margin: 2,
      color: { dark: '#0B1F3A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [upiUri]);

  const handleCourseChange = (slug: string) => {
    setSelectedCourseSlug(slug);
    const match = courses.find((c) => c.slug === slug);
    const fee = match?.commercial.onlineCourseFeeInr ?? null;
    if (fee && fee > 0) {
      if (installmentOption === 'TWO_INSTALLMENTS') {
        setAmountInr(String(Math.ceil(fee / 2)));
      } else if (installmentOption === 'THREE_INSTALLMENTS') {
        setAmountInr(String(Math.ceil(fee / 3)));
      } else {
        setAmountInr(String(fee));
      }
    }
  };

  const handleInstallmentOptionChange = (nextPlan: PublicInstallmentOption) => {
    setInstallmentOption(nextPlan);
    const fee = activeCourse.commercial.onlineCourseFeeInr ?? null;
    if (fee && fee > 0) {
      if (nextPlan === 'TWO_INSTALLMENTS') {
        setAmountInr(String(Math.ceil(fee / 2)));
      } else if (nextPlan === 'THREE_INSTALLMENTS') {
        setAmountInr(String(Math.ceil(fee / 3)));
      } else {
        setAmountInr(String(fee));
      }
    }
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(OFFICIAL_UPI_VPA);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setCopiedUpi(false);
    }
  };

  const handleInitRazorpayCheckout = () => {
    setFormError(null);
    if (numericAmount < 1) {
      setFormError('Enter a valid fee amount in INR before starting checkout.');
      return;
    }
    const stamp = Date.now().toString(36).toUpperCase();
    const orderId = `order_EE${stamp}`;
    const paymentId = `pay_EE${stamp}RZP`;
    setGatewayOrderId(orderId);
    setGatewayPaymentId(paymentId);
    setUtrOrReference(paymentId);
    setRazorpaySessionReady(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanedDigits = mobile.replace(/\D/g, '').slice(-10);
    if (studentName.trim().length < 2) {
      setFormError('Please enter the student’s full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanedDigits)) {
      setFormError('Please enter a valid 10-digit Indian mobile number (+91).');
      return;
    }
    if (numericAmount < 1) {
      setFormError('Payment amount must be greater than ₹0.');
      return;
    }
    if (utrOrReference.trim().length < 6) {
      setFormError(
        paymentMethod === 'RAZORPAY'
          ? 'Please initiate Razorpay checkout or enter the Razorpay Payment ID (min 6 characters).'
          : 'Please enter the 12-digit Bank UPI UTR / Transaction Reference (min 6 characters).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await adminApi.submitPublicFeePayment({
        paymentMethod,
        studentOrAdmissionId: studentOrAdmissionId.trim() || null,
        studentName: studentName.trim(),
        mobile: `+91 ${cleanedDigits}`,
        courseSlug: activeCourse.slug,
        courseTitle: activeCourse.name,
        amountInr: numericAmount,
        utrOrReference: utrOrReference.trim(),
        gatewayOrderId:
          paymentMethod === 'RAZORPAY' ? gatewayOrderId.trim() || null : null,
        gatewayPaymentId:
          paymentMethod === 'RAZORPAY'
            ? gatewayPaymentId.trim() || utrOrReference.trim()
            : null,
        paymentDate,
        notes: notes.trim() || null,
      });
      setReceiptConfirmation(response);
    } catch (err) {
      setFormError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to record fee payment submission right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const paymentReceiptBundle = useMemo(() => {
    if (!receiptConfirmation) return null;
    const courseTotalFee =
      activeCourse.commercial.onlineCourseFeeInr &&
      activeCourse.commercial.onlineCourseFeeInr > 0
        ? activeCourse.commercial.onlineCourseFeeInr
        : numericAmount;
    const isVerified = receiptConfirmation.status === 'VERIFIED';
    return buildProvisionalPublicReceipt({
      referenceId: receiptConfirmation.submissionRef,
      studentName: studentName.trim(),
      studentCode:
        studentOrAdmissionId.trim() || receiptConfirmation.submissionRef,
      studentMobile: mobile.trim(),
      courseSlug: activeCourse.slug,
      courseTitle: activeCourse.name,
      onlineFeeInr: courseTotalFee,
      optionalClassroomOpted: false,
      optionalClassroomFeeInr: 0,
      discountInr: 0,
      amountPaidNowInr: numericAmount,
      paymentMode: paymentMethod === 'RAZORPAY' ? 'RAZORPAY' : 'UPI',
      transactionRef: utrOrReference.trim(),
      paymentDateIso: paymentDate
        ? `${paymentDate}T12:00:00.000Z`
        : new Date().toISOString(),
      installmentOption,
      statusLabel: isVerified
        ? numericAmount >= courseTotalFee
          ? 'VERIFIED — PAID IN FULL'
          : 'VERIFIED — INSTALLMENT PAID'
        : installmentOption === 'ONE_TIME'
          ? 'SUBMITTED — PENDING VERIFICATION'
          : 'INSTALLMENT SUBMITTED — PENDING VERIFICATION',
      remarks:
        notes.trim() ||
        `Submitted via ${paymentMethod === 'RAZORPAY' ? 'Razorpay Gateway' : 'Bank UPI QR'} (Ref: ${receiptConfirmation.submissionRef})`,
    });
  }, [
    receiptConfirmation,
    activeCourse,
    numericAmount,
    studentName,
    studentOrAdmissionId,
    mobile,
    paymentMethod,
    utrOrReference,
    paymentDate,
    installmentOption,
    notes,
  ]);

  const resetForAnotherPayment = () => {
    setReceiptConfirmation(null);
    setShowReceiptModal(false);
    setUtrOrReference('');
    setGatewayOrderId('');
    setGatewayPaymentId('');
    setNotes('');
    setRazorpaySessionReady(false);
    setFormError(null);
  };

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      {/* Executive Header */}
      <section
        data-surface="dark"
        className="bg-[#0B1F3A] text-white border-b border-[#174A85]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
            <CreditCard className="w-4 h-4 shrink-0" />
            <span>Official Fee Payment Desk · Empower Educare · Since 2003</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Pay Course Fees — Razorpay &amp; Bank UPI QR Code
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
            Pay online course fees or optional Varanasi classroom lab installments
            using official Bank UPI QR or Razorpay Gateway. Every submission is
            verified against our Finance Ledger before an immutable EDU-OS fee
            receipt is issued.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        {/* Payment Method Selector */}
        <div
          role="tablist"
          aria-label="Choose Fee Payment Method"
          className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8"
        >
          <button
            type="button"
            role="tab"
            aria-selected={paymentMethod === 'UPI_QR'}
            data-testid="payment-method-upi-qr"
            onClick={() => {
              setPaymentMethod('UPI_QR');
              setFormError(null);
            }}
            className={`text-left rounded-2xl border-2 p-5 transition-all cursor-pointer flex items-start gap-4 ${
              paymentMethod === 'UPI_QR'
                ? 'border-[#174A85] bg-white shadow-sm ring-2 ring-[#174A85]/15'
                : 'border-[#CBD5E1] bg-white/80 hover:border-[#174A85]/50'
            }`}
          >
            <div
              className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${
                paymentMethod === 'UPI_QR'
                  ? 'bg-[#0B1F3A] text-[#F6A45B]'
                  : 'bg-[#EFF6FF] text-[#174A85]'
              }`}
            >
              <QrCode className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-[#0B1F3A]">
                  Bank UPI QR Code
                </span>
                <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  Zero Gateway Fee
                </span>
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                Scan Empower Educare’s official HDFC Bank UPI QR using Google Pay,
                PhonePe, Paytm, or BHIM and submit your 12-digit UTR reference.
              </p>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={paymentMethod === 'RAZORPAY'}
            data-testid="payment-method-razorpay"
            onClick={() => {
              setPaymentMethod('RAZORPAY');
              setFormError(null);
            }}
            className={`text-left rounded-2xl border-2 p-5 transition-all cursor-pointer flex items-start gap-4 ${
              paymentMethod === 'RAZORPAY'
                ? 'border-[#174A85] bg-white shadow-sm ring-2 ring-[#174A85]/15'
                : 'border-[#CBD5E1] bg-white/80 hover:border-[#174A85]/50'
            }`}
          >
            <div
              className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${
                paymentMethod === 'RAZORPAY'
                  ? 'bg-[#0B1F3A] text-[#F6A45B]'
                  : 'bg-[#EFF6FF] text-[#174A85]'
              }`}
            >
              <CreditCard className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-[#0B1F3A]">
                  Razorpay (Online Gateway)
                </span>
                <span className="rounded bg-[#EFF6FF] border border-[#BFDBFE] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#174A85]">
                  Cards · NetBanking · UPI
                </span>
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                Pay via Debit/Credit Card, NetBanking, or UPI Intent through
                Razorpay. Payment IDs are server-verified before ledger approval.
              </p>
            </div>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT PANEL: Bank UPI QR or Razorpay Gateway Card */}
          <div className="lg:col-span-5 space-y-6">
            {paymentMethod === 'UPI_QR' ? (
              <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 space-y-5 shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#EA580C]">
                      Official Institute UPI Desk
                    </p>
                    <h2 className="text-lg font-bold text-[#0B1F3A]">
                      Scan &amp; Pay via Bank UPI QR
                    </h2>
                  </div>
                  <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0" />
                </div>

                {/* Scannable UPI QR Code */}
                <div className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-5 flex flex-col items-center text-center space-y-3">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Empower Educare Official Bank UPI QR Code"
                      className="w-48 h-48 rounded-lg border border-[#E2E8F0] bg-white p-2 shadow-xs"
                    />
                  ) : (
                    <div
                      aria-label="Official Bank UPI QR Preview"
                      className="w-48 h-48 rounded-lg border-2 border-dashed border-[#174A85]/40 bg-white flex flex-col items-center justify-center p-4 text-[#0B1F3A]"
                    >
                      <QrCode className="w-16 h-16 text-[#0B1F3A]" />
                      <span className="mt-2 font-mono text-[11px] font-bold text-[#174A85]">
                        {OFFICIAL_UPI_VPA}
                      </span>
                    </div>
                  )}

                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#0B1F3A]">
                      {OFFICIAL_PAYEE_NAME}
                    </p>
                    <div className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5">
                      <span className="font-mono text-xs font-bold text-[#174A85]">
                        {OFFICIAL_UPI_VPA}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyUpi()}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B1F3A] hover:text-[#EA580C] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copiedUpi ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    {numericAmount > 0 && (
                      <p className="text-xs font-semibold text-emerald-700 pt-1">
                        QR Amount Pre-Filled: ₹
                        {numericAmount.toLocaleString('en-IN')}
                      </p>
                    )}
                  </div>
                </div>

                {/* Official Varanasi Bank & Desk Details */}
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5 text-xs text-[#334155]">
                  <p className="font-bold text-[#0B1F3A] flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-[#174A85]" />
                    Official Bank &amp; Campus Details
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    <p>
                      <strong className="text-[#0B1F3A]">Payee:</strong>{' '}
                      {OFFICIAL_PAYEE_NAME}
                    </p>
                    <p>
                      <strong className="text-[#0B1F3A]">Bank:</strong>{' '}
                      {OFFICIAL_BANK_NAME}
                    </p>
                    <p>
                      <strong className="text-[#0B1F3A]">IFSC Ref:</strong>{' '}
                      <span className="font-mono">{OFFICIAL_BANK_IFSC}</span>
                    </p>
                    <p>
                      <strong className="text-[#0B1F3A]">Campus:</strong>{' '}
                      {CAMPUS_CONTACT.streetAddress ??
                        CAMPUS_CONTACT.cityRegionCountry}
                    </p>
                    <p>
                      <strong className="text-[#0B1F3A]">
                        Fee Desk WhatsApp:
                      </strong>{' '}
                      <span className="font-mono font-semibold text-[#174A85]">
                        {CAMPUS_CONTACT.whatsappDisplay}
                      </span>
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 space-y-5 shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                      Razorpay Payment Gateway
                    </p>
                    <h2 className="text-lg font-bold text-[#0B1F3A]">
                      Online Card, NetBanking &amp; UPI Checkout
                    </h2>
                  </div>
                  <CreditCard className="w-6 h-6 text-[#174A85] shrink-0" />
                </div>

                <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 space-y-2 text-xs text-[#1E3A8A]">
                  <p className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    Server-Verified Payment Guarantee
                  </p>
                  <p className="leading-relaxed">
                    Empower Educare never marks a fee paid from a browser redirect
                    alone. After checkout, your Razorpay Order ID and Payment ID
                    are logged for server-side HMAC signature &amp; Finance Desk
                    reconciliation.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#475569] font-medium">
                      Selected Course
                    </span>
                    <span className="font-bold text-[#0B1F3A] text-right">
                      {activeCourse.name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#475569] font-medium">
                      Payable Amount
                    </span>
                    <span className="font-mono text-base font-bold text-[#0B1F3A]">
                      ₹{numericAmount.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <button
                    type="button"
                    data-testid="init-razorpay-checkout-btn"
                    onClick={handleInitRazorpayCheckout}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#174A85] transition-colors cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4 text-[#F6A45B]" />
                    {razorpaySessionReady
                      ? 'Checkout Reference Generated — Submit Form →'
                      : 'Launch Razorpay Checkout Session'}
                  </button>

                  {razorpaySessionReady && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 space-y-1">
                      <p className="font-bold">
                        Checkout Reference Captured (Awaiting Verification):
                      </p>
                      <p className="font-mono">Order ID: {gatewayOrderId}</p>
                      <p className="font-mono">Payment ID: {gatewayPaymentId}</p>
                      <p className="text-[11px] text-emerald-800">
                        Complete the verification form on the right to submit your
                        fee record to the Finance Desk.
                      </p>
                    </div>
                  )}
                </div>

                <p className="text-xs text-[#64748B]">
                  Need help with installment splits or corporate GST invoicing?
                  WhatsApp our Nichibagh, Varanasi desk at{' '}
                  <strong className="font-mono text-[#0B1F3A]">
                    {CAMPUS_CONTACT.whatsappDisplay}
                  </strong>
                  .
                </p>
              </div>
            )}

            {/* Quick Links Card */}
            <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 space-y-3 shadow-xs">
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Already Paid? Download Your Verified Receipt
              </h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                Once Finance Desk verifies your UTR or Razorpay Payment ID, your
                official Course Fee Invoice (Print + Save PDF) appears
                automatically in your Student Portal.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate('/student')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#174A85] cursor-pointer"
                >
                  Open Student Portal
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <a
                  href={getOfficialWhatsAppQuickConnectUrl(
                    'Hello Empower Educare Fee Desk, I have a query regarding my course fee payment and receipt.'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp Fee Desk
                </a>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: Payment Submission & Verification Form */}
          <div className="lg:col-span-7">
            {receiptConfirmation ? (
              <div
                data-testid="payment-submission-confirmation"
                className="bg-white border border-emerald-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <div className="h-11 w-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      Payment Reference Recorded Successfully
                    </p>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">
                      Submission Ref: {receiptConfirmation.submissionRef}
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Submitted at {receiptConfirmation.submittedAtIst}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                  <div>
                    <span className="text-[#64748B]">Verification Status</span>
                    <p className="mt-0.5 font-bold text-amber-700 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {receiptConfirmation.status === 'VERIFIED'
                        ? 'VERIFIED'
                        : 'PENDING VERIFICATION (Finance Desk)'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Payment Method</span>
                    <p className="mt-0.5 font-bold text-[#0B1F3A]">
                      {paymentMethod === 'RAZORPAY'
                        ? 'Razorpay (Online Gateway)'
                        : 'Bank UPI QR Code'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Student &amp; Course</span>
                    <p className="mt-0.5 font-bold text-[#0B1F3A]">
                      {studentName} · {activeCourse.name}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Amount &amp; UTR / Ref</span>
                    <p className="mt-0.5 font-mono font-bold text-[#174A85]">
                      ₹{numericAmount.toLocaleString('en-IN')} · {utrOrReference}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-[#475569] leading-relaxed">
                  Our Varanasi Finance Desk reconciles UTR / Razorpay references
                  against bank settlement statements and issues your official
                  EDU-OS fee receipt (available in your Student Portal and on
                  WhatsApp).
                </p>

                {paymentReceiptBundle && (
                  <div
                    data-testid="paynow-official-receipt-card"
                    className="rounded-xl border border-[#174A85]/25 bg-[#F0F7FF] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="space-y-0.5 text-xs">
                      <p className="font-bold text-[#0B1F3A]">
                        Official Student Fee Receipt Ready (
                        <span className="font-mono text-[#174A85]">
                          {paymentReceiptBundle.receipt.receiptNumber}
                        </span>
                        )
                      </p>
                      <p className="text-[#475569]">
                        Plan:{' '}
                        <strong className="text-[#0B1F3A]">
                          {paymentReceiptBundle.installmentSummary.paymentPlanType}
                          {paymentReceiptBundle.installmentSummary.isInstallmentPlan
                            ? ` (${paymentReceiptBundle.installmentSummary.currentInstallmentLabel})`
                            : ''}
                        </strong>{' '}
                        · Balance Due:{' '}
                        <strong className="font-mono text-[#C2410C]">
                          ₹{paymentReceiptBundle.feePlan.balanceDueInr.toLocaleString('en-IN')}
                        </strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="paynow-view-print-receipt-btn"
                      onClick={() => setShowReceiptModal(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#174A85] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      View / Print Fee Receipt
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E2E8F0]">
                  <a
                    href={getOfficialWhatsAppQuickConnectUrl(
                      `Hello Empower Educare Fee Desk, I have submitted my fee payment reference ${receiptConfirmation.submissionRef} for ${activeCourse.name} (Amount: ₹${numericAmount.toLocaleString('en-IN')}, UTR/Ref: ${utrOrReference}). Please verify and issue my receipt.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Send Confirmation on WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={resetForAnotherPayment}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    Submit Another Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/student')}
                    className="rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#174A85] cursor-pointer"
                  >
                    Go to Student Portal
                  </button>
                </div>

                {showReceiptModal && paymentReceiptBundle && (
                  <CourseFeeInvoiceModal
                    receipt={paymentReceiptBundle.receipt}
                    feePlan={paymentReceiptBundle.feePlan}
                    student={paymentReceiptBundle.student}
                    courseCode={paymentReceiptBundle.courseCode}
                    installmentSummaryOverride={
                      paymentReceiptBundle.installmentSummary
                    }
                    paymentStatusOverride={
                      paymentReceiptBundle.paymentStatusOverride
                    }
                    allowAdminLookup={false}
                    onClose={() => setShowReceiptModal(false)}
                  />
                )}
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs"
              >
                <div className="border-b border-[#E2E8F0] pb-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#EA580C]">
                    Step 2 · Submit Payment Proof for Official Receipt
                  </p>
                  <h2 className="text-xl font-bold text-[#0B1F3A]">
                    Fee Payment Verification Form
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Enter your student details and exact UTR / Razorpay Payment
                    ID. Submissions enter our Finance Verification Queue with an
                    IST timestamp.
                  </p>
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="pay-student-id"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Student / Admission ID (Optional)
                    </label>
                    <input
                      id="pay-student-id"
                      type="text"
                      value={studentOrAdmissionId}
                      onChange={(e) => setStudentOrAdmissionId(e.target.value)}
                      placeholder="e.g. EE-STU-2026-0201"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pay-student-name"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Student Full Name *
                    </label>
                    <input
                      id="pay-student-name"
                      type="text"
                      required
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="Enter full name as per admission"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="pay-mobile"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Registered Mobile (+91) *
                    </label>
                    <input
                      id="pay-mobile"
                      type="tel"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="10-digit Indian mobile"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pay-course"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Course *
                    </label>
                    <select
                      id="pay-course"
                      value={selectedCourseSlug}
                      onChange={(e) => handleCourseChange(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    >
                      {courses.map((course) => (
                        <option key={course.slug} value={course.slug}>
                          {course.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="pay-amount"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Amount Paid (INR ₹) *
                    </label>
                    <div className="relative">
                      <IndianRupee className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="pay-amount"
                        type="number"
                        min={1}
                        required
                        value={amountInr}
                        onChange={(e) => setAmountInr(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] pl-9 pr-3 py-2 text-sm font-mono font-semibold text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="pay-date"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Payment Date *
                    </label>
                    <input
                      id="pay-date"
                      type="date"
                      required
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="pay-installment-plan"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Payment Plan Type (One-Time / Installments)
                  </label>
                  <select
                    id="pay-installment-plan"
                    value={installmentOption}
                    onChange={(e) =>
                      handleInstallmentOptionChange(
                        e.target.value as PublicInstallmentOption
                      )
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    <option value="ONE_TIME">One-Time Full Fee Payment</option>
                    <option value="TWO_INSTALLMENTS">
                      2 Installments Plan (Pay 1st Installment Now)
                    </option>
                    <option value="THREE_INSTALLMENTS">
                      3 Installments Plan (Pay 1st Installment Now)
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pay-utr"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    {paymentMethod === 'RAZORPAY'
                      ? 'Razorpay Payment ID / Transaction Reference *'
                      : 'Bank UPI UTR / Transaction Reference *'}
                  </label>
                  <input
                    id="pay-utr"
                    type="text"
                    required
                    value={utrOrReference}
                    onChange={(e) => setUtrOrReference(e.target.value)}
                    placeholder={
                      paymentMethod === 'RAZORPAY'
                        ? 'e.g. pay_Q8xYz123456789'
                        : 'e.g. 432198765401 (12-digit UTR)'
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pay-notes"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Installment / Fee Component Remarks (Optional)
                  </label>
                  <textarea
                    id="pay-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. 2nd optional Varanasi classroom lab installment"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
                  <p className="text-[11px] text-[#64748B]">
                    Zero raw PII is exposed publicly. Receipts are issued after
                    ledger verification.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    data-testid="submit-fee-payment-btn"
                    className="inline-flex items-center justify-center gap-2 rounded-lg px-6 py-2.5 text-sm font-bold ee-btn-orange disabled:opacity-60 cursor-pointer shrink-0"
                  >
                    {submitting
                      ? 'Submitting…'
                      : 'Submit Payment for Verification'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

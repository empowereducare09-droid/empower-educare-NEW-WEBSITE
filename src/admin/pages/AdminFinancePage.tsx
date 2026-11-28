import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  IndianRupee,
  Landmark,
  Link2,
  MessageCircle,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CourseFeeInvoiceModal } from '../../components/finance/CourseFeeInvoiceModal';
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
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import {
  buildSafeCsvContent,
  resolveEffectivePaymentLinkStatus,
  sanitizeAttachmentUrl,
  type FeePaymentLinkRecord,
} from '../services/section4Governance';
import {
  EXPENSE_APPROVAL_STATUSES,
  EXPENSE_CATEGORIES,
  FEE_COMPONENTS,
  FEE_PLAN_STATUSES,
  FEE_PLAN_TYPES,
  PAYMENT_MODES,
  PAYMENT_SUBMISSION_STATUSES,
  type AdmissionDto,
  type BankDepositDto,
  type ExpenseApprovalStatus,
  type ExpenseCategory,
  type FeeComponent,
  type FeePaymentReceiptDto,
  type FeePaymentSubmissionDto,
  type FeePaymentSubmissionStatus,
  type FeePlanStatus,
  type FeePlanType,
  type FeeRefundDto,
  type FinanceSummaryKpisDto,
  type OfficeExpenseDto,
  type PaymentMode,
  type StudentFeePlanDto,
  type StudentSummaryDto,
} from '../types';
import { formatDateTime } from '../utils/formatters';

type FinanceTab =
  | 'fee_plans'
  | 'receipts_refunds'
  | 'payment_submissions'
  | 'payment_links'
  | 'expenses'
  | 'bank_deposits';

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

function formatEnumLabel(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getPlanStatusBadgeClass(status: FeePlanStatus): string {
  switch (status) {
    case 'PAID':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'PARTIAL':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'OVERDUE':
      return 'border-rose-200 bg-rose-50 text-rose-800';
    case 'REFUNDED':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    default:
      return 'border-amber-200 bg-amber-50 text-amber-800';
  }
}

function getExpenseStatusBadgeClass(status: ExpenseApprovalStatus): string {
  switch (status) {
    case 'APPROVED':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'REJECTED':
      return 'border-rose-200 bg-rose-50 text-rose-800';
    default:
      return 'border-amber-200 bg-amber-50 text-amber-800';
  }
}

interface DraftInstallmentRow {
  readonly id: string;
  dueDate: string;
  amountInr: string;
}

export interface AdminFinancePageProps {
  readonly initialTab?: FinanceTab;
  readonly initialSearch?: string;
}

export function AdminFinancePage({
  initialTab,
  initialSearch,
}: AdminFinancePageProps = {}) {
  const { user, hasPermission } = useAdminAuth();
  const canViewSummary = hasPermission('finance.view');
  const canViewFees = hasPermission('fees.view');
  const canCollectFees = hasPermission('fees.collect');
  const canIssueRefunds = hasPermission('fees.refund');
  const canManageExpenses = hasPermission('expenses.manage');
  const canApproveExpenses = hasPermission('expenses.approve');
  const canExportReports = hasPermission('reports.export');

  const defaultTab: FinanceTab =
    initialTab ??
    (canViewFees
      ? 'fee_plans'
      : canManageExpenses || canApproveExpenses
        ? 'expenses'
        : 'fee_plans');

  const [activeTab, setActiveTab] = useState<FinanceTab>(defaultTab);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Core data
  const [summary, setSummary] = useState<FinanceSummaryKpisDto | null>(null);
  const [feePlans, setFeePlans] = useState<readonly StudentFeePlanDto[]>([]);
  const [receipts, setReceipts] = useState<readonly FeePaymentReceiptDto[]>([]);
  const [refunds, setRefunds] = useState<readonly FeeRefundDto[]>([]);
  const [expenses, setExpenses] = useState<readonly OfficeExpenseDto[]>([]);
  const [bankDeposits, setBankDeposits] = useState<readonly BankDepositDto[]>(
    []
  );
  const [paymentSubmissions, setPaymentSubmissions] = useState<
    readonly FeePaymentSubmissionDto[]
  >([]);
  const [admissions, setAdmissions] = useState<readonly AdmissionDto[]>([]);
  const [students, setStudents] = useState<readonly StudentSummaryDto[]>([]);

  // Filters
  const [planSearch, setPlanSearch] = useState(initialSearch ?? '');
  const [planStatusFilter, setPlanStatusFilter] = useState<FeePlanStatus | ''>('');
  const [planTypeFilter, setPlanTypeFilter] = useState<FeePlanType | ''>('');
  const [receiptSearch, setReceiptSearch] = useState(initialSearch ?? '');
  const [receiptModeFilter, setReceiptModeFilter] = useState<PaymentMode | ''>('');
  const [submissionSearch, setSubmissionSearch] = useState('');
  const [submissionStatusFilter, setSubmissionStatusFilter] = useState<
    FeePaymentSubmissionStatus | ''
  >('');
  const [verifyingSubmission, setVerifyingSubmission] =
    useState<FeePaymentSubmissionDto | null>(null);
  const [verifyDecision, setVerifyDecision] = useState<'VERIFIED' | 'REJECTED'>(
    'VERIFIED'
  );
  const [verifyFeePlanId, setVerifyFeePlanId] = useState('');
  const [verifyIssueReceipt, setVerifyIssueReceipt] = useState(true);
  const [verifyRemark, setVerifyRemark] = useState('');
  const [verifySubmitting, setVerifySubmitting] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (initialSearch !== undefined) {
      setPlanSearch(initialSearch);
      setReceiptSearch(initialSearch);
    }
  }, [initialSearch]);
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<
    ExpenseCategory | ''
  >('');
  const [expenseStatusFilter, setExpenseStatusFilter] = useState<
    ExpenseApprovalStatus | ''
  >('');

  // Create Fee Plan Modal
  const [showCreatePlanModal, setShowCreatePlanModal] = useState(false);
  const [planEnrollmentId, setPlanEnrollmentId] = useState('');
  const [planOnlineFee, setPlanOnlineFee] = useState('0');
  const [planClassroomOpted, setPlanClassroomOpted] = useState(false);
  const [planClassroomFee, setPlanClassroomFee] = useState('0');
  const [planDiscount, setPlanDiscount] = useState('0');
  const [planType, setPlanType] = useState<FeePlanType>('FULL');
  const [planNotes, setPlanNotes] = useState('');
  const [planInstallments, setPlanInstallments] = useState<DraftInstallmentRow[]>(
    []
  );
  const [planSubmitting, setPlanSubmitting] = useState(false);
  const [planFormError, setPlanFormError] = useState<string | null>(null);

  // Edit Fee Plan Modal
  const [editingPlan, setEditingPlan] = useState<StudentFeePlanDto | null>(null);
  const [editPlanOnlineFee, setEditPlanOnlineFee] = useState('0');
  const [editPlanClassroomOpted, setEditPlanClassroomOpted] = useState(false);
  const [editPlanClassroomFee, setEditPlanClassroomFee] = useState('0');
  const [editPlanDiscount, setEditPlanDiscount] = useState('0');
  const [editPlanType, setEditPlanType] = useState<FeePlanType>('FULL');
  const [editPlanNotes, setEditPlanNotes] = useState('');
  const [editPlanSubmitting, setEditPlanSubmitting] = useState(false);
  const [editPlanError, setEditPlanError] = useState<string | null>(null);

  // Record Payment Modal
  const [paymentPlan, setPaymentPlan] = useState<StudentFeePlanDto | null>(null);
  const [paymentInstallmentId, setPaymentInstallmentId] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [paymentComponent, setPaymentComponent] =
    useState<FeeComponent>('COMBINED');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentBankName, setPaymentBankName] = useState('');
  const [paymentDepositDate, setPaymentDepositDate] = useState('');
  const [paymentRemarks, setPaymentRemarks] = useState('');
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Void & Re-issue Receipt Modal
  const [correctReceipt, setCorrectReceipt] =
    useState<FeePaymentReceiptDto | null>(null);
  const [corrReason, setCorrReason] = useState('');
  const [corrAmount, setCorrAmount] = useState('');
  const [corrMode, setCorrMode] = useState<PaymentMode>('UPI');
  const [corrComponent, setCorrComponent] =
    useState<FeeComponent>('COMBINED');
  const [corrRef, setCorrRef] = useState('');
  const [corrBankName, setCorrBankName] = useState('');
  const [corrDepositDate, setCorrDepositDate] = useState('');
  const [corrRemarks, setCorrRemarks] = useState('');
  const [corrSubmitting, setCorrSubmitting] = useState(false);
  const [corrError, setCorrError] = useState<string | null>(null);

  // Instant Printable Receipt Preview Modal
  const [previewReceipt, setPreviewReceipt] =
    useState<FeePaymentReceiptDto | null>(null);

  // Issue Refund Modal
  const [refundReceipt, setRefundReceipt] =
    useState<FeePaymentReceiptDto | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundMode, setRefundMode] = useState<PaymentMode>('UPI');
  const [refundReason, setRefundReason] = useState('');
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);

  // Record Expense Modal
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('UTILITIES');
  const [expVendor, setExpVendor] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(getTodayIsoDate());
  const [expMode, setExpMode] = useState<PaymentMode>('UPI');
  const [expDescription, setExpDescription] = useState('');
  const [expSubmitting, setExpSubmitting] = useState(false);
  const [expError, setExpError] = useState<string | null>(null);
  const [reviewingExpenseId, setReviewingExpenseId] = useState<string | null>(
    null
  );

  // Edit Expense Modal
  const [editingExpense, setEditingExpense] = useState<OfficeExpenseDto | null>(
    null
  );
  const [editExpCategory, setEditExpCategory] =
    useState<ExpenseCategory>('UTILITIES');
  const [editExpVendor, setEditExpVendor] = useState('');
  const [editExpAmount, setEditExpAmount] = useState('');
  const [editExpDate, setEditExpDate] = useState(getTodayIsoDate());
  const [editExpMode, setEditExpMode] = useState<PaymentMode>('UPI');
  const [editExpDescription, setEditExpDescription] = useState('');
  const [editExpSubmitting, setEditExpSubmitting] = useState(false);
  const [editExpError, setEditExpError] = useState<string | null>(null);

  // Bank Deposit Modal (Create & Edit)
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [editingDeposit, setEditingDeposit] = useState<BankDepositDto | null>(
    null
  );
  const [depAmount, setDepAmount] = useState('');
  const [depBankAccountName, setDepBankAccountName] = useState('');
  const [depDate, setDepDate] = useState(getTodayIsoDate());
  const [depSlipRef, setDepSlipRef] = useState('');
  const [depBy, setDepBy] = useState('');
  const [depNotes, setDepNotes] = useState('');
  const [depSubmitting, setDepSubmitting] = useState(false);
  const [depError, setDepError] = useState<string | null>(null);

  // Section 4: Fee Payment Links with strict expiry & Expense Voucher Attachment
  const [paymentLinks, setPaymentLinks] = useState<
    readonly FeePaymentLinkRecord[]
  >(() => devPreviewStore.listPaymentLinks());
  const [linkFeePlanId, setLinkFeePlanId] = useState('');
  const [linkAmount, setLinkAmount] = useState('');
  const [linkInstallmentLabel, setLinkInstallmentLabel] = useState(
    'Installment / Online Fee Link'
  );
  const [linkExpiresInHours, setLinkExpiresInHours] = useState('48');
  const [linkScholarshipNote, setLinkScholarshipNote] = useState('');
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  const [voucherExpense, setVoucherExpense] =
    useState<OfficeExpenseDto | null>(null);
  const [voucherUrlInput, setVoucherUrlInput] = useState('');
  const [voucherError, setVoucherError] = useState<string | null>(null);

  const monthlyExpenseSummary = useMemo(
    () => devPreviewStore.getMonthlyExpenseSummary(),
    [expenses]
  );

  const loadFinanceWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tasks: Promise<void>[] = [];

      if (canViewSummary) {
        tasks.push(
          adminApi.getFinanceSummary().then((res) => setSummary(res.summary))
        );
      }

      if (canViewFees) {
        tasks.push(
          adminApi
            .listFeePlans({
              page: 1,
              pageSize: 50,
              search: planSearch.trim() || undefined,
              status: planStatusFilter || undefined,
              planType: planTypeFilter || undefined,
            })
            .then((res) => setFeePlans(res.items))
        );
        tasks.push(
          adminApi
            .listFeeReceipts({
              page: 1,
              pageSize: 50,
              search: receiptSearch.trim() || undefined,
              paymentMode: receiptModeFilter || undefined,
            })
            .then((res) => setReceipts(res.items))
        );
        tasks.push(
          adminApi
            .listFeeRefunds({ page: 1, pageSize: 50 })
            .then((res) => setRefunds(res.items))
        );
        tasks.push(
          adminApi
            .listFeePaymentSubmissions({
              page: 1,
              pageSize: 50,
              status: submissionStatusFilter || undefined,
              search: submissionSearch.trim() || undefined,
            })
            .then((res) => setPaymentSubmissions(res.items))
            .catch(() => {
              // Optional endpoint fallback
            })
        );
      }

      if (canManageExpenses || canApproveExpenses || canViewSummary) {
        tasks.push(
          adminApi
            .listOfficeExpenses({
              page: 1,
              pageSize: 50,
              search: expenseSearch.trim() || undefined,
              category: expenseCategoryFilter || undefined,
              approvalStatus: expenseStatusFilter || undefined,
            })
            .then((res) => setExpenses(res.items))
        );
      }

      if (canCollectFees || canManageExpenses || canViewSummary) {
        tasks.push(
          adminApi
            .listBankDeposits({ page: 1, pageSize: 50 })
            .then((res) => setBankDeposits(res.items))
            .catch(() => {
              // Finance summary permission may be omitted for restricted roles
            })
        );
      }

      setPaymentLinks(devPreviewStore.listPaymentLinks());

      if (canCollectFees || canViewFees) {
        tasks.push(
          adminApi
            .listAdmissions({ page: 1, pageSize: 100 })
            .then((res) => setAdmissions(res.items))
            .catch(() => {
              // Admissions permission may not be granted for finance-only accounts
            })
        );
        tasks.push(
          adminApi
            .listStudents({ page: 1, pageSize: 100 })
            .then((res) => setStudents(res.items))
            .catch(() => {
              // Student directory permission may not be granted for finance-only accounts
            })
        );
      }

      await Promise.all(tasks);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load financial workspace right now.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    canApproveExpenses,
    canCollectFees,
    canManageExpenses,
    canViewFees,
    canViewSummary,
    expenseCategoryFilter,
    expenseSearch,
    expenseStatusFilter,
    planSearch,
    planStatusFilter,
    planTypeFilter,
    receiptModeFilter,
    receiptSearch,
    submissionSearch,
    submissionStatusFilter,
  ]);

  useEffect(() => {
    void loadFinanceWorkspace();
  }, [loadFinanceWorkspace]);

  // Enrollments without an existing fee plan
  const eligibleAdmissions = useMemo(() => {
    const existingEnrollmentIds = new Set(feePlans.map((fp) => fp.enrollmentId));
    return admissions.filter(
      (adm) => adm.enrollment && !existingEnrollmentIds.has(adm.enrollment.id)
    );
  }, [admissions, feePlans]);

  const studentsById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );

  const feePlansById = useMemo(
    () => new Map(feePlans.map((fp) => [fp.id, fp])),
    [feePlans]
  );

  const handleQuickSaveReceiptPdf = async (rcp: FeePaymentReceiptDto) => {
    const plan = feePlansById.get(rcp.feePlanId) ?? null;
    const student = studentsById.get(rcp.studentId) ?? null;
    const adm =
      admissions.find(
        (a) =>
          a.studentId === rcp.studentId &&
          (!plan || a.enrollment?.id === plan.enrollmentId)
      ) ??
      admissions.find((a) => a.studentId === rcp.studentId) ??
      null;
    const onlineFeeInr = plan?.onlineFeeInr ?? rcp.amountInr;
    const optionalClassroomOpted = plan?.optionalClassroomOpted ?? false;
    const optionalClassroomFeeInr = plan?.optionalClassroomFeeInr ?? 0;
    const grossFeeInr =
      plan?.grossFeeInr ??
      onlineFeeInr + (optionalClassroomOpted ? optionalClassroomFeeInr : 0);
    const discountInr = plan?.discountInr ?? 0;
    const netPayableInr =
      plan?.netPayableInr ?? Math.max(0, grossFeeInr - discountInr);
    const totalPaidToDateInr = plan?.paidAmountInr ?? rcp.amountInr;
    const balanceDueInr =
      plan?.balanceDueInr ?? Math.max(0, netPayableInr - totalPaidToDateInr);

    const installmentSummary = deriveInstallmentSummaryFromFeePlan(plan, rcp);
    const verificationCode = computeReceiptVerificationCode(
      rcp.receiptNumber,
      rcp.studentCode,
      rcp.amountInr
    );
    const verificationUrl = buildReceiptVerificationUrl(
      rcp.receiptNumber,
      verificationCode
    );
    const courseCode = resolveCourseCodeForReceipt(
      rcp.courseTitle,
      plan?.courseId ?? null
    );

    await exportCourseFeeInvoicePdf({
      receiptNumber: rcp.receiptNumber,
      invoiceNumber: deriveInvoiceReference(rcp.receiptNumber),
      paymentDateIso: rcp.paymentDate,
      sessionLabel: deriveAcademicSession(rcp.paymentDate),
      studentName: student?.fullName ?? rcp.studentName,
      guardianName: student?.guardianName ?? null,
      studentAddress: student?.cityOrArea ?? null,
      studentMobile: student?.mobile ?? adm?.studentMobile ?? null,
      studentEmail: student?.email ?? adm?.studentEmail ?? null,
      batchName: adm?.batchCode ?? null,
      admissionNumber: adm?.admissionNumber ?? plan?.enrollmentCode ?? null,
      studentCode: rcp.studentCode,
      courseTitle: rcp.courseTitle,
      courseCode,
      paymentPlanType: installmentSummary.paymentPlanType,
      feeComponentLabel: formatEnumLabel(rcp.feeComponent),
      paymentModeLabel: formatEnumLabel(rcp.paymentMode),
      transactionRef: rcp.transactionRef,
      bankName: rcp.bankName,
      depositDate: rcp.depositDate,
      paymentStatusLabel: rcp.isVoided
        ? 'VOIDED'
        : balanceDueInr <= 0
          ? 'PAID IN FULL'
          : installmentSummary.isInstallmentPlan
            ? 'INSTALLMENT PAID'
            : 'PARTIAL / VERIFIED',
      onlineFeeInr,
      optionalClassroomOpted,
      optionalClassroomFeeInr,
      grossFeeInr,
      discountInr,
      netPayableInr,
      amountPaidThisReceiptInr: rcp.amountInr,
      totalPaidToDateInr,
      balanceDueInr,
      gstApplicable: false,
      remarks: rcp.remarks,
      recordedByLabel: rcp.recordedByLabel ?? 'Authorized Officer',
      isVoided: rcp.isVoided,
      voidReason: rcp.voidReason,
      supersededByReceiptNumber: rcp.supersededByReceiptNumber,
      replacesReceiptNumber: rcp.replacesReceiptNumber,
      verificationCode,
      verificationUrl,
      installmentSummary,
    });
  };

  const parsedOnlineFee = Math.max(0, Number(planOnlineFee) || 0);
  const parsedClassroomFee = planClassroomOpted
    ? Math.max(0, Number(planClassroomFee) || 0)
    : 0;
  const parsedDiscount = Math.max(0, Number(planDiscount) || 0);
  const computedGrossFee = parsedOnlineFee + parsedClassroomFee;
  const computedNetPayable = Math.max(0, computedGrossFee - parsedDiscount);
  const installmentScheduleSum = useMemo(
    () =>
      planInstallments.reduce(
        (sum, row) => sum + Math.max(0, Number(row.amountInr) || 0),
        0
      ),
    [planInstallments]
  );

  const openCreatePlanModal = () => {
    setPlanFormError(null);
    const first = eligibleAdmissions[0];
    if (first && first.enrollment) {
      setPlanEnrollmentId(first.enrollment.id);
      setPlanOnlineFee(String(first.onlineFeeInr ?? 0));
      setPlanClassroomOpted(first.optionalClassroomOpted);
      setPlanClassroomFee(String(first.optionalClassroomFeeInr ?? 0));
      setPlanDiscount(String(first.discountInr ?? 0));
    } else {
      setPlanEnrollmentId('');
      setPlanOnlineFee('0');
      setPlanClassroomOpted(false);
      setPlanClassroomFee('0');
      setPlanDiscount('0');
    }
    setPlanType('FULL');
    setPlanNotes('');
    setPlanInstallments([]);
    setShowCreatePlanModal(true);
  };

  const handleEnrollmentChange = (enrollmentId: string) => {
    setPlanEnrollmentId(enrollmentId);
    const match = eligibleAdmissions.find(
      (a) => a.enrollment?.id === enrollmentId
    );
    if (match) {
      setPlanOnlineFee(String(match.onlineFeeInr ?? 0));
      setPlanClassroomOpted(match.optionalClassroomOpted);
      setPlanClassroomFee(String(match.optionalClassroomFeeInr ?? 0));
      setPlanDiscount(String(match.discountInr ?? 0));
    }
  };

  const handlePlanTypeChange = (nextType: FeePlanType) => {
    setPlanType(nextType);
    if (nextType === 'INSTALLMENT' && planInstallments.length === 0) {
      const half = Math.floor(computedNetPayable / 2);
      const remainder = computedNetPayable - half;
      const today = new Date();
      const firstDate = today.toISOString().slice(0, 10);
      const nextMonth = new Date(today.getTime() + 30 * 86400000)
        .toISOString()
        .slice(0, 10);
      setPlanInstallments([
        { id: 'inst-1', dueDate: firstDate, amountInr: String(half) },
        { id: 'inst-2', dueDate: nextMonth, amountInr: String(remainder) },
      ]);
    }
  };

  const handleCreateFeePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanFormError(null);

    if (!planEnrollmentId) {
      setPlanFormError('Please select an eligible student enrollment.');
      return;
    }
    if (computedNetPayable <= 0) {
      setPlanFormError('Net payable amount must be greater than ₹0.');
      return;
    }
    if (planType === 'INSTALLMENT') {
      if (planInstallments.length < 2) {
        setPlanFormError(
          'Installment plans require at least 2 scheduled installments.'
        );
        return;
      }
      if (installmentScheduleSum !== computedNetPayable) {
        setPlanFormError(
          `Installment sum (${formatInr(installmentScheduleSum)}) must equal Net Payable (${formatInr(computedNetPayable)}).`
        );
        return;
      }
    }

    setPlanSubmitting(true);
    try {
      const selectedAdmission = eligibleAdmissions.find(
        (a) => a.enrollment?.id === planEnrollmentId
      );
      const result = await adminApi.createFeePlan({
        enrollmentId: planEnrollmentId,
        studentId: selectedAdmission?.studentId,
        onlineFeeInr: parsedOnlineFee,
        optionalClassroomOpted: planClassroomOpted,
        optionalClassroomFeeInr: parsedClassroomFee,
        discountInr: parsedDiscount,
        planType,
        notes: planNotes.trim() || null,
        installments:
          planType === 'INSTALLMENT'
            ? planInstallments.map((row, idx) => ({
                installmentNumber: idx + 1,
                dueDate: row.dueDate,
                amountInr: Number(row.amountInr) || 0,
              }))
            : undefined,
      });
      setShowCreatePlanModal(false);
      setBanner(
        `Fee plan created for ${result.feePlan.studentName} (${formatInr(result.feePlan.netPayableInr)}).`
      );
      void loadFinanceWorkspace();
    } catch (err) {
      setPlanFormError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to create fee plan.'
      );
    } finally {
      setPlanSubmitting(false);
    }
  };

  const openEditPlanModal = (plan: StudentFeePlanDto) => {
    setEditingPlan(plan);
    setEditPlanError(null);
    setEditPlanOnlineFee(String(plan.onlineFeeInr));
    setEditPlanClassroomOpted(plan.optionalClassroomOpted);
    setEditPlanClassroomFee(String(plan.optionalClassroomFeeInr));
    setEditPlanDiscount(String(plan.discountInr));
    setEditPlanType(plan.planType);
    setEditPlanNotes(plan.notes ?? '');
  };

  const editParsedOnline = Math.max(0, Number(editPlanOnlineFee) || 0);
  const editParsedClassroom = editPlanClassroomOpted
    ? Math.max(0, Number(editPlanClassroomFee) || 0)
    : 0;
  const editParsedDiscount = Math.max(0, Number(editPlanDiscount) || 0);
  const editComputedNetPayable = Math.max(
    0,
    editParsedOnline + editParsedClassroom - editParsedDiscount
  );

  const handleUpdateFeePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    setEditPlanError(null);
    if (editComputedNetPayable <= 0) {
      setEditPlanError('Net payable amount must be greater than ₹0.');
      return;
    }
    if (editComputedNetPayable < editingPlan.paidAmountInr) {
      setEditPlanError(
        `Net payable (${formatInr(editComputedNetPayable)}) cannot be lower than already paid amount (${formatInr(editingPlan.paidAmountInr)}).`
      );
      return;
    }

    setEditPlanSubmitting(true);
    try {
      const result = await adminApi.updateFeePlan(editingPlan.id, {
        onlineFeeInr: editParsedOnline,
        optionalClassroomOpted: editPlanClassroomOpted,
        optionalClassroomFeeInr: editParsedClassroom,
        discountInr: editParsedDiscount,
        planType: editPlanType,
        notes: editPlanNotes.trim() || null,
      });
      setEditingPlan(null);
      setBanner(
        `Updated fee plan for ${result.feePlan.studentName} (Net Payable: ${formatInr(result.feePlan.netPayableInr)}).`
      );
      void loadFinanceWorkspace();
    } catch (err) {
      setEditPlanError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to update fee plan.'
      );
    } finally {
      setEditPlanSubmitting(false);
    }
  };

  const openPaymentModal = (plan: StudentFeePlanDto) => {
    setPaymentPlan(plan);
    setPaymentError(null);
    const unpaidInst = plan.installments.find(
      (inst) => inst.remainingAmountInr > 0 && inst.status !== 'WAIVED'
    );
    if (unpaidInst) {
      setPaymentInstallmentId(unpaidInst.id);
      setPaymentAmount(String(unpaidInst.remainingAmountInr));
    } else {
      setPaymentInstallmentId('');
      setPaymentAmount(String(plan.balanceDueInr));
    }
    setPaymentMode('UPI');
    setPaymentComponent(
      plan.optionalClassroomOpted ? 'COMBINED' : 'ONLINE_FEE'
    );
    setPaymentRef('');
    setPaymentBankName('');
    setPaymentDepositDate('');
    setPaymentRemarks('');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentPlan) return;
    setPaymentError(null);
    const amt = Number(paymentAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPaymentError('Payment amount must be greater than ₹0.');
      return;
    }
    if (amt > paymentPlan.balanceDueInr) {
      setPaymentError(
        `Amount cannot exceed balance due (${formatInr(paymentPlan.balanceDueInr)}).`
      );
      return;
    }
    const isBankTransferOrCheque =
      paymentMode === 'BANK_TRANSFER' || paymentMode === 'CHEQUE';

    setPaymentSubmitting(true);
    try {
      const result = await adminApi.recordFeePayment({
        feePlanId: paymentPlan.id,
        installmentId: paymentInstallmentId || null,
        feeComponent: paymentComponent,
        amountInr: Math.round(amt),
        paymentMode,
        transactionRef: paymentRef.trim() || null,
        bankName: isBankTransferOrCheque ? paymentBankName.trim() || null : null,
        depositDate: isBankTransferOrCheque
          ? paymentDepositDate.trim() || null
          : null,
        remarks: paymentRemarks.trim() || null,
      });
      setPaymentPlan(null);
      setPreviewReceipt(result.receipt);
      setBanner(
        `Receipt ${result.receipt.receiptNumber} recorded (${formatInr(result.receipt.amountInr)}).`
      );
      void loadFinanceWorkspace();
    } catch (err) {
      setPaymentError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to record payment.'
      );
    } finally {
      setPaymentSubmitting(false);
    }
  };

  const openCorrectionModal = (receipt: FeePaymentReceiptDto) => {
    setCorrectReceipt(receipt);
    setCorrReason('');
    setCorrAmount(String(receipt.amountInr));
    setCorrMode(receipt.paymentMode);
    setCorrComponent(receipt.feeComponent);
    setCorrRef(receipt.transactionRef ?? '');
    setCorrBankName(receipt.bankName ?? '');
    setCorrDepositDate(receipt.depositDate ?? '');
    setCorrRemarks(receipt.remarks ?? '');
    setCorrError(null);
  };

  const handleVoidAndReissue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctReceipt) return;
    setCorrError(null);

    const amt = Number(corrAmount);
    if (corrReason.trim().length < 5) {
      setCorrError(
        'Please provide an audit correction reason (minimum 5 characters).'
      );
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setCorrError('Corrected amount must be greater than ₹0.');
      return;
    }

    const isBankTransferOrCheque =
      corrMode === 'BANK_TRANSFER' || corrMode === 'CHEQUE';

    setCorrSubmitting(true);
    try {
      const result = await adminApi.voidAndReissueReceipt(correctReceipt.id, {
        correctionReason: corrReason.trim(),
        amountInr: Math.round(amt),
        paymentMode: corrMode,
        feeComponent: corrComponent,
        transactionRef: corrRef.trim() || null,
        bankName: isBankTransferOrCheque ? corrBankName.trim() || null : null,
        depositDate: isBankTransferOrCheque
          ? corrDepositDate.trim() || null
          : null,
        remarks: corrRemarks.trim() || null,
      });
      setCorrectReceipt(null);
      setPreviewReceipt(result.replacementReceipt);
      setBanner(
        `Receipt ${result.voidedReceipt.receiptNumber} voided and re-issued as ${result.replacementReceipt.receiptNumber}.`
      );
      void loadFinanceWorkspace();
    } catch (err) {
      setCorrError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to void and re-issue receipt.'
      );
    } finally {
      setCorrSubmitting(false);
    }
  };

  const openRefundModal = (receipt: FeePaymentReceiptDto) => {
    const remaining = Math.max(0, receipt.amountInr - receipt.refundedAmountInr);
    setRefundReceipt(receipt);
    setRefundAmount(String(remaining));
    setRefundMode(receipt.paymentMode);
    setRefundReason('');
    setRefundError(null);
  };

  const handleIssueRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundReceipt) return;
    setRefundError(null);
    const maxRefundable = Math.max(
      0,
      refundReceipt.amountInr - refundReceipt.refundedAmountInr
    );
    const amt = Number(refundAmount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > maxRefundable) {
      setRefundError(
        `Refund amount must be between ₹1 and ${formatInr(maxRefundable)}.`
      );
      return;
    }
    if (refundReason.trim().length < 5) {
      setRefundError('Please enter a refund reason (at least 5 characters).');
      return;
    }

    setRefundSubmitting(true);
    try {
      const result = await adminApi.issueFeeRefund({
        paymentId: refundReceipt.id,
        amountInr: Math.round(amt),
        refundMode,
        reason: refundReason.trim(),
      });
      setRefundReceipt(null);
      setBanner(
        `Refund ${result.refund.refundNumber} issued for ${formatInr(result.refund.amountInr)}.`
      );
      void loadFinanceWorkspace();
    } catch (err) {
      setRefundError(
        err instanceof AdminApiError ? err.message : 'Unable to issue refund.'
      );
    } finally {
      setRefundSubmitting(false);
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpError(null);
    const amt = Number(expAmount);
    if (!expVendor.trim() || expVendor.trim().length < 2) {
      setExpError('Vendor name is required.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setExpError('Expense amount must be greater than ₹0.');
      return;
    }
    if (expDescription.trim().length < 3) {
      setExpError('Expense description is required.');
      return;
    }

    setExpSubmitting(true);
    try {
      const result = await adminApi.createOfficeExpense({
        category: expCategory,
        vendorName: expVendor.trim(),
        amountInr: Math.round(amt),
        expenseDate: expDate,
        paymentMode: expMode,
        description: expDescription.trim(),
      });
      setShowExpenseModal(false);
      setExpVendor('');
      setExpAmount('');
      setExpDescription('');
      setBanner(
        `Expense ${result.expense.expenseNumber} recorded for approval (${formatInr(result.expense.amountInr)}).`
      );
      void loadFinanceWorkspace();
    } catch (err) {
      setExpError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to record office expense.'
      );
    } finally {
      setExpSubmitting(false);
    }
  };

  const handleReviewExpense = async (
    expenseId: string,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    setReviewingExpenseId(expenseId);
    setError(null);
    try {
      const result = await adminApi.reviewOfficeExpense(expenseId, {
        decision,
      });
      setBanner(
        `Expense ${result.expense.expenseNumber} marked ${decision.toLowerCase()}.`
      );
      void loadFinanceWorkspace();
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to update expense approval status.'
      );
    } finally {
      setReviewingExpenseId(null);
    }
  };

  const openEditExpenseModal = (expense: OfficeExpenseDto) => {
    setEditingExpense(expense);
    setEditExpCategory(expense.category);
    setEditExpVendor(expense.vendorName);
    setEditExpAmount(String(expense.amountInr));
    setEditExpDate(expense.expenseDate);
    setEditExpMode(expense.paymentMode);
    setEditExpDescription(expense.description);
    setEditExpError(null);
  };

  const handleUpdateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExpense) return;
    setEditExpError(null);
    const amt = Number(editExpAmount);
    if (!editExpVendor.trim() || editExpVendor.trim().length < 2) {
      setEditExpError('Vendor name is required.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setEditExpError('Expense amount must be greater than ₹0.');
      return;
    }
    if (editExpDescription.trim().length < 3) {
      setEditExpError('Expense description is required.');
      return;
    }

    setEditExpSubmitting(true);
    try {
      const result = await adminApi.updateOfficeExpense(editingExpense.id, {
        category: editExpCategory,
        vendorName: editExpVendor.trim(),
        amountInr: Math.round(amt),
        expenseDate: editExpDate,
        paymentMode: editExpMode,
        description: editExpDescription.trim(),
      });
      setEditingExpense(null);
      setBanner(
        `Expense ${result.expense.expenseNumber} updated (${formatInr(result.expense.amountInr)}).`
      );
      void loadFinanceWorkspace();
    } catch (err) {
      setEditExpError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to update office expense.'
      );
    } finally {
      setEditExpSubmitting(false);
    }
  };

  const openCreateDepositModal = () => {
    setEditingDeposit(null);
    setDepAmount('');
    setDepBankAccountName('HDFC Bank Current A/c');
    setDepDate(getTodayIsoDate());
    setDepSlipRef('');
    setDepBy('');
    setDepNotes('');
    setDepError(null);
    setShowDepositModal(true);
  };

  const openEditDepositModal = (deposit: BankDepositDto) => {
    setEditingDeposit(deposit);
    setDepAmount(String(deposit.amountInr));
    setDepBankAccountName(deposit.bankAccountName);
    setDepDate(deposit.depositDate);
    setDepSlipRef(deposit.slipOrUtrRef ?? '');
    setDepBy(deposit.depositedBy ?? '');
    setDepNotes(deposit.notes ?? '');
    setDepError(null);
    setShowDepositModal(true);
  };

  const handleSaveBankDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDepError(null);
    const amt = Number(depAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setDepError('Deposit amount must be greater than ₹0.');
      return;
    }
    if (depBankAccountName.trim().length < 2) {
      setDepError('Please enter the destination bank account name.');
      return;
    }

    setDepSubmitting(true);
    try {
      if (editingDeposit) {
        const result = await adminApi.updateBankDeposit(editingDeposit.id, {
          amountInr: Math.round(amt),
          bankAccountName: depBankAccountName.trim(),
          depositDate: depDate,
          slipOrUtrRef: depSlipRef.trim() || null,
          depositedBy: depBy.trim() || null,
          notes: depNotes.trim() || null,
        });
        setShowDepositModal(false);
        setEditingDeposit(null);
        setBanner(
          `Bank deposit ${result.deposit.depositCode} updated (${formatInr(result.deposit.amountInr)}).`
        );
      } else {
        const result = await adminApi.createBankDeposit({
          amountInr: Math.round(amt),
          bankAccountName: depBankAccountName.trim(),
          depositDate: depDate,
          slipOrUtrRef: depSlipRef.trim() || null,
          depositedBy: depBy.trim() || null,
          notes: depNotes.trim() || null,
        });
        setShowDepositModal(false);
        setBanner(
          `Bank deposit ${result.deposit.depositCode} recorded (${formatInr(result.deposit.amountInr)} moved from Cash in Hand to Bank).`
        );
      }
      void loadFinanceWorkspace();
    } catch (err) {
      setDepError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to save bank deposit.'
      );
    } finally {
      setDepSubmitting(false);
    }
  };

  const pendingSubmissionsCount = useMemo(
    () =>
      paymentSubmissions.filter((s) => s.status === 'PENDING_VERIFICATION')
        .length,
    [paymentSubmissions]
  );

  const openVerifySubmissionModal = (
    submission: FeePaymentSubmissionDto,
    decision: 'VERIFIED' | 'REJECTED'
  ) => {
    setVerifyingSubmission(submission);
    setVerifyDecision(decision);
    setVerifyFeePlanId(submission.matchedFeePlanId ?? feePlans[0]?.id ?? '');
    setVerifyIssueReceipt(decision === 'VERIFIED');
    setVerifyRemark('');
    setVerifyError(null);
  };

  const handleVerifySubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingSubmission) return;
    setVerifyError(null);
    if (verifyDecision === 'REJECTED' && verifyRemark.trim().length < 5) {
      setVerifyError(
        'Provide a clear rejection remark (at least 5 characters) when rejecting a payment.'
      );
      return;
    }
    setVerifySubmitting(true);
    try {
      const result = await adminApi.verifyFeePaymentSubmission(
        verifyingSubmission.id,
        {
          decision: verifyDecision,
          feePlanId:
            verifyDecision === 'VERIFIED' && verifyIssueReceipt
              ? verifyFeePlanId || null
              : null,
          issueReceipt: verifyDecision === 'VERIFIED' && verifyIssueReceipt,
          verificationRemark: verifyRemark.trim() || null,
        }
      );
      setVerifyingSubmission(null);
      if (result.receipt) {
        setPreviewReceipt(result.receipt);
        setBanner(
          `Verified ${result.submission.submissionRef} and issued official receipt ${result.receipt.receiptNumber}.`
        );
      } else {
        setBanner(
          `Submission ${result.submission.submissionRef} marked ${result.submission.status.replace('_', ' ')}.`
        );
      }
      void loadFinanceWorkspace();
    } catch (err) {
      setVerifyError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to process payment verification.'
      );
    } finally {
      setVerifySubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#0B1F3A]">
            Fees, Receipts &amp; Office Finance
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Manage separated online and optional classroom fee plans, immutable
            receipts, bank cash deposits, refunds, and approved office expenses.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadFinanceWorkspace()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </button>
          {canCollectFees && (
            <button
              type="button"
              onClick={() => {
                const firstUnpaid = feePlans.find((fp) => fp.balanceDueInr > 0);
                if (firstUnpaid) {
                  openPaymentModal(firstUnpaid);
                } else {
                  setActiveTab('fee_plans');
                  setBanner(
                    'All existing fee plans are currently settled. Create a new fee plan to record a payment receipt.'
                  );
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
              Record Payment / Fee Receipt
            </button>
          )}
          {canCollectFees && (
            <button
              type="button"
              onClick={openCreatePlanModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#174A85] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create Fee Plan
            </button>
          )}
          {(canCollectFees || canManageExpenses) && (
            <button
              type="button"
              onClick={openCreateDepositModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#174A85]/30 bg-[#F0F7FF] px-3.5 py-2 text-xs font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
              Record Bank Deposit
            </button>
          )}
          {canManageExpenses && (
            <button
              type="button"
              onClick={() => {
                setExpError(null);
                setShowExpenseModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Record Expense
            </button>
          )}
        </div>
      </div>

      {/* Notices */}
      {banner && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{banner}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss message"
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Financial KPI Summary Strip */}
      {summary && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Total Collections
                </p>
                <IndianRupee className="h-4 w-4 text-emerald-700" />
              </div>
              <p className="mt-2 text-xl font-bold tabular-nums text-[#0B1F3A]">
                {formatInr(summary.totalCollectionsInr)}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Net: {formatInr(summary.netCollectionsInr)} ·{' '}
                {summary.totalReceiptsCount} receipts
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Outstanding Dues
                </p>
                <CreditCard className="h-4 w-4 text-[#F97316]" />
              </div>
              <p className="mt-2 text-xl font-bold tabular-nums text-[#0B1F3A]">
                {formatInr(summary.outstandingDuesInr)}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Overdue: {formatInr(summary.overdueDuesInr)}
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Monthly Revenue
                </p>
                <Receipt className="h-4 w-4 text-[#174A85]" />
              </div>
              <p className="mt-2 text-xl font-bold tabular-nums text-[#0B1F3A]">
                {formatInr(summary.monthlyRevenueInr)}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Period: {summary.month}
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Approved Expenses
                </p>
                <FileSpreadsheet className="h-4 w-4 text-rose-700" />
              </div>
              <p className="mt-2 text-xl font-bold tabular-nums text-[#0B1F3A]">
                {formatInr(summary.approvedExpensesInr)}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Pending: {formatInr(summary.pendingExpensesInr)}
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Net Operating Balance
                </p>
                <Wallet className="h-4 w-4 text-[#174A85]" />
              </div>
              <p
                className={`mt-2 text-xl font-bold tabular-nums ${
                  summary.netOperatingBalanceInr >= 0
                    ? 'text-emerald-700'
                    : 'text-rose-700'
                }`}
              >
                {formatInr(summary.netOperatingBalanceInr)}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Collections − refunds − expenses
              </p>
            </div>
          </div>

          {/* Double-Entry Reconciliation Strip: Cash in Hand vs Bank Balance */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-[#E2E8F0] border-l-4 border-l-[#F97316] bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Cash in Hand
                </p>
                <Banknote className="h-4 w-4 text-[#F97316]" />
              </div>
              <p className="mt-1.5 text-xl font-bold tabular-nums text-[#0B1F3A]">
                {formatInr(summary.cashInHandInr)}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Cash receipts − cash refunds − cash expenses − bank deposits (
                {formatInr(summary.totalBankDepositsInr)})
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] border-l-4 border-l-[#174A85] bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Bank Balance
                </p>
                <Landmark className="h-4 w-4 text-[#174A85]" />
              </div>
              <p className="mt-1.5 text-xl font-bold tabular-nums text-[#0B1F3A]">
                {formatInr(summary.bankBalanceInr)}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Digital/bank receipts + {formatInr(summary.totalBankDepositsInr)}{' '}
                deposited − bank refunds &amp; expenses
              </p>
            </div>
          </div>

          {summary.modeBreakdown.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs">
              <span className="font-semibold text-[#475569]">
                Mode-wise Collections:
              </span>
              {summary.modeBreakdown.map((item) => (
                <span
                  key={item.paymentMode}
                  className="inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 font-medium text-[#0B1F3A] tabular-nums"
                >
                  <span>{formatEnumLabel(item.paymentMode)}:</span>
                  <span className="font-bold">{formatInr(item.totalInr)}</span>
                  <span className="text-[#64748B]">({item.count})</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Finance workspace sections"
        className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-2"
      >
        {canViewFees && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'fee_plans'}
            onClick={() => setActiveTab('fee_plans')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'fee_plans'
                ? 'bg-[#0B1F3A] text-white'
                : 'text-[#475569] hover:bg-white hover:text-[#0B1F3A]'
            }`}
          >
            Fee Plans &amp; Collection ({feePlans.length})
          </button>
        )}
        {canViewFees && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'receipts_refunds'}
            onClick={() => setActiveTab('receipts_refunds')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'receipts_refunds'
                ? 'bg-[#0B1F3A] text-white'
                : 'text-[#475569] hover:bg-white hover:text-[#0B1F3A]'
            }`}
          >
            Receipts &amp; Refunds ({receipts.length})
          </button>
        )}
        {canViewFees && (
          <button
            type="button"
            role="tab"
            data-testid="finance-tab-payment-submissions"
            aria-selected={activeTab === 'payment_submissions'}
            onClick={() => setActiveTab('payment_submissions')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'payment_submissions'
                ? 'bg-[#0B1F3A] text-white'
                : 'text-[#475569] hover:bg-white hover:text-[#0B1F3A]'
            }`}
          >
            <span>Razorpay / UPI Queue ({paymentSubmissions.length})</span>
            {pendingSubmissionsCount > 0 && (
              <span className="rounded bg-[#F97316] px-1.5 py-0.5 text-[10px] font-bold text-white">
                {pendingSubmissionsCount}
              </span>
            )}
          </button>
        )}
        {canViewFees && (
          <button
            type="button"
            role="tab"
            data-testid="finance-tab-payment-links"
            aria-selected={activeTab === 'payment_links'}
            onClick={() => setActiveTab('payment_links')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'payment_links'
                ? 'bg-[#0B1F3A] text-white'
                : 'text-[#475569] hover:bg-white hover:text-[#0B1F3A]'
            }`}
          >
            Payment Links ({paymentLinks.length})
          </button>
        )}
        {(canManageExpenses || canApproveExpenses || canViewSummary) && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'expenses'}
            onClick={() => setActiveTab('expenses')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'expenses'
                ? 'bg-[#0B1F3A] text-white'
                : 'text-[#475569] hover:bg-white hover:text-[#0B1F3A]'
            }`}
          >
            Office Expenses ({expenses.length})
          </button>
        )}
        {(canCollectFees || canManageExpenses || canViewSummary) && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bank_deposits'}
            onClick={() => setActiveTab('bank_deposits')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'bank_deposits'
                ? 'bg-[#0B1F3A] text-white'
                : 'text-[#475569] hover:bg-white hover:text-[#0B1F3A]'
            }`}
          >
            Bank Deposits ({bankDeposits.length})
          </button>
        )}
      </div>

      {/* TAB 1: FEE PLANS & COLLECTION */}
      {activeTab === 'fee_plans' && canViewFees && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-lg border border-[#E2E8F0] bg-white p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="search"
                value={planSearch}
                onChange={(e) => setPlanSearch(e.target.value)}
                placeholder="Search student name, code, enrollment, or course…"
                aria-label="Search fee plans"
                className="w-full rounded-lg border border-[#CBD5E1] py-2 pl-9 pr-3 text-sm text-[#0B1F3A]"
              />
            </div>
            <select
              value={planStatusFilter}
              onChange={(e) =>
                setPlanStatusFilter(e.target.value as FeePlanStatus | '')
              }
              aria-label="Filter fee plans by status"
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
            >
              <option value="">All Statuses</option>
              {FEE_PLAN_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {formatEnumLabel(st)}
                </option>
              ))}
            </select>
            <select
              value={planTypeFilter}
              onChange={(e) =>
                setPlanTypeFilter(e.target.value as FeePlanType | '')
              }
              aria-label="Filter fee plans by type"
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
            >
              <option value="">All Plan Types</option>
              {FEE_PLAN_TYPES.map((pt) => (
                <option key={pt} value={pt}>
                  {formatEnumLabel(pt)}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-sm">
                <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wider text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Student &amp; Course</th>
                    <th className="px-4 py-3">Plan &amp; Fee Breakdown</th>
                    <th className="px-4 py-3 text-right">Net Payable</th>
                    <th className="px-4 py-3 text-right">Paid / Due</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {loading ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-sm text-[#64748B]"
                      >
                        Loading fee plans…
                      </td>
                    </tr>
                  ) : feePlans.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-sm text-[#64748B]"
                      >
                        No fee plans match your current filters.
                      </td>
                    </tr>
                  ) : (
                    feePlans.map((plan) => (
                      <tr key={plan.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-4 py-3.5">
                          <p className="font-mono text-xs font-semibold text-[#174A85]">
                            {plan.studentCode} · {plan.enrollmentCode}
                          </p>
                          <p className="font-semibold text-[#0B1F3A]">
                            {plan.studentName}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {plan.courseTitle}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#475569]">
                          <p className="font-semibold text-[#0B1F3A]">
                            {formatEnumLabel(plan.planType)} Plan
                            {plan.installments.length > 0
                              ? ` (${plan.installments.length} installments)`
                              : ''}
                          </p>
                          <p className="tabular-nums">
                            Online: {formatInr(plan.onlineFeeInr)}
                            {plan.optionalClassroomOpted
                              ? ` + Classroom: ${formatInr(plan.optionalClassroomFeeInr)}`
                              : ''}
                            {plan.discountInr > 0
                              ? ` − Disc: ${formatInr(plan.discountInr)}`
                              : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums font-bold text-[#0B1F3A]">
                          {formatInr(plan.netPayableInr)}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-xs">
                          <p className="font-semibold text-emerald-700">
                            Paid: {formatInr(plan.paidAmountInr)}
                          </p>
                          <p
                            className={
                              plan.balanceDueInr > 0
                                ? 'font-semibold text-[#C2410C]'
                                : 'text-[#64748B]'
                            }
                          >
                            Due: {formatInr(plan.balanceDueInr)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${getPlanStatusBadgeClass(
                              plan.status
                            )}`}
                          >
                            {formatEnumLabel(plan.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {(() => {
                              const latestPlanReceipt = receipts.find(
                                (r) => r.feePlanId === plan.id && !r.isVoided
                              );
                              return latestPlanReceipt ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewReceipt(latestPlanReceipt)
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Printer className="h-3.5 w-3.5 text-[#174A85]" />
                                  View / Print Receipt
                                </button>
                              ) : null;
                            })()}
                            {canCollectFees && (
                              <button
                                type="button"
                                onClick={() => openEditPlanModal(plan)}
                                className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                            )}
                            {canCollectFees && plan.balanceDueInr > 0 ? (
                              <button
                                type="button"
                                onClick={() => openPaymentModal(plan)}
                                className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <IndianRupee className="h-3.5 w-3.5" />
                                Collect Fee
                              </button>
                            ) : (
                              <span className="text-xs text-[#64748B]">
                                Settled
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RECEIPTS & REFUNDS */}
      {activeTab === 'receipts_refunds' && canViewFees && (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 rounded-lg border border-[#E2E8F0] bg-white p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="search"
                value={receiptSearch}
                onChange={(e) => setReceiptSearch(e.target.value)}
                placeholder="Search receipt number, student, or course…"
                aria-label="Search fee receipts"
                className="w-full rounded-lg border border-[#CBD5E1] py-2 pl-9 pr-3 text-sm text-[#0B1F3A]"
              />
            </div>
            <select
              value={receiptModeFilter}
              onChange={(e) =>
                setReceiptModeFilter(e.target.value as PaymentMode | '')
              }
              aria-label="Filter receipts by payment mode"
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
            >
              <option value="">All Payment Modes</option>
              {PAYMENT_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {formatEnumLabel(mode)}
                </option>
              ))}
            </select>
          </div>

          {/* Receipts Ledger */}
          <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
            <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Immutable Payment Receipts Ledger
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-sm">
                <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wider text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Receipt #</th>
                    <th className="px-4 py-3">Student &amp; Course</th>
                    <th className="px-4 py-3">Mode &amp; Component</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Payment Date</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {receipts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-sm text-[#64748B]"
                      >
                        No fee receipts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    receipts.map((rcp) => {
                      const remainingRefundable = Math.max(
                        0,
                        rcp.amountInr - rcp.refundedAmountInr
                      );
                      return (
                        <tr
                          key={rcp.id}
                          className={
                            rcp.isVoided
                              ? 'bg-slate-50/80 opacity-80'
                              : 'hover:bg-[#F8FAFC]'
                          }
                        >
                          <td className="px-4 py-3.5">
                            <p
                              className={`font-mono text-xs font-bold ${
                                rcp.isVoided
                                  ? 'line-through text-slate-500'
                                  : 'text-[#174A85]'
                              }`}
                            >
                              {rcp.receiptNumber}
                            </p>
                            {rcp.isVoided && (
                              <div className="mt-1 space-y-0.5">
                                <span className="inline-flex rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                                  VOIDED
                                </span>
                                {rcp.supersededByReceiptNumber && (
                                  <p className="font-mono text-[10px] text-[#475569]">
                                    Superseded by {rcp.supersededByReceiptNumber}
                                  </p>
                                )}
                                {rcp.voidReason && (
                                  <p className="text-[10px] text-rose-700 max-w-[180px]">
                                    {rcp.voidReason}
                                  </p>
                                )}
                              </div>
                            )}
                            {rcp.replacesReceiptNumber && (
                              <span className="mt-1 inline-flex rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                                Replaces {rcp.replacesReceiptNumber}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-[#0B1F3A]">
                              {rcp.studentName}
                            </p>
                            <p className="text-xs text-[#64748B]">
                              {rcp.studentCode} · {rcp.courseTitle}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#475569]">
                            <p className="font-semibold text-[#0B1F3A]">
                              {formatEnumLabel(rcp.paymentMode)}
                            </p>
                            <p>{formatEnumLabel(rcp.feeComponent)}</p>
                            {(rcp.bankName || rcp.depositDate) && (
                              <p className="mt-0.5 text-[11px] text-[#174A85]">
                                {rcp.bankName ? `${rcp.bankName}` : ''}
                                {rcp.bankName && rcp.depositDate ? ' · ' : ''}
                                {rcp.depositDate ? `Dep: ${rcp.depositDate}` : ''}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums">
                            <p
                              className={`font-bold ${
                                rcp.isVoided
                                  ? 'line-through text-slate-500'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {formatInr(rcp.amountInr)}
                            </p>
                            {rcp.refundedAmountInr > 0 && (
                              <p className="text-xs text-rose-700">
                                Refunded: {formatInr(rcp.refundedAmountInr)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#475569]">
                            {formatDateTime(rcp.paymentDate)}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewReceipt(rcp)}
                                className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Printer className="h-3.5 w-3.5 text-[#174A85]" />
                                View / Print Receipt
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleQuickSaveReceiptPdf(rcp)}
                                title={`Save PDF for ${rcp.receiptNumber}`}
                                className="inline-flex items-center gap-1 rounded border border-[#F97316]/40 bg-[#FFF7ED] px-2.5 py-1.5 text-xs font-semibold text-[#C2410C] hover:bg-[#FFEDD5] whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Save PDF
                              </button>
                              <a
                                href={buildWhatsAppReceiptShareUrl({
                                  studentMobile:
                                    studentsById.get(rcp.studentId)?.mobile ??
                                    admissions.find(
                                      (a) => a.studentId === rcp.studentId
                                    )?.studentMobile ??
                                    null,
                                  receiptNumber: rcp.receiptNumber,
                                  studentName: rcp.studentName,
                                  studentCode: rcp.studentCode,
                                  courseTitle: rcp.courseTitle,
                                  amountPaidInr: rcp.amountInr,
                                  balanceDueInr:
                                    feePlansById.get(rcp.feePlanId)
                                      ?.balanceDueInr ?? 0,
                                  paymentModeLabel: formatEnumLabel(
                                    rcp.paymentMode
                                  ),
                                  paymentDateIso: rcp.paymentDate,
                                  transactionRef: rcp.transactionRef,
                                  isVoided: rcp.isVoided,
                                })}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`Send ${rcp.receiptNumber} via WhatsApp`}
                                className="inline-flex items-center gap-1 rounded bg-[#15803D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                WhatsApp
                              </a>
                              {canCollectFees &&
                                !rcp.isVoided &&
                                rcp.refundedAmountInr === 0 && (
                                  <button
                                    type="button"
                                    onClick={() => openCorrectionModal(rcp)}
                                    className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    Correct / Re-issue
                                  </button>
                                )}
                              {canIssueRefunds &&
                                !rcp.isVoided &&
                                remainingRefundable > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => openRefundModal(rcp)}
                                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Refund
                                  </button>
                                )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Refunds Ledger */}
          <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
            <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Issued Refunds Register ({refunds.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-sm">
                <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wider text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Refund #</th>
                    <th className="px-4 py-3">Student &amp; Receipt</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {refunds.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-6 text-center text-xs text-[#64748B]"
                      >
                        No refunds issued.
                      </td>
                    </tr>
                  ) : (
                    refunds.map((rfd) => (
                      <tr key={rfd.id}>
                        <td className="px-4 py-3 font-mono text-xs font-bold text-rose-700">
                          {rfd.refundNumber}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-semibold text-[#0B1F3A]">
                            {rfd.studentName}
                          </p>
                          <p className="font-mono text-[#64748B]">
                            {rfd.receiptNumber}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#475569]">
                          {rfd.reason}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#475569]">
                          {formatEnumLabel(rfd.refundMode)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-bold text-rose-700">
                          −{formatInr(rfd.amountInr)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: OFFICE EXPENSES */}
      {activeTab === 'expenses' &&
        (canManageExpenses || canApproveExpenses || canViewSummary) && (
          <div className="space-y-4">
            {/* Monthly Expense Governance Summary (Section 4) */}
            <div
              data-testid="monthly-expense-summary"
              className="rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0B1F3A]">
                    Monthly Expense Governance &amp; Category Breakdown
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Approved, pending, and vendor-level expenditure totals with voucher URL tracking.
                  </p>
                </div>
                {canExportReports && (
                  <button
                    type="button"
                    data-testid="export-finance-csv-btn"
                    onClick={() => {
                      try {
                        const headers = [
                          'Expense #',
                          'Date',
                          'Category',
                          'Vendor',
                          'Description',
                          'Amount (INR)',
                          'Mode',
                          'Approval Status',
                          'Voucher URL',
                        ];
                        const rows = expenses.map((e) => [
                          e.expenseNumber,
                          e.expenseDate,
                          e.category,
                          e.vendorName,
                          e.description,
                          e.amountInr,
                          e.paymentMode,
                          e.approvalStatus,
                          e.voucherAttachmentUrl ?? '',
                        ]);
                        const csv = buildSafeCsvContent(headers, rows);
                        devPreviewStore.recordReportExportAudit({
                          reportKey: 'office_expenses_ledger',
                          format: 'CSV',
                          rowCount: rows.length,
                          actorPermissions: user?.permissions,
                        });
                        if (
                          typeof window !== 'undefined' &&
                          typeof document !== 'undefined' &&
                          typeof URL !== 'undefined' &&
                          typeof URL.createObjectURL === 'function'
                        ) {
                          const blob = new Blob([csv], {
                            type: 'text/csv;charset=utf-8;',
                          });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `empower-expenses-${getTodayIsoDate()}.csv`;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                          URL.revokeObjectURL(url);
                        }
                        setBanner(
                          `Exported ${rows.length} expense records as formula-safe CSV (audit logged).`
                        );
                      } catch (err) {
                        setError(
                          err instanceof Error
                            ? err.message
                            : 'Unable to export expenses CSV.'
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Safe Expenses CSV
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-md border border-emerald-200 bg-emerald-50/60 px-3 py-2.5">
                  <p className="font-semibold text-emerald-900">Approved Total</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-800">
                    {formatInr(monthlyExpenseSummary.totalApprovedInr)}
                  </p>
                </div>
                <div className="rounded-md border border-amber-200 bg-amber-50/60 px-3 py-2.5">
                  <p className="font-semibold text-amber-900">Pending Approval</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-amber-800">
                    {formatInr(monthlyExpenseSummary.totalPendingInr)}
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 bg-[#F8FAFC] px-3 py-2.5">
                  <p className="font-semibold text-[#334155]">
                    Top Categories ({monthlyExpenseSummary.byCategory.length})
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#475569] truncate">
                    {monthlyExpenseSummary.byCategory.length === 0
                      ? 'No expenses recorded'
                      : monthlyExpenseSummary.byCategory
                          .slice(0, 3)
                          .map(
                            (c) =>
                              `${formatEnumLabel(c.category)}: ${formatInr(
                                c.approvedInr + c.pendingInr
                              )}`
                          )
                          .join(' · ')}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-lg border border-[#E2E8F0] bg-white p-4 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="search"
                  value={expenseSearch}
                  onChange={(e) => setExpenseSearch(e.target.value)}
                  placeholder="Search expense #, vendor, or description…"
                  aria-label="Search office expenses"
                  className="w-full rounded-lg border border-[#CBD5E1] py-2 pl-9 pr-3 text-sm text-[#0B1F3A]"
                />
              </div>
              <select
                value={expenseCategoryFilter}
                onChange={(e) =>
                  setExpenseCategoryFilter(
                    e.target.value as ExpenseCategory | ''
                  )
                }
                aria-label="Filter expenses by category"
                className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
              >
                <option value="">All Categories</option>
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {formatEnumLabel(cat)}
                  </option>
                ))}
              </select>
              <select
                value={expenseStatusFilter}
                onChange={(e) =>
                  setExpenseStatusFilter(
                    e.target.value as ExpenseApprovalStatus | ''
                  )
                }
                aria-label="Filter expenses by approval status"
                className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
              >
                <option value="">All Approval Statuses</option>
                {EXPENSE_APPROVAL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {formatEnumLabel(st)}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-sm">
                  <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wider text-[#475569]">
                    <tr>
                      <th className="px-4 py-3">Expense #</th>
                      <th className="px-4 py-3">Category &amp; Vendor</th>
                      <th className="px-4 py-3">Date &amp; Mode</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Approval</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {expenses.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-10 text-center text-sm text-[#64748B]"
                        >
                          No office expenses match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      expenses.map((exp) => (
                        <tr key={exp.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3.5 font-mono text-xs font-bold text-[#174A85]">
                            {exp.expenseNumber}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-[#0B1F3A]">
                              {exp.vendorName}
                            </p>
                            <p className="text-xs text-[#64748B]">
                              {formatEnumLabel(exp.category)} · {exp.description}
                            </p>
                            {exp.voucherAttachmentUrl && (
                              <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-emerald-700">
                                <Paperclip className="h-3 w-3" />
                                Voucher attached: {exp.voucherAttachmentUrl}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#475569]">
                            <p>{exp.expenseDate}</p>
                            <p>{formatEnumLabel(exp.paymentMode)}</p>
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums font-bold text-[#0B1F3A]">
                            {formatInr(exp.amountInr)}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${getExpenseStatusBadgeClass(
                                exp.approvalStatus
                              )}`}
                            >
                              {formatEnumLabel(exp.approvalStatus)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {canManageExpenses && (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`attach-voucher-${exp.expenseNumber}`}
                                    onClick={() => {
                                      setVoucherExpense(exp);
                                      setVoucherUrlInput(
                                        exp.voucherAttachmentUrl ?? ''
                                      );
                                      setVoucherError(null);
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs font-semibold text-[#174A85] hover:border-[#174A85] cursor-pointer"
                                  >
                                    <Paperclip className="h-3 w-3" />
                                    {exp.voucherAttachmentUrl
                                      ? 'Voucher'
                                      : 'Attach Voucher'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditExpenseModal(exp)}
                                    className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] cursor-pointer"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    Edit
                                  </button>
                                </>
                              )}
                              {canApproveExpenses &&
                              exp.approvalStatus === 'PENDING' ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={reviewingExpenseId === exp.id}
                                    onClick={() =>
                                      void handleReviewExpense(
                                        exp.id,
                                        'APPROVED'
                                      )
                                    }
                                    className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={reviewingExpenseId === exp.id}
                                    onClick={() =>
                                      void handleReviewExpense(
                                        exp.id,
                                        'REJECTED'
                                      )
                                    }
                                    className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </>
                              ) : (
                                <span className="text-xs text-[#64748B]">
                                  {exp.approvedByLabel ?? 'Reviewed'}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

      {/* TAB 4: BANK DEPOSIT LEDGER */}
      {activeTab === 'bank_deposits' &&
        (canCollectFees || canManageExpenses || canViewSummary) && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Office Cash-to-Bank Deposit Ledger
                </h3>
                <p className="text-xs text-[#64748B]">
                  Records internal transfers from Cash in Hand into institute
                  bank accounts with overdraft protection.
                </p>
              </div>
              {(canCollectFees || canManageExpenses) && (
                <button
                  type="button"
                  onClick={openCreateDepositModal}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Bank Deposit
                </button>
              )}
            </div>

            <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-sm">
                  <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wider text-[#475569]">
                    <tr>
                      <th className="px-4 py-3">Deposit Code</th>
                      <th className="px-4 py-3">Bank Account &amp; Notes</th>
                      <th className="px-4 py-3">Deposit Date</th>
                      <th className="px-4 py-3">Slip / UTR Ref</th>
                      <th className="px-4 py-3">Deposited By</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {bankDeposits.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-10 text-center text-sm text-[#64748B]"
                        >
                          No cash-to-bank deposits recorded yet.
                        </td>
                      </tr>
                    ) : (
                      bankDeposits.map((dep) => (
                        <tr key={dep.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3.5 font-mono text-xs font-bold text-[#174A85]">
                            {dep.depositCode}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-[#0B1F3A]">
                              {dep.bankAccountName}
                            </p>
                            {dep.notes && (
                              <p className="text-xs text-[#64748B]">
                                {dep.notes}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs tabular-nums text-[#475569]">
                            {dep.depositDate}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-[#475569]">
                            {dep.slipOrUtrRef ?? '—'}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#475569]">
                            <p>{dep.depositedBy ?? '—'}</p>
                            <p className="text-[11px] text-[#64748B]">
                              {formatDateTime(dep.updatedAt)}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums font-bold text-[#174A85]">
                            {formatInr(dep.amountInr)}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            {(canCollectFees || canManageExpenses) && (
                              <button
                                type="button"
                                onClick={() => openEditDepositModal(dep)}
                                className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

      {/* TAB 5: RAZORPAY & BANK UPI QR VERIFICATION QUEUE */}
      {activeTab === 'payment_submissions' && canViewFees && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-lg border border-[#E2E8F0] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Razorpay &amp; Bank UPI QR Payment Verification Queue
              </h3>
              <p className="text-xs text-[#64748B]">
                Reconcile student-submitted UTR / Razorpay references against
                bank settlements before issuing immutable fee receipts.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="search"
                  value={submissionSearch}
                  onChange={(e) => setSubmissionSearch(e.target.value)}
                  placeholder="Search UTR, ref, student…"
                  aria-label="Search payment submissions"
                  className="rounded-lg border border-[#CBD5E1] py-1.5 pl-8 pr-3 text-xs text-[#0B1F3A]"
                />
              </div>
              <select
                aria-label="Filter submission status"
                value={submissionStatusFilter}
                onChange={(e) =>
                  setSubmissionStatusFilter(
                    e.target.value as FeePaymentSubmissionStatus | ''
                  )
                }
                className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A]"
              >
                <option value="">All Statuses</option>
                {PAYMENT_SUBMISSION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {formatEnumLabel(st)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Submission Ref &amp; Mode</th>
                    <th className="px-4 py-3">Student &amp; Course</th>
                    <th className="px-4 py-3">Amount &amp; UTR / Ref</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Verification Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {paymentSubmissions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-xs text-[#64748B]"
                      >
                        No Razorpay or Bank UPI QR fee submissions match the
                        current filters.
                      </td>
                    </tr>
                  ) : (
                    paymentSubmissions.map((sub) => (
                      <tr
                        key={sub.id}
                        data-testid={`payment-submission-row-${sub.submissionRef}`}
                        className="hover:bg-[#F8FAFC]"
                      >
                        <td className="px-4 py-3">
                          <p className="font-mono font-bold text-[#0B1F3A]">
                            {sub.submissionRef}
                          </p>
                          <p className="mt-0.5 text-[11px] font-semibold text-[#174A85]">
                            {sub.paymentMethod === 'RAZORPAY'
                              ? 'Razorpay Gateway'
                              : 'Bank UPI QR'}
                          </p>
                          <p className="text-[10px] text-[#64748B]">
                            {formatDateTime(sub.createdAt)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#0B1F3A]">
                            {sub.studentName}
                          </p>
                          <p className="text-[11px] text-[#475569]">
                            {sub.courseTitle}
                          </p>
                          <p className="font-mono text-[10px] text-[#64748B]">
                            {sub.studentOrAdmissionId
                              ? `${sub.studentOrAdmissionId} · `
                              : ''}
                            {sub.mobile}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-mono font-bold text-[#0B1F3A]">
                            {formatInr(sub.amountInr)}
                          </p>
                          <p className="font-mono text-[11px] text-[#174A85]">
                            UTR/Ref: {sub.utrOrReference}
                          </p>
                          {sub.gatewayOrderId && (
                            <p className="font-mono text-[10px] text-[#64748B]">
                              Order: {sub.gatewayOrderId}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              sub.status === 'VERIFIED'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : sub.status === 'REJECTED'
                                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                                  : 'border-amber-200 bg-amber-50 text-amber-800'
                            }`}
                          >
                            {formatEnumLabel(sub.status)}
                          </span>
                          {sub.issuedReceiptNumber && (
                            <p className="mt-1 font-mono text-[10px] font-bold text-emerald-700">
                              Receipt: {sub.issuedReceiptNumber}
                            </p>
                          )}
                          {sub.verificationRemark && (
                            <p className="mt-0.5 text-[10px] text-[#64748B]">
                              {sub.verificationRemark}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {sub.status === 'PENDING_VERIFICATION' &&
                          canCollectFees ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  openVerifySubmissionModal(sub, 'VERIFIED')
                                }
                                className="rounded-md bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 cursor-pointer"
                              >
                                Verify &amp; Receipt
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openVerifySubmissionModal(sub, 'REJECTED')
                                }
                                className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          ) : sub.issuedReceiptId ? (
                            <button
                              type="button"
                              onClick={() => {
                                const hit = receipts.find(
                                  (r) => r.id === sub.issuedReceiptId
                                );
                                if (hit) setPreviewReceipt(hit);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                            >
                              <Receipt className="h-3.5 w-3.5 text-[#174A85]" />
                              View / Print Receipt
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#64748B]">
                              Processed
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: FEE PAYMENT LINKS & STRICT EXPIRY ENFORCEMENT (Section 4) */}
      {activeTab === 'payment_links' && canViewFees && (
        <div data-testid="payment-links-panel" className="space-y-4">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A]">
                  <Link2 className="h-4 w-4 text-[#174A85]" />
                  Time-Bound Fee Payment Links &amp; Expiry Enforcement
                </h3>
                <p className="text-xs text-[#64748B]">
                  Generate controlled online fee links tied to a student&apos;s fee plan. Expired links are automatically locked and cannot be redeemed.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Strict Expiry &amp; Immutable Receipt Audit
              </span>
            </div>

            {linkNotice && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <span>{linkNotice}</span>
              </div>
            )}
            {linkError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{linkError}</span>
              </div>
            )}

            {canCollectFees && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setLinkNotice(null);
                  setLinkError(null);
                  try {
                    const chosenPlanId =
                      linkFeePlanId ||
                      feePlans.find((fp) => fp.balanceDueInr > 0)?.id ||
                      feePlans[0]?.id ||
                      '';
                    const created = devPreviewStore.createPaymentLink({
                      feePlanId: chosenPlanId,
                      amountInr: Number(linkAmount),
                      installmentLabel: linkInstallmentLabel,
                      expiresInHours: Number(linkExpiresInHours) || 48,
                      discountOrScholarshipNote:
                        linkScholarshipNote.trim() || null,
                      actorPermissions: user?.permissions,
                    });
                    setPaymentLinks(devPreviewStore.listPaymentLinks());
                    setLinkAmount('');
                    setLinkScholarshipNote('');
                    setLinkNotice(
                      `Payment link ${created.linkCode} created for ${created.studentName} (${formatInr(
                        created.amountInr
                      )}, expires ${formatDateTime(created.expiresAt)}).`
                    );
                  } catch (err) {
                    setLinkError(
                      err instanceof Error
                        ? err.message
                        : 'Unable to create payment link.'
                    );
                  }
                }}
                className="grid grid-cols-1 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:grid-cols-6"
              >
                <div className="sm:col-span-2">
                  <label
                    htmlFor="paylink-plan-select"
                    className="block text-[11px] font-semibold text-[#334155] mb-1"
                  >
                    Student Fee Plan
                  </label>
                  <select
                    id="paylink-plan-select"
                    value={
                      linkFeePlanId ||
                      feePlans.find((fp) => fp.balanceDueInr > 0)?.id ||
                      feePlans[0]?.id ||
                      ''
                    }
                    onChange={(e) => setLinkFeePlanId(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  >
                    {feePlans.map((fp) => (
                      <option key={fp.id} value={fp.id}>
                        {fp.studentName} ({fp.studentCode}) · Due{' '}
                        {formatInr(fp.balanceDueInr)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="paylink-amount-input"
                    className="block text-[11px] font-semibold text-[#334155] mb-1"
                  >
                    Amount (INR)
                  </label>
                  <input
                    id="paylink-amount-input"
                    type="number"
                    min={1}
                    required
                    value={linkAmount}
                    onChange={(e) => setLinkAmount(e.target.value)}
                    placeholder="e.g. 2000"
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#0B1F3A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="paylink-expiry-hours"
                    className="block text-[11px] font-semibold text-[#334155] mb-1"
                  >
                    Expiry (Hours)
                  </label>
                  <input
                    id="paylink-expiry-hours"
                    type="number"
                    min={1}
                    max={720}
                    required
                    value={linkExpiresInHours}
                    onChange={(e) => setLinkExpiresInHours(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#0B1F3A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="paylink-label-input"
                    className="block text-[11px] font-semibold text-[#334155] mb-1"
                  >
                    Installment Label
                  </label>
                  <input
                    id="paylink-label-input"
                    type="text"
                    required
                    value={linkInstallmentLabel}
                    onChange={(e) => setLinkInstallmentLabel(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    data-testid="create-payment-link-btn"
                    className="w-full rounded-md bg-[#0B1F3A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#174A85] cursor-pointer"
                  >
                    Generate Link
                  </button>
                </div>

                <div className="sm:col-span-6">
                  <input
                    type="text"
                    value={linkScholarshipNote}
                    onChange={(e) => setLinkScholarshipNote(e.target.value)}
                    placeholder="Optional scholarship / promo discount reference note (e.g. Merit Discount ₹500 applied)"
                    aria-label="Scholarship or discount note"
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  />
                </div>
              </form>
            )}
          </div>

          <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Link Code</th>
                    <th className="px-4 py-3">Student &amp; Course</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Expiry &amp; Receipt</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {paymentLinks.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-xs text-[#64748B]"
                      >
                        No fee payment links generated yet.
                      </td>
                    </tr>
                  ) : (
                    paymentLinks.map((lnk) => {
                      const effectiveStatus =
                        resolveEffectivePaymentLinkStatus(lnk);
                      return (
                        <tr
                          key={lnk.id}
                          data-testid={`payment-link-row-${lnk.linkCode}`}
                          className="hover:bg-[#F8FAFC]"
                        >
                          <td className="px-4 py-3 font-mono font-bold text-[#174A85]">
                            {lnk.linkCode}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#0B1F3A]">
                              {lnk.studentName} ({lnk.studentCode})
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {lnk.courseTitle} · {lnk.installmentLabel}
                            </p>
                            {lnk.discountOrScholarshipNote && (
                              <p className="text-[10px] text-emerald-700">
                                {lnk.discountOrScholarshipNote}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-bold tabular-nums text-[#0B1F3A]">
                            {formatInr(lnk.amountInr)}
                          </td>
                          <td className="px-4 py-3 text-[11px] text-[#475569]">
                            <p>Expires: {formatDateTime(lnk.expiresAt)}</p>
                            {lnk.receiptNumber && (
                              <p className="font-mono font-bold text-emerald-700">
                                Receipt: {lnk.receiptNumber}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-bold ${
                                effectiveStatus === 'REDEEMED'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : effectiveStatus === 'ACTIVE'
                                    ? 'border-sky-200 bg-sky-50 text-sky-800'
                                    : effectiveStatus === 'EXPIRED'
                                      ? 'border-rose-200 bg-rose-50 text-rose-800'
                                      : 'border-slate-300 bg-slate-100 text-slate-700'
                              }`}
                            >
                              {effectiveStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {effectiveStatus === 'ACTIVE' && canCollectFees ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  data-testid={`redeem-link-${lnk.linkCode}`}
                                  onClick={() => {
                                    setLinkNotice(null);
                                    setLinkError(null);
                                    try {
                                      const res =
                                        devPreviewStore.redeemPaymentLink(
                                          lnk.id
                                        );
                                      setPaymentLinks(
                                        devPreviewStore.listPaymentLinks()
                                      );
                                      setLinkNotice(
                                        `Link ${res.link.linkCode} redeemed! Official receipt ${res.receipt.receiptNumber} issued.`
                                      );
                                      void loadFinanceWorkspace();
                                    } catch (err) {
                                      setLinkError(
                                        err instanceof Error
                                          ? err.message
                                          : 'Unable to redeem payment link.'
                                      );
                                    }
                                  }}
                                  className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 cursor-pointer"
                                >
                                  Redeem &amp; Receipt
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLinkNotice(null);
                                    setLinkError(null);
                                    try {
                                      devPreviewStore.cancelPaymentLink(lnk.id);
                                      setPaymentLinks(
                                        devPreviewStore.listPaymentLinks()
                                      );
                                      setLinkNotice(
                                        `Link ${lnk.linkCode} cancelled.`
                                      );
                                    } catch (err) {
                                      setLinkError(
                                        err instanceof Error
                                          ? err.message
                                          : 'Unable to cancel link.'
                                      );
                                    }
                                  }}
                                  className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : effectiveStatus === 'EXPIRED' ? (
                              <span className="text-[11px] font-semibold text-rose-700">
                                Expired (Locked)
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#64748B]">
                                {effectiveStatus === 'REDEEMED'
                                  ? 'Settled'
                                  : 'Closed'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ATTACH / UPDATE EXPENSE VOUCHER URL */}
      {voucherExpense && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Attach Expense Voucher URL"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setVoucherError(null);
              try {
                const safeUrl = sanitizeAttachmentUrl(voucherUrlInput);
                devPreviewStore.attachExpenseVoucher(voucherExpense.id, safeUrl);
                setVoucherExpense(null);
                setVoucherUrlInput('');
                setBanner(
                  safeUrl
                    ? `Voucher attachment linked to expense ${voucherExpense.expenseNumber}.`
                    : `Voucher attachment cleared from expense ${voucherExpense.expenseNumber}.`
                );
                void loadFinanceWorkspace();
              } catch (err) {
                setVoucherError(
                  err instanceof Error
                    ? err.message
                    : 'Invalid voucher attachment URL.'
                );
              }
            }}
            className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Voucher Attachment · {voucherExpense.expenseNumber}
              </h3>
              <button
                type="button"
                aria-label="Close voucher modal"
                onClick={() => setVoucherExpense(null)}
                className="p-1 text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {voucherError && (
              <div
                role="alert"
                className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
              >
                {voucherError}
              </div>
            )}
            <div>
              <label
                htmlFor="expense-voucher-url"
                className="block text-xs font-semibold text-[#334155] mb-1"
              >
                Verified Voucher / Bill URL (https:// or /uploads/…)
              </label>
              <input
                id="expense-voucher-url"
                type="text"
                value={voucherUrlInput}
                onChange={(e) => setVoucherUrlInput(e.target.value)}
                placeholder="https://drive.google.com/file/d/... or /uploads/voucher-01.pdf"
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
              <button
                type="button"
                onClick={() => setVoucherExpense(null)}
                className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="save-voucher-url-btn"
                className="rounded-md bg-[#174A85] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#0B1F3A] cursor-pointer"
              >
                Save Voucher URL
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: VERIFY / REJECT ONLINE PAYMENT SUBMISSION */}
      {verifyingSubmission && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Verify Online Fee Payment Submission"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E2E8F0] bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                {verifyDecision === 'VERIFIED'
                  ? `Verify & Issue Receipt — ${verifyingSubmission.submissionRef}`
                  : `Reject Payment Submission — ${verifyingSubmission.submissionRef}`}
              </h3>
              <button
                type="button"
                onClick={() => setVerifyingSubmission(null)}
                aria-label="Close payment verification modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleVerifySubmission} className="space-y-4 p-5">
              {verifyError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {verifyError}
                </div>
              )}

              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs space-y-1">
                <p className="font-bold text-[#0B1F3A]">
                  {verifyingSubmission.studentName} ·{' '}
                  {verifyingSubmission.courseTitle}
                </p>
                <p className="font-mono text-[#174A85]">
                  {formatInr(verifyingSubmission.amountInr)} · UTR/Ref:{' '}
                  {verifyingSubmission.utrOrReference}
                </p>
              </div>

              {verifyDecision === 'VERIFIED' && (
                <>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
                    <input
                      type="checkbox"
                      checked={verifyIssueReceipt}
                      onChange={(e) => setVerifyIssueReceipt(e.target.checked)}
                    />
                    Issue official immutable Fee Receipt into Student Ledger
                  </label>

                  {verifyIssueReceipt && (
                    <div>
                      <label
                        htmlFor="verify-fee-plan-select"
                        className="block text-xs font-semibold text-[#334155]"
                      >
                        Link to Student Fee Plan
                      </label>
                      <select
                        id="verify-fee-plan-select"
                        value={verifyFeePlanId}
                        onChange={(e) => setVerifyFeePlanId(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                      >
                        <option value="">
                          Verify reference only (no fee plan linked yet)
                        </option>
                        {feePlans.map((fp) => (
                          <option key={fp.id} value={fp.id}>
                            {fp.studentName} ({fp.studentCode}) · {fp.courseTitle}{' '}
                            · Due {formatInr(fp.balanceDueInr)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </>
              )}

              <div>
                <label
                  htmlFor="verify-submission-remark"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  {verifyDecision === 'REJECTED'
                    ? 'Rejection Reason (Required) *'
                    : 'Bank Settlement / Verification Remark (Optional)'}
                </label>
                <textarea
                  id="verify-submission-remark"
                  rows={2}
                  required={verifyDecision === 'REJECTED'}
                  value={verifyRemark}
                  onChange={(e) => setVerifyRemark(e.target.value)}
                  placeholder={
                    verifyDecision === 'REJECTED'
                      ? 'e.g. UTR reference not found in HDFC settlement statement.'
                      : 'e.g. Verified in HDFC Bank statement dated today.'
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setVerifyingSubmission(null)}
                  className="rounded-md border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={verifySubmitting}
                  data-testid="confirm-verify-submission-btn"
                  className={`rounded-md px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60 ${
                    verifyDecision === 'VERIFIED'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-rose-700 hover:bg-rose-800'
                  }`}
                >
                  {verifySubmitting
                    ? 'Processing…'
                    : verifyDecision === 'VERIFIED'
                      ? 'Confirm Verification'
                      : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE FEE PLAN */}
      {showCreatePlanModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create Student Fee Plan"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Create Student Fee Plan
              </h3>
              <button
                type="button"
                onClick={() => setShowCreatePlanModal(false)}
                aria-label="Close create fee plan modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateFeePlan} className="space-y-4 p-5">
              {planFormError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {planFormError}
                </div>
              )}

              <div>
                <label
                  htmlFor="fee-plan-enrollment"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Student Enrollment
                </label>
                <select
                  id="fee-plan-enrollment"
                  value={planEnrollmentId}
                  onChange={(e) => handleEnrollmentChange(e.target.value)}
                  required
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                >
                  {eligibleAdmissions.length === 0 ? (
                    <option value="">
                      All current enrollments already have fee plans
                    </option>
                  ) : (
                    eligibleAdmissions.map((adm) => (
                      <option key={adm.id} value={adm.enrollment?.id ?? ''}>
                        {adm.studentName} ({adm.studentCode}) — {adm.courseTitle}{' '}
                        [{adm.enrollment?.enrollmentCode}]
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="fee-plan-online-fee"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Online Course Fee (INR)
                  </label>
                  <input
                    id="fee-plan-online-fee"
                    type="number"
                    min={0}
                    value={planOnlineFee}
                    onChange={(e) => setPlanOnlineFee(e.target.value)}
                    required
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="fee-plan-discount"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Discount / Scholarship (INR)
                  </label>
                  <input
                    id="fee-plan-discount"
                    type="number"
                    min={0}
                    value={planDiscount}
                    onChange={(e) => setPlanDiscount(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A]"
                  />
                </div>
              </div>

              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planClassroomOpted}
                    onChange={(e) => setPlanClassroomOpted(e.target.checked)}
                    className="rounded border-[#CBD5E1]"
                  />
                  Include Optional Classroom Practical Training Fee (Separated)
                </label>
                {planClassroomOpted && (
                  <div>
                    <label
                      htmlFor="fee-plan-classroom-fee"
                      className="block text-xs font-semibold text-[#334155]"
                    >
                      Optional Classroom Fee (INR)
                    </label>
                    <input
                      id="fee-plan-classroom-fee"
                      type="number"
                      min={0}
                      value={planClassroomFee}
                      onChange={(e) => setPlanClassroomFee(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm tabular-nums text-[#0B1F3A]"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between rounded-md border border-[#174A85]/20 bg-[#F0F7FF] px-4 py-2.5 text-xs">
                <span className="font-semibold text-[#174A85]">
                  Gross Fee: {formatInr(computedGrossFee)}
                </span>
                <span className="font-bold tabular-nums text-[#0B1F3A] text-sm">
                  Net Payable: {formatInr(computedNetPayable)}
                </span>
              </div>

              <div>
                <label
                  htmlFor="fee-plan-type"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Payment Schedule Type
                </label>
                <select
                  id="fee-plan-type"
                  value={planType}
                  onChange={(e) =>
                    handlePlanTypeChange(e.target.value as FeePlanType)
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                >
                  <option value="FULL">Full One-Time Payment</option>
                  <option value="INSTALLMENT">Installment Schedule</option>
                </select>
              </div>

              {planType === 'INSTALLMENT' && (
                <div className="space-y-2 rounded-md border border-[#E2E8F0] p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#0B1F3A]">
                      Installment Schedule (Sum:{' '}
                      <span
                        className={
                          installmentScheduleSum === computedNetPayable
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }
                      >
                        {formatInr(installmentScheduleSum)}
                      </span>{' '}
                      / {formatInr(computedNetPayable)})
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setPlanInstallments((prev) => [
                          ...prev,
                          {
                            id: `inst-${Date.now()}`,
                            dueDate: getTodayIsoDate(),
                            amountInr: '0',
                          },
                        ])
                      }
                      className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
                    >
                      + Add Row
                    </button>
                  </div>
                  {planInstallments.map((row, idx) => (
                    <div
                      key={row.id}
                      className="flex items-center gap-2 text-xs"
                    >
                      <span className="w-6 font-mono text-[#64748B]">
                        #{idx + 1}
                      </span>
                      <input
                        type="date"
                        value={row.dueDate}
                        onChange={(e) =>
                          setPlanInstallments((prev) =>
                            prev.map((item) =>
                              item.id === row.id
                                ? { ...item, dueDate: e.target.value }
                                : item
                            )
                          )
                        }
                        required
                        className="flex-1 rounded border border-[#CBD5E1] px-2 py-1.5 text-[#0B1F3A]"
                      />
                      <input
                        type="number"
                        min={1}
                        value={row.amountInr}
                        onChange={(e) =>
                          setPlanInstallments((prev) =>
                            prev.map((item) =>
                              item.id === row.id
                                ? { ...item, amountInr: e.target.value }
                                : item
                            )
                          )
                        }
                        required
                        className="w-28 rounded border border-[#CBD5E1] px-2 py-1.5 text-right tabular-nums text-[#0B1F3A]"
                      />
                      {planInstallments.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPlanInstallments((prev) =>
                              prev.filter((item) => item.id !== row.id)
                            )
                          }
                          aria-label={`Remove installment ${idx + 1}`}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label
                  htmlFor="fee-plan-notes"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Notes (Optional)
                </label>
                <input
                  id="fee-plan-notes"
                  type="text"
                  value={planNotes}
                  onChange={(e) => setPlanNotes(e.target.value)}
                  placeholder="Installment or scholarship remark"
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreatePlanModal(false)}
                  className="rounded-md border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={planSubmitting || eligibleAdmissions.length === 0}
                  className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                >
                  {planSubmitting ? 'Creating Plan…' : 'Create Fee Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD FEE PAYMENT */}
      {paymentPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Record Fee Payment"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Collect Fee Payment
                </h3>
                <p className="text-xs text-[#64748B]">
                  {paymentPlan.studentName} ({paymentPlan.studentCode}) · Due:{' '}
                  <span className="font-bold text-[#C2410C]">
                    {formatInr(paymentPlan.balanceDueInr)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentPlan(null)}
                aria-label="Close collect payment modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-4 p-5">
              {paymentError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {paymentError}
                </div>
              )}

              {feePlans.filter((fp) => fp.balanceDueInr > 0).length > 0 && (
                <div>
                  <label
                    htmlFor="payment-fee-plan-select"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Student Fee Plan *
                  </label>
                  <select
                    id="payment-fee-plan-select"
                    value={paymentPlan.id}
                    onChange={(e) => {
                      const nextPlan = feePlans.find(
                        (fp) => fp.id === e.target.value
                      );
                      if (nextPlan) {
                        openPaymentModal(nextPlan);
                      }
                    }}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {feePlans
                      .filter((fp) => fp.balanceDueInr > 0)
                      .map((fp) => (
                        <option key={fp.id} value={fp.id}>
                          {fp.studentName} ({fp.studentCode}) — {fp.courseTitle} · Due:{' '}
                          {formatInr(fp.balanceDueInr)}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {paymentPlan.installments.length > 0 && (
                <div>
                  <label
                    htmlFor="payment-installment"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Apply Against Installment (Optional)
                  </label>
                  <select
                    id="payment-installment"
                    value={paymentInstallmentId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setPaymentInstallmentId(nextId);
                      const inst = paymentPlan.installments.find(
                        (i) => i.id === nextId
                      );
                      if (inst && inst.remainingAmountInr > 0) {
                        setPaymentAmount(String(inst.remainingAmountInr));
                      }
                    }}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    <option value="">General Fee Plan Payment</option>
                    {paymentPlan.installments
                      .filter(
                        (inst) =>
                          inst.remainingAmountInr > 0 &&
                          inst.status !== 'WAIVED'
                      )
                      .map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          Installment #{inst.installmentNumber} (Due{' '}
                          {inst.dueDate}) — Remaining{' '}
                          {formatInr(inst.remainingAmountInr)}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="payment-amount"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Amount Received (INR)
                  </label>
                  <input
                    id="payment-amount"
                    type="number"
                    min={1}
                    max={paymentPlan.balanceDueInr}
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    required
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="payment-mode"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Payment Mode
                  </label>
                  <select
                    id="payment-mode"
                    value={paymentMode}
                    onChange={(e) =>
                      setPaymentMode(e.target.value as PaymentMode)
                    }
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {formatEnumLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="payment-component"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Fee Component
                  </label>
                  <select
                    id="payment-component"
                    value={paymentComponent}
                    onChange={(e) =>
                      setPaymentComponent(e.target.value as FeeComponent)
                    }
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {FEE_COMPONENTS.map((c) => (
                      <option key={c} value={c}>
                        {formatEnumLabel(c)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="payment-ref"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Transaction / UTR Ref
                  </label>
                  <input
                    id="payment-ref"
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="UTR / Cash slip / Razorpay ID"
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
              </div>

              {(paymentMode === 'BANK_TRANSFER' ||
                paymentMode === 'CHEQUE') && (
                <div className="grid grid-cols-1 gap-3 rounded-md border border-[#174A85]/20 bg-[#F0F7FF] p-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="payment-bank-name"
                      className="block text-xs font-semibold text-[#174A85]"
                    >
                      Sender / Deposit Bank Name
                    </label>
                    <input
                      id="payment-bank-name"
                      type="text"
                      value={paymentBankName}
                      onChange={(e) => setPaymentBankName(e.target.value)}
                      placeholder="e.g. SBI Varanasi / HDFC Bank"
                      className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1F3A]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="payment-deposit-date"
                      className="block text-xs font-semibold text-[#174A85]"
                    >
                      Deposit / Value Date
                    </label>
                    <input
                      id="payment-deposit-date"
                      type="date"
                      value={paymentDepositDate}
                      onChange={(e) => setPaymentDepositDate(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm tabular-nums text-[#0B1F3A]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="payment-remarks"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Remarks (Optional)
                </label>
                <input
                  id="payment-remarks"
                  type="text"
                  value={paymentRemarks}
                  onChange={(e) => setPaymentRemarks(e.target.value)}
                  placeholder="Receipt note"
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentPlan(null)}
                  className="rounded-md border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paymentSubmitting}
                  className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {paymentSubmitting
                    ? 'Recording…'
                    : 'Record Payment & Generate Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EXECUTIVE COMPREHENSIVE COURSE FEE INVOICE & OFFICIAL RECEIPT */}
      {previewReceipt && (() => {
        const matchedPlan = feePlansById.get(previewReceipt.feePlanId) ?? null;
        const matchedStudent =
          studentsById.get(previewReceipt.studentId) ?? null;
        const matchedAdmission =
          admissions.find(
            (a) =>
              a.studentId === previewReceipt.studentId &&
              (!matchedPlan || a.enrollment?.id === matchedPlan.enrollmentId)
          ) ??
          admissions.find((a) => a.studentId === previewReceipt.studentId) ??
          null;
        return (
          <CourseFeeInvoiceModal
            receipt={previewReceipt}
            feePlan={matchedPlan}
            student={matchedStudent}
            admission={matchedAdmission}
            studentEmail={
              matchedStudent?.email ?? matchedAdmission?.studentEmail ?? null
            }
            batchName={matchedAdmission?.batchCode ?? null}
            onClose={() => setPreviewReceipt(null)}
          />
        );
      })()}

      {/* MODAL: ISSUE REFUND */}
      {refundReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Issue Fee Refund"
        >
          <div className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Issue Fee Refund
                </h3>
                <p className="font-mono text-xs text-[#64748B]">
                  {refundReceipt.receiptNumber} · {refundReceipt.studentName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRefundReceipt(null)}
                aria-label="Close refund modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleIssueRefund} className="space-y-4 p-5">
              {refundError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {refundError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="refund-amount"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Refund Amount (INR)
                  </label>
                  <input
                    id="refund-amount"
                    type="number"
                    min={1}
                    max={Math.max(
                      0,
                      refundReceipt.amountInr - refundReceipt.refundedAmountInr
                    )}
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    required
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="refund-mode"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Refund Mode
                  </label>
                  <select
                    id="refund-mode"
                    value={refundMode}
                    onChange={(e) =>
                      setRefundMode(e.target.value as PaymentMode)
                    }
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {formatEnumLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="refund-reason"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Mandatory Audit Reason
                </label>
                <textarea
                  id="refund-reason"
                  rows={3}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  required
                  placeholder="Provide documented reason for refund"
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRefundReceipt(null)}
                  className="rounded-md border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={refundSubmitting}
                  className="rounded-md bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
                >
                  {refundSubmitting ? 'Issuing…' : 'Confirm Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD OFFICE EXPENSE */}
      {showExpenseModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Record Office Expense"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Record Office Expense
              </h3>
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                aria-label="Close record expense modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateExpense} className="space-y-4 p-5">
              {expError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {expError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="expense-category"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Category
                  </label>
                  <select
                    id="expense-category"
                    value={expCategory}
                    onChange={(e) =>
                      setExpCategory(e.target.value as ExpenseCategory)
                    }
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {formatEnumLabel(cat)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="expense-vendor"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Vendor / Payee Name
                  </label>
                  <input
                    id="expense-vendor"
                    type="text"
                    value={expVendor}
                    onChange={(e) => setExpVendor(e.target.value)}
                    required
                    placeholder="Vendor or service provider"
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="expense-amount"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Amount (INR)
                  </label>
                  <input
                    id="expense-amount"
                    type="number"
                    min={1}
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    required
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="expense-date"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Expense Date
                  </label>
                  <input
                    id="expense-date"
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    required
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="expense-mode"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Payment Mode
                  </label>
                  <select
                    id="expense-mode"
                    value={expMode}
                    onChange={(e) => setExpMode(e.target.value as PaymentMode)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {formatEnumLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="expense-description"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Description
                </label>
                <textarea
                  id="expense-description"
                  rows={2}
                  value={expDescription}
                  onChange={(e) => setExpDescription(e.target.value)}
                  required
                  placeholder="Purpose of office expense"
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="rounded-md border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={expSubmitting}
                  className="rounded-md bg-[#F97316] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] disabled:opacity-50 cursor-pointer"
                >
                  {expSubmitting ? 'Recording…' : 'Submit Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT FEE PLAN */}
      {editingPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Student Fee Plan"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Edit Fee Plan
                </h3>
                <p className="text-xs text-[#64748B]">
                  {editingPlan.studentName} ({editingPlan.studentCode}) · Paid:{' '}
                  {formatInr(editingPlan.paidAmountInr)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                aria-label="Close edit fee plan modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateFeePlan} className="space-y-4 p-5">
              {editPlanError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {editPlanError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-plan-online-fee"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Online Course Fee (INR)
                  </label>
                  <input
                    id="edit-plan-online-fee"
                    type="number"
                    min={0}
                    value={editPlanOnlineFee}
                    onChange={(e) => setEditPlanOnlineFee(e.target.value)}
                    required
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-plan-discount"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Discount (INR)
                  </label>
                  <input
                    id="edit-plan-discount"
                    type="number"
                    min={0}
                    value={editPlanDiscount}
                    onChange={(e) => setEditPlanDiscount(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A]"
                  />
                </div>
              </div>

              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editPlanClassroomOpted}
                    onChange={(e) =>
                      setEditPlanClassroomOpted(e.target.checked)
                    }
                    className="rounded border-[#CBD5E1]"
                  />
                  Include Optional Classroom Practical Training Fee (Separated)
                </label>
                {editPlanClassroomOpted && (
                  <div>
                    <label
                      htmlFor="edit-plan-classroom-fee"
                      className="block text-xs font-semibold text-[#334155]"
                    >
                      Optional Classroom Fee (INR)
                    </label>
                    <input
                      id="edit-plan-classroom-fee"
                      type="number"
                      min={0}
                      value={editPlanClassroomFee}
                      onChange={(e) => setEditPlanClassroomFee(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm tabular-nums text-[#0B1F3A]"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between rounded-md border border-[#174A85]/20 bg-[#F0F7FF] px-4 py-2.5 text-xs">
                <span className="font-semibold text-[#174A85]">
                  Paid So Far: {formatInr(editingPlan.paidAmountInr)}
                </span>
                <span className="font-bold tabular-nums text-[#0B1F3A] text-sm">
                  Revised Net Payable: {formatInr(editComputedNetPayable)}
                </span>
              </div>

              <div>
                <label
                  htmlFor="edit-plan-type"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Schedule Type
                </label>
                <select
                  id="edit-plan-type"
                  value={editPlanType}
                  onChange={(e) =>
                    setEditPlanType(e.target.value as FeePlanType)
                  }
                  disabled={editingPlan.paidAmountInr > 0}
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] disabled:bg-slate-100"
                >
                  <option value="FULL">Full One-Time Payment</option>
                  <option value="INSTALLMENT">Installment Schedule</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-plan-notes"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Notes
                </label>
                <input
                  id="edit-plan-notes"
                  type="text"
                  value={editPlanNotes}
                  onChange={(e) => setEditPlanNotes(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPlan(null)}
                  className="rounded-md border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editPlanSubmitting}
                  className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                >
                  {editPlanSubmitting ? 'Saving…' : 'Save Fee Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VOID & RE-ISSUE RECEIPT */}
      {correctReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Void and Re-issue Receipt"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Void &amp; Re-issue Receipt
                </h3>
                <p className="font-mono text-xs text-[#64748B]">
                  Voiding {correctReceipt.receiptNumber} ·{' '}
                  {correctReceipt.studentName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCorrectReceipt(null)}
                aria-label="Close receipt correction modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleVoidAndReissue} className="space-y-4 p-5">
              {corrError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {corrError}
                </div>
              )}

              <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Original receipt <strong>{correctReceipt.receiptNumber}</strong>{' '}
                remains permanently in the ledger as <strong>VOIDED</strong> and
                a new sequential replacement receipt will be issued.
              </div>

              <div>
                <label
                  htmlFor="corr-reason"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Audit Correction Reason *
                </label>
                <input
                  id="corr-reason"
                  type="text"
                  required
                  minLength={5}
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  placeholder="e.g. Entered wrong payment mode or bank name"
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="corr-amount"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Corrected Amount (INR)
                  </label>
                  <input
                    id="corr-amount"
                    type="number"
                    min={1}
                    required
                    value={corrAmount}
                    onChange={(e) => setCorrAmount(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="corr-mode"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Payment Mode
                  </label>
                  <select
                    id="corr-mode"
                    value={corrMode}
                    onChange={(e) => setCorrMode(e.target.value as PaymentMode)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {formatEnumLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="corr-component"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Fee Component
                  </label>
                  <select
                    id="corr-component"
                    value={corrComponent}
                    onChange={(e) =>
                      setCorrComponent(e.target.value as FeeComponent)
                    }
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {FEE_COMPONENTS.map((c) => (
                      <option key={c} value={c}>
                        {formatEnumLabel(c)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="corr-ref"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Transaction / UTR Ref
                  </label>
                  <input
                    id="corr-ref"
                    type="text"
                    value={corrRef}
                    onChange={(e) => setCorrRef(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
              </div>

              {(corrMode === 'BANK_TRANSFER' || corrMode === 'CHEQUE') && (
                <div className="grid grid-cols-1 gap-3 rounded-md border border-[#174A85]/20 bg-[#F0F7FF] p-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="corr-bank-name"
                      className="block text-xs font-semibold text-[#174A85]"
                    >
                      Sender / Deposit Bank Name
                    </label>
                    <input
                      id="corr-bank-name"
                      type="text"
                      value={corrBankName}
                      onChange={(e) => setCorrBankName(e.target.value)}
                      placeholder="e.g. HDFC Bank Current A/c"
                      className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1F3A]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="corr-deposit-date"
                      className="block text-xs font-semibold text-[#174A85]"
                    >
                      Deposit / Value Date
                    </label>
                    <input
                      id="corr-deposit-date"
                      type="date"
                      value={corrDepositDate}
                      onChange={(e) => setCorrDepositDate(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm tabular-nums text-[#0B1F3A]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="corr-remarks"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Remarks
                </label>
                <input
                  id="corr-remarks"
                  type="text"
                  value={corrRemarks}
                  onChange={(e) => setCorrRemarks(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCorrectReceipt(null)}
                  className="rounded-md border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={corrSubmitting}
                  className="rounded-md bg-[#F97316] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] disabled:opacity-50 cursor-pointer"
                >
                  {corrSubmitting
                    ? 'Voiding & Re-issuing…'
                    : 'Void & Issue Replacement Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT OFFICE EXPENSE */}
      {editingExpense && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Office Expense"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Edit Office Expense
                </h3>
                <p className="font-mono text-xs text-[#64748B]">
                  {editingExpense.expenseNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingExpense(null)}
                aria-label="Close edit expense modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateExpense} className="space-y-4 p-5">
              {editExpError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {editExpError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-expense-category"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Category
                  </label>
                  <select
                    id="edit-expense-category"
                    value={editExpCategory}
                    onChange={(e) =>
                      setEditExpCategory(e.target.value as ExpenseCategory)
                    }
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {formatEnumLabel(cat)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="edit-expense-vendor"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Vendor / Payee Name
                  </label>
                  <input
                    id="edit-expense-vendor"
                    type="text"
                    value={editExpVendor}
                    onChange={(e) => setEditExpVendor(e.target.value)}
                    required
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="edit-expense-amount"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Amount (INR)
                  </label>
                  <input
                    id="edit-expense-amount"
                    type="number"
                    min={1}
                    value={editExpAmount}
                    onChange={(e) => setEditExpAmount(e.target.value)}
                    required
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-expense-date"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Expense Date
                  </label>
                  <input
                    id="edit-expense-date"
                    type="date"
                    value={editExpDate}
                    onChange={(e) => setEditExpDate(e.target.value)}
                    required
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-expense-mode"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Payment Mode
                  </label>
                  <select
                    id="edit-expense-mode"
                    value={editExpMode}
                    onChange={(e) =>
                      setEditExpMode(e.target.value as PaymentMode)
                    }
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {formatEnumLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-expense-description"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Description
                </label>
                <textarea
                  id="edit-expense-description"
                  rows={2}
                  value={editExpDescription}
                  onChange={(e) => setEditExpDescription(e.target.value)}
                  required
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingExpense(null)}
                  className="rounded-md border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editExpSubmitting}
                  className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                >
                  {editExpSubmitting ? 'Saving…' : 'Save Expense Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD / EDIT BANK DEPOSIT */}
      {showDepositModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            editingDeposit ? 'Edit Bank Deposit' : 'Record Bank Deposit'
          }
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  {editingDeposit
                    ? `Edit Bank Deposit (${editingDeposit.depositCode})`
                    : 'Record Cash-to-Bank Deposit'}
                </h3>
                {summary && (
                  <p className="text-xs text-[#64748B]">
                    Available Cash in Hand:{' '}
                    <strong className="text-[#0B1F3A]">
                      {formatInr(
                        summary.cashInHandInr +
                          (editingDeposit ? editingDeposit.amountInr : 0)
                      )}
                    </strong>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowDepositModal(false);
                  setEditingDeposit(null);
                }}
                aria-label="Close bank deposit modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBankDeposit} className="space-y-4 p-5">
              {depError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {depError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="deposit-amount"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Deposit Amount (INR)
                  </label>
                  <input
                    id="deposit-amount"
                    type="number"
                    min={1}
                    required
                    value={depAmount}
                    onChange={(e) => setDepAmount(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="deposit-date"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Deposit Date
                  </label>
                  <input
                    id="deposit-date"
                    type="date"
                    required
                    value={depDate}
                    onChange={(e) => setDepDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="deposit-bank-account"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Institute Bank Account
                </label>
                <input
                  id="deposit-bank-account"
                  type="text"
                  required
                  value={depBankAccountName}
                  onChange={(e) => setDepBankAccountName(e.target.value)}
                  placeholder="e.g. HDFC Bank Current A/c"
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="deposit-slip-ref"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Slip / UTR Reference (Optional)
                  </label>
                  <input
                    id="deposit-slip-ref"
                    type="text"
                    value={depSlipRef}
                    onChange={(e) => setDepSlipRef(e.target.value)}
                    placeholder="Cash deposit slip / UTR"
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="deposit-by"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Deposited By (Optional)
                  </label>
                  <input
                    id="deposit-by"
                    type="text"
                    value={depBy}
                    onChange={(e) => setDepBy(e.target.value)}
                    placeholder="Staff / Accountant name"
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="deposit-notes"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Notes (Optional)
                </label>
                <input
                  id="deposit-notes"
                  type="text"
                  value={depNotes}
                  onChange={(e) => setDepNotes(e.target.value)}
                  placeholder="Daily cash settlement or branch counter deposit note"
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowDepositModal(false);
                    setEditingDeposit(null);
                  }}
                  className="rounded-md border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={depSubmitting}
                  className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                >
                  {depSubmitting
                    ? 'Saving…'
                    : editingDeposit
                      ? 'Save Bank Deposit'
                      : 'Submit Bank Deposit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

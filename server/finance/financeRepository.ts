import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { and, asc, desc, eq, gte, like, lte, sql } from 'drizzle-orm';
import type { MasterAdminDb, MasterAdminTransaction } from '../db/client.js';
import { adminUsers } from '../db/schema/admin.js';
import {
  admissions,
  courseEnrollments,
  students,
  type AdmissionStatus,
  type DigitalAccessStatus,
} from '../db/schema/crm.js';
import {
  bankDeposits,
  feeInstallments,
  feePaymentCorrections,
  feePayments,
  feePaymentSubmissions,
  feeRefunds,
  officeExpenses,
  studentFeePlans,
  studentProfiles,
  type ExpenseApprovalStatus,
  type ExpenseCategory,
  type FeeInstallmentStatus,
  type FeePaymentSubmissionMethod,
  type FeePaymentSubmissionStatus,
  type FeePlanStatus,
  type FeePlanType,
  type PaymentMode,
  type StudentStatus,
} from '../db/schema/finance.js';
import {
  generateDepositCode,
  generateExpenseNumber,
  generateReceiptNumber,
  generateRefundNumber,
  PAYMENT_MODES,
  type ExpenseDecision,
  type FeeComponent,
} from './financeValidation.js';
import {
  DEFAULT_RECONCILED_REGISTER_FIELDS,
  extractReconciledRegisterFields,
  type ReconciledPlacementStatus,
  type ReconciledRegisterFields,
} from '../crm/reconciledRegister.js';

/**
 * EMPOWER EDUCARE — PHASE 4.0 STUDENT MANAGEMENT, FEES & FINANCE REPOSITORY
 *
 * Implements both Drizzle PostgreSQL persistence and a deterministic in-memory
 * repository with full interface parity for automated testing.
 *
 * Financial invariants enforced in code AND database constraints:
 * - `fee_payments` and `fee_refunds` are strictly append-only (no edits/deletes).
 * - Payment recording requires a valid `Idempotency-Key` and never over-collects.
 * - Refunds can never exceed either the original receipt's remaining refundable
 *   amount or the fee plan's current paid balance.
 */

export class FinanceRepositoryError extends Error {
  readonly statusCode: 400 | 404 | 409;
  readonly code: string;

  constructor(statusCode: 400 | 404 | 409, code: string, message: string) {
    super(message);
    this.name = 'FinanceRepositoryError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface StudentProfileDto extends ReconciledRegisterFields {
  readonly studentId: string;
  readonly guardianName: string | null;
  readonly guardianMobile: string | null;
  readonly guardianRelation: string | null;
  readonly address: string | null;
  readonly status: StudentStatus;
  readonly remarks: string | null;
  readonly updatedByUserId: string | null;
  readonly updatedAt: string | null;
}

export interface StudentEnrollmentSummaryDto {
  readonly id: string;
  readonly enrollmentCode: string;
  readonly admissionId: string;
  readonly admissionNumber: string | null;
  readonly admissionStatus: AdmissionStatus | null;
  readonly courseId: string | null;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: string;
  readonly batchCode: string | null;
  readonly digitalAccessStatus: DigitalAccessStatus;
  readonly accessValidUntil: string | null;
  readonly createdAt: string;
}

export interface StudentSummaryDto {
  readonly id: string;
  readonly studentCode: string;
  readonly fullName: string;
  readonly mobile: string;
  readonly email: string | null;
  readonly dateOfBirth: string | null;
  readonly cityOrArea: string | null;
  readonly qualification: string | null;
  readonly status: StudentStatus;
  readonly placementStatus?: ReconciledPlacementStatus;
  readonly guardianName: string | null;
  readonly guardianMobile: string | null;
  readonly enrollmentCount: number;
  readonly totalNetPayableInr: number;
  readonly totalPaidInr: number;
  readonly totalBalanceDueInr: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FeeInstallmentDto {
  readonly id: string;
  readonly feePlanId: string;
  readonly installmentNumber: number;
  readonly dueDate: string;
  readonly amountInr: number;
  readonly paidAmountInr: number;
  readonly remainingAmountInr: number;
  readonly status: FeeInstallmentStatus;
  readonly remarks: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StudentFeePlanDto {
  readonly id: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly courseId: string | null;
  readonly courseTitle: string;
  readonly onlineFeeInr: number;
  readonly optionalClassroomOpted: boolean;
  readonly optionalClassroomFeeInr: number;
  readonly grossFeeInr: number;
  readonly discountInr: number;
  readonly netPayableInr: number;
  readonly paidAmountInr: number;
  readonly balanceDueInr: number;
  readonly planType: FeePlanType;
  readonly status: FeePlanStatus;
  readonly notes: string | null;
  readonly installments: readonly FeeInstallmentDto[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FeePaymentReceiptDto {
  readonly id: string;
  readonly receiptNumber: string;
  readonly feePlanId: string;
  readonly installmentId: string | null;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly courseTitle: string;
  readonly feeComponent: FeeComponent;
  readonly amountInr: number;
  readonly paymentMode: PaymentMode;
  readonly transactionRef: string | null;
  readonly bankName: string | null;
  readonly depositDate: string | null;
  readonly paymentDate: string;
  readonly remarks: string | null;
  readonly recordedBy: string | null;
  readonly recordedByLabel: string | null;
  readonly refundedAmountInr: number;
  readonly isVoided: boolean;
  readonly voidReason: string | null;
  readonly supersededByReceiptNumber: string | null;
  readonly replacesReceiptNumber: string | null;
  readonly createdAt: string;
}

export interface FeeRefundDto {
  readonly id: string;
  readonly refundNumber: string;
  readonly paymentId: string;
  readonly receiptNumber: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly amountInr: number;
  readonly reason: string;
  readonly refundMode: PaymentMode;
  readonly approvedBy: string | null;
  readonly approvedByLabel: string | null;
  readonly refundedAt: string;
  readonly createdAt: string;
}

export interface OfficeExpenseDto {
  readonly id: string;
  readonly expenseNumber: string;
  readonly category: ExpenseCategory;
  readonly vendorName: string;
  readonly amountInr: number;
  readonly expenseDate: string;
  readonly paymentMode: PaymentMode;
  readonly description: string;
  readonly approvalStatus: ExpenseApprovalStatus;
  readonly recordedBy: string | null;
  readonly recordedByLabel: string | null;
  readonly approvedBy: string | null;
  readonly approvedByLabel: string | null;
  readonly approvedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface BankDepositDto {
  readonly id: string;
  readonly depositCode: string;
  readonly amountInr: number;
  readonly bankAccountName: string;
  readonly depositDate: string;
  readonly slipOrUtrRef: string | null;
  readonly depositedBy: string | null;
  readonly notes: string | null;
  readonly recordedBy: string | null;
  readonly recordedByLabel: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FeePaymentSubmissionDto {
  readonly id: string;
  readonly submissionRef: string;
  readonly paymentMethod: FeePaymentSubmissionMethod;
  readonly studentOrAdmissionId: string | null;
  readonly studentName: string;
  readonly mobile: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly amountInr: number;
  readonly utrOrReference: string;
  readonly gatewayOrderId: string | null;
  readonly gatewayPaymentId: string | null;
  readonly paymentDate: string;
  readonly notes: string | null;
  readonly status: FeePaymentSubmissionStatus;
  readonly gatewaySignatureVerified: boolean;
  readonly submittedAtIst: string;
  readonly verifiedBy: string | null;
  readonly verifiedByLabel: string | null;
  readonly verifiedAt: string | null;
  readonly verificationRemark: string | null;
  readonly linkedFeePlanId: string | null;
  readonly linkedReceiptId: string | null;
  readonly linkedReceiptNumber: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Student360Dto {
  readonly student: StudentSummaryDto;
  readonly profile: StudentProfileDto;
  readonly enrollments: readonly StudentEnrollmentSummaryDto[];
  readonly feePlans: readonly StudentFeePlanDto[];
  readonly receipts: readonly FeePaymentReceiptDto[];
  readonly refunds: readonly FeeRefundDto[];
}

export interface PaymentModeBreakdownDto {
  readonly paymentMode: PaymentMode;
  readonly totalInr: number;
  readonly count: number;
}

export interface FinanceSummaryKpisDto {
  readonly month: string;
  readonly totalCollectionsInr: number;
  readonly totalRefundsInr: number;
  readonly netCollectionsInr: number;
  readonly outstandingDuesInr: number;
  readonly overdueDuesInr: number;
  readonly monthlyRevenueInr: number;
  readonly approvedExpensesInr: number;
  readonly pendingExpensesInr: number;
  readonly monthlyApprovedExpensesInr: number;
  readonly netOperatingBalanceInr: number;
  readonly cashInHandInr: number;
  readonly bankBalanceInr: number;
  readonly totalBankDepositsInr: number;
  readonly activeFeePlansCount: number;
  readonly paidFeePlansCount: number;
  readonly overdueFeePlansCount: number;
  readonly totalReceiptsCount: number;
  readonly modeBreakdown: readonly PaymentModeBreakdownDto[];
}

export interface PaginatedFinanceResult<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface UpdateStudentProfileInput {
  readonly studentId: string;
  readonly patch: Partial<{
    readonly fullName: string;
    readonly mobile: string;
    readonly email: string | null;
    readonly dateOfBirth: string | null;
    readonly qualification: string | null;
    readonly cityOrArea: string | null;
    readonly guardianName: string | null;
    readonly guardianMobile: string | null;
    readonly guardianRelation: string | null;
    readonly address: string | null;
    readonly status: StudentStatus;
    readonly remarks: string | null;
  } & ReconciledRegisterFields>;
  readonly actorUserId: string;
  readonly now: Date;
  readonly onAudit?: (
    studentCode: string,
    previousStatus: StudentStatus,
    nextStatus: StudentStatus,
    tx?: MasterAdminTransaction
  ) => Promise<void>;
}

export interface CreateFeePlanInput {
  readonly enrollmentId: string;
  readonly studentId?: string;
  readonly courseId?: string | null;
  readonly onlineFeeInr: number;
  readonly optionalClassroomOpted: boolean;
  readonly optionalClassroomFeeInr: number;
  readonly discountInr: number;
  readonly planType: FeePlanType;
  readonly notes: string | null;
  readonly installments?: readonly {
    readonly installmentNumber?: number;
    readonly dueDate: Date;
    readonly amountInr: number;
    readonly remarks: string | null;
  }[];
  readonly actorUserId: string;
  readonly now: Date;
  readonly onAudit?: (plan: StudentFeePlanDto, tx?: MasterAdminTransaction) => Promise<void>;
}

export interface UpdateFeePlanInput {
  readonly feePlanId: string;
  readonly patch: Partial<{
    readonly onlineFeeInr: number;
    readonly optionalClassroomOpted: boolean;
    readonly optionalClassroomFeeInr: number;
    readonly discountInr: number;
    readonly planType: FeePlanType;
    readonly notes: string | null;
    readonly installments: readonly {
      readonly installmentNumber?: number;
      readonly dueDate: Date;
      readonly amountInr: number;
      readonly remarks: string | null;
    }[];
  }>;
  readonly actorUserId: string;
  readonly now: Date;
  readonly onAudit?: (plan: StudentFeePlanDto, tx?: MasterAdminTransaction) => Promise<void>;
}

export interface RecordFeePaymentInput {
  readonly idempotencyKey: string;
  readonly feePlanId: string;
  readonly installmentId: string | null;
  readonly feeComponent: FeeComponent;
  readonly amountInr: number;
  readonly paymentMode: PaymentMode;
  readonly transactionRef: string | null;
  readonly bankName?: string | null;
  readonly depositDate?: string | null;
  readonly paymentDate: Date;
  readonly remarks: string | null;
  readonly actorUserId: string;
  readonly now: Date;
  readonly onAudit?: (
    receipt: FeePaymentReceiptDto,
    plan: StudentFeePlanDto,
    tx?: MasterAdminTransaction
  ) => Promise<void>;
}

export interface VoidAndReissueReceiptInput {
  readonly paymentId: string;
  readonly correctionReason: string;
  readonly installmentId?: string | null;
  readonly feeComponent?: FeeComponent;
  readonly amountInr: number;
  readonly paymentMode: PaymentMode;
  readonly transactionRef: string | null;
  readonly bankName: string | null;
  readonly depositDate: string | null;
  readonly paymentDate: Date;
  readonly remarks: string | null;
  readonly actorUserId: string;
  readonly now: Date;
  readonly onAudit?: (
    voidedReceipt: FeePaymentReceiptDto,
    replacementReceipt: FeePaymentReceiptDto,
    plan: StudentFeePlanDto,
    tx?: MasterAdminTransaction
  ) => Promise<void>;
}

export interface IssueFeeRefundInput {
  readonly paymentId: string;
  readonly amountInr: number;
  readonly reason: string;
  readonly refundMode: PaymentMode;
  readonly refundedAt: Date;
  readonly actorUserId: string;
  readonly now: Date;
  readonly onAudit?: (
    refund: FeeRefundDto,
    receipt: FeePaymentReceiptDto,
    plan: StudentFeePlanDto,
    tx?: MasterAdminTransaction
  ) => Promise<void>;
}

export interface CreateOfficeExpenseInput {
  readonly category: ExpenseCategory;
  readonly vendorName: string;
  readonly amountInr: number;
  readonly expenseDate: Date;
  readonly paymentMode: PaymentMode;
  readonly description: string;
  readonly actorUserId: string;
  readonly now: Date;
  readonly onAudit?: (expense: OfficeExpenseDto, tx?: MasterAdminTransaction) => Promise<void>;
}

export interface UpdateOfficeExpenseInput {
  readonly expenseId: string;
  readonly patch: Partial<{
    readonly category: ExpenseCategory;
    readonly vendorName: string;
    readonly amountInr: number;
    readonly expenseDate: Date;
    readonly paymentMode: PaymentMode;
    readonly description: string;
  }>;
  readonly actorUserId: string;
  readonly now: Date;
  readonly onAudit?: (
    expense: OfficeExpenseDto,
    previousAmountInr: number,
    tx?: MasterAdminTransaction
  ) => Promise<void>;
}

export interface ReviewOfficeExpenseInput {
  readonly expenseId: string;
  readonly decision: ExpenseDecision;
  readonly actorUserId: string;
  readonly now: Date;
  readonly onAudit?: (
    expense: OfficeExpenseDto,
    previousStatus: ExpenseApprovalStatus,
    tx?: MasterAdminTransaction
  ) => Promise<void>;
}

export interface CreateBankDepositInput {
  readonly amountInr: number;
  readonly bankAccountName: string;
  readonly depositDate: string;
  readonly slipOrUtrRef: string | null;
  readonly depositedBy: string | null;
  readonly notes: string | null;
  readonly actorUserId: string;
  readonly now: Date;
  readonly onAudit?: (deposit: BankDepositDto, tx?: MasterAdminTransaction) => Promise<void>;
}

export interface UpdateBankDepositInput {
  readonly depositId: string;
  readonly patch: Partial<{
    readonly amountInr: number;
    readonly bankAccountName: string;
    readonly depositDate: string;
    readonly slipOrUtrRef: string | null;
    readonly depositedBy: string | null;
    readonly notes: string | null;
  }>;
  readonly actorUserId: string;
  readonly now: Date;
  readonly onAudit?: (
    deposit: BankDepositDto,
    previousAmountInr: number,
    tx?: MasterAdminTransaction
  ) => Promise<void>;
}

export interface SubmitPublicFeePaymentInput {
  readonly idempotencyKey: string | null;
  readonly paymentMethod: FeePaymentSubmissionMethod;
  readonly studentOrAdmissionId: string | null;
  readonly studentName: string;
  readonly mobile: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly amountInr: number;
  readonly utrOrReference: string;
  readonly gatewayOrderId: string | null;
  readonly gatewayPaymentId: string | null;
  readonly gatewaySignature: string | null;
  readonly paymentDate: string;
  readonly notes: string | null;
  readonly now: Date;
  readonly onAudit?: (
    submission: FeePaymentSubmissionDto,
    tx?: MasterAdminTransaction
  ) => Promise<void>;
}

export interface VerifyFeePaymentSubmissionInput {
  readonly submissionId: string;
  readonly decision: 'VERIFIED' | 'REJECTED';
  readonly feePlanId?: string | null;
  readonly issueReceipt?: boolean;
  readonly verificationRemark?: string | null;
  readonly actorUserId: string;
  readonly now: Date;
  readonly onAudit?: (
    submission: FeePaymentSubmissionDto,
    receipt: FeePaymentReceiptDto | null,
    tx?: MasterAdminTransaction
  ) => Promise<void>;
}

export interface FinanceRepository {
  listStudents(params: {
    readonly status?: StudentStatus;
    readonly placementStatus?: ReconciledPlacementStatus;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<StudentSummaryDto>>;

  getStudent360(studentId: string): Promise<Student360Dto | null>;

  updateStudentProfile(input: UpdateStudentProfileInput): Promise<Student360Dto>;

  getFinanceSummary(params: {
    readonly month?: string;
    readonly now: Date;
  }): Promise<FinanceSummaryKpisDto>;

  listFeePlans(params: {
    readonly studentId?: string;
    readonly status?: FeePlanStatus;
    readonly planType?: FeePlanType;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<StudentFeePlanDto>>;

  getFeePlanById(feePlanId: string): Promise<StudentFeePlanDto | null>;

  createFeePlan(input: CreateFeePlanInput): Promise<StudentFeePlanDto>;

  updateFeePlan(input: UpdateFeePlanInput): Promise<StudentFeePlanDto>;

  recordFeePayment(
    input: RecordFeePaymentInput
  ): Promise<{
    readonly receipt: FeePaymentReceiptDto;
    readonly feePlan: StudentFeePlanDto;
    readonly deduplicated: boolean;
  }>;

  voidAndReissueReceipt(input: VoidAndReissueReceiptInput): Promise<{
    readonly voidedReceipt: FeePaymentReceiptDto;
    readonly replacementReceipt: FeePaymentReceiptDto;
    readonly feePlan: StudentFeePlanDto;
  }>;

  listReceipts(params: {
    readonly studentId?: string;
    readonly feePlanId?: string;
    readonly paymentMode?: PaymentMode;
    readonly dateFrom?: Date | null;
    readonly dateTo?: Date | null;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<FeePaymentReceiptDto>>;

  getReceiptById(receiptId: string): Promise<FeePaymentReceiptDto | null>;

  issueFeeRefund(input: IssueFeeRefundInput): Promise<{
    readonly refund: FeeRefundDto;
    readonly feePlan: StudentFeePlanDto;
  }>;

  listRefunds(params: {
    readonly studentId?: string;
    readonly paymentId?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<FeeRefundDto>>;

  listOfficeExpenses(params: {
    readonly category?: ExpenseCategory;
    readonly approvalStatus?: ExpenseApprovalStatus;
    readonly paymentMode?: PaymentMode;
    readonly dateFrom?: Date | null;
    readonly dateTo?: Date | null;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<OfficeExpenseDto>>;

  getOfficeExpenseById(expenseId: string): Promise<OfficeExpenseDto | null>;

  createOfficeExpense(input: CreateOfficeExpenseInput): Promise<OfficeExpenseDto>;

  updateOfficeExpense(input: UpdateOfficeExpenseInput): Promise<OfficeExpenseDto>;

  reviewOfficeExpense(input: ReviewOfficeExpenseInput): Promise<OfficeExpenseDto>;

  listBankDeposits(params: {
    readonly dateFrom?: string | null;
    readonly dateTo?: string | null;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<BankDepositDto>>;

  createBankDeposit(input: CreateBankDepositInput): Promise<BankDepositDto>;

  updateBankDeposit(input: UpdateBankDepositInput): Promise<BankDepositDto>;

  submitPublicFeePayment(input: SubmitPublicFeePaymentInput): Promise<{
    readonly submission: FeePaymentSubmissionDto;
    readonly deduplicated: boolean;
  }>;

  listPaymentSubmissions(params: {
    readonly status?: FeePaymentSubmissionStatus;
    readonly paymentMethod?: FeePaymentSubmissionMethod;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<FeePaymentSubmissionDto>>;

  verifyPaymentSubmission(input: VerifyFeePaymentSubmissionInput): Promise<{
    readonly submission: FeePaymentSubmissionDto;
    readonly receipt: FeePaymentReceiptDto | null;
    readonly feePlan: StudentFeePlanDto | null;
  }>;
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function resolveTargetMonth(month: string | undefined, now: Date): {
  readonly label: string;
  readonly year: number;
  readonly monthIndex: number;
} {
  if (month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    const [y, m] = month.split('-');
    return {
      label: month,
      year: Number(y),
      monthIndex: Number(m) - 1,
    };
  }
  const year = now.getUTCFullYear();
  const monthIndex = now.getUTCMonth();
  return {
    label: `${year}-${String(monthIndex + 1).padStart(2, '0')}`,
    year,
    monthIndex,
  };
}

function isInMonth(date: Date, year: number, monthIndex: number): boolean {
  return date.getUTCFullYear() === year && date.getUTCMonth() === monthIndex;
}

function computeInstallmentStatus(
  amountInr: number,
  paidAmountInr: number,
  dueDate: Date,
  now: Date,
  currentStatus?: FeeInstallmentStatus
): FeeInstallmentStatus {
  if (currentStatus === 'WAIVED') return 'WAIVED';
  if (paidAmountInr >= amountInr) return 'PAID';
  const todayStart = startOfUtcDay(now).getTime();
  const dueStart = startOfUtcDay(dueDate).getTime();
  if (dueStart < todayStart) return 'OVERDUE';
  if (dueStart === todayStart) return 'DUE';
  return 'UPCOMING';
}

function computeFeePlanStatus(
  netPayableInr: number,
  paidAmountInr: number,
  installments: readonly {
    readonly amountInr: number;
    readonly paidAmountInr: number;
    readonly dueDate: Date;
    readonly status: FeeInstallmentStatus;
  }[],
  now: Date,
  options?: { readonly refundedAll?: boolean }
): FeePlanStatus {
  if (options?.refundedAll && paidAmountInr === 0) {
    return 'REFUNDED';
  }
  if (paidAmountInr >= netPayableInr) {
    return 'PAID';
  }
  const todayStart = startOfUtcDay(now).getTime();
  const hasOverdueInstallment = installments.some(
    (inst) =>
      inst.status !== 'WAIVED' &&
      inst.paidAmountInr < inst.amountInr &&
      startOfUtcDay(inst.dueDate).getTime() < todayStart
  );
  if (hasOverdueInstallment) {
    return 'OVERDUE';
  }
  if (paidAmountInr > 0) {
    return 'PARTIAL';
  }
  return 'PENDING';
}

function extractTrailingSequence(code: string | undefined): number {
  if (!code) return 0;
  const parts = code.split('-');
  const last = parts[parts.length - 1];
  const parsed = Number.parseInt(last ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function normalizeFeeComponent(raw: string): FeeComponent {
  if (raw === 'ONLINE_FEE' || raw === 'OPTIONAL_CLASSROOM_FEE' || raw === 'COMBINED') {
    return raw;
  }
  return 'COMBINED';
}

function buildPaymentFingerprint(input: {
  readonly feePlanId: string;
  readonly installmentId: string | null;
  readonly amountInr: number;
  readonly paymentMode: PaymentMode;
  readonly feeComponent: FeeComponent;
}): string {
  return [
    input.feePlanId,
    input.installmentId ?? 'none',
    String(input.amountInr),
    input.paymentMode,
    input.feeComponent,
  ].join('|');
}

function paginate<T>(
  items: readonly T[],
  page: number,
  pageSize: number
): PaginatedFinanceResult<T> {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const offset = (page - 1) * pageSize;
  return {
    items: items.slice(offset, offset + pageSize),
    page,
    pageSize,
    total,
    totalPages,
  };
}

interface IdempotencyEntry {
  readonly paymentId: string;
  readonly fingerprint: string;
  readonly createdAtMs: number;
}

const MAX_IDEMPOTENCY_ENTRIES = 5000;

function recordIdempotencyEntry(
  cache: Map<string, IdempotencyEntry>,
  key: string,
  entry: IdempotencyEntry
): void {
  if (cache.size >= MAX_IDEMPOTENCY_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, entry);
}

function formatIstTimestamp(date: Date): string {
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date) + ' IST'
  );
}

function generatePaymentSubmissionRef(sequence: number, date: Date): string {
  const year = date.getUTCFullYear();
  return `EE-PAY-${year}-${String(sequence).padStart(5, '0')}`;
}

/**
 * Verifies Razorpay checkout HMAC-SHA256 signature ONLY if `process.env.RAZORPAY_KEY_SECRET`
 * is configured on the server and a non-empty signature was presented.
 * Never exposes secrets or auto-clears fees in browser/client code.
 */
function verifyRazorpayGatewaySignature(input: {
  readonly paymentMethod: FeePaymentSubmissionMethod;
  readonly gatewayOrderId: string | null;
  readonly gatewayPaymentId: string | null;
  readonly gatewaySignature: string | null;
}): boolean {
  if (input.paymentMethod !== 'RAZORPAY' || !input.gatewaySignature) {
    return false;
  }
  const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!secret || !input.gatewayOrderId || !input.gatewayPaymentId) {
    return false;
  }
  const expected = createHmac('sha256', secret)
    .update(`${input.gatewayOrderId}|${input.gatewayPaymentId}`)
    .digest('hex');
  const providedBuf = Buffer.from(input.gatewaySignature.trim().toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expected.toLowerCase(), 'utf8');
  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new FinanceRepositoryError(
      400,
      'INVALID_PAYMENT_SIGNATURE',
      'Razorpay payment signature verification failed.'
    );
  }
  return true;
}

export function createDrizzleFinanceRepository(db: MasterAdminDb): FinanceRepository {
  const paymentIdempotencyCache = new Map<string, IdempotencyEntry>();

  async function loadAdminLabelMap(): Promise<Map<string, string>> {
    const rows = await db
      .select({
        id: adminUsers.id,
        displayName: adminUsers.displayName,
        email: adminUsers.email,
      })
      .from(adminUsers);
    const map = new Map<string, string>();
    for (const row of rows) {
      map.set(row.id, row.displayName || row.email);
    }
    return map;
  }

  async function hydrateFeePlans(
    filter?: { readonly studentId?: string; readonly feePlanId?: string }
  ): Promise<StudentFeePlanDto[]> {
    const conditions = [];
    if (filter?.studentId) conditions.push(eq(studentFeePlans.studentId, filter.studentId));
    if (filter?.feePlanId) conditions.push(eq(studentFeePlans.id, filter.feePlanId));

    const planRows =
      conditions.length > 0
        ? await db
            .select({
              plan: studentFeePlans,
              student: students,
              enrollment: courseEnrollments,
            })
            .from(studentFeePlans)
            .innerJoin(students, eq(studentFeePlans.studentId, students.id))
            .innerJoin(courseEnrollments, eq(studentFeePlans.enrollmentId, courseEnrollments.id))
            .where(and(...conditions))
            .orderBy(desc(studentFeePlans.createdAt))
        : await db
            .select({
              plan: studentFeePlans,
              student: students,
              enrollment: courseEnrollments,
            })
            .from(studentFeePlans)
            .innerJoin(students, eq(studentFeePlans.studentId, students.id))
            .innerJoin(courseEnrollments, eq(studentFeePlans.enrollmentId, courseEnrollments.id))
            .orderBy(desc(studentFeePlans.createdAt));

    if (planRows.length === 0) return [];

    const allInstallments = filter?.feePlanId
      ? await db
          .select()
          .from(feeInstallments)
          .where(eq(feeInstallments.feePlanId, filter.feePlanId))
          .orderBy(asc(feeInstallments.installmentNumber))
      : await db
          .select()
          .from(feeInstallments)
          .orderBy(asc(feeInstallments.installmentNumber));

    const installmentsByPlan = new Map<string, FeeInstallmentDto[]>();
    for (const inst of allInstallments) {
      const list = installmentsByPlan.get(inst.feePlanId) ?? [];
      list.push({
        id: inst.id,
        feePlanId: inst.feePlanId,
        installmentNumber: inst.installmentNumber,
        dueDate: inst.dueDate.toISOString(),
        amountInr: inst.amountInr,
        paidAmountInr: inst.paidAmountInr,
        remainingAmountInr: Math.max(0, inst.amountInr - inst.paidAmountInr),
        status: inst.status,
        remarks: inst.remarks,
        createdAt: inst.createdAt.toISOString(),
        updatedAt: inst.updatedAt.toISOString(),
      });
      installmentsByPlan.set(inst.feePlanId, list);
    }

    return planRows.map(({ plan, student, enrollment }) => ({
      id: plan.id,
      enrollmentId: plan.enrollmentId,
      enrollmentCode: enrollment.enrollmentCode,
      studentId: plan.studentId,
      studentCode: student.studentCode,
      studentName: student.fullName,
      courseId: plan.courseId,
      courseTitle: enrollment.courseTitle,
      onlineFeeInr: plan.onlineFeeInr,
      optionalClassroomOpted: plan.optionalClassroomOpted,
      optionalClassroomFeeInr: plan.optionalClassroomFeeInr,
      grossFeeInr: plan.grossFeeInr,
      discountInr: plan.discountInr,
      netPayableInr: plan.netPayableInr,
      paidAmountInr: plan.paidAmountInr,
      balanceDueInr: plan.balanceDueInr,
      planType: plan.planType,
      status: plan.status,
      notes: plan.notes,
      installments: installmentsByPlan.get(plan.id) ?? [],
      createdAt: plan.createdAt.toISOString(),
      updatedAt: plan.updatedAt.toISOString(),
    }));
  }

  async function hydrateReceipts(filter?: {
    readonly studentId?: string;
    readonly feePlanId?: string;
    readonly receiptId?: string;
    readonly paymentMode?: PaymentMode;
    readonly dateFrom?: Date | null;
    readonly dateTo?: Date | null;
  }): Promise<FeePaymentReceiptDto[]> {
    const conditions = [];
    if (filter?.studentId) conditions.push(eq(feePayments.studentId, filter.studentId));
    if (filter?.feePlanId) conditions.push(eq(feePayments.feePlanId, filter.feePlanId));
    if (filter?.receiptId) conditions.push(eq(feePayments.id, filter.receiptId));
    if (filter?.paymentMode) conditions.push(eq(feePayments.paymentMode, filter.paymentMode));
    if (filter?.dateFrom) conditions.push(gte(feePayments.paymentDate, filter.dateFrom));
    if (filter?.dateTo) conditions.push(lte(feePayments.paymentDate, filter.dateTo));

    const rows =
      conditions.length > 0
        ? await db
            .select({
              payment: feePayments,
              student: students,
              plan: studentFeePlans,
              enrollment: courseEnrollments,
            })
            .from(feePayments)
            .innerJoin(students, eq(feePayments.studentId, students.id))
            .innerJoin(studentFeePlans, eq(feePayments.feePlanId, studentFeePlans.id))
            .innerJoin(courseEnrollments, eq(studentFeePlans.enrollmentId, courseEnrollments.id))
            .where(and(...conditions))
            .orderBy(desc(feePayments.paymentDate), desc(feePayments.createdAt))
        : await db
            .select({
              payment: feePayments,
              student: students,
              plan: studentFeePlans,
              enrollment: courseEnrollments,
            })
            .from(feePayments)
            .innerJoin(students, eq(feePayments.studentId, students.id))
            .innerJoin(studentFeePlans, eq(feePayments.feePlanId, studentFeePlans.id))
            .innerJoin(courseEnrollments, eq(studentFeePlans.enrollmentId, courseEnrollments.id))
            .orderBy(desc(feePayments.paymentDate), desc(feePayments.createdAt));

    if (rows.length === 0) return [];

    const [adminMap, refundRows, correctionRows, allReceiptNums] = await Promise.all([
      loadAdminLabelMap(),
      db.select({ paymentId: feeRefunds.paymentId, amountInr: feeRefunds.amountInr }).from(feeRefunds),
      db.select().from(feePaymentCorrections),
      db
        .select({ id: feePayments.id, receiptNumber: feePayments.receiptNumber })
        .from(feePayments),
    ]);

    const receiptNumById = new Map(allReceiptNums.map((p) => [p.id, p.receiptNumber]));
    const voidCorrectionByPayment = new Map(
      correctionRows.map((c) => [c.voidedPaymentId, c])
    );
    const refundedByPayment = new Map<string, number>();
    for (const r of refundRows) {
      refundedByPayment.set(r.paymentId, (refundedByPayment.get(r.paymentId) ?? 0) + r.amountInr);
    }

    return rows.map(({ payment, student, enrollment }) => {
      const correction = voidCorrectionByPayment.get(payment.id);
      return {
        id: payment.id,
        receiptNumber: payment.receiptNumber,
        feePlanId: payment.feePlanId,
        installmentId: payment.installmentId,
        studentId: payment.studentId,
        studentCode: student.studentCode,
        studentName: student.fullName,
        courseTitle: enrollment.courseTitle,
        feeComponent: normalizeFeeComponent(payment.feeComponent),
        amountInr: payment.amountInr,
        paymentMode: payment.paymentMode,
        transactionRef: payment.transactionRef,
        bankName: payment.bankName ?? null,
        depositDate: payment.depositDate ?? null,
        paymentDate: payment.paymentDate.toISOString(),
        remarks: payment.remarks,
        recordedBy: payment.recordedBy,
        recordedByLabel: payment.recordedBy ? (adminMap.get(payment.recordedBy) ?? null) : null,
        refundedAmountInr: refundedByPayment.get(payment.id) ?? 0,
        isVoided: Boolean(correction),
        voidReason: correction?.correctionReason ?? null,
        supersededByReceiptNumber: correction
          ? (receiptNumById.get(correction.replacementPaymentId) ?? null)
          : null,
        replacesReceiptNumber: payment.replacesPaymentId
          ? (receiptNumById.get(payment.replacesPaymentId) ?? null)
          : null,
        createdAt: payment.createdAt.toISOString(),
      };
    });
  }

  async function hydrateRefunds(filter?: {
    readonly studentId?: string;
    readonly paymentId?: string;
  }): Promise<FeeRefundDto[]> {
    const conditions = [];
    if (filter?.studentId) conditions.push(eq(feeRefunds.studentId, filter.studentId));
    if (filter?.paymentId) conditions.push(eq(feeRefunds.paymentId, filter.paymentId));

    const rows =
      conditions.length > 0
        ? await db
            .select({
              refund: feeRefunds,
              payment: feePayments,
              student: students,
            })
            .from(feeRefunds)
            .innerJoin(feePayments, eq(feeRefunds.paymentId, feePayments.id))
            .innerJoin(students, eq(feeRefunds.studentId, students.id))
            .where(and(...conditions))
            .orderBy(desc(feeRefunds.refundedAt), desc(feeRefunds.createdAt))
        : await db
            .select({
              refund: feeRefunds,
              payment: feePayments,
              student: students,
            })
            .from(feeRefunds)
            .innerJoin(feePayments, eq(feeRefunds.paymentId, feePayments.id))
            .innerJoin(students, eq(feeRefunds.studentId, students.id))
            .orderBy(desc(feeRefunds.refundedAt), desc(feeRefunds.createdAt));

    if (rows.length === 0) return [];
    const adminMap = await loadAdminLabelMap();

    return rows.map(({ refund, payment, student }) => ({
      id: refund.id,
      refundNumber: refund.refundNumber,
      paymentId: refund.paymentId,
      receiptNumber: payment.receiptNumber,
      studentId: refund.studentId,
      studentCode: student.studentCode,
      studentName: student.fullName,
      amountInr: refund.amountInr,
      reason: refund.reason,
      refundMode: refund.refundMode,
      approvedBy: refund.approvedBy,
      approvedByLabel: refund.approvedBy ? (adminMap.get(refund.approvedBy) ?? null) : null,
      refundedAt: refund.refundedAt.toISOString(),
      createdAt: refund.createdAt.toISOString(),
    }));
  }

  function mapExpenseRow(
    row: typeof officeExpenses.$inferSelect,
    adminMap: Map<string, string>
  ): OfficeExpenseDto {
    return {
      id: row.id,
      expenseNumber: row.expenseNumber,
      category: row.category,
      vendorName: row.vendorName,
      amountInr: row.amountInr,
      expenseDate: row.expenseDate.toISOString(),
      paymentMode: row.paymentMode,
      description: row.description,
      approvalStatus: row.approvalStatus,
      recordedBy: row.recordedBy,
      recordedByLabel: row.recordedBy ? (adminMap.get(row.recordedBy) ?? null) : null,
      approvedBy: row.approvedBy,
      approvedByLabel: row.approvedBy ? (adminMap.get(row.approvedBy) ?? null) : null,
      approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  function mapDepositRow(
    row: typeof bankDeposits.$inferSelect,
    adminMap: Map<string, string>
  ): BankDepositDto {
    return {
      id: row.id,
      depositCode: row.depositCode,
      amountInr: row.amountInr,
      bankAccountName: row.bankAccountName,
      depositDate: row.depositDate,
      slipOrUtrRef: row.slipOrUtrRef,
      depositedBy: row.depositedBy,
      notes: row.notes,
      recordedBy: row.recordedBy,
      recordedByLabel: row.recordedBy ? (adminMap.get(row.recordedBy) ?? null) : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async function nextReceiptSequence(tx: MasterAdminTransaction, year: number): Promise<number> {
    const prefix = `RCP-${year}-%`;
    const [latest] = await tx
      .select({ receiptNumber: feePayments.receiptNumber })
      .from(feePayments)
      .where(like(feePayments.receiptNumber, prefix))
      .orderBy(desc(feePayments.receiptNumber))
      .limit(1);
    return extractTrailingSequence(latest?.receiptNumber) + 1;
  }

  async function nextRefundSequence(tx: MasterAdminTransaction, year: number): Promise<number> {
    const prefix = `RFD-${year}-%`;
    const [latest] = await tx
      .select({ refundNumber: feeRefunds.refundNumber })
      .from(feeRefunds)
      .where(like(feeRefunds.refundNumber, prefix))
      .orderBy(desc(feeRefunds.refundNumber))
      .limit(1);
    return extractTrailingSequence(latest?.refundNumber) + 1;
  }

  async function nextExpenseSequence(tx: MasterAdminTransaction, year: number): Promise<number> {
    const prefix = `EXP-${year}-%`;
    const [latest] = await tx
      .select({ expenseNumber: officeExpenses.expenseNumber })
      .from(officeExpenses)
      .where(like(officeExpenses.expenseNumber, prefix))
      .orderBy(desc(officeExpenses.expenseNumber))
      .limit(1);
    return extractTrailingSequence(latest?.expenseNumber) + 1;
  }

  async function nextDepositSequence(tx: MasterAdminTransaction, year: number): Promise<number> {
    const prefix = `DEP-${year}-%`;
    const [latest] = await tx
      .select({ depositCode: bankDeposits.depositCode })
      .from(bankDeposits)
      .where(like(bankDeposits.depositCode, prefix))
      .orderBy(desc(bankDeposits.depositCode))
      .limit(1);
    return extractTrailingSequence(latest?.depositCode) + 1;
  }

  async function computePgCashInHandInr(tx: MasterAdminTransaction): Promise<number> {
    const [payments, corrections, refunds, expenses, deposits] = await Promise.all([
      tx.select().from(feePayments),
      tx.select({ voidedPaymentId: feePaymentCorrections.voidedPaymentId }).from(feePaymentCorrections),
      tx.select().from(feeRefunds),
      tx.select().from(officeExpenses),
      tx.select().from(bankDeposits),
    ]);
    const voidedIds = new Set(corrections.map((c) => c.voidedPaymentId));
    const cashCollections = payments
      .filter((p) => !voidedIds.has(p.id) && p.paymentMode === 'CASH')
      .reduce((sum, p) => sum + p.amountInr, 0);
    const cashRefunds = refunds
      .filter((r) => r.refundMode === 'CASH')
      .reduce((sum, r) => sum + r.amountInr, 0);
    const approvedCashExpenses = expenses
      .filter((e) => e.approvalStatus === 'APPROVED' && e.paymentMode === 'CASH')
      .reduce((sum, e) => sum + e.amountInr, 0);
    const totalDeposits = deposits.reduce((sum, d) => sum + d.amountInr, 0);
    return cashCollections - cashRefunds - approvedCashExpenses - totalDeposits;
  }

  async function buildStudent360(studentId: string): Promise<Student360Dto | null> {
    const [studentRow] = await db
      .select()
      .from(students)
      .where(eq(students.id, studentId))
      .limit(1);
    if (!studentRow) return null;

    const [profileRow] = await db
      .select()
      .from(studentProfiles)
      .where(eq(studentProfiles.studentId, studentId))
      .limit(1);

    const enrollmentRows = await db
      .select({
        enrollment: courseEnrollments,
        admission: admissions,
      })
      .from(courseEnrollments)
      .leftJoin(admissions, eq(courseEnrollments.admissionId, admissions.id))
      .where(eq(courseEnrollments.studentId, studentId))
      .orderBy(desc(courseEnrollments.createdAt));

    const [feePlansList, receiptsList, refundsList] = await Promise.all([
      hydrateFeePlans({ studentId }),
      hydrateReceipts({ studentId }),
      hydrateRefunds({ studentId }),
    ]);

    const totalNetPayableInr = feePlansList.reduce((sum, p) => sum + p.netPayableInr, 0);
    const totalPaidInr = feePlansList.reduce((sum, p) => sum + p.paidAmountInr, 0);
    const totalBalanceDueInr = feePlansList.reduce((sum, p) => sum + p.balanceDueInr, 0);

    const profile: StudentProfileDto = {
      ...extractReconciledRegisterFields(
        profileRow
          ? {
              ...profileRow,
              guardianContact: profileRow.guardianMobile,
            }
          : null
      ),
      studentId: studentRow.id,
      guardianName: profileRow?.guardianName ?? null,
      guardianMobile: profileRow?.guardianMobile ?? null,
      guardianRelation: profileRow?.guardianRelation ?? null,
      address: profileRow?.address ?? null,
      status: profileRow?.status ?? 'ACTIVE',
      remarks: profileRow?.remarks ?? null,
      updatedByUserId: profileRow?.updatedByUserId ?? null,
      updatedAt: profileRow ? profileRow.updatedAt.toISOString() : null,
    };

    const student: StudentSummaryDto = {
      id: studentRow.id,
      studentCode: studentRow.studentCode,
      fullName: studentRow.fullName,
      mobile: studentRow.mobile,
      email: studentRow.email,
      dateOfBirth: studentRow.dateOfBirth ?? null,
      cityOrArea: studentRow.cityOrArea,
      qualification: studentRow.qualification,
      status: profile.status,
      placementStatus: profile.placementDetails?.status ?? 'NOT_APPLICABLE',
      guardianName: profile.guardianName,
      guardianMobile: profile.guardianMobile,
      enrollmentCount: enrollmentRows.length,
      totalNetPayableInr,
      totalPaidInr,
      totalBalanceDueInr,
      createdAt: studentRow.createdAt.toISOString(),
      updatedAt: studentRow.updatedAt.toISOString(),
    };

    return {
      student,
      profile,
      enrollments: enrollmentRows.map(({ enrollment, admission }) => ({
        id: enrollment.id,
        enrollmentCode: enrollment.enrollmentCode,
        admissionId: enrollment.admissionId,
        admissionNumber: admission?.admissionNumber ?? null,
        admissionStatus: admission?.admissionStatus ?? null,
        courseId: enrollment.courseId,
        courseSlug: enrollment.courseSlug,
        courseTitle: enrollment.courseTitle,
        learningMode: enrollment.learningMode,
        batchCode: enrollment.batchCode,
        digitalAccessStatus: enrollment.digitalAccessStatus,
        accessValidUntil: enrollment.accessValidUntil
          ? enrollment.accessValidUntil.toISOString()
          : null,
        createdAt: enrollment.createdAt.toISOString(),
      })),
      feePlans: feePlansList,
      receipts: receiptsList,
      refunds: refundsList,
    };
  }

  return {
    async listStudents(params) {
      const [studentRows, profileRows, enrollmentRows, planRows] = await Promise.all([
        db.select().from(students).orderBy(desc(students.createdAt)),
        db.select().from(studentProfiles),
        db.select({ studentId: courseEnrollments.studentId }).from(courseEnrollments),
        db
          .select({
            studentId: studentFeePlans.studentId,
            netPayableInr: studentFeePlans.netPayableInr,
            paidAmountInr: studentFeePlans.paidAmountInr,
            balanceDueInr: studentFeePlans.balanceDueInr,
          })
          .from(studentFeePlans),
      ]);

      const profileMap = new Map(profileRows.map((p) => [p.studentId, p]));
      const enrollCountMap = new Map<string, number>();
      for (const e of enrollmentRows) {
        enrollCountMap.set(e.studentId, (enrollCountMap.get(e.studentId) ?? 0) + 1);
      }
      const feeAggMap = new Map<
        string,
        { net: number; paid: number; balance: number }
      >();
      for (const p of planRows) {
        const cur = feeAggMap.get(p.studentId) ?? { net: 0, paid: 0, balance: 0 };
        cur.net += p.netPayableInr;
        cur.paid += p.paidAmountInr;
        cur.balance += p.balanceDueInr;
        feeAggMap.set(p.studentId, cur);
      }

      const searchTerm = params.search?.trim().toLowerCase() ?? '';
      const mapped: StudentSummaryDto[] = [];

      for (const s of studentRows) {
        const prof = profileMap.get(s.id);
        const status: StudentStatus = prof?.status ?? 'ACTIVE';
        const placementStatus: ReconciledPlacementStatus =
          prof?.placementDetails?.status ?? 'NOT_APPLICABLE';
        if (params.status && status !== params.status) continue;
        if (params.placementStatus && placementStatus !== params.placementStatus) continue;
        if (searchTerm) {
          const matches =
            s.studentCode.toLowerCase().includes(searchTerm) ||
            s.fullName.toLowerCase().includes(searchTerm) ||
            s.mobile.toLowerCase().includes(searchTerm) ||
            (s.email ?? '').toLowerCase().includes(searchTerm) ||
            (prof?.guardianName ?? '').toLowerCase().includes(searchTerm);
          if (!matches) continue;
        }
        const agg = feeAggMap.get(s.id) ?? { net: 0, paid: 0, balance: 0 };
        mapped.push({
          id: s.id,
          studentCode: s.studentCode,
          fullName: s.fullName,
          mobile: s.mobile,
          email: s.email,
          dateOfBirth: s.dateOfBirth ?? null,
          cityOrArea: s.cityOrArea,
          qualification: s.qualification,
          status,
          placementStatus,
          guardianName: prof?.guardianName ?? null,
          guardianMobile: prof?.guardianMobile ?? null,
          enrollmentCount: enrollCountMap.get(s.id) ?? 0,
          totalNetPayableInr: agg.net,
          totalPaidInr: agg.paid,
          totalBalanceDueInr: agg.balance,
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
        });
      }

      return paginate(mapped, params.page, params.pageSize);
    },

    async getStudent360(studentId) {
      return buildStudent360(studentId);
    },

    async updateStudentProfile(input) {
      await db.transaction(async (tx) => {
        const [studentRow] = await tx
          .select()
          .from(students)
          .where(eq(students.id, input.studentId))
          .limit(1);
        if (!studentRow) {
          throw new FinanceRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
        }

        const [existingProfile] = await tx
          .select()
          .from(studentProfiles)
          .where(eq(studentProfiles.studentId, input.studentId))
          .limit(1);

        const previousStatus: StudentStatus = existingProfile?.status ?? 'ACTIVE';
        const nextStatus: StudentStatus = input.patch.status ?? previousStatus;

        const nextGuardianMobile =
          input.patch.guardianMobile !== undefined
            ? input.patch.guardianMobile
            : input.patch.guardianContact !== undefined
              ? input.patch.guardianContact
              : undefined;
        const normalizedOverallPct =
          input.patch.overallPercentage !== undefined
            ? input.patch.overallPercentage === null
              ? null
              : Math.round(input.patch.overallPercentage)
            : undefined;
        const reconciledProfilePatch: Record<string, unknown> = {
          ...(input.patch.registrationNo !== undefined
            ? { registrationNo: input.patch.registrationNo }
            : {}),
          ...(input.patch.rollNo !== undefined ? { rollNo: input.patch.rollNo } : {}),
          ...(input.patch.admissionDate !== undefined
            ? { admissionDate: input.patch.admissionDate }
            : {}),
          ...(input.patch.academicQualification !== undefined
            ? { academicQualification: input.patch.academicQualification }
            : {}),
          ...(input.patch.batchTiming !== undefined
            ? { batchTiming: input.patch.batchTiming }
            : {}),
          ...(input.patch.kitIssued !== undefined ? { kitIssued: input.patch.kitIssued } : {}),
          ...(input.patch.kitIssuedDate !== undefined
            ? { kitIssuedDate: input.patch.kitIssuedDate }
            : {}),
          ...(input.patch.studyMaterialIssued !== undefined
            ? { studyMaterialIssued: input.patch.studyMaterialIssued }
            : {}),
          ...(input.patch.studyMaterialIssuedDate !== undefined
            ? { studyMaterialIssuedDate: input.patch.studyMaterialIssuedDate }
            : {}),
          ...(input.patch.giftOffered !== undefined
            ? { giftOffered: input.patch.giftOffered }
            : {}),
          ...(input.patch.giftNotes !== undefined ? { giftNotes: input.patch.giftNotes } : {}),
          ...(input.patch.installmentsJson !== undefined
            ? { installmentsJson: input.patch.installmentsJson }
            : {}),
          ...(input.patch.moduleExamRecordsJson !== undefined
            ? { moduleExamRecordsJson: input.patch.moduleExamRecordsJson }
            : {}),
          ...(normalizedOverallPct !== undefined
            ? { overallPercentage: normalizedOverallPct }
            : {}),
          ...(input.patch.finalGrade !== undefined ? { finalGrade: input.patch.finalGrade } : {}),
          ...(input.patch.placementDetails !== undefined
            ? { placementDetails: input.patch.placementDetails }
            : {}),
          ...(input.patch.studentPhotoUrl !== undefined
            ? { studentPhotoUrl: input.patch.studentPhotoUrl }
            : {}),
          ...(input.patch.documentsJson !== undefined
            ? { documentsJson: input.patch.documentsJson }
            : {}),
        };

        if (existingProfile) {
          await tx
            .update(studentProfiles)
            .set({
              ...(input.patch.guardianName !== undefined
                ? { guardianName: input.patch.guardianName }
                : {}),
              ...(nextGuardianMobile !== undefined ? { guardianMobile: nextGuardianMobile } : {}),
              ...(input.patch.guardianRelation !== undefined
                ? { guardianRelation: input.patch.guardianRelation }
                : {}),
              ...(input.patch.address !== undefined ? { address: input.patch.address } : {}),
              ...(input.patch.status !== undefined ? { status: input.patch.status } : {}),
              ...(input.patch.remarks !== undefined ? { remarks: input.patch.remarks } : {}),
              ...reconciledProfilePatch,
              updatedByUserId: input.actorUserId,
              updatedAt: input.now,
            })
            .where(eq(studentProfiles.id, existingProfile.id));
        } else {
          await tx.insert(studentProfiles).values({
            studentId: input.studentId,
            guardianName: input.patch.guardianName ?? null,
            guardianMobile: nextGuardianMobile ?? null,
            guardianRelation: input.patch.guardianRelation ?? null,
            address: input.patch.address ?? null,
            status: nextStatus,
            remarks: input.patch.remarks ?? null,
            ...reconciledProfilePatch,
            updatedByUserId: input.actorUserId,
            createdAt: input.now,
            updatedAt: input.now,
          });
        }

        const effectiveQualification =
          input.patch.qualification !== undefined
            ? input.patch.qualification
            : input.patch.academicQualification;

        await tx
          .update(students)
          .set({
            ...(input.patch.fullName !== undefined ? { fullName: input.patch.fullName } : {}),
            ...(input.patch.mobile !== undefined ? { mobile: input.patch.mobile } : {}),
            ...(input.patch.email !== undefined ? { email: input.patch.email } : {}),
            ...(input.patch.dateOfBirth !== undefined
              ? { dateOfBirth: input.patch.dateOfBirth }
              : {}),
            ...(effectiveQualification !== undefined
              ? { qualification: effectiveQualification }
              : {}),
            ...(input.patch.cityOrArea !== undefined
              ? { cityOrArea: input.patch.cityOrArea }
              : {}),
            updatedAt: input.now,
          })
          .where(eq(students.id, input.studentId));

        const admissionSyncPatch: Record<string, unknown> = {
          ...(input.patch.guardianName !== undefined
            ? { guardianName: input.patch.guardianName }
            : {}),
          ...(nextGuardianMobile !== undefined ? { guardianContact: nextGuardianMobile } : {}),
          ...reconciledProfilePatch,
        };
        if (Object.keys(admissionSyncPatch).length > 0) {
          await tx
            .update(admissions)
            .set({
              ...admissionSyncPatch,
              updatedAt: input.now,
            })
            .where(eq(admissions.studentId, input.studentId));
        }

        if (input.onAudit) {
          await input.onAudit(studentRow.studentCode, previousStatus, nextStatus, tx);
        }
      });

      const detail = await buildStudent360(input.studentId);
      if (!detail) {
        throw new FinanceRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
      }
      return detail;
    },

    async getFinanceSummary(params) {
      const target = resolveTargetMonth(params.month, params.now);
      const todayStartMs = startOfUtcDay(params.now).getTime();

      const [plans, installments, payments, corrections, refunds, expenses, deposits] =
        await Promise.all([
          db.select().from(studentFeePlans),
          db.select().from(feeInstallments),
          db.select().from(feePayments),
          db
            .select({ voidedPaymentId: feePaymentCorrections.voidedPaymentId })
            .from(feePaymentCorrections),
          db.select().from(feeRefunds),
          db.select().from(officeExpenses),
          db.select().from(bankDeposits),
        ]);

      const voidedIds = new Set(corrections.map((c) => c.voidedPaymentId));
      const activePayments = payments.filter((p) => !voidedIds.has(p.id));

      const totalCollectionsInr = activePayments.reduce((sum, p) => sum + p.amountInr, 0);
      const totalRefundsInr = refunds.reduce((sum, r) => sum + r.amountInr, 0);
      const netCollectionsInr = totalCollectionsInr - totalRefundsInr;

      const outstandingDuesInr = plans
        .filter((p) => p.status !== 'REFUNDED')
        .reduce((sum, p) => sum + p.balanceDueInr, 0);

      const overdueDuesInr = installments
        .filter(
          (i) =>
            i.status !== 'WAIVED' &&
            i.paidAmountInr < i.amountInr &&
            startOfUtcDay(i.dueDate).getTime() < todayStartMs
        )
        .reduce((sum, i) => sum + (i.amountInr - i.paidAmountInr), 0);

      const monthlyPaymentsInr = activePayments
        .filter((p) => isInMonth(p.paymentDate, target.year, target.monthIndex))
        .reduce((sum, p) => sum + p.amountInr, 0);
      const monthlyRefundsInr = refunds
        .filter((r) => isInMonth(r.refundedAt, target.year, target.monthIndex))
        .reduce((sum, r) => sum + r.amountInr, 0);
      const monthlyRevenueInr = monthlyPaymentsInr - monthlyRefundsInr;

      const approvedExpensesList = expenses.filter((e) => e.approvalStatus === 'APPROVED');
      const approvedExpensesInr = approvedExpensesList.reduce((sum, e) => sum + e.amountInr, 0);
      const pendingExpensesInr = expenses
        .filter((e) => e.approvalStatus === 'PENDING')
        .reduce((sum, e) => sum + e.amountInr, 0);
      const monthlyApprovedExpensesInr = approvedExpensesList
        .filter((e) => isInMonth(e.expenseDate, target.year, target.monthIndex))
        .reduce((sum, e) => sum + e.amountInr, 0);

      const totalBankDepositsInr = deposits.reduce((sum, d) => sum + d.amountInr, 0);
      const cashCollectionsInr = activePayments
        .filter((p) => p.paymentMode === 'CASH')
        .reduce((sum, p) => sum + p.amountInr, 0);
      const nonCashCollectionsInr = totalCollectionsInr - cashCollectionsInr;
      const cashRefundsInr = refunds
        .filter((r) => r.refundMode === 'CASH')
        .reduce((sum, r) => sum + r.amountInr, 0);
      const nonCashRefundsInr = totalRefundsInr - cashRefundsInr;
      const approvedCashExpensesInr = approvedExpensesList
        .filter((e) => e.paymentMode === 'CASH')
        .reduce((sum, e) => sum + e.amountInr, 0);
      const approvedNonCashExpensesInr = approvedExpensesInr - approvedCashExpensesInr;

      const cashInHandInr =
        cashCollectionsInr - cashRefundsInr - approvedCashExpensesInr - totalBankDepositsInr;
      const bankBalanceInr =
        nonCashCollectionsInr + totalBankDepositsInr - nonCashRefundsInr - approvedNonCashExpensesInr;

      const modeTotals = new Map<PaymentMode, { totalInr: number; count: number }>();
      for (const mode of PAYMENT_MODES) {
        modeTotals.set(mode, { totalInr: 0, count: 0 });
      }
      for (const p of activePayments) {
        const entry = modeTotals.get(p.paymentMode)!;
        entry.totalInr += p.amountInr;
        entry.count += 1;
      }

      return {
        month: target.label,
        totalCollectionsInr,
        totalRefundsInr,
        netCollectionsInr,
        outstandingDuesInr,
        overdueDuesInr,
        monthlyRevenueInr,
        approvedExpensesInr,
        pendingExpensesInr,
        monthlyApprovedExpensesInr,
        netOperatingBalanceInr: netCollectionsInr - approvedExpensesInr,
        cashInHandInr,
        bankBalanceInr,
        totalBankDepositsInr,
        activeFeePlansCount: plans.filter((p) => p.status !== 'REFUNDED').length,
        paidFeePlansCount: plans.filter((p) => p.status === 'PAID').length,
        overdueFeePlansCount: plans.filter((p) => p.status === 'OVERDUE').length,
        totalReceiptsCount: activePayments.length,
        modeBreakdown: PAYMENT_MODES.map((mode) => ({
          paymentMode: mode,
          totalInr: modeTotals.get(mode)!.totalInr,
          count: modeTotals.get(mode)!.count,
        })),
      };
    },

    async listFeePlans(params) {
      const all = await hydrateFeePlans({ studentId: params.studentId });
      const search = params.search?.trim().toLowerCase() ?? '';
      const filtered = all.filter((plan) => {
        if (params.status && plan.status !== params.status) return false;
        if (params.planType && plan.planType !== params.planType) return false;
        if (search) {
          const hit =
            plan.studentName.toLowerCase().includes(search) ||
            plan.studentCode.toLowerCase().includes(search) ||
            plan.enrollmentCode.toLowerCase().includes(search) ||
            plan.courseTitle.toLowerCase().includes(search);
          if (!hit) return false;
        }
        return true;
      });
      return paginate(filtered, params.page, params.pageSize);
    },

    async getFeePlanById(feePlanId) {
      const list = await hydrateFeePlans({ feePlanId });
      return list[0] ?? null;
    },

    async createFeePlan(input) {
      const createdId = await db.transaction(async (tx) => {
        const [enrollment] = await tx
          .select()
          .from(courseEnrollments)
          .where(eq(courseEnrollments.id, input.enrollmentId))
          .limit(1);
        if (!enrollment) {
          throw new FinanceRepositoryError(
            404,
            'ENROLLMENT_NOT_FOUND',
            'Course enrollment not found for fee plan.'
          );
        }
        if (input.studentId && input.studentId !== enrollment.studentId) {
          throw new FinanceRepositoryError(
            400,
            'STUDENT_ENROLLMENT_MISMATCH',
            'Provided studentId does not match the specified enrollment.'
          );
        }

        const [existingPlan] = await tx
          .select({ id: studentFeePlans.id })
          .from(studentFeePlans)
          .where(eq(studentFeePlans.enrollmentId, input.enrollmentId))
          .limit(1);
        if (existingPlan) {
          throw new FinanceRepositoryError(
            409,
            'FEE_PLAN_ALREADY_EXISTS',
            'A fee plan already exists for this course enrollment.'
          );
        }

        const [studentRow] = await tx
          .select()
          .from(students)
          .where(eq(students.id, enrollment.studentId))
          .limit(1);
        if (!studentRow) {
          throw new FinanceRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
        }

        const classroomFee = input.optionalClassroomOpted ? input.optionalClassroomFeeInr : 0;
        const grossFeeInr = input.onlineFeeInr + classroomFee;
        const netPayableInr = grossFeeInr - input.discountInr;
        const installmentInputs = input.installments ?? [];

        const preparedInstallments = installmentInputs.map((item, idx) => ({
          installmentNumber: item.installmentNumber ?? idx + 1,
          dueDate: item.dueDate,
          amountInr: item.amountInr,
          paidAmountInr: 0,
          status: computeInstallmentStatus(item.amountInr, 0, item.dueDate, input.now),
          remarks: item.remarks,
        }));

        const initialStatus = computeFeePlanStatus(
          netPayableInr,
          0,
          preparedInstallments,
          input.now
        );

        const [insertedPlan] = await tx
          .insert(studentFeePlans)
          .values({
            enrollmentId: enrollment.id,
            studentId: enrollment.studentId,
            courseId: input.courseId !== undefined ? input.courseId : enrollment.courseId,
            onlineFeeInr: input.onlineFeeInr,
            optionalClassroomOpted: input.optionalClassroomOpted,
            optionalClassroomFeeInr: classroomFee,
            grossFeeInr,
            discountInr: input.discountInr,
            netPayableInr,
            paidAmountInr: 0,
            balanceDueInr: netPayableInr,
            planType: input.planType,
            status: initialStatus,
            notes: input.notes,
            createdByUserId: input.actorUserId,
            createdAt: input.now,
            updatedAt: input.now,
          })
          .returning();

        const insertedInstallments: FeeInstallmentDto[] = [];
        for (const inst of preparedInstallments) {
          const [createdInst] = await tx
            .insert(feeInstallments)
            .values({
              feePlanId: insertedPlan!.id,
              installmentNumber: inst.installmentNumber,
              dueDate: inst.dueDate,
              amountInr: inst.amountInr,
              paidAmountInr: 0,
              status: inst.status,
              remarks: inst.remarks,
              createdAt: input.now,
              updatedAt: input.now,
            })
            .returning();

          insertedInstallments.push({
            id: createdInst!.id,
            feePlanId: createdInst!.feePlanId,
            installmentNumber: createdInst!.installmentNumber,
            dueDate: createdInst!.dueDate.toISOString(),
            amountInr: createdInst!.amountInr,
            paidAmountInr: createdInst!.paidAmountInr,
            remainingAmountInr: createdInst!.amountInr,
            status: createdInst!.status,
            remarks: createdInst!.remarks,
            createdAt: createdInst!.createdAt.toISOString(),
            updatedAt: createdInst!.updatedAt.toISOString(),
          });
        }

        const dto: StudentFeePlanDto = {
          id: insertedPlan!.id,
          enrollmentId: insertedPlan!.enrollmentId,
          enrollmentCode: enrollment.enrollmentCode,
          studentId: insertedPlan!.studentId,
          studentCode: studentRow.studentCode,
          studentName: studentRow.fullName,
          courseId: insertedPlan!.courseId,
          courseTitle: enrollment.courseTitle,
          onlineFeeInr: insertedPlan!.onlineFeeInr,
          optionalClassroomOpted: insertedPlan!.optionalClassroomOpted,
          optionalClassroomFeeInr: insertedPlan!.optionalClassroomFeeInr,
          grossFeeInr: insertedPlan!.grossFeeInr,
          discountInr: insertedPlan!.discountInr,
          netPayableInr: insertedPlan!.netPayableInr,
          paidAmountInr: insertedPlan!.paidAmountInr,
          balanceDueInr: insertedPlan!.balanceDueInr,
          planType: insertedPlan!.planType,
          status: insertedPlan!.status,
          notes: insertedPlan!.notes,
          installments: insertedInstallments,
          createdAt: insertedPlan!.createdAt.toISOString(),
          updatedAt: insertedPlan!.updatedAt.toISOString(),
        };

        if (input.onAudit) {
          await input.onAudit(dto, tx);
        }

        return insertedPlan!.id;
      });

      const hydrated = await hydrateFeePlans({ feePlanId: createdId });
      return hydrated[0]!;
    },

    async updateFeePlan(input) {
      await db.transaction(async (tx) => {
        const [plan] = await tx
          .select()
          .from(studentFeePlans)
          .where(eq(studentFeePlans.id, input.feePlanId))
          .limit(1);
        if (!plan) {
          throw new FinanceRepositoryError(404, 'FEE_PLAN_NOT_FOUND', 'Student fee plan not found.');
        }

        const nextOnlineFeeInr =
          input.patch.onlineFeeInr !== undefined ? input.patch.onlineFeeInr : plan.onlineFeeInr;
        const nextClassroomOpted =
          input.patch.optionalClassroomOpted !== undefined
            ? input.patch.optionalClassroomOpted
            : plan.optionalClassroomOpted;
        const nextClassroomFeeInr = nextClassroomOpted
          ? input.patch.optionalClassroomFeeInr !== undefined
            ? input.patch.optionalClassroomFeeInr
            : plan.optionalClassroomFeeInr
          : 0;
        const nextDiscountInr =
          input.patch.discountInr !== undefined ? input.patch.discountInr : plan.discountInr;
        const nextPlanType = input.patch.planType ?? plan.planType;
        const nextNotes = input.patch.notes !== undefined ? input.patch.notes : plan.notes;

        const nextGrossFeeInr = nextOnlineFeeInr + nextClassroomFeeInr;
        if (nextDiscountInr > nextGrossFeeInr) {
          throw new FinanceRepositoryError(
            400,
            'INVALID_DISCOUNT',
            'Discount cannot exceed gross fee.'
          );
        }
        const nextNetPayableInr = nextGrossFeeInr - nextDiscountInr;
        if (nextNetPayableInr < plan.paidAmountInr) {
          throw new FinanceRepositoryError(
            400,
            'NET_PAYABLE_BELOW_PAID',
            `Revised net payable (INR ${nextNetPayableInr}) cannot be less than already paid amount (INR ${plan.paidAmountInr}).`
          );
        }

        const existingInstallments = await tx
          .select()
          .from(feeInstallments)
          .where(eq(feeInstallments.feePlanId, plan.id))
          .orderBy(asc(feeInstallments.installmentNumber));

        let finalInstallments = existingInstallments;
        if (input.patch.installments !== undefined) {
          const incoming = input.patch.installments;
          if (nextPlanType === 'INSTALLMENT') {
            if (incoming.length === 0) {
              throw new FinanceRepositoryError(
                400,
                'INVALID_INSTALLMENTS',
                'Installment fee plans require at least one scheduled installment.'
              );
            }
            const sum = incoming.reduce((acc, i) => acc + i.amountInr, 0);
            if (sum !== nextNetPayableInr) {
              throw new FinanceRepositoryError(
                400,
                'INSTALLMENT_TOTAL_MISMATCH',
                `Installment total (INR ${sum}) must equal net payable fee (INR ${nextNetPayableInr}).`
              );
            }
          } else if (incoming.length > 0 && (incoming.length > 1 || incoming[0]!.amountInr !== nextNetPayableInr)) {
            throw new FinanceRepositoryError(
              400,
              'INSTALLMENT_TOTAL_MISMATCH',
              `FULL payment plan schedule must match net payable fee (INR ${nextNetPayableInr}).`
            );
          }

          const existingByNum = new Map(
            existingInstallments.map((inst) => [inst.installmentNumber, inst])
          );
          const incomingNums = new Set<number>();
          const parsedIncoming = incoming.map((item, idx) => {
            const num = item.installmentNumber ?? idx + 1;
            if (incomingNums.has(num)) {
              throw new FinanceRepositoryError(
                400,
                'DUPLICATE_INSTALLMENT_NUMBER',
                `Duplicate installment number ${num}.`
              );
            }
            incomingNums.add(num);
            return { ...item, installmentNumber: num };
          });

          for (const existingInst of existingInstallments) {
            if (!incomingNums.has(existingInst.installmentNumber) && existingInst.paidAmountInr > 0) {
              throw new FinanceRepositoryError(
                400,
                'INSTALLMENT_HAS_PAYMENTS',
                `Cannot remove installment #${existingInst.installmentNumber} because it already has recorded payments.`
              );
            }
          }

          for (const item of parsedIncoming) {
            const prev = existingByNum.get(item.installmentNumber);
            if (prev) {
              if (item.amountInr < prev.paidAmountInr) {
                throw new FinanceRepositoryError(
                  400,
                  'INSTALLMENT_BELOW_PAID',
                  `Installment #${item.installmentNumber} amount (INR ${item.amountInr}) cannot be below already paid amount (INR ${prev.paidAmountInr}).`
                );
              }
              await tx
                .update(feeInstallments)
                .set({
                  dueDate: item.dueDate,
                  amountInr: item.amountInr,
                  remarks: item.remarks,
                  status: computeInstallmentStatus(
                    item.amountInr,
                    prev.paidAmountInr,
                    item.dueDate,
                    input.now,
                    prev.status
                  ),
                  updatedAt: input.now,
                })
                .where(eq(feeInstallments.id, prev.id));
            } else {
              await tx.insert(feeInstallments).values({
                feePlanId: plan.id,
                installmentNumber: item.installmentNumber,
                dueDate: item.dueDate,
                amountInr: item.amountInr,
                paidAmountInr: 0,
                status: computeInstallmentStatus(item.amountInr, 0, item.dueDate, input.now),
                remarks: item.remarks,
                createdAt: input.now,
                updatedAt: input.now,
              });
            }
          }

          for (const prev of existingInstallments) {
            if (!incomingNums.has(prev.installmentNumber)) {
              await tx.delete(feeInstallments).where(eq(feeInstallments.id, prev.id));
            }
          }

          finalInstallments = await tx
            .select()
            .from(feeInstallments)
            .where(eq(feeInstallments.feePlanId, plan.id))
            .orderBy(asc(feeInstallments.installmentNumber));
        }

        const nextBalanceDueInr = nextNetPayableInr - plan.paidAmountInr;
        const nextStatus = computeFeePlanStatus(
          nextNetPayableInr,
          plan.paidAmountInr,
          finalInstallments,
          input.now
        );

        await tx
          .update(studentFeePlans)
          .set({
            onlineFeeInr: nextOnlineFeeInr,
            optionalClassroomOpted: nextClassroomOpted,
            optionalClassroomFeeInr: nextClassroomFeeInr,
            grossFeeInr: nextGrossFeeInr,
            discountInr: nextDiscountInr,
            netPayableInr: nextNetPayableInr,
            balanceDueInr: nextBalanceDueInr,
            planType: nextPlanType,
            status: nextStatus,
            notes: nextNotes,
            updatedAt: input.now,
          })
          .where(eq(studentFeePlans.id, plan.id));

        if (input.onAudit) {
          const [studentRow] = await tx
            .select()
            .from(students)
            .where(eq(students.id, plan.studentId))
            .limit(1);
          const [enrollmentRow] = await tx
            .select()
            .from(courseEnrollments)
            .where(eq(courseEnrollments.id, plan.enrollmentId))
            .limit(1);
          if (studentRow && enrollmentRow) {
            const dto: StudentFeePlanDto = {
              id: plan.id,
              enrollmentId: plan.enrollmentId,
              enrollmentCode: enrollmentRow.enrollmentCode,
              studentId: plan.studentId,
              studentCode: studentRow.studentCode,
              studentName: studentRow.fullName,
              courseId: plan.courseId,
              courseTitle: enrollmentRow.courseTitle,
              onlineFeeInr: nextOnlineFeeInr,
              optionalClassroomOpted: nextClassroomOpted,
              optionalClassroomFeeInr: nextClassroomFeeInr,
              grossFeeInr: nextGrossFeeInr,
              discountInr: nextDiscountInr,
              netPayableInr: nextNetPayableInr,
              paidAmountInr: plan.paidAmountInr,
              balanceDueInr: nextBalanceDueInr,
              planType: nextPlanType,
              status: nextStatus,
              notes: nextNotes,
              installments: finalInstallments.map((inst) => ({
                id: inst.id,
                feePlanId: inst.feePlanId,
                installmentNumber: inst.installmentNumber,
                dueDate: inst.dueDate.toISOString(),
                amountInr: inst.amountInr,
                paidAmountInr: inst.paidAmountInr,
                remainingAmountInr: Math.max(0, inst.amountInr - inst.paidAmountInr),
                status: inst.status,
                remarks: inst.remarks,
                createdAt: inst.createdAt.toISOString(),
                updatedAt: inst.updatedAt.toISOString(),
              })),
              createdAt: plan.createdAt.toISOString(),
              updatedAt: input.now.toISOString(),
            };
            await input.onAudit(dto, tx);
          }
        }
      });

      const hydrated = await hydrateFeePlans({ feePlanId: input.feePlanId });
      if (!hydrated[0]) {
        throw new FinanceRepositoryError(404, 'FEE_PLAN_NOT_FOUND', 'Student fee plan not found.');
      }
      return hydrated[0];
    },

    async recordFeePayment(input) {
      const fingerprint = buildPaymentFingerprint(input);
      const cached = paymentIdempotencyCache.get(input.idempotencyKey);
      if (cached) {
        if (cached.fingerprint !== fingerprint) {
          throw new FinanceRepositoryError(
            409,
            'IDEMPOTENCY_KEY_CONFLICT',
            'This Idempotency-Key was already used for a different payment payload.'
          );
        }
        const existingReceipt = (await hydrateReceipts({ receiptId: cached.paymentId }))[0];
        if (existingReceipt) {
          const existingPlan = (await hydrateFeePlans({ feePlanId: existingReceipt.feePlanId }))[0];
          if (existingPlan) {
            return { receipt: existingReceipt, feePlan: existingPlan, deduplicated: true };
          }
        }
      }

      const adminMap = await loadAdminLabelMap();
      const recordedPaymentId = await db.transaction(async (tx) => {
        const [plan] = await tx
          .select()
          .from(studentFeePlans)
          .where(eq(studentFeePlans.id, input.feePlanId))
          .limit(1);
        if (!plan) {
          throw new FinanceRepositoryError(404, 'FEE_PLAN_NOT_FOUND', 'Student fee plan not found.');
        }

        if (input.amountInr > plan.balanceDueInr) {
          throw new FinanceRepositoryError(
            400,
            'PAYMENT_EXCEEDS_BALANCE',
            `Payment amount (INR ${input.amountInr}) exceeds remaining balance due (INR ${plan.balanceDueInr}).`
          );
        }

        const planInstallments = await tx
          .select()
          .from(feeInstallments)
          .where(eq(feeInstallments.feePlanId, plan.id))
          .orderBy(asc(feeInstallments.installmentNumber));

        let targetInstallment: (typeof planInstallments)[number] | null = null;
        if (input.installmentId) {
          targetInstallment =
            planInstallments.find((i) => i.id === input.installmentId) ?? null;
          if (!targetInstallment) {
            throw new FinanceRepositoryError(
              404,
              'INSTALLMENT_NOT_FOUND',
              'Installment does not belong to the specified fee plan.'
            );
          }
          if (targetInstallment.status === 'WAIVED') {
            throw new FinanceRepositoryError(
              400,
              'INSTALLMENT_WAIVED',
              'Cannot collect payment against a waived installment.'
            );
          }
          const instRemaining = targetInstallment.amountInr - targetInstallment.paidAmountInr;
          if (input.amountInr > instRemaining) {
            throw new FinanceRepositoryError(
              400,
              'PAYMENT_EXCEEDS_INSTALLMENT',
              `Payment amount (INR ${input.amountInr}) exceeds installment remaining balance (INR ${instRemaining}).`
            );
          }
        }

        const [studentRow] = await tx
          .select()
          .from(students)
          .where(eq(students.id, plan.studentId))
          .limit(1);
        const [enrollmentRow] = await tx
          .select()
          .from(courseEnrollments)
          .where(eq(courseEnrollments.id, plan.enrollmentId))
          .limit(1);
        if (!studentRow || !enrollmentRow) {
          throw new FinanceRepositoryError(
            404,
            'STUDENT_NOT_FOUND',
            'Student or enrollment record missing for fee plan.'
          );
        }

        const seq = await nextReceiptSequence(tx, input.paymentDate.getUTCFullYear());
        const receiptNumber = generateReceiptNumber(seq, input.paymentDate);

        const updatedInstallmentStates = planInstallments.map((inst) => {
          if (targetInstallment && inst.id === targetInstallment.id) {
            const nextInstPaid = inst.paidAmountInr + input.amountInr;
            return {
              ...inst,
              paidAmountInr: nextInstPaid,
              status: computeInstallmentStatus(
                inst.amountInr,
                nextInstPaid,
                inst.dueDate,
                input.now,
                inst.status
              ),
            };
          }
          return inst;
        });

        const nextPaidInr = plan.paidAmountInr + input.amountInr;
        const nextBalanceInr = plan.netPayableInr - nextPaidInr;
        const nextPlanStatus = computeFeePlanStatus(
          plan.netPayableInr,
          nextPaidInr,
          updatedInstallmentStates,
          input.now
        );

        const [updatedPlan] = await tx
          .update(studentFeePlans)
          .set({
            paidAmountInr: nextPaidInr,
            balanceDueInr: nextBalanceInr,
            status: nextPlanStatus,
            updatedAt: input.now,
          })
          .where(
            and(
              eq(studentFeePlans.id, plan.id),
              sql`${studentFeePlans.balanceDueInr} >= ${input.amountInr}`
            )
          )
          .returning();

        if (!updatedPlan) {
          throw new FinanceRepositoryError(
            409,
            'BALANCE_CONCURRENT_CONFLICT',
            'Fee plan balance changed concurrently; please refresh and retry.'
          );
        }

        if (targetInstallment) {
          const updatedInstState = updatedInstallmentStates.find(
            (i) => i.id === targetInstallment!.id
          )!;
          const [updatedInstRow] = await tx
            .update(feeInstallments)
            .set({
              paidAmountInr: updatedInstState.paidAmountInr,
              status: updatedInstState.status,
              updatedAt: input.now,
            })
            .where(
              and(
                eq(feeInstallments.id, targetInstallment.id),
                sql`(${feeInstallments.amountInr} - ${feeInstallments.paidAmountInr}) >= ${input.amountInr}`
              )
            )
            .returning();
          if (!updatedInstRow) {
            throw new FinanceRepositoryError(
              409,
              'INSTALLMENT_CONCURRENT_CONFLICT',
              'Installment balance changed concurrently; please refresh and retry.'
            );
          }
        }

        const [insertedPayment] = await tx
          .insert(feePayments)
          .values({
            receiptNumber,
            feePlanId: plan.id,
            installmentId: input.installmentId,
            studentId: plan.studentId,
            feeComponent: input.feeComponent,
            amountInr: input.amountInr,
            paymentMode: input.paymentMode,
            transactionRef: input.transactionRef,
            bankName: input.bankName ?? null,
            depositDate: input.depositDate ?? null,
            paymentDate: input.paymentDate,
            remarks: input.remarks,
            recordedBy: input.actorUserId,
            createdAt: input.now,
          })
          .returning();

        const receiptDto: FeePaymentReceiptDto = {
          id: insertedPayment!.id,
          receiptNumber: insertedPayment!.receiptNumber,
          feePlanId: insertedPayment!.feePlanId,
          installmentId: insertedPayment!.installmentId,
          studentId: insertedPayment!.studentId,
          studentCode: studentRow.studentCode,
          studentName: studentRow.fullName,
          courseTitle: enrollmentRow.courseTitle,
          feeComponent: normalizeFeeComponent(insertedPayment!.feeComponent),
          amountInr: insertedPayment!.amountInr,
          paymentMode: insertedPayment!.paymentMode,
          transactionRef: insertedPayment!.transactionRef,
          bankName: insertedPayment!.bankName ?? null,
          depositDate: insertedPayment!.depositDate ?? null,
          paymentDate: insertedPayment!.paymentDate.toISOString(),
          remarks: insertedPayment!.remarks,
          recordedBy: insertedPayment!.recordedBy,
          recordedByLabel: insertedPayment!.recordedBy
            ? (adminMap.get(insertedPayment!.recordedBy) ?? null)
            : null,
          refundedAmountInr: 0,
          isVoided: false,
          voidReason: null,
          supersededByReceiptNumber: null,
          replacesReceiptNumber: null,
          createdAt: insertedPayment!.createdAt.toISOString(),
        };

        const planDto: StudentFeePlanDto = {
          id: updatedPlan.id,
          enrollmentId: updatedPlan.enrollmentId,
          enrollmentCode: enrollmentRow.enrollmentCode,
          studentId: updatedPlan.studentId,
          studentCode: studentRow.studentCode,
          studentName: studentRow.fullName,
          courseId: updatedPlan.courseId,
          courseTitle: enrollmentRow.courseTitle,
          onlineFeeInr: updatedPlan.onlineFeeInr,
          optionalClassroomOpted: updatedPlan.optionalClassroomOpted,
          optionalClassroomFeeInr: updatedPlan.optionalClassroomFeeInr,
          grossFeeInr: updatedPlan.grossFeeInr,
          discountInr: updatedPlan.discountInr,
          netPayableInr: updatedPlan.netPayableInr,
          paidAmountInr: updatedPlan.paidAmountInr,
          balanceDueInr: updatedPlan.balanceDueInr,
          planType: updatedPlan.planType,
          status: updatedPlan.status,
          notes: updatedPlan.notes,
          installments: updatedInstallmentStates.map((inst) => ({
            id: inst.id,
            feePlanId: inst.feePlanId,
            installmentNumber: inst.installmentNumber,
            dueDate: inst.dueDate.toISOString(),
            amountInr: inst.amountInr,
            paidAmountInr: inst.paidAmountInr,
            remainingAmountInr: Math.max(0, inst.amountInr - inst.paidAmountInr),
            status: inst.status,
            remarks: inst.remarks,
            createdAt: inst.createdAt.toISOString(),
            updatedAt: input.now.toISOString(),
          })),
          createdAt: updatedPlan.createdAt.toISOString(),
          updatedAt: updatedPlan.updatedAt.toISOString(),
        };

        if (input.onAudit) {
          await input.onAudit(receiptDto, planDto, tx);
        }

        return insertedPayment!.id;
      });

      recordIdempotencyEntry(paymentIdempotencyCache, input.idempotencyKey, {
        paymentId: recordedPaymentId,
        fingerprint,
        createdAtMs: input.now.getTime(),
      });

      const receipt = (await hydrateReceipts({ receiptId: recordedPaymentId }))[0]!;
      const feePlan = (await hydrateFeePlans({ feePlanId: input.feePlanId }))[0]!;
      return { receipt, feePlan, deduplicated: false };
    },

    async voidAndReissueReceipt(input) {
      const adminMap = await loadAdminLabelMap();
      const result = await db.transaction(async (tx) => {
        const [existingPayment] = await tx
          .select()
          .from(feePayments)
          .where(eq(feePayments.id, input.paymentId))
          .limit(1);
        if (!existingPayment) {
          throw new FinanceRepositoryError(404, 'RECEIPT_NOT_FOUND', 'Fee receipt not found.');
        }

        const [existingCorrection] = await tx
          .select()
          .from(feePaymentCorrections)
          .where(eq(feePaymentCorrections.voidedPaymentId, existingPayment.id))
          .limit(1);
        if (existingCorrection) {
          throw new FinanceRepositoryError(
            409,
            'RECEIPT_ALREADY_VOIDED',
            `Receipt ${existingPayment.receiptNumber} has already been voided and re-issued.`
          );
        }

        const [existingRefund] = await tx
          .select({ id: feeRefunds.id })
          .from(feeRefunds)
          .where(eq(feeRefunds.paymentId, existingPayment.id))
          .limit(1);
        if (existingRefund) {
          throw new FinanceRepositoryError(
            409,
            'RECEIPT_HAS_REFUNDS',
            `Receipt ${existingPayment.receiptNumber} already has refund entries and cannot be voided.`
          );
        }

        const [plan] = await tx
          .select()
          .from(studentFeePlans)
          .where(eq(studentFeePlans.id, existingPayment.feePlanId))
          .limit(1);
        if (!plan) {
          throw new FinanceRepositoryError(404, 'FEE_PLAN_NOT_FOUND', 'Student fee plan not found.');
        }

        const delta = input.amountInr - existingPayment.amountInr;
        const nextPaidInr = plan.paidAmountInr + delta;
        if (nextPaidInr < 0 || nextPaidInr > plan.netPayableInr) {
          throw new FinanceRepositoryError(
            400,
            'PAYMENT_EXCEEDS_BALANCE',
            `Corrected amount (INR ${input.amountInr}) puts plan paid total (INR ${nextPaidInr}) outside valid bounds (0..${plan.netPayableInr}).`
          );
        }

        const planInstallments = await tx
          .select()
          .from(feeInstallments)
          .where(eq(feeInstallments.feePlanId, plan.id))
          .orderBy(asc(feeInstallments.installmentNumber));

        const nextInstallmentId =
          input.installmentId !== undefined ? input.installmentId : existingPayment.installmentId;
        if (nextInstallmentId && !planInstallments.some((i) => i.id === nextInstallmentId)) {
          throw new FinanceRepositoryError(
            404,
            'INSTALLMENT_NOT_FOUND',
            'Target installment does not belong to the fee plan.'
          );
        }

        const updatedInstallmentStates = planInstallments.map((inst) => {
          let nextInstPaid = inst.paidAmountInr;
          if (existingPayment.installmentId === inst.id) {
            nextInstPaid -= existingPayment.amountInr;
          }
          if (nextInstallmentId === inst.id) {
            nextInstPaid += input.amountInr;
          }
          if (nextInstPaid !== inst.paidAmountInr) {
            if (nextInstPaid < 0 || nextInstPaid > inst.amountInr) {
              throw new FinanceRepositoryError(
                400,
                'PAYMENT_EXCEEDS_INSTALLMENT',
                `Corrected payment (INR ${input.amountInr}) exceeds installment #${inst.installmentNumber} capacity.`
              );
            }
            return {
              ...inst,
              paidAmountInr: nextInstPaid,
              status: computeInstallmentStatus(
                inst.amountInr,
                nextInstPaid,
                inst.dueDate,
                input.now,
                inst.status
              ),
            };
          }
          return inst;
        });

        for (const inst of updatedInstallmentStates) {
          const orig = planInstallments.find((o) => o.id === inst.id)!;
          if (orig.paidAmountInr !== inst.paidAmountInr || orig.status !== inst.status) {
            await tx
              .update(feeInstallments)
              .set({
                paidAmountInr: inst.paidAmountInr,
                status: inst.status,
                updatedAt: input.now,
              })
              .where(eq(feeInstallments.id, inst.id));
          }
        }

        const nextBalanceInr = plan.netPayableInr - nextPaidInr;
        const nextPlanStatus = computeFeePlanStatus(
          plan.netPayableInr,
          nextPaidInr,
          updatedInstallmentStates,
          input.now
        );

        const [updatedPlan] = await tx
          .update(studentFeePlans)
          .set({
            paidAmountInr: nextPaidInr,
            balanceDueInr: nextBalanceInr,
            status: nextPlanStatus,
            updatedAt: input.now,
          })
          .where(eq(studentFeePlans.id, plan.id))
          .returning();

        const [studentRow] = await tx
          .select()
          .from(students)
          .where(eq(students.id, plan.studentId))
          .limit(1);
        const [enrollmentRow] = await tx
          .select()
          .from(courseEnrollments)
          .where(eq(courseEnrollments.id, plan.enrollmentId))
          .limit(1);
        if (!studentRow || !enrollmentRow) {
          throw new FinanceRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student record missing.');
        }

        const seq = await nextReceiptSequence(tx, input.paymentDate.getUTCFullYear());
        const replacementNumber = generateReceiptNumber(seq, input.paymentDate);

        const [insertedReplacement] = await tx
          .insert(feePayments)
          .values({
            receiptNumber: replacementNumber,
            feePlanId: plan.id,
            installmentId: nextInstallmentId,
            studentId: plan.studentId,
            feeComponent: input.feeComponent ?? normalizeFeeComponent(existingPayment.feeComponent),
            amountInr: input.amountInr,
            paymentMode: input.paymentMode,
            transactionRef: input.transactionRef,
            bankName: input.bankName,
            depositDate: input.depositDate,
            replacesPaymentId: existingPayment.id,
            paymentDate: input.paymentDate,
            remarks: input.remarks,
            recordedBy: input.actorUserId,
            createdAt: input.now,
          })
          .returning();

        await tx.insert(feePaymentCorrections).values({
          voidedPaymentId: existingPayment.id,
          replacementPaymentId: insertedReplacement!.id,
          correctionReason: input.correctionReason,
          correctedBy: input.actorUserId,
          correctedAt: input.now,
        });

        const voidedDto: FeePaymentReceiptDto = {
          id: existingPayment.id,
          receiptNumber: existingPayment.receiptNumber,
          feePlanId: existingPayment.feePlanId,
          installmentId: existingPayment.installmentId,
          studentId: existingPayment.studentId,
          studentCode: studentRow.studentCode,
          studentName: studentRow.fullName,
          courseTitle: enrollmentRow.courseTitle,
          feeComponent: normalizeFeeComponent(existingPayment.feeComponent),
          amountInr: existingPayment.amountInr,
          paymentMode: existingPayment.paymentMode,
          transactionRef: existingPayment.transactionRef,
          bankName: existingPayment.bankName ?? null,
          depositDate: existingPayment.depositDate ?? null,
          paymentDate: existingPayment.paymentDate.toISOString(),
          remarks: existingPayment.remarks,
          recordedBy: existingPayment.recordedBy,
          recordedByLabel: existingPayment.recordedBy
            ? (adminMap.get(existingPayment.recordedBy) ?? null)
            : null,
          refundedAmountInr: 0,
          isVoided: true,
          voidReason: input.correctionReason,
          supersededByReceiptNumber: insertedReplacement!.receiptNumber,
          replacesReceiptNumber: null,
          createdAt: existingPayment.createdAt.toISOString(),
        };

        const replacementDto: FeePaymentReceiptDto = {
          id: insertedReplacement!.id,
          receiptNumber: insertedReplacement!.receiptNumber,
          feePlanId: insertedReplacement!.feePlanId,
          installmentId: insertedReplacement!.installmentId,
          studentId: insertedReplacement!.studentId,
          studentCode: studentRow.studentCode,
          studentName: studentRow.fullName,
          courseTitle: enrollmentRow.courseTitle,
          feeComponent: normalizeFeeComponent(insertedReplacement!.feeComponent),
          amountInr: insertedReplacement!.amountInr,
          paymentMode: insertedReplacement!.paymentMode,
          transactionRef: insertedReplacement!.transactionRef,
          bankName: insertedReplacement!.bankName ?? null,
          depositDate: insertedReplacement!.depositDate ?? null,
          paymentDate: insertedReplacement!.paymentDate.toISOString(),
          remarks: insertedReplacement!.remarks,
          recordedBy: insertedReplacement!.recordedBy,
          recordedByLabel: insertedReplacement!.recordedBy
            ? (adminMap.get(insertedReplacement!.recordedBy) ?? null)
            : null,
          refundedAmountInr: 0,
          isVoided: false,
          voidReason: null,
          supersededByReceiptNumber: null,
          replacesReceiptNumber: existingPayment.receiptNumber,
          createdAt: insertedReplacement!.createdAt.toISOString(),
        };

        const planDto: StudentFeePlanDto = {
          id: updatedPlan!.id,
          enrollmentId: updatedPlan!.enrollmentId,
          enrollmentCode: enrollmentRow.enrollmentCode,
          studentId: updatedPlan!.studentId,
          studentCode: studentRow.studentCode,
          studentName: studentRow.fullName,
          courseId: updatedPlan!.courseId,
          courseTitle: enrollmentRow.courseTitle,
          onlineFeeInr: updatedPlan!.onlineFeeInr,
          optionalClassroomOpted: updatedPlan!.optionalClassroomOpted,
          optionalClassroomFeeInr: updatedPlan!.optionalClassroomFeeInr,
          grossFeeInr: updatedPlan!.grossFeeInr,
          discountInr: updatedPlan!.discountInr,
          netPayableInr: updatedPlan!.netPayableInr,
          paidAmountInr: updatedPlan!.paidAmountInr,
          balanceDueInr: updatedPlan!.balanceDueInr,
          planType: updatedPlan!.planType,
          status: updatedPlan!.status,
          notes: updatedPlan!.notes,
          installments: updatedInstallmentStates.map((inst) => ({
            id: inst.id,
            feePlanId: inst.feePlanId,
            installmentNumber: inst.installmentNumber,
            dueDate: inst.dueDate.toISOString(),
            amountInr: inst.amountInr,
            paidAmountInr: inst.paidAmountInr,
            remainingAmountInr: Math.max(0, inst.amountInr - inst.paidAmountInr),
            status: inst.status,
            remarks: inst.remarks,
            createdAt: inst.createdAt.toISOString(),
            updatedAt: input.now.toISOString(),
          })),
          createdAt: updatedPlan!.createdAt.toISOString(),
          updatedAt: updatedPlan!.updatedAt.toISOString(),
        };

        if (input.onAudit) {
          await input.onAudit(voidedDto, replacementDto, planDto, tx);
        }

        return {
          voidedId: existingPayment.id,
          replacementId: insertedReplacement!.id,
          feePlanId: plan.id,
        };
      });

      const [voidedReceipt] = await hydrateReceipts({ receiptId: result.voidedId });
      const [replacementReceipt] = await hydrateReceipts({ receiptId: result.replacementId });
      const [feePlan] = await hydrateFeePlans({ feePlanId: result.feePlanId });
      return {
        voidedReceipt: voidedReceipt!,
        replacementReceipt: replacementReceipt!,
        feePlan: feePlan!,
      };
    },

    async listReceipts(params) {
      const all = await hydrateReceipts({
        studentId: params.studentId,
        feePlanId: params.feePlanId,
        paymentMode: params.paymentMode,
        dateFrom: params.dateFrom,
        dateTo: params.dateTo,
      });
      const search = params.search?.trim().toLowerCase() ?? '';
      const filtered = search
        ? all.filter(
            (r) =>
              r.receiptNumber.toLowerCase().includes(search) ||
              r.studentCode.toLowerCase().includes(search) ||
              r.studentName.toLowerCase().includes(search) ||
              r.courseTitle.toLowerCase().includes(search)
          )
        : all;
      return paginate(filtered, params.page, params.pageSize);
    },

    async getReceiptById(receiptId) {
      const list = await hydrateReceipts({ receiptId });
      return list[0] ?? null;
    },

    async issueFeeRefund(input) {
      const adminMap = await loadAdminLabelMap();
      const result = await db.transaction(async (tx) => {
        const [payment] = await tx
          .select()
          .from(feePayments)
          .where(eq(feePayments.id, input.paymentId))
          .limit(1);
        if (!payment) {
          throw new FinanceRepositoryError(404, 'RECEIPT_NOT_FOUND', 'Fee receipt not found.');
        }

        const [voidedRecord] = await tx
          .select({ id: feePaymentCorrections.id })
          .from(feePaymentCorrections)
          .where(eq(feePaymentCorrections.voidedPaymentId, payment.id))
          .limit(1);
        if (voidedRecord) {
          throw new FinanceRepositoryError(
            409,
            'RECEIPT_ALREADY_VOIDED',
            `Receipt ${payment.receiptNumber} is voided and cannot be refunded.`
          );
        }

        const [plan] = await tx
          .select()
          .from(studentFeePlans)
          .where(eq(studentFeePlans.id, payment.feePlanId))
          .limit(1);
        if (!plan) {
          throw new FinanceRepositoryError(404, 'FEE_PLAN_NOT_FOUND', 'Student fee plan not found.');
        }

        const priorRefunds = await tx
          .select({ amountInr: feeRefunds.amountInr })
          .from(feeRefunds)
          .where(eq(feeRefunds.paymentId, payment.id));

        const alreadyRefunded = priorRefunds.reduce((sum, r) => sum + r.amountInr, 0);
        const maxRefundableOnReceipt = payment.amountInr - alreadyRefunded;
        if (input.amountInr > maxRefundableOnReceipt) {
          throw new FinanceRepositoryError(
            400,
            'REFUND_EXCEEDS_RECEIPT',
            `Refund amount (INR ${input.amountInr}) exceeds refundable balance on receipt ${payment.receiptNumber} (INR ${maxRefundableOnReceipt}).`
          );
        }

        if (input.amountInr > plan.paidAmountInr) {
          throw new FinanceRepositoryError(
            400,
            'REFUND_EXCEEDS_PAID_BALANCE',
            `Refund amount (INR ${input.amountInr}) exceeds fee plan paid balance (INR ${plan.paidAmountInr}).`
          );
        }

        const [studentRow] = await tx
          .select()
          .from(students)
          .where(eq(students.id, payment.studentId))
          .limit(1);
        const [enrollmentRow] = await tx
          .select()
          .from(courseEnrollments)
          .where(eq(courseEnrollments.id, plan.enrollmentId))
          .limit(1);
        if (!studentRow || !enrollmentRow) {
          throw new FinanceRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
        }

        const planInstallments = await tx
          .select()
          .from(feeInstallments)
          .where(eq(feeInstallments.feePlanId, plan.id))
          .orderBy(asc(feeInstallments.installmentNumber));

        const updatedInstallmentStates = planInstallments.map((inst) => {
          if (payment.installmentId && inst.id === payment.installmentId) {
            const nextPaid = Math.max(0, inst.paidAmountInr - input.amountInr);
            return {
              ...inst,
              paidAmountInr: nextPaid,
              status: computeInstallmentStatus(
                inst.amountInr,
                nextPaid,
                inst.dueDate,
                input.now,
                inst.status
              ),
            };
          }
          return inst;
        });

        const nextPaidInr = plan.paidAmountInr - input.amountInr;
        const nextBalanceInr = plan.netPayableInr - nextPaidInr;
        const nextPlanStatus = computeFeePlanStatus(
          plan.netPayableInr,
          nextPaidInr,
          updatedInstallmentStates,
          input.now,
          { refundedAll: nextPaidInr === 0 }
        );

        const [updatedPlan] = await tx
          .update(studentFeePlans)
          .set({
            paidAmountInr: nextPaidInr,
            balanceDueInr: nextBalanceInr,
            status: nextPlanStatus,
            updatedAt: input.now,
          })
          .where(
            and(
              eq(studentFeePlans.id, plan.id),
              sql`${studentFeePlans.paidAmountInr} >= ${input.amountInr}`
            )
          )
          .returning();

        if (!updatedPlan) {
          throw new FinanceRepositoryError(
            409,
            'REFUND_CONCURRENT_CONFLICT',
            'Fee plan paid balance changed concurrently; please refresh and retry.'
          );
        }

        if (payment.installmentId) {
          const updatedInst = updatedInstallmentStates.find((i) => i.id === payment.installmentId);
          if (updatedInst) {
            await tx
              .update(feeInstallments)
              .set({
                paidAmountInr: updatedInst.paidAmountInr,
                status: updatedInst.status,
                updatedAt: input.now,
              })
              .where(eq(feeInstallments.id, updatedInst.id));
          }
        }

        const seq = await nextRefundSequence(tx, input.refundedAt.getUTCFullYear());
        const refundNumber = generateRefundNumber(seq, input.refundedAt);

        const [insertedRefund] = await tx
          .insert(feeRefunds)
          .values({
            refundNumber,
            paymentId: payment.id,
            studentId: payment.studentId,
            amountInr: input.amountInr,
            reason: input.reason,
            refundMode: input.refundMode,
            approvedBy: input.actorUserId,
            refundedAt: input.refundedAt,
            createdAt: input.now,
          })
          .returning();

        const refundDto: FeeRefundDto = {
          id: insertedRefund!.id,
          refundNumber: insertedRefund!.refundNumber,
          paymentId: insertedRefund!.paymentId,
          receiptNumber: payment.receiptNumber,
          studentId: insertedRefund!.studentId,
          studentCode: studentRow.studentCode,
          studentName: studentRow.fullName,
          amountInr: insertedRefund!.amountInr,
          reason: insertedRefund!.reason,
          refundMode: insertedRefund!.refundMode,
          approvedBy: insertedRefund!.approvedBy,
          approvedByLabel: insertedRefund!.approvedBy
            ? (adminMap.get(insertedRefund!.approvedBy) ?? null)
            : null,
          refundedAt: insertedRefund!.refundedAt.toISOString(),
          createdAt: insertedRefund!.createdAt.toISOString(),
        };

        const receiptDto: FeePaymentReceiptDto = {
          id: payment.id,
          receiptNumber: payment.receiptNumber,
          feePlanId: payment.feePlanId,
          installmentId: payment.installmentId,
          studentId: payment.studentId,
          studentCode: studentRow.studentCode,
          studentName: studentRow.fullName,
          courseTitle: enrollmentRow.courseTitle,
          feeComponent: normalizeFeeComponent(payment.feeComponent),
          amountInr: payment.amountInr,
          paymentMode: payment.paymentMode,
          transactionRef: payment.transactionRef,
          bankName: payment.bankName ?? null,
          depositDate: payment.depositDate ?? null,
          paymentDate: payment.paymentDate.toISOString(),
          remarks: payment.remarks,
          recordedBy: payment.recordedBy,
          recordedByLabel: payment.recordedBy ? (adminMap.get(payment.recordedBy) ?? null) : null,
          refundedAmountInr: alreadyRefunded + input.amountInr,
          isVoided: false,
          voidReason: null,
          supersededByReceiptNumber: null,
          replacesReceiptNumber: null,
          createdAt: payment.createdAt.toISOString(),
        };

        const planDto: StudentFeePlanDto = {
          id: updatedPlan.id,
          enrollmentId: updatedPlan.enrollmentId,
          enrollmentCode: enrollmentRow.enrollmentCode,
          studentId: updatedPlan.studentId,
          studentCode: studentRow.studentCode,
          studentName: studentRow.fullName,
          courseId: updatedPlan.courseId,
          courseTitle: enrollmentRow.courseTitle,
          onlineFeeInr: updatedPlan.onlineFeeInr,
          optionalClassroomOpted: updatedPlan.optionalClassroomOpted,
          optionalClassroomFeeInr: updatedPlan.optionalClassroomFeeInr,
          grossFeeInr: updatedPlan.grossFeeInr,
          discountInr: updatedPlan.discountInr,
          netPayableInr: updatedPlan.netPayableInr,
          paidAmountInr: updatedPlan.paidAmountInr,
          balanceDueInr: updatedPlan.balanceDueInr,
          planType: updatedPlan.planType,
          status: updatedPlan.status,
          notes: updatedPlan.notes,
          installments: updatedInstallmentStates.map((inst) => ({
            id: inst.id,
            feePlanId: inst.feePlanId,
            installmentNumber: inst.installmentNumber,
            dueDate: inst.dueDate.toISOString(),
            amountInr: inst.amountInr,
            paidAmountInr: inst.paidAmountInr,
            remainingAmountInr: Math.max(0, inst.amountInr - inst.paidAmountInr),
            status: inst.status,
            remarks: inst.remarks,
            createdAt: inst.createdAt.toISOString(),
            updatedAt: input.now.toISOString(),
          })),
          createdAt: updatedPlan.createdAt.toISOString(),
          updatedAt: updatedPlan.updatedAt.toISOString(),
        };

        if (input.onAudit) {
          await input.onAudit(refundDto, receiptDto, planDto, tx);
        }

        return { refund: refundDto, feePlanId: updatedPlan.id };
      });

      const feePlan = (await hydrateFeePlans({ feePlanId: result.feePlanId }))[0]!;
      return { refund: result.refund, feePlan };
    },

    async listRefunds(params) {
      const all = await hydrateRefunds({
        studentId: params.studentId,
        paymentId: params.paymentId,
      });
      return paginate(all, params.page, params.pageSize);
    },

    async listOfficeExpenses(params) {
      const conditions = [];
      if (params.category) conditions.push(eq(officeExpenses.category, params.category));
      if (params.approvalStatus) {
        conditions.push(eq(officeExpenses.approvalStatus, params.approvalStatus));
      }
      if (params.paymentMode) conditions.push(eq(officeExpenses.paymentMode, params.paymentMode));
      if (params.dateFrom) conditions.push(gte(officeExpenses.expenseDate, params.dateFrom));
      if (params.dateTo) conditions.push(lte(officeExpenses.expenseDate, params.dateTo));

      const rows =
        conditions.length > 0
          ? await db
              .select()
              .from(officeExpenses)
              .where(and(...conditions))
              .orderBy(desc(officeExpenses.expenseDate), desc(officeExpenses.createdAt))
          : await db
              .select()
              .from(officeExpenses)
              .orderBy(desc(officeExpenses.expenseDate), desc(officeExpenses.createdAt));

      const adminMap = await loadAdminLabelMap();
      const search = params.search?.trim().toLowerCase() ?? '';
      const mapped = rows
        .map((r) => mapExpenseRow(r, adminMap))
        .filter((e) => {
          if (!search) return true;
          return (
            e.expenseNumber.toLowerCase().includes(search) ||
            e.vendorName.toLowerCase().includes(search) ||
            e.description.toLowerCase().includes(search)
          );
        });

      return paginate(mapped, params.page, params.pageSize);
    },

    async getOfficeExpenseById(expenseId) {
      const [row] = await db
        .select()
        .from(officeExpenses)
        .where(eq(officeExpenses.id, expenseId))
        .limit(1);
      if (!row) return null;
      const adminMap = await loadAdminLabelMap();
      return mapExpenseRow(row, adminMap);
    },

    async createOfficeExpense(input) {
      const adminMap = await loadAdminLabelMap();
      return db.transaction(async (tx) => {
        const seq = await nextExpenseSequence(tx, input.expenseDate.getUTCFullYear());
        const expenseNumber = generateExpenseNumber(seq, input.expenseDate);

        const [inserted] = await tx
          .insert(officeExpenses)
          .values({
            expenseNumber,
            category: input.category,
            vendorName: input.vendorName,
            amountInr: input.amountInr,
            expenseDate: input.expenseDate,
            paymentMode: input.paymentMode,
            description: input.description,
            approvalStatus: 'PENDING',
            recordedBy: input.actorUserId,
            approvedBy: null,
            approvedAt: null,
            createdAt: input.now,
            updatedAt: input.now,
          })
          .returning();

        const dto = mapExpenseRow(inserted!, adminMap);
        if (input.onAudit) {
          await input.onAudit(dto, tx);
        }
        return dto;
      });
    },

    async updateOfficeExpense(input) {
      const adminMap = await loadAdminLabelMap();
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(officeExpenses)
          .where(eq(officeExpenses.id, input.expenseId))
          .limit(1);
        if (!existing) {
          throw new FinanceRepositoryError(404, 'EXPENSE_NOT_FOUND', 'Office expense not found.');
        }

        const [updated] = await tx
          .update(officeExpenses)
          .set({
            ...(input.patch.category !== undefined ? { category: input.patch.category } : {}),
            ...(input.patch.vendorName !== undefined
              ? { vendorName: input.patch.vendorName }
              : {}),
            ...(input.patch.amountInr !== undefined ? { amountInr: input.patch.amountInr } : {}),
            ...(input.patch.expenseDate !== undefined
              ? { expenseDate: input.patch.expenseDate }
              : {}),
            ...(input.patch.paymentMode !== undefined
              ? { paymentMode: input.patch.paymentMode }
              : {}),
            ...(input.patch.description !== undefined
              ? { description: input.patch.description }
              : {}),
            updatedAt: input.now,
          })
          .where(eq(officeExpenses.id, existing.id))
          .returning();

        const dto = mapExpenseRow(updated!, adminMap);
        if (input.onAudit) {
          await input.onAudit(dto, existing.amountInr, tx);
        }
        return dto;
      });
    },

    async reviewOfficeExpense(input) {
      const adminMap = await loadAdminLabelMap();
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(officeExpenses)
          .where(eq(officeExpenses.id, input.expenseId))
          .limit(1);
        if (!existing) {
          throw new FinanceRepositoryError(404, 'EXPENSE_NOT_FOUND', 'Office expense not found.');
        }
        if (existing.approvalStatus !== 'PENDING') {
          throw new FinanceRepositoryError(
            409,
            'EXPENSE_ALREADY_REVIEWED',
            `Expense ${existing.expenseNumber} has already been marked ${existing.approvalStatus}.`
          );
        }

        const [updated] = await tx
          .update(officeExpenses)
          .set({
            approvalStatus: input.decision,
            approvedBy: input.actorUserId,
            approvedAt: input.now,
            updatedAt: input.now,
          })
          .where(
            and(
              eq(officeExpenses.id, existing.id),
              eq(officeExpenses.approvalStatus, 'PENDING')
            )
          )
          .returning();

        if (!updated) {
          throw new FinanceRepositoryError(
            409,
            'EXPENSE_ALREADY_REVIEWED',
            'Expense approval status changed concurrently.'
          );
        }

        const dto = mapExpenseRow(updated, adminMap);
        if (input.onAudit) {
          await input.onAudit(dto, existing.approvalStatus, tx);
        }
        return dto;
      });
    },

    async listBankDeposits(params) {
      const conditions = [];
      if (params.dateFrom) conditions.push(gte(bankDeposits.depositDate, params.dateFrom));
      if (params.dateTo) conditions.push(lte(bankDeposits.depositDate, params.dateTo));

      const rows =
        conditions.length > 0
          ? await db
              .select()
              .from(bankDeposits)
              .where(and(...conditions))
              .orderBy(desc(bankDeposits.depositDate), desc(bankDeposits.createdAt))
          : await db
              .select()
              .from(bankDeposits)
              .orderBy(desc(bankDeposits.depositDate), desc(bankDeposits.createdAt));

      const adminMap = await loadAdminLabelMap();
      const search = params.search?.trim().toLowerCase() ?? '';
      const mapped = rows
        .map((r) => mapDepositRow(r, adminMap))
        .filter((d) => {
          if (!search) return true;
          return (
            d.depositCode.toLowerCase().includes(search) ||
            d.bankAccountName.toLowerCase().includes(search) ||
            (d.slipOrUtrRef ?? '').toLowerCase().includes(search) ||
            (d.depositedBy ?? '').toLowerCase().includes(search)
          );
        });

      return paginate(mapped, params.page, params.pageSize);
    },

    async createBankDeposit(input) {
      const adminMap = await loadAdminLabelMap();
      return db.transaction(async (tx) => {
        const cashInHandInr = await computePgCashInHandInr(tx);
        if (input.amountInr > cashInHandInr) {
          throw new FinanceRepositoryError(
            400,
            'INSUFFICIENT_CASH_IN_HAND',
            `Deposit amount (INR ${input.amountInr}) exceeds available Cash in Hand (INR ${cashInHandInr}).`
          );
        }

        const year = Number(input.depositDate.slice(0, 4)) || input.now.getUTCFullYear();
        const seq = await nextDepositSequence(tx, year);
        const depositCode = generateDepositCode(seq, new Date(Date.UTC(year, 0, 1)));

        const [inserted] = await tx
          .insert(bankDeposits)
          .values({
            depositCode,
            amountInr: input.amountInr,
            bankAccountName: input.bankAccountName,
            depositDate: input.depositDate,
            slipOrUtrRef: input.slipOrUtrRef,
            depositedBy: input.depositedBy,
            notes: input.notes,
            recordedBy: input.actorUserId,
            createdAt: input.now,
            updatedAt: input.now,
          })
          .returning();

        const dto = mapDepositRow(inserted!, adminMap);
        if (input.onAudit) {
          await input.onAudit(dto, tx);
        }
        return dto;
      });
    },

    async updateBankDeposit(input) {
      const adminMap = await loadAdminLabelMap();
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(bankDeposits)
          .where(eq(bankDeposits.id, input.depositId))
          .limit(1);
        if (!existing) {
          throw new FinanceRepositoryError(404, 'DEPOSIT_NOT_FOUND', 'Bank deposit not found.');
        }

        const nextAmountInr =
          input.patch.amountInr !== undefined ? input.patch.amountInr : existing.amountInr;
        const cashInHandInr = await computePgCashInHandInr(tx);
        const maxAllowed = cashInHandInr + existing.amountInr;
        if (nextAmountInr > maxAllowed) {
          throw new FinanceRepositoryError(
            400,
            'INSUFFICIENT_CASH_IN_HAND',
            `Updated deposit amount (INR ${nextAmountInr}) exceeds available Cash in Hand (INR ${maxAllowed}).`
          );
        }

        const [updated] = await tx
          .update(bankDeposits)
          .set({
            ...(input.patch.amountInr !== undefined ? { amountInr: input.patch.amountInr } : {}),
            ...(input.patch.bankAccountName !== undefined
              ? { bankAccountName: input.patch.bankAccountName }
              : {}),
            ...(input.patch.depositDate !== undefined
              ? { depositDate: input.patch.depositDate }
              : {}),
            ...(input.patch.slipOrUtrRef !== undefined
              ? { slipOrUtrRef: input.patch.slipOrUtrRef }
              : {}),
            ...(input.patch.depositedBy !== undefined
              ? { depositedBy: input.patch.depositedBy }
              : {}),
            ...(input.patch.notes !== undefined ? { notes: input.patch.notes } : {}),
            updatedAt: input.now,
          })
          .where(eq(bankDeposits.id, existing.id))
          .returning();

        const dto = mapDepositRow(updated!, adminMap);
        if (input.onAudit) {
          await input.onAudit(dto, existing.amountInr, tx);
        }
        return dto;
      });
    },

    async submitPublicFeePayment(input) {
      const gatewaySignatureVerified = verifyRazorpayGatewaySignature({
        paymentMethod: input.paymentMethod,
        gatewayOrderId: input.gatewayOrderId,
        gatewayPaymentId: input.gatewayPaymentId,
        gatewaySignature: input.gatewaySignature,
      });

      const adminMap = await loadAdminLabelMap();
      const mapSubmissionRow = (
        row: typeof feePaymentSubmissions.$inferSelect
      ): FeePaymentSubmissionDto => ({
        id: row.id,
        submissionRef: row.submissionRef,
        paymentMethod: row.paymentMethod,
        studentOrAdmissionId: row.studentOrAdmissionId,
        studentName: row.studentName,
        mobile: row.mobile,
        courseSlug: row.courseSlug,
        courseTitle: row.courseTitle,
        amountInr: row.amountInr,
        utrOrReference: row.utrOrReference,
        gatewayOrderId: row.gatewayOrderId,
        gatewayPaymentId: row.gatewayPaymentId,
        paymentDate: row.paymentDate,
        notes: row.notes,
        status: row.status,
        gatewaySignatureVerified: row.gatewaySignatureVerified,
        submittedAtIst: row.submittedAtIst,
        verifiedBy: row.verifiedBy,
        verifiedByLabel: row.verifiedBy ? (adminMap.get(row.verifiedBy) ?? null) : null,
        verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
        verificationRemark: row.verificationRemark,
        linkedFeePlanId: row.linkedFeePlanId,
        linkedReceiptId: row.linkedReceiptId,
        linkedReceiptNumber: row.linkedReceiptNumber,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      });

      return db.transaction(async (tx) => {
        if (input.idempotencyKey) {
          const [existing] = await tx
            .select()
            .from(feePaymentSubmissions)
            .where(eq(feePaymentSubmissions.idempotencyKey, input.idempotencyKey))
            .limit(1);
          if (existing) {
            return { submission: mapSubmissionRow(existing), deduplicated: true };
          }
        }

        const year = input.now.getUTCFullYear();
        const [latest] = await tx
          .select({ submissionRef: feePaymentSubmissions.submissionRef })
          .from(feePaymentSubmissions)
          .where(like(feePaymentSubmissions.submissionRef, `EE-PAY-${year}-%`))
          .orderBy(desc(feePaymentSubmissions.submissionRef))
          .limit(1);
        const seq = extractTrailingSequence(latest?.submissionRef) + 1;

        const [inserted] = await tx
          .insert(feePaymentSubmissions)
          .values({
            submissionRef: generatePaymentSubmissionRef(seq, input.now),
            idempotencyKey: input.idempotencyKey,
            paymentMethod: input.paymentMethod,
            studentOrAdmissionId: input.studentOrAdmissionId,
            studentName: input.studentName,
            mobile: input.mobile,
            courseSlug: input.courseSlug,
            courseTitle: input.courseTitle,
            amountInr: input.amountInr,
            utrOrReference: input.utrOrReference,
            gatewayOrderId: input.gatewayOrderId,
            gatewayPaymentId: input.gatewayPaymentId,
            paymentDate: input.paymentDate,
            notes: input.notes,
            status: 'PENDING_VERIFICATION',
            gatewaySignatureVerified,
            submittedAtIst: formatIstTimestamp(input.now),
            createdAt: input.now,
            updatedAt: input.now,
          })
          .returning();

        const dto = mapSubmissionRow(inserted!);
        if (input.onAudit) {
          await input.onAudit(dto, tx);
        }
        return { submission: dto, deduplicated: false };
      });
    },

    async listPaymentSubmissions(params) {
      const conditions = [];
      if (params.status) conditions.push(eq(feePaymentSubmissions.status, params.status));
      if (params.paymentMethod) {
        conditions.push(eq(feePaymentSubmissions.paymentMethod, params.paymentMethod));
      }
      const rows =
        conditions.length > 0
          ? await db
              .select()
              .from(feePaymentSubmissions)
              .where(and(...conditions))
              .orderBy(desc(feePaymentSubmissions.createdAt))
          : await db
              .select()
              .from(feePaymentSubmissions)
              .orderBy(desc(feePaymentSubmissions.createdAt));

      const adminMap = await loadAdminLabelMap();
      const search = params.search?.trim().toLowerCase() ?? '';
      const mapped = rows
        .map((row): FeePaymentSubmissionDto => ({
          id: row.id,
          submissionRef: row.submissionRef,
          paymentMethod: row.paymentMethod,
          studentOrAdmissionId: row.studentOrAdmissionId,
          studentName: row.studentName,
          mobile: row.mobile,
          courseSlug: row.courseSlug,
          courseTitle: row.courseTitle,
          amountInr: row.amountInr,
          utrOrReference: row.utrOrReference,
          gatewayOrderId: row.gatewayOrderId,
          gatewayPaymentId: row.gatewayPaymentId,
          paymentDate: row.paymentDate,
          notes: row.notes,
          status: row.status,
          gatewaySignatureVerified: row.gatewaySignatureVerified,
          submittedAtIst: row.submittedAtIst,
          verifiedBy: row.verifiedBy,
          verifiedByLabel: row.verifiedBy ? (adminMap.get(row.verifiedBy) ?? null) : null,
          verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
          verificationRemark: row.verificationRemark,
          linkedFeePlanId: row.linkedFeePlanId,
          linkedReceiptId: row.linkedReceiptId,
          linkedReceiptNumber: row.linkedReceiptNumber,
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString(),
        }))
        .filter((s) => {
          if (!search) return true;
          return (
            s.submissionRef.toLowerCase().includes(search) ||
            s.studentName.toLowerCase().includes(search) ||
            s.mobile.toLowerCase().includes(search) ||
            s.utrOrReference.toLowerCase().includes(search) ||
            (s.studentOrAdmissionId ?? '').toLowerCase().includes(search) ||
            s.courseTitle.toLowerCase().includes(search)
          );
        });
      return paginate(mapped, params.page, params.pageSize);
    },

    async verifyPaymentSubmission(input) {
      const [existing] = await db
        .select()
        .from(feePaymentSubmissions)
        .where(eq(feePaymentSubmissions.id, input.submissionId))
        .limit(1);
      if (!existing) {
        throw new FinanceRepositoryError(
          404,
          'PAYMENT_SUBMISSION_NOT_FOUND',
          'Online / UPI payment submission not found.'
        );
      }
      if (existing.status !== 'PENDING_VERIFICATION') {
        throw new FinanceRepositoryError(
          409,
          'PAYMENT_SUBMISSION_ALREADY_PROCESSED',
          `Submission ${existing.submissionRef} has already been marked ${existing.status}.`
        );
      }

      let receipt: FeePaymentReceiptDto | null = null;
      let feePlan: StudentFeePlanDto | null = null;
      if (input.decision === 'VERIFIED' && input.feePlanId && input.issueReceipt !== false) {
        const paymentResult = await this.recordFeePayment({
          idempotencyKey: `online-sub:${existing.id}`,
          feePlanId: input.feePlanId,
          installmentId: null,
          feeComponent: 'COMBINED',
          amountInr: existing.amountInr,
          paymentMode: existing.paymentMethod === 'RAZORPAY' ? 'RAZORPAY' : 'UPI',
          transactionRef: existing.utrOrReference,
          bankName:
            existing.paymentMethod === 'RAZORPAY'
              ? 'Razorpay Payment Gateway'
              : 'Empower Educare Bank UPI QR',
          depositDate: existing.paymentDate,
          paymentDate: new Date(`${existing.paymentDate}T10:00:00.000Z`),
          remarks: `Verified ${existing.paymentMethod} (${existing.submissionRef}). ${input.verificationRemark ?? ''}`.trim(),
          actorUserId: input.actorUserId,
          now: input.now,
        });
        receipt = paymentResult.receipt;
        feePlan = paymentResult.feePlan;
      }

      const adminMap = await loadAdminLabelMap();
      const updatedDto = await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(feePaymentSubmissions)
          .set({
            status: input.decision,
            verifiedBy: input.actorUserId,
            verifiedAt: input.now,
            verificationRemark: input.verificationRemark ?? null,
            linkedFeePlanId: feePlan?.id ?? input.feePlanId ?? null,
            linkedReceiptId: receipt?.id ?? null,
            linkedReceiptNumber: receipt?.receiptNumber ?? null,
            updatedAt: input.now,
          })
          .where(
            and(
              eq(feePaymentSubmissions.id, existing.id),
              eq(feePaymentSubmissions.status, 'PENDING_VERIFICATION')
            )
          )
          .returning();

        if (!updated) {
          throw new FinanceRepositoryError(
            409,
            'PAYMENT_SUBMISSION_ALREADY_PROCESSED',
            'Payment submission status changed concurrently.'
          );
        }

        const dto: FeePaymentSubmissionDto = {
          id: updated.id,
          submissionRef: updated.submissionRef,
          paymentMethod: updated.paymentMethod,
          studentOrAdmissionId: updated.studentOrAdmissionId,
          studentName: updated.studentName,
          mobile: updated.mobile,
          courseSlug: updated.courseSlug,
          courseTitle: updated.courseTitle,
          amountInr: updated.amountInr,
          utrOrReference: updated.utrOrReference,
          gatewayOrderId: updated.gatewayOrderId,
          gatewayPaymentId: updated.gatewayPaymentId,
          paymentDate: updated.paymentDate,
          notes: updated.notes,
          status: updated.status,
          gatewaySignatureVerified: updated.gatewaySignatureVerified,
          submittedAtIst: updated.submittedAtIst,
          verifiedBy: updated.verifiedBy,
          verifiedByLabel: updated.verifiedBy
            ? (adminMap.get(updated.verifiedBy) ?? null)
            : null,
          verifiedAt: updated.verifiedAt ? updated.verifiedAt.toISOString() : null,
          verificationRemark: updated.verificationRemark,
          linkedFeePlanId: updated.linkedFeePlanId,
          linkedReceiptId: updated.linkedReceiptId,
          linkedReceiptNumber: updated.linkedReceiptNumber,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        };

        if (input.onAudit) {
          await input.onAudit(dto, receipt, tx);
        }
        return dto;
      });

      return { submission: updatedDto, receipt, feePlan };
    },
  };
}

export interface InMemorySeedStudent {
  readonly id: string;
  readonly studentCode: string;
  readonly fullName: string;
  readonly mobile: string;
  readonly email?: string | null;
  readonly dateOfBirth?: string | null;
  readonly cityOrArea?: string | null;
  readonly qualification?: string | null;
  readonly createdAt?: Date;
}

export interface InMemorySeedEnrollment {
  readonly id: string;
  readonly enrollmentCode: string;
  readonly admissionId: string;
  readonly admissionNumber?: string | null;
  readonly admissionStatus?: AdmissionStatus | null;
  readonly studentId: string;
  readonly courseId?: string | null;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: string;
  readonly batchCode?: string | null;
  readonly digitalAccessStatus?: DigitalAccessStatus;
  readonly accessValidUntil?: Date | null;
  readonly createdAt?: Date;
}

/**
 * Deterministic In-Memory Finance Repository with full parity to DrizzleFinanceRepository
 * for unit and integration testing without requiring a live PostgreSQL server.
 */
export class InMemoryFinanceRepository implements FinanceRepository {
  readonly adminLabels = new Map<string, string>();
  readonly studentsMap = new Map<
    string,
    {
      id: string;
      studentCode: string;
      fullName: string;
      mobile: string;
      email: string | null;
      dateOfBirth: string | null;
      cityOrArea: string | null;
      qualification: string | null;
      createdAt: Date;
      updatedAt: Date;
    }
  >();
  readonly profilesMap = new Map<string, StudentProfileDto>();
  readonly enrollmentsMap = new Map<string, StudentEnrollmentSummaryDto & { studentId: string }>();
  readonly feePlansMap = new Map<string, StudentFeePlanDto>();
  readonly receiptsMap = new Map<string, FeePaymentReceiptDto>();
  readonly refundsMap = new Map<string, FeeRefundDto>();
  readonly expensesMap = new Map<string, OfficeExpenseDto>();
  readonly bankDepositsMap = new Map<string, BankDepositDto>();
  readonly paymentSubmissionsMap = new Map<string, FeePaymentSubmissionDto>();
  private readonly paymentSubmissionIdempotencyMap = new Map<string, string>();
  private readonly idempotencyMap = new Map<string, IdempotencyEntry>();
  private readonly sequenceCounters = new Map<string, number>();

  seedAdminUser(user: { readonly id: string; readonly displayName?: string | null; readonly email: string }): void {
    this.adminLabels.set(user.id, user.displayName || user.email);
  }

  seedStudent(seed: InMemorySeedStudent): void {
    const createdAt = seed.createdAt ?? new Date();
    this.studentsMap.set(seed.id, {
      id: seed.id,
      studentCode: seed.studentCode,
      fullName: seed.fullName,
      mobile: seed.mobile,
      email: seed.email ?? null,
      dateOfBirth: seed.dateOfBirth ?? null,
      cityOrArea: seed.cityOrArea ?? null,
      qualification: seed.qualification ?? null,
      createdAt,
      updatedAt: createdAt,
    });
  }

  seedEnrollment(seed: InMemorySeedEnrollment): void {
    const createdAt = seed.createdAt ?? new Date();
    this.enrollmentsMap.set(seed.id, {
      id: seed.id,
      enrollmentCode: seed.enrollmentCode,
      admissionId: seed.admissionId,
      admissionNumber: seed.admissionNumber ?? null,
      admissionStatus: seed.admissionStatus ?? 'CONFIRMED',
      studentId: seed.studentId,
      courseId: seed.courseId ?? null,
      courseSlug: seed.courseSlug,
      courseTitle: seed.courseTitle,
      learningMode: seed.learningMode,
      batchCode: seed.batchCode ?? null,
      digitalAccessStatus: seed.digitalAccessStatus ?? 'ACTIVE',
      accessValidUntil: seed.accessValidUntil ? seed.accessValidUntil.toISOString() : null,
      createdAt: createdAt.toISOString(),
    });
  }

  private nextSequence(prefix: 'RCP' | 'RFD' | 'EXP' | 'DEP' | 'PAY', year: number): number {
    const key = `${prefix}-${year}`;
    const next = (this.sequenceCounters.get(key) ?? 0) + 1;
    this.sequenceCounters.set(key, next);
    return next;
  }

  private getAdminLabel(id: string | null): string | null {
    if (!id) return null;
    return this.adminLabels.get(id) ?? id;
  }

  private getProfileOrDefault(studentId: string): StudentProfileDto {
    return (
      this.profilesMap.get(studentId) ?? {
        ...DEFAULT_RECONCILED_REGISTER_FIELDS,
        studentId,
        guardianName: null,
        guardianMobile: null,
        guardianRelation: null,
        address: null,
        status: 'ACTIVE',
        remarks: null,
        updatedByUserId: null,
        updatedAt: null,
      }
    );
  }

  private computeCashInHandInr(): number {
    const activeReceipts = Array.from(this.receiptsMap.values()).filter((r) => !r.isVoided);
    const cashCollections = activeReceipts
      .filter((r) => r.paymentMode === 'CASH')
      .reduce((sum, r) => sum + r.amountInr, 0);
    const cashRefunds = Array.from(this.refundsMap.values())
      .filter((r) => r.refundMode === 'CASH')
      .reduce((sum, r) => sum + r.amountInr, 0);
    const approvedCashExpenses = Array.from(this.expensesMap.values())
      .filter((e) => e.approvalStatus === 'APPROVED' && e.paymentMode === 'CASH')
      .reduce((sum, e) => sum + e.amountInr, 0);
    const totalDeposits = Array.from(this.bankDepositsMap.values()).reduce(
      (sum, d) => sum + d.amountInr,
      0
    );
    return cashCollections - cashRefunds - approvedCashExpenses - totalDeposits;
  }

  private buildSummary(studentId: string): StudentSummaryDto | null {
    const s = this.studentsMap.get(studentId);
    if (!s) return null;
    const prof = this.getProfileOrDefault(studentId);
    const enrollments = Array.from(this.enrollmentsMap.values()).filter(
      (e) => e.studentId === studentId
    );
    const plans = Array.from(this.feePlansMap.values()).filter((p) => p.studentId === studentId);
    return {
      id: s.id,
      studentCode: s.studentCode,
      fullName: s.fullName,
      mobile: s.mobile,
      email: s.email,
      dateOfBirth: s.dateOfBirth,
      cityOrArea: s.cityOrArea,
      qualification: s.qualification,
      status: prof.status,
      placementStatus: prof.placementDetails?.status ?? 'NOT_APPLICABLE',
      guardianName: prof.guardianName,
      guardianMobile: prof.guardianMobile,
      enrollmentCount: enrollments.length,
      totalNetPayableInr: plans.reduce((acc, p) => acc + p.netPayableInr, 0),
      totalPaidInr: plans.reduce((acc, p) => acc + p.paidAmountInr, 0),
      totalBalanceDueInr: plans.reduce((acc, p) => acc + p.balanceDueInr, 0),
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    };
  }

  async listStudents(params: {
    readonly status?: StudentStatus;
    readonly placementStatus?: ReconciledPlacementStatus;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<StudentSummaryDto>> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const list = Array.from(this.studentsMap.keys())
      .map((id) => this.buildSummary(id)!)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((s) => {
        if (params.status && s.status !== params.status) return false;
        if (
          params.placementStatus &&
          (s.placementStatus ?? 'NOT_APPLICABLE') !== params.placementStatus
        ) {
          return false;
        }
        if (search) {
          const hit =
            s.studentCode.toLowerCase().includes(search) ||
            s.fullName.toLowerCase().includes(search) ||
            s.mobile.toLowerCase().includes(search) ||
            (s.email ?? '').toLowerCase().includes(search) ||
            (s.guardianName ?? '').toLowerCase().includes(search);
          if (!hit) return false;
        }
        return true;
      });
    return paginate(list, params.page, params.pageSize);
  }

  async getStudent360(studentId: string): Promise<Student360Dto | null> {
    const summary = this.buildSummary(studentId);
    if (!summary) return null;
    const profile = this.getProfileOrDefault(studentId);
    const enrollments = Array.from(this.enrollmentsMap.values())
      .filter((e) => e.studentId === studentId)
      .map(({ studentId: _sid, ...rest }) => rest)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const feePlans = Array.from(this.feePlansMap.values())
      .filter((p) => p.studentId === studentId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const receipts = Array.from(this.receiptsMap.values())
      .filter((r) => r.studentId === studentId)
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
    const refunds = Array.from(this.refundsMap.values())
      .filter((r) => r.studentId === studentId)
      .sort((a, b) => b.refundedAt.localeCompare(a.refundedAt));

    return {
      student: summary,
      profile,
      enrollments,
      feePlans,
      receipts,
      refunds,
    };
  }

  async updateStudentProfile(input: UpdateStudentProfileInput): Promise<Student360Dto> {
    const student = this.studentsMap.get(input.studentId);
    if (!student) {
      throw new FinanceRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
    }
    const existing = this.getProfileOrDefault(input.studentId);
    const previousStatus = existing.status;
    const nextStatus = input.patch.status ?? previousStatus;
    const nextGuardianMobile =
      input.patch.guardianMobile !== undefined
        ? input.patch.guardianMobile
        : input.patch.guardianContact !== undefined
          ? input.patch.guardianContact
          : existing.guardianMobile;
    const updated: StudentProfileDto = {
      ...existing,
      ...input.patch,
      guardianName:
        input.patch.guardianName !== undefined ? input.patch.guardianName : existing.guardianName,
      guardianMobile: nextGuardianMobile,
      guardianContact: nextGuardianMobile,
      guardianRelation:
        input.patch.guardianRelation !== undefined
          ? input.patch.guardianRelation
          : existing.guardianRelation,
      address: input.patch.address !== undefined ? input.patch.address : existing.address,
      status: nextStatus,
      remarks: input.patch.remarks !== undefined ? input.patch.remarks : existing.remarks,
      updatedByUserId: input.actorUserId,
      updatedAt: input.now.toISOString(),
    };
    this.profilesMap.set(input.studentId, updated);
    if (input.patch.fullName !== undefined) student.fullName = input.patch.fullName;
    if (input.patch.mobile !== undefined) student.mobile = input.patch.mobile;
    if (input.patch.email !== undefined) student.email = input.patch.email;
    if (input.patch.dateOfBirth !== undefined) student.dateOfBirth = input.patch.dateOfBirth;
    if (input.patch.qualification !== undefined) student.qualification = input.patch.qualification;
    if (input.patch.cityOrArea !== undefined) student.cityOrArea = input.patch.cityOrArea;
    student.updatedAt = input.now;

    if (input.onAudit) {
      await input.onAudit(student.studentCode, previousStatus, nextStatus);
    }

    return (await this.getStudent360(input.studentId))!;
  }

  async getFinanceSummary(params: {
    readonly month?: string;
    readonly now: Date;
  }): Promise<FinanceSummaryKpisDto> {
    const target = resolveTargetMonth(params.month, params.now);
    const todayStartMs = startOfUtcDay(params.now).getTime();

    const plans = Array.from(this.feePlansMap.values());
    const activePayments = Array.from(this.receiptsMap.values()).filter((p) => !p.isVoided);
    const refunds = Array.from(this.refundsMap.values());
    const expenses = Array.from(this.expensesMap.values());
    const deposits = Array.from(this.bankDepositsMap.values());

    const totalCollectionsInr = activePayments.reduce((sum, p) => sum + p.amountInr, 0);
    const totalRefundsInr = refunds.reduce((sum, r) => sum + r.amountInr, 0);
    const netCollectionsInr = totalCollectionsInr - totalRefundsInr;

    const outstandingDuesInr = plans
      .filter((p) => p.status !== 'REFUNDED')
      .reduce((sum, p) => sum + p.balanceDueInr, 0);

    let overdueDuesInr = 0;
    for (const plan of plans) {
      for (const inst of plan.installments) {
        if (
          inst.status !== 'WAIVED' &&
          inst.paidAmountInr < inst.amountInr &&
          startOfUtcDay(new Date(inst.dueDate)).getTime() < todayStartMs
        ) {
          overdueDuesInr += inst.amountInr - inst.paidAmountInr;
        }
      }
    }

    const monthlyPaymentsInr = activePayments
      .filter((p) => isInMonth(new Date(p.paymentDate), target.year, target.monthIndex))
      .reduce((sum, p) => sum + p.amountInr, 0);
    const monthlyRefundsInr = refunds
      .filter((r) => isInMonth(new Date(r.refundedAt), target.year, target.monthIndex))
      .reduce((sum, r) => sum + r.amountInr, 0);
    const monthlyRevenueInr = monthlyPaymentsInr - monthlyRefundsInr;

    const approvedExpensesList = expenses.filter((e) => e.approvalStatus === 'APPROVED');
    const approvedExpensesInr = approvedExpensesList.reduce((sum, e) => sum + e.amountInr, 0);
    const pendingExpensesInr = expenses
      .filter((e) => e.approvalStatus === 'PENDING')
      .reduce((sum, e) => sum + e.amountInr, 0);
    const monthlyApprovedExpensesInr = approvedExpensesList
      .filter((e) => isInMonth(new Date(e.expenseDate), target.year, target.monthIndex))
      .reduce((sum, e) => sum + e.amountInr, 0);

    const totalBankDepositsInr = deposits.reduce((sum, d) => sum + d.amountInr, 0);
    const cashCollectionsInr = activePayments
      .filter((p) => p.paymentMode === 'CASH')
      .reduce((sum, p) => sum + p.amountInr, 0);
    const nonCashCollectionsInr = totalCollectionsInr - cashCollectionsInr;
    const cashRefundsInr = refunds
      .filter((r) => r.refundMode === 'CASH')
      .reduce((sum, r) => sum + r.amountInr, 0);
    const nonCashRefundsInr = totalRefundsInr - cashRefundsInr;
    const approvedCashExpensesInr = approvedExpensesList
      .filter((e) => e.paymentMode === 'CASH')
      .reduce((sum, e) => sum + e.amountInr, 0);
    const approvedNonCashExpensesInr = approvedExpensesInr - approvedCashExpensesInr;

    const cashInHandInr =
      cashCollectionsInr - cashRefundsInr - approvedCashExpensesInr - totalBankDepositsInr;
    const bankBalanceInr =
      nonCashCollectionsInr + totalBankDepositsInr - nonCashRefundsInr - approvedNonCashExpensesInr;

    const modeTotals = new Map<PaymentMode, { totalInr: number; count: number }>();
    for (const mode of PAYMENT_MODES) {
      modeTotals.set(mode, { totalInr: 0, count: 0 });
    }
    for (const p of activePayments) {
      const entry = modeTotals.get(p.paymentMode)!;
      entry.totalInr += p.amountInr;
      entry.count += 1;
    }

    return {
      month: target.label,
      totalCollectionsInr,
      totalRefundsInr,
      netCollectionsInr,
      outstandingDuesInr,
      overdueDuesInr,
      monthlyRevenueInr,
      approvedExpensesInr,
      pendingExpensesInr,
      monthlyApprovedExpensesInr,
      netOperatingBalanceInr: netCollectionsInr - approvedExpensesInr,
      cashInHandInr,
      bankBalanceInr,
      totalBankDepositsInr,
      activeFeePlansCount: plans.filter((p) => p.status !== 'REFUNDED').length,
      paidFeePlansCount: plans.filter((p) => p.status === 'PAID').length,
      overdueFeePlansCount: plans.filter((p) => p.status === 'OVERDUE').length,
      totalReceiptsCount: activePayments.length,
      modeBreakdown: PAYMENT_MODES.map((mode) => ({
        paymentMode: mode,
        totalInr: modeTotals.get(mode)!.totalInr,
        count: modeTotals.get(mode)!.count,
      })),
    };
  }

  async listFeePlans(params: {
    readonly studentId?: string;
    readonly status?: FeePlanStatus;
    readonly planType?: FeePlanType;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<StudentFeePlanDto>> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const filtered = Array.from(this.feePlansMap.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((plan) => {
        if (params.studentId && plan.studentId !== params.studentId) return false;
        if (params.status && plan.status !== params.status) return false;
        if (params.planType && plan.planType !== params.planType) return false;
        if (search) {
          const hit =
            plan.studentName.toLowerCase().includes(search) ||
            plan.studentCode.toLowerCase().includes(search) ||
            plan.enrollmentCode.toLowerCase().includes(search) ||
            plan.courseTitle.toLowerCase().includes(search);
          if (!hit) return false;
        }
        return true;
      });
    return paginate(filtered, params.page, params.pageSize);
  }

  async getFeePlanById(feePlanId: string): Promise<StudentFeePlanDto | null> {
    return this.feePlansMap.get(feePlanId) ?? null;
  }

  async createFeePlan(input: CreateFeePlanInput): Promise<StudentFeePlanDto> {
    const enrollment = this.enrollmentsMap.get(input.enrollmentId);
    if (!enrollment) {
      throw new FinanceRepositoryError(
        404,
        'ENROLLMENT_NOT_FOUND',
        'Course enrollment not found for fee plan.'
      );
    }
    if (input.studentId && input.studentId !== enrollment.studentId) {
      throw new FinanceRepositoryError(
        400,
        'STUDENT_ENROLLMENT_MISMATCH',
        'Provided studentId does not match the specified enrollment.'
      );
    }
    const duplicate = Array.from(this.feePlansMap.values()).find(
      (p) => p.enrollmentId === input.enrollmentId
    );
    if (duplicate) {
      throw new FinanceRepositoryError(
        409,
        'FEE_PLAN_ALREADY_EXISTS',
        'A fee plan already exists for this course enrollment.'
      );
    }
    const student = this.studentsMap.get(enrollment.studentId);
    if (!student) {
      throw new FinanceRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
    }

    const classroomFee = input.optionalClassroomOpted ? input.optionalClassroomFeeInr : 0;
    const grossFeeInr = input.onlineFeeInr + classroomFee;
    const netPayableInr = grossFeeInr - input.discountInr;
    const planId = randomUUID();
    const isoNow = input.now.toISOString();

    const preparedInstallments: FeeInstallmentDto[] = (input.installments ?? []).map(
      (inst, idx) => ({
        id: randomUUID(),
        feePlanId: planId,
        installmentNumber: inst.installmentNumber ?? idx + 1,
        dueDate: inst.dueDate.toISOString(),
        amountInr: inst.amountInr,
        paidAmountInr: 0,
        remainingAmountInr: inst.amountInr,
        status: computeInstallmentStatus(inst.amountInr, 0, inst.dueDate, input.now),
        remarks: inst.remarks,
        createdAt: isoNow,
        updatedAt: isoNow,
      })
    );

    const status = computeFeePlanStatus(
      netPayableInr,
      0,
      preparedInstallments.map((i) => ({
        amountInr: i.amountInr,
        paidAmountInr: i.paidAmountInr,
        dueDate: new Date(i.dueDate),
        status: i.status,
      })),
      input.now
    );

    const plan: StudentFeePlanDto = {
      id: planId,
      enrollmentId: enrollment.id,
      enrollmentCode: enrollment.enrollmentCode,
      studentId: student.id,
      studentCode: student.studentCode,
      studentName: student.fullName,
      courseId: input.courseId !== undefined ? input.courseId : enrollment.courseId,
      courseTitle: enrollment.courseTitle,
      onlineFeeInr: input.onlineFeeInr,
      optionalClassroomOpted: input.optionalClassroomOpted,
      optionalClassroomFeeInr: classroomFee,
      grossFeeInr,
      discountInr: input.discountInr,
      netPayableInr,
      paidAmountInr: 0,
      balanceDueInr: netPayableInr,
      planType: input.planType,
      status,
      notes: input.notes,
      installments: preparedInstallments,
      createdAt: isoNow,
      updatedAt: isoNow,
    };

    this.feePlansMap.set(plan.id, plan);
    if (input.onAudit) {
      await input.onAudit(plan);
    }
    return plan;
  }

  async updateFeePlan(input: UpdateFeePlanInput): Promise<StudentFeePlanDto> {
    const plan = this.feePlansMap.get(input.feePlanId);
    if (!plan) {
      throw new FinanceRepositoryError(404, 'FEE_PLAN_NOT_FOUND', 'Student fee plan not found.');
    }

    const nextOnlineFeeInr =
      input.patch.onlineFeeInr !== undefined ? input.patch.onlineFeeInr : plan.onlineFeeInr;
    const nextClassroomOpted =
      input.patch.optionalClassroomOpted !== undefined
        ? input.patch.optionalClassroomOpted
        : plan.optionalClassroomOpted;
    const nextClassroomFeeInr = nextClassroomOpted
      ? input.patch.optionalClassroomFeeInr !== undefined
        ? input.patch.optionalClassroomFeeInr
        : plan.optionalClassroomFeeInr
      : 0;
    const nextDiscountInr =
      input.patch.discountInr !== undefined ? input.patch.discountInr : plan.discountInr;
    const nextPlanType = input.patch.planType ?? plan.planType;
    const nextNotes = input.patch.notes !== undefined ? input.patch.notes : plan.notes;

    const nextGrossFeeInr = nextOnlineFeeInr + nextClassroomFeeInr;
    if (nextDiscountInr > nextGrossFeeInr) {
      throw new FinanceRepositoryError(400, 'INVALID_DISCOUNT', 'Discount cannot exceed gross fee.');
    }
    const nextNetPayableInr = nextGrossFeeInr - nextDiscountInr;
    if (nextNetPayableInr < plan.paidAmountInr) {
      throw new FinanceRepositoryError(
        400,
        'NET_PAYABLE_BELOW_PAID',
        `Revised net payable (INR ${nextNetPayableInr}) cannot be less than already paid amount (INR ${plan.paidAmountInr}).`
      );
    }

    const isoNow = input.now.toISOString();
    let finalInstallments = plan.installments;
    if (input.patch.installments !== undefined) {
      const incoming = input.patch.installments;
      if (nextPlanType === 'INSTALLMENT') {
        if (incoming.length === 0) {
          throw new FinanceRepositoryError(
            400,
            'INVALID_INSTALLMENTS',
            'Installment fee plans require at least one scheduled installment.'
          );
        }
        const sum = incoming.reduce((acc, i) => acc + i.amountInr, 0);
        if (sum !== nextNetPayableInr) {
          throw new FinanceRepositoryError(
            400,
            'INSTALLMENT_TOTAL_MISMATCH',
            `Installment total (INR ${sum}) must equal net payable fee (INR ${nextNetPayableInr}).`
          );
        }
      } else if (
        incoming.length > 0 &&
        (incoming.length > 1 || incoming[0]!.amountInr !== nextNetPayableInr)
      ) {
        throw new FinanceRepositoryError(
          400,
          'INSTALLMENT_TOTAL_MISMATCH',
          `FULL payment plan schedule must match net payable fee (INR ${nextNetPayableInr}).`
        );
      }

      const existingByNum = new Map(plan.installments.map((i) => [i.installmentNumber, i]));
      const incomingNums = new Set<number>();
      const prepared: FeeInstallmentDto[] = incoming.map((item, idx) => {
        const num = item.installmentNumber ?? idx + 1;
        if (incomingNums.has(num)) {
          throw new FinanceRepositoryError(
            400,
            'DUPLICATE_INSTALLMENT_NUMBER',
            `Duplicate installment number ${num}.`
          );
        }
        incomingNums.add(num);
        const prev = existingByNum.get(num);
        const prevPaid = prev?.paidAmountInr ?? 0;
        if (item.amountInr < prevPaid) {
          throw new FinanceRepositoryError(
            400,
            'INSTALLMENT_BELOW_PAID',
            `Installment #${num} amount (INR ${item.amountInr}) cannot be below already paid amount (INR ${prevPaid}).`
          );
        }
        return {
          id: prev?.id ?? randomUUID(),
          feePlanId: plan.id,
          installmentNumber: num,
          dueDate: item.dueDate.toISOString(),
          amountInr: item.amountInr,
          paidAmountInr: prevPaid,
          remainingAmountInr: Math.max(0, item.amountInr - prevPaid),
          status: computeInstallmentStatus(
            item.amountInr,
            prevPaid,
            item.dueDate,
            input.now,
            prev?.status
          ),
          remarks: item.remarks,
          createdAt: prev?.createdAt ?? isoNow,
          updatedAt: isoNow,
        };
      });

      for (const prev of plan.installments) {
        if (!incomingNums.has(prev.installmentNumber) && prev.paidAmountInr > 0) {
          throw new FinanceRepositoryError(
            400,
            'INSTALLMENT_HAS_PAYMENTS',
            `Cannot remove installment #${prev.installmentNumber} because it already has recorded payments.`
          );
        }
      }
      finalInstallments = prepared;
    }

    const nextBalanceDueInr = nextNetPayableInr - plan.paidAmountInr;
    const nextStatus = computeFeePlanStatus(
      nextNetPayableInr,
      plan.paidAmountInr,
      finalInstallments.map((i) => ({
        amountInr: i.amountInr,
        paidAmountInr: i.paidAmountInr,
        dueDate: new Date(i.dueDate),
        status: i.status,
      })),
      input.now
    );

    const updated: StudentFeePlanDto = {
      ...plan,
      onlineFeeInr: nextOnlineFeeInr,
      optionalClassroomOpted: nextClassroomOpted,
      optionalClassroomFeeInr: nextClassroomFeeInr,
      grossFeeInr: nextGrossFeeInr,
      discountInr: nextDiscountInr,
      netPayableInr: nextNetPayableInr,
      balanceDueInr: nextBalanceDueInr,
      planType: nextPlanType,
      status: nextStatus,
      notes: nextNotes,
      installments: finalInstallments,
      updatedAt: isoNow,
    };

    this.feePlansMap.set(updated.id, updated);
    if (input.onAudit) {
      await input.onAudit(updated);
    }
    return updated;
  }

  async recordFeePayment(input: RecordFeePaymentInput): Promise<{
    readonly receipt: FeePaymentReceiptDto;
    readonly feePlan: StudentFeePlanDto;
    readonly deduplicated: boolean;
  }> {
    const fingerprint = buildPaymentFingerprint(input);
    const cached = this.idempotencyMap.get(input.idempotencyKey);
    if (cached) {
      if (cached.fingerprint !== fingerprint) {
        throw new FinanceRepositoryError(
          409,
          'IDEMPOTENCY_KEY_CONFLICT',
          'This Idempotency-Key was already used for a different payment payload.'
        );
      }
      const existingReceipt = this.receiptsMap.get(cached.paymentId);
      if (existingReceipt) {
        const existingPlan = this.feePlansMap.get(existingReceipt.feePlanId)!;
        return { receipt: existingReceipt, feePlan: existingPlan, deduplicated: true };
      }
    }

    const plan = this.feePlansMap.get(input.feePlanId);
    if (!plan) {
      throw new FinanceRepositoryError(404, 'FEE_PLAN_NOT_FOUND', 'Student fee plan not found.');
    }
    if (input.amountInr > plan.balanceDueInr) {
      throw new FinanceRepositoryError(
        400,
        'PAYMENT_EXCEEDS_BALANCE',
        `Payment amount (INR ${input.amountInr}) exceeds remaining balance due (INR ${plan.balanceDueInr}).`
      );
    }

    let targetInst: FeeInstallmentDto | null = null;
    if (input.installmentId) {
      targetInst = plan.installments.find((i) => i.id === input.installmentId) ?? null;
      if (!targetInst) {
        throw new FinanceRepositoryError(
          404,
          'INSTALLMENT_NOT_FOUND',
          'Installment does not belong to the specified fee plan.'
        );
      }
      if (targetInst.status === 'WAIVED') {
        throw new FinanceRepositoryError(
          400,
          'INSTALLMENT_WAIVED',
          'Cannot collect payment against a waived installment.'
        );
      }
      if (input.amountInr > targetInst.remainingAmountInr) {
        throw new FinanceRepositoryError(
          400,
          'PAYMENT_EXCEEDS_INSTALLMENT',
          `Payment amount (INR ${input.amountInr}) exceeds installment remaining balance (INR ${targetInst.remainingAmountInr}).`
        );
      }
    }

    const isoNow = input.now.toISOString();
    const updatedInstallments = plan.installments.map((inst) => {
      if (targetInst && inst.id === targetInst.id) {
        const nextInstPaid = inst.paidAmountInr + input.amountInr;
        return {
          ...inst,
          paidAmountInr: nextInstPaid,
          remainingAmountInr: Math.max(0, inst.amountInr - nextInstPaid),
          status: computeInstallmentStatus(
            inst.amountInr,
            nextInstPaid,
            new Date(inst.dueDate),
            input.now,
            inst.status
          ),
          updatedAt: isoNow,
        };
      }
      return inst;
    });

    const nextPaidInr = plan.paidAmountInr + input.amountInr;
    const nextBalanceInr = plan.netPayableInr - nextPaidInr;
    const nextStatus = computeFeePlanStatus(
      plan.netPayableInr,
      nextPaidInr,
      updatedInstallments.map((i) => ({
        amountInr: i.amountInr,
        paidAmountInr: i.paidAmountInr,
        dueDate: new Date(i.dueDate),
        status: i.status,
      })),
      input.now
    );

    const updatedPlan: StudentFeePlanDto = {
      ...plan,
      paidAmountInr: nextPaidInr,
      balanceDueInr: nextBalanceInr,
      status: nextStatus,
      installments: updatedInstallments,
      updatedAt: isoNow,
    };

    const seq = this.nextSequence('RCP', input.paymentDate.getUTCFullYear());
    const receipt: FeePaymentReceiptDto = {
      id: randomUUID(),
      receiptNumber: generateReceiptNumber(seq, input.paymentDate),
      feePlanId: plan.id,
      installmentId: input.installmentId,
      studentId: plan.studentId,
      studentCode: plan.studentCode,
      studentName: plan.studentName,
      courseTitle: plan.courseTitle,
      feeComponent: input.feeComponent,
      amountInr: input.amountInr,
      paymentMode: input.paymentMode,
      transactionRef: input.transactionRef,
      bankName: input.bankName ?? null,
      depositDate: input.depositDate ?? null,
      paymentDate: input.paymentDate.toISOString(),
      remarks: input.remarks,
      recordedBy: input.actorUserId,
      recordedByLabel: this.getAdminLabel(input.actorUserId),
      refundedAmountInr: 0,
      isVoided: false,
      voidReason: null,
      supersededByReceiptNumber: null,
      replacesReceiptNumber: null,
      createdAt: isoNow,
    };

    this.feePlansMap.set(updatedPlan.id, updatedPlan);
    this.receiptsMap.set(receipt.id, receipt);
    recordIdempotencyEntry(this.idempotencyMap, input.idempotencyKey, {
      paymentId: receipt.id,
      fingerprint,
      createdAtMs: input.now.getTime(),
    });

    if (input.onAudit) {
      await input.onAudit(receipt, updatedPlan);
    }

    return { receipt, feePlan: updatedPlan, deduplicated: false };
  }

  async voidAndReissueReceipt(input: VoidAndReissueReceiptInput): Promise<{
    readonly voidedReceipt: FeePaymentReceiptDto;
    readonly replacementReceipt: FeePaymentReceiptDto;
    readonly feePlan: StudentFeePlanDto;
  }> {
    const existing = this.receiptsMap.get(input.paymentId);
    if (!existing) {
      throw new FinanceRepositoryError(404, 'RECEIPT_NOT_FOUND', 'Fee receipt not found.');
    }
    if (existing.isVoided) {
      throw new FinanceRepositoryError(
        409,
        'RECEIPT_ALREADY_VOIDED',
        `Receipt ${existing.receiptNumber} has already been voided and re-issued.`
      );
    }
    if (existing.refundedAmountInr > 0) {
      throw new FinanceRepositoryError(
        409,
        'RECEIPT_HAS_REFUNDS',
        `Receipt ${existing.receiptNumber} already has refund entries and cannot be voided.`
      );
    }

    const plan = this.feePlansMap.get(existing.feePlanId);
    if (!plan) {
      throw new FinanceRepositoryError(404, 'FEE_PLAN_NOT_FOUND', 'Student fee plan not found.');
    }

    const delta = input.amountInr - existing.amountInr;
    const nextPaidInr = plan.paidAmountInr + delta;
    if (nextPaidInr < 0 || nextPaidInr > plan.netPayableInr) {
      throw new FinanceRepositoryError(
        400,
        'PAYMENT_EXCEEDS_BALANCE',
        `Corrected amount (INR ${input.amountInr}) puts plan paid total (INR ${nextPaidInr}) outside valid bounds (0..${plan.netPayableInr}).`
      );
    }

    const nextInstallmentId =
      input.installmentId !== undefined ? input.installmentId : existing.installmentId;
    if (nextInstallmentId && !plan.installments.some((i) => i.id === nextInstallmentId)) {
      throw new FinanceRepositoryError(
        404,
        'INSTALLMENT_NOT_FOUND',
        'Target installment does not belong to the fee plan.'
      );
    }

    const isoNow = input.now.toISOString();
    const updatedInstallments = plan.installments.map((inst) => {
      let nextInstPaid = inst.paidAmountInr;
      if (existing.installmentId === inst.id) {
        nextInstPaid -= existing.amountInr;
      }
      if (nextInstallmentId === inst.id) {
        nextInstPaid += input.amountInr;
      }
      if (nextInstPaid !== inst.paidAmountInr) {
        if (nextInstPaid < 0 || nextInstPaid > inst.amountInr) {
          throw new FinanceRepositoryError(
            400,
            'PAYMENT_EXCEEDS_INSTALLMENT',
            `Corrected payment (INR ${input.amountInr}) exceeds installment #${inst.installmentNumber} capacity.`
          );
        }
        return {
          ...inst,
          paidAmountInr: nextInstPaid,
          remainingAmountInr: Math.max(0, inst.amountInr - nextInstPaid),
          status: computeInstallmentStatus(
            inst.amountInr,
            nextInstPaid,
            new Date(inst.dueDate),
            input.now,
            inst.status
          ),
          updatedAt: isoNow,
        };
      }
      return inst;
    });

    const nextBalanceInr = plan.netPayableInr - nextPaidInr;
    const nextStatus = computeFeePlanStatus(
      plan.netPayableInr,
      nextPaidInr,
      updatedInstallments.map((i) => ({
        amountInr: i.amountInr,
        paidAmountInr: i.paidAmountInr,
        dueDate: new Date(i.dueDate),
        status: i.status,
      })),
      input.now
    );

    const updatedPlan: StudentFeePlanDto = {
      ...plan,
      paidAmountInr: nextPaidInr,
      balanceDueInr: nextBalanceInr,
      status: nextStatus,
      installments: updatedInstallments,
      updatedAt: isoNow,
    };

    const seq = this.nextSequence('RCP', input.paymentDate.getUTCFullYear());
    const replacementNumber = generateReceiptNumber(seq, input.paymentDate);

    const replacementReceipt: FeePaymentReceiptDto = {
      id: randomUUID(),
      receiptNumber: replacementNumber,
      feePlanId: plan.id,
      installmentId: nextInstallmentId,
      studentId: plan.studentId,
      studentCode: plan.studentCode,
      studentName: plan.studentName,
      courseTitle: plan.courseTitle,
      feeComponent: input.feeComponent ?? existing.feeComponent,
      amountInr: input.amountInr,
      paymentMode: input.paymentMode,
      transactionRef: input.transactionRef,
      bankName: input.bankName,
      depositDate: input.depositDate,
      paymentDate: input.paymentDate.toISOString(),
      remarks: input.remarks,
      recordedBy: input.actorUserId,
      recordedByLabel: this.getAdminLabel(input.actorUserId),
      refundedAmountInr: 0,
      isVoided: false,
      voidReason: null,
      supersededByReceiptNumber: null,
      replacesReceiptNumber: existing.receiptNumber,
      createdAt: isoNow,
    };

    const voidedReceipt: FeePaymentReceiptDto = {
      ...existing,
      isVoided: true,
      voidReason: input.correctionReason,
      supersededByReceiptNumber: replacementReceipt.receiptNumber,
    };

    this.feePlansMap.set(updatedPlan.id, updatedPlan);
    this.receiptsMap.set(voidedReceipt.id, voidedReceipt);
    this.receiptsMap.set(replacementReceipt.id, replacementReceipt);

    if (input.onAudit) {
      await input.onAudit(voidedReceipt, replacementReceipt, updatedPlan);
    }

    return { voidedReceipt, replacementReceipt, feePlan: updatedPlan };
  }

  async listReceipts(params: {
    readonly studentId?: string;
    readonly feePlanId?: string;
    readonly paymentMode?: PaymentMode;
    readonly dateFrom?: Date | null;
    readonly dateTo?: Date | null;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<FeePaymentReceiptDto>> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const filtered = Array.from(this.receiptsMap.values())
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate))
      .filter((r) => {
        if (params.studentId && r.studentId !== params.studentId) return false;
        if (params.feePlanId && r.feePlanId !== params.feePlanId) return false;
        if (params.paymentMode && r.paymentMode !== params.paymentMode) return false;
        const pDate = new Date(r.paymentDate).getTime();
        if (params.dateFrom && pDate < params.dateFrom.getTime()) return false;
        if (params.dateTo && pDate > params.dateTo.getTime()) return false;
        if (search) {
          const hit =
            r.receiptNumber.toLowerCase().includes(search) ||
            r.studentCode.toLowerCase().includes(search) ||
            r.studentName.toLowerCase().includes(search) ||
            r.courseTitle.toLowerCase().includes(search);
          if (!hit) return false;
        }
        return true;
      });
    return paginate(filtered, params.page, params.pageSize);
  }

  async getReceiptById(receiptId: string): Promise<FeePaymentReceiptDto | null> {
    return this.receiptsMap.get(receiptId) ?? null;
  }

  async issueFeeRefund(input: IssueFeeRefundInput): Promise<{
    readonly refund: FeeRefundDto;
    readonly feePlan: StudentFeePlanDto;
  }> {
    const receipt = this.receiptsMap.get(input.paymentId);
    if (!receipt) {
      throw new FinanceRepositoryError(404, 'RECEIPT_NOT_FOUND', 'Fee receipt not found.');
    }
    if (receipt.isVoided) {
      throw new FinanceRepositoryError(
        409,
        'RECEIPT_ALREADY_VOIDED',
        `Receipt ${receipt.receiptNumber} is voided and cannot be refunded.`
      );
    }
    const plan = this.feePlansMap.get(receipt.feePlanId);
    if (!plan) {
      throw new FinanceRepositoryError(404, 'FEE_PLAN_NOT_FOUND', 'Student fee plan not found.');
    }

    const maxRefundable = receipt.amountInr - receipt.refundedAmountInr;
    if (input.amountInr > maxRefundable) {
      throw new FinanceRepositoryError(
        400,
        'REFUND_EXCEEDS_RECEIPT',
        `Refund amount (INR ${input.amountInr}) exceeds refundable balance on receipt ${receipt.receiptNumber} (INR ${maxRefundable}).`
      );
    }
    if (input.amountInr > plan.paidAmountInr) {
      throw new FinanceRepositoryError(
        400,
        'REFUND_EXCEEDS_PAID_BALANCE',
        `Refund amount (INR ${input.amountInr}) exceeds fee plan paid balance (INR ${plan.paidAmountInr}).`
      );
    }

    const isoNow = input.now.toISOString();
    const updatedInstallments = plan.installments.map((inst) => {
      if (receipt.installmentId && inst.id === receipt.installmentId) {
        const nextPaid = Math.max(0, inst.paidAmountInr - input.amountInr);
        return {
          ...inst,
          paidAmountInr: nextPaid,
          remainingAmountInr: Math.max(0, inst.amountInr - nextPaid),
          status: computeInstallmentStatus(
            inst.amountInr,
            nextPaid,
            new Date(inst.dueDate),
            input.now,
            inst.status
          ),
          updatedAt: isoNow,
        };
      }
      return inst;
    });

    const nextPaidInr = plan.paidAmountInr - input.amountInr;
    const nextBalanceInr = plan.netPayableInr - nextPaidInr;
    const nextStatus = computeFeePlanStatus(
      plan.netPayableInr,
      nextPaidInr,
      updatedInstallments.map((i) => ({
        amountInr: i.amountInr,
        paidAmountInr: i.paidAmountInr,
        dueDate: new Date(i.dueDate),
        status: i.status,
      })),
      input.now,
      { refundedAll: nextPaidInr === 0 }
    );

    const updatedPlan: StudentFeePlanDto = {
      ...plan,
      paidAmountInr: nextPaidInr,
      balanceDueInr: nextBalanceInr,
      status: nextStatus,
      installments: updatedInstallments,
      updatedAt: isoNow,
    };

    const updatedReceipt: FeePaymentReceiptDto = {
      ...receipt,
      refundedAmountInr: receipt.refundedAmountInr + input.amountInr,
    };

    const seq = this.nextSequence('RFD', input.refundedAt.getUTCFullYear());
    const refund: FeeRefundDto = {
      id: randomUUID(),
      refundNumber: generateRefundNumber(seq, input.refundedAt),
      paymentId: receipt.id,
      receiptNumber: receipt.receiptNumber,
      studentId: receipt.studentId,
      studentCode: receipt.studentCode,
      studentName: receipt.studentName,
      amountInr: input.amountInr,
      reason: input.reason,
      refundMode: input.refundMode,
      approvedBy: input.actorUserId,
      approvedByLabel: this.getAdminLabel(input.actorUserId),
      refundedAt: input.refundedAt.toISOString(),
      createdAt: isoNow,
    };

    this.feePlansMap.set(updatedPlan.id, updatedPlan);
    this.receiptsMap.set(updatedReceipt.id, updatedReceipt);
    this.refundsMap.set(refund.id, refund);

    if (input.onAudit) {
      await input.onAudit(refund, updatedReceipt, updatedPlan);
    }

    return { refund, feePlan: updatedPlan };
  }

  async listRefunds(params: {
    readonly studentId?: string;
    readonly paymentId?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<FeeRefundDto>> {
    const filtered = Array.from(this.refundsMap.values())
      .sort((a, b) => b.refundedAt.localeCompare(a.refundedAt))
      .filter((r) => {
        if (params.studentId && r.studentId !== params.studentId) return false;
        if (params.paymentId && r.paymentId !== params.paymentId) return false;
        return true;
      });
    return paginate(filtered, params.page, params.pageSize);
  }

  async listOfficeExpenses(params: {
    readonly category?: ExpenseCategory;
    readonly approvalStatus?: ExpenseApprovalStatus;
    readonly paymentMode?: PaymentMode;
    readonly dateFrom?: Date | null;
    readonly dateTo?: Date | null;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<OfficeExpenseDto>> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const filtered = Array.from(this.expensesMap.values())
      .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate))
      .filter((e) => {
        if (params.category && e.category !== params.category) return false;
        if (params.approvalStatus && e.approvalStatus !== params.approvalStatus) return false;
        if (params.paymentMode && e.paymentMode !== params.paymentMode) return false;
        const eDate = new Date(e.expenseDate).getTime();
        if (params.dateFrom && eDate < params.dateFrom.getTime()) return false;
        if (params.dateTo && eDate > params.dateTo.getTime()) return false;
        if (search) {
          const hit =
            e.expenseNumber.toLowerCase().includes(search) ||
            e.vendorName.toLowerCase().includes(search) ||
            e.description.toLowerCase().includes(search);
          if (!hit) return false;
        }
        return true;
      });
    return paginate(filtered, params.page, params.pageSize);
  }

  async getOfficeExpenseById(expenseId: string): Promise<OfficeExpenseDto | null> {
    return this.expensesMap.get(expenseId) ?? null;
  }

  async createOfficeExpense(input: CreateOfficeExpenseInput): Promise<OfficeExpenseDto> {
    const seq = this.nextSequence('EXP', input.expenseDate.getUTCFullYear());
    const isoNow = input.now.toISOString();
    const expense: OfficeExpenseDto = {
      id: randomUUID(),
      expenseNumber: generateExpenseNumber(seq, input.expenseDate),
      category: input.category,
      vendorName: input.vendorName,
      amountInr: input.amountInr,
      expenseDate: input.expenseDate.toISOString(),
      paymentMode: input.paymentMode,
      description: input.description,
      approvalStatus: 'PENDING',
      recordedBy: input.actorUserId,
      recordedByLabel: this.getAdminLabel(input.actorUserId),
      approvedBy: null,
      approvedByLabel: null,
      approvedAt: null,
      createdAt: isoNow,
      updatedAt: isoNow,
    };
    this.expensesMap.set(expense.id, expense);
    if (input.onAudit) {
      await input.onAudit(expense);
    }
    return expense;
  }

  async updateOfficeExpense(input: UpdateOfficeExpenseInput): Promise<OfficeExpenseDto> {
    const existing = this.expensesMap.get(input.expenseId);
    if (!existing) {
      throw new FinanceRepositoryError(404, 'EXPENSE_NOT_FOUND', 'Office expense not found.');
    }
    const updated: OfficeExpenseDto = {
      ...existing,
      category: input.patch.category ?? existing.category,
      vendorName: input.patch.vendorName ?? existing.vendorName,
      amountInr: input.patch.amountInr ?? existing.amountInr,
      expenseDate: input.patch.expenseDate
        ? input.patch.expenseDate.toISOString()
        : existing.expenseDate,
      paymentMode: input.patch.paymentMode ?? existing.paymentMode,
      description: input.patch.description ?? existing.description,
      updatedAt: input.now.toISOString(),
    };
    this.expensesMap.set(updated.id, updated);
    if (input.onAudit) {
      await input.onAudit(updated, existing.amountInr);
    }
    return updated;
  }

  async reviewOfficeExpense(input: ReviewOfficeExpenseInput): Promise<OfficeExpenseDto> {
    const existing = this.expensesMap.get(input.expenseId);
    if (!existing) {
      throw new FinanceRepositoryError(404, 'EXPENSE_NOT_FOUND', 'Office expense not found.');
    }
    if (existing.approvalStatus !== 'PENDING') {
      throw new FinanceRepositoryError(
        409,
        'EXPENSE_ALREADY_REVIEWED',
        `Expense ${existing.expenseNumber} has already been marked ${existing.approvalStatus}.`
      );
    }
    const isoNow = input.now.toISOString();
    const updated: OfficeExpenseDto = {
      ...existing,
      approvalStatus: input.decision,
      approvedBy: input.actorUserId,
      approvedByLabel: this.getAdminLabel(input.actorUserId),
      approvedAt: isoNow,
      updatedAt: isoNow,
    };
    this.expensesMap.set(updated.id, updated);
    if (input.onAudit) {
      await input.onAudit(updated, existing.approvalStatus);
    }
    return updated;
  }

  async listBankDeposits(params: {
    readonly dateFrom?: string | null;
    readonly dateTo?: string | null;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<BankDepositDto>> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const filtered = Array.from(this.bankDepositsMap.values())
      .sort((a, b) => b.depositDate.localeCompare(a.depositDate) || b.createdAt.localeCompare(a.createdAt))
      .filter((d) => {
        if (params.dateFrom && d.depositDate < params.dateFrom) return false;
        if (params.dateTo && d.depositDate > params.dateTo) return false;
        if (search) {
          const hit =
            d.depositCode.toLowerCase().includes(search) ||
            d.bankAccountName.toLowerCase().includes(search) ||
            (d.slipOrUtrRef ?? '').toLowerCase().includes(search) ||
            (d.depositedBy ?? '').toLowerCase().includes(search);
          if (!hit) return false;
        }
        return true;
      });
    return paginate(filtered, params.page, params.pageSize);
  }

  async createBankDeposit(input: CreateBankDepositInput): Promise<BankDepositDto> {
    const cashInHandInr = this.computeCashInHandInr();
    if (input.amountInr > cashInHandInr) {
      throw new FinanceRepositoryError(
        400,
        'INSUFFICIENT_CASH_IN_HAND',
        `Deposit amount (INR ${input.amountInr}) exceeds available Cash in Hand (INR ${cashInHandInr}).`
      );
    }

    const year = Number(input.depositDate.slice(0, 4)) || input.now.getUTCFullYear();
    const seq = this.nextSequence('DEP', year);
    const isoNow = input.now.toISOString();
    const deposit: BankDepositDto = {
      id: randomUUID(),
      depositCode: generateDepositCode(seq, new Date(Date.UTC(year, 0, 1))),
      amountInr: input.amountInr,
      bankAccountName: input.bankAccountName,
      depositDate: input.depositDate,
      slipOrUtrRef: input.slipOrUtrRef,
      depositedBy: input.depositedBy,
      notes: input.notes,
      recordedBy: input.actorUserId,
      recordedByLabel: this.getAdminLabel(input.actorUserId),
      createdAt: isoNow,
      updatedAt: isoNow,
    };

    this.bankDepositsMap.set(deposit.id, deposit);
    if (input.onAudit) {
      await input.onAudit(deposit);
    }
    return deposit;
  }

  async updateBankDeposit(input: UpdateBankDepositInput): Promise<BankDepositDto> {
    const existing = this.bankDepositsMap.get(input.depositId);
    if (!existing) {
      throw new FinanceRepositoryError(404, 'DEPOSIT_NOT_FOUND', 'Bank deposit not found.');
    }

    const nextAmountInr =
      input.patch.amountInr !== undefined ? input.patch.amountInr : existing.amountInr;
    const cashInHandInr = this.computeCashInHandInr();
    const maxAllowed = cashInHandInr + existing.amountInr;
    if (nextAmountInr > maxAllowed) {
      throw new FinanceRepositoryError(
        400,
        'INSUFFICIENT_CASH_IN_HAND',
        `Updated deposit amount (INR ${nextAmountInr}) exceeds available Cash in Hand (INR ${maxAllowed}).`
      );
    }

    const updated: BankDepositDto = {
      ...existing,
      amountInr: nextAmountInr,
      bankAccountName: input.patch.bankAccountName ?? existing.bankAccountName,
      depositDate: input.patch.depositDate ?? existing.depositDate,
      slipOrUtrRef:
        input.patch.slipOrUtrRef !== undefined ? input.patch.slipOrUtrRef : existing.slipOrUtrRef,
      depositedBy:
        input.patch.depositedBy !== undefined ? input.patch.depositedBy : existing.depositedBy,
      notes: input.patch.notes !== undefined ? input.patch.notes : existing.notes,
      updatedAt: input.now.toISOString(),
    };
    this.bankDepositsMap.set(updated.id, updated);
    if (input.onAudit) {
      await input.onAudit(updated, existing.amountInr);
    }
    return updated;
  }

  async submitPublicFeePayment(input: SubmitPublicFeePaymentInput): Promise<{
    readonly submission: FeePaymentSubmissionDto;
    readonly deduplicated: boolean;
  }> {
    const gatewaySignatureVerified = verifyRazorpayGatewaySignature({
      paymentMethod: input.paymentMethod,
      gatewayOrderId: input.gatewayOrderId,
      gatewayPaymentId: input.gatewayPaymentId,
      gatewaySignature: input.gatewaySignature,
    });

    if (input.idempotencyKey) {
      const existingId = this.paymentSubmissionIdempotencyMap.get(input.idempotencyKey);
      if (existingId) {
        const existing = this.paymentSubmissionsMap.get(existingId);
        if (existing) {
          return { submission: existing, deduplicated: true };
        }
      }
    }

    const seq = this.nextSequence('PAY', input.now.getUTCFullYear());
    const isoNow = input.now.toISOString();
    const submission: FeePaymentSubmissionDto = {
      id: randomUUID(),
      submissionRef: generatePaymentSubmissionRef(seq, input.now),
      paymentMethod: input.paymentMethod,
      studentOrAdmissionId: input.studentOrAdmissionId,
      studentName: input.studentName,
      mobile: input.mobile,
      courseSlug: input.courseSlug,
      courseTitle: input.courseTitle,
      amountInr: input.amountInr,
      utrOrReference: input.utrOrReference,
      gatewayOrderId: input.gatewayOrderId,
      gatewayPaymentId: input.gatewayPaymentId,
      paymentDate: input.paymentDate,
      notes: input.notes,
      status: 'PENDING_VERIFICATION',
      gatewaySignatureVerified,
      submittedAtIst: formatIstTimestamp(input.now),
      verifiedBy: null,
      verifiedByLabel: null,
      verifiedAt: null,
      verificationRemark: null,
      linkedFeePlanId: null,
      linkedReceiptId: null,
      linkedReceiptNumber: null,
      createdAt: isoNow,
      updatedAt: isoNow,
    };

    this.paymentSubmissionsMap.set(submission.id, submission);
    if (input.idempotencyKey) {
      this.paymentSubmissionIdempotencyMap.set(input.idempotencyKey, submission.id);
    }
    if (input.onAudit) {
      await input.onAudit(submission);
    }
    return { submission, deduplicated: false };
  }

  async listPaymentSubmissions(params: {
    readonly status?: FeePaymentSubmissionStatus;
    readonly paymentMethod?: FeePaymentSubmissionMethod;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedFinanceResult<FeePaymentSubmissionDto>> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const list = Array.from(this.paymentSubmissionsMap.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((s) => {
        if (params.status && s.status !== params.status) return false;
        if (params.paymentMethod && s.paymentMethod !== params.paymentMethod) return false;
        if (search) {
          const hit =
            s.submissionRef.toLowerCase().includes(search) ||
            s.studentName.toLowerCase().includes(search) ||
            s.mobile.toLowerCase().includes(search) ||
            s.utrOrReference.toLowerCase().includes(search) ||
            (s.studentOrAdmissionId ?? '').toLowerCase().includes(search) ||
            s.courseTitle.toLowerCase().includes(search);
          if (!hit) return false;
        }
        return true;
      });
    return paginate(list, params.page, params.pageSize);
  }

  async verifyPaymentSubmission(input: VerifyFeePaymentSubmissionInput): Promise<{
    readonly submission: FeePaymentSubmissionDto;
    readonly receipt: FeePaymentReceiptDto | null;
    readonly feePlan: StudentFeePlanDto | null;
  }> {
    const existing = this.paymentSubmissionsMap.get(input.submissionId);
    if (!existing) {
      throw new FinanceRepositoryError(
        404,
        'PAYMENT_SUBMISSION_NOT_FOUND',
        'Online / UPI payment submission not found.'
      );
    }
    if (existing.status !== 'PENDING_VERIFICATION') {
      throw new FinanceRepositoryError(
        409,
        'PAYMENT_SUBMISSION_ALREADY_PROCESSED',
        `Submission ${existing.submissionRef} has already been marked ${existing.status}.`
      );
    }

    let receipt: FeePaymentReceiptDto | null = null;
    let feePlan: StudentFeePlanDto | null = null;
    if (input.decision === 'VERIFIED' && input.feePlanId && input.issueReceipt !== false) {
      const paymentResult = await this.recordFeePayment({
        idempotencyKey: `online-sub:${existing.id}`,
        feePlanId: input.feePlanId,
        installmentId: null,
        feeComponent: 'COMBINED',
        amountInr: existing.amountInr,
        paymentMode: existing.paymentMethod === 'RAZORPAY' ? 'RAZORPAY' : 'UPI',
        transactionRef: existing.utrOrReference,
        bankName:
          existing.paymentMethod === 'RAZORPAY'
            ? 'Razorpay Payment Gateway'
            : 'Empower Educare Bank UPI QR',
        depositDate: existing.paymentDate,
        paymentDate: new Date(`${existing.paymentDate}T10:00:00.000Z`),
        remarks: `Verified ${existing.paymentMethod} (${existing.submissionRef}). ${input.verificationRemark ?? ''}`.trim(),
        actorUserId: input.actorUserId,
        now: input.now,
      });
      receipt = paymentResult.receipt;
      feePlan = paymentResult.feePlan;
    }

    const isoNow = input.now.toISOString();
    const updated: FeePaymentSubmissionDto = {
      ...existing,
      status: input.decision,
      verifiedBy: input.actorUserId,
      verifiedByLabel: this.getAdminLabel(input.actorUserId),
      verifiedAt: isoNow,
      verificationRemark: input.verificationRemark ?? null,
      linkedFeePlanId: feePlan?.id ?? input.feePlanId ?? null,
      linkedReceiptId: receipt?.id ?? null,
      linkedReceiptNumber: receipt?.receiptNumber ?? null,
      updatedAt: isoNow,
    };

    this.paymentSubmissionsMap.set(updated.id, updated);
    if (input.onAudit) {
      await input.onAudit(updated, receipt);
    }
    return { submission: updated, receipt, feePlan };
  }
}

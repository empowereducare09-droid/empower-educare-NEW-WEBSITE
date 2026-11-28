import type {
  FeeInstallmentStatus,
  FeePaymentReceiptDto,
  PaymentMode,
  StudentFeePlanDto,
  StudentSummaryDto,
} from '../admin/types';
import { listPublicCourses } from '../services/courseService';
import { EMPOWER_INSTITUTE_INVOICE_META } from './pdfExport';

export type ReceiptPaymentPlanType = 'One-Time' | 'Installments';

export type PublicInstallmentOption =
  | 'ONE_TIME'
  | 'TWO_INSTALLMENTS'
  | 'THREE_INSTALLMENTS';

export interface ReceiptInstallmentScheduleItem {
  readonly installmentNumber: number;
  readonly label: string;
  readonly dueDate: string;
  readonly paidDate: string | null;
  readonly amountInr: number;
  readonly paidAmountInr: number;
  readonly remainingAmountInr: number;
  readonly status: string;
}

export interface ReceiptInstallmentSummary {
  readonly isInstallmentPlan: boolean;
  readonly paymentPlanType: ReceiptPaymentPlanType;
  readonly totalInstallments: number;
  readonly currentInstallmentNumber: number | null;
  readonly currentInstallmentLabel: string | null;
  readonly dueDate: string | null;
  readonly paidDate: string | null;
  readonly amountPaidTowardsInstallmentInr: number;
  readonly remainingInCurrentInstallmentInr: number;
  readonly nextDueDate: string | null;
  readonly nextDueAmountInr: number;
  readonly schedule: readonly ReceiptInstallmentScheduleItem[];
}

export interface ProvisionalReceiptBundle {
  readonly receipt: FeePaymentReceiptDto;
  readonly feePlan: StudentFeePlanDto;
  readonly student: StudentSummaryDto;
  readonly courseCode: string;
  readonly batchName: string | null;
  readonly installmentSummary: ReceiptInstallmentSummary;
  readonly paymentStatusOverride: string;
}

export interface BuildProvisionalPublicReceiptInput {
  readonly referenceId: string;
  readonly receiptNumber?: string;
  readonly studentName: string;
  readonly studentCode?: string | null;
  readonly studentMobile?: string | null;
  readonly studentEmail?: string | null;
  readonly guardianName?: string | null;
  readonly studentAddress?: string | null;
  readonly batchName?: string | null;
  readonly courseSlug?: string | null;
  readonly courseTitle: string;
  readonly onlineFeeInr: number;
  readonly optionalClassroomOpted?: boolean;
  readonly optionalClassroomFeeInr?: number;
  readonly discountInr?: number;
  readonly amountPaidNowInr: number;
  readonly paymentMode: PaymentMode;
  readonly transactionRef?: string | null;
  readonly paymentDateIso?: string;
  readonly installmentOption?: PublicInstallmentOption;
  readonly statusLabel: string;
  readonly remarks?: string | null;
}

function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(isoDate);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + days);
    return fallback.toISOString().slice(0, 10);
  }
  const next = new Date(base.getTime());
  next.setDate(next.getDate() + days);
  return next.toISOString().slice(0, 10);
}

/**
 * Generates a unique, clean official receipt reference in EE-RCP-YYYY-XXXX format
 * when creating public admission/payment confirmation receipts without altering
 * any existing historical ledger receipt numbers.
 */
export function generateOfficialReceiptNumber(seedRef?: string): string {
  const year = new Date().getFullYear();
  if (seedRef && seedRef.trim().length > 0) {
    let hash = 0;
    for (let i = 0; i < seedRef.length; i += 1) {
      hash = (hash * 31 + seedRef.charCodeAt(i)) % 9000;
    }
    const suffix = String(1000 + Math.abs(hash)).padStart(4, '0');
    return `EE-RCP-${year}-${suffix}`;
  }
  const suffix = String(Math.floor(1000 + (Date.now() % 9000))).padStart(4, '0');
  return `EE-RCP-${year}-${suffix}`;
}

/**
 * Resolves the approved official course code from the 20-course catalogue
 * without inventing unapproved course codes.
 */
export function resolveCourseCodeForReceipt(
  courseTitle: string,
  courseIdOrSlug?: string | null
): string {
  const catalogue = listPublicCourses();
  const normalizedTarget = (courseIdOrSlug ?? '').trim().toLowerCase();
  const normalizedTitle = courseTitle.trim().toLowerCase();

  const match = catalogue.find(
    (c) =>
      (normalizedTarget &&
        (c.slug.toLowerCase() === normalizedTarget ||
          c.id.toLowerCase() === normalizedTarget ||
          (c.code && c.code.toLowerCase() === normalizedTarget) ||
          c.legacySlugs.some((ls) => ls.toLowerCase() === normalizedTarget))) ||
      c.name.toLowerCase() === normalizedTitle
  );

  if (match) {
    const rawCode = match.code?.trim() || match.slug || match.id;
    return rawCode.toUpperCase();
  }
  if (normalizedTarget) {
    return normalizedTarget
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .toUpperCase()
      .slice(0, 18);
  }
  return 'EE-PROG';
}

/**
 * Computes a deterministic verification code for both historical (e.g. RCP-2026-00001)
 * and new (e.g. EE-RCP-2026-XXXX) receipts so every receipt includes a scannable QR verification code.
 */
export function computeReceiptVerificationCode(
  receiptNumber: string,
  studentCode: string,
  amountInr: number
): string {
  const seed = `${receiptNumber.trim().toUpperCase()}|${studentCode.trim().toUpperCase()}|${Math.round(amountInr)}`;
  let hashA = 0x811c9dc5;
  let hashB = 0x1a2b3c4d;
  for (let i = 0; i < seed.length; i += 1) {
    const ch = seed.charCodeAt(i);
    hashA = Math.imul(hashA ^ ch, 0x01000193) >>> 0;
    hashB = Math.imul(hashB ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  const token = `${hashA.toString(36).toUpperCase().slice(0, 4).padStart(4, '0')}${hashB.toString(36).toUpperCase().slice(0, 4).padStart(4, '0')}`;
  const yearMatch = receiptNumber.match(/20\d{2}/);
  const year = yearMatch ? yearMatch[0] : String(new Date().getFullYear());
  return `EE-VER-${year}-${token}`;
}

/**
 * Builds the canonical verification payload encoded inside the Fee Receipt QR code.
 */
export function buildReceiptVerificationUrl(
  receiptNumber: string,
  verificationCode: string
): string {
  const cleanReceipt = encodeURIComponent(receiptNumber.trim().toUpperCase());
  const cleanCode = encodeURIComponent(verificationCode.trim().toUpperCase());
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/verify?receipt=${cleanReceipt}&code=${cleanCode}`;
  }
  return `https://${EMPOWER_INSTITUTE_INVOICE_META.website}/verify?receipt=${cleanReceipt}&code=${cleanCode}`;
}

/**
 * Derives complete Installment Plan & Schedule details from an existing StudentFeePlanDto
 * and FeePaymentReceiptDto, safely handling historical records with or without installment rows.
 */
export function deriveInstallmentSummaryFromFeePlan(
  feePlan: StudentFeePlanDto | null | undefined,
  receipt: FeePaymentReceiptDto
): ReceiptInstallmentSummary {
  if (!feePlan) {
    return {
      isInstallmentPlan: false,
      paymentPlanType: 'One-Time',
      totalInstallments: 1,
      currentInstallmentNumber: null,
      currentInstallmentLabel: null,
      dueDate: null,
      paidDate: receipt.paymentDate.slice(0, 10),
      amountPaidTowardsInstallmentInr: receipt.amountInr,
      remainingInCurrentInstallmentInr: 0,
      nextDueDate: null,
      nextDueAmountInr: 0,
      schedule: [],
    };
  }

  const sortedInstallments = [...feePlan.installments].sort(
    (a, b) => a.installmentNumber - b.installmentNumber
  );

  const isInstallmentPlan =
    feePlan.planType === 'INSTALLMENT' || sortedInstallments.length > 0;

  if (!isInstallmentPlan) {
    return {
      isInstallmentPlan: false,
      paymentPlanType: 'One-Time',
      totalInstallments: 1,
      currentInstallmentNumber: null,
      currentInstallmentLabel: null,
      dueDate: null,
      paidDate: receipt.paymentDate.slice(0, 10),
      amountPaidTowardsInstallmentInr: receipt.amountInr,
      remainingInCurrentInstallmentInr: Math.max(0, feePlan.balanceDueInr),
      nextDueDate: null,
      nextDueAmountInr: Math.max(0, feePlan.balanceDueInr),
      schedule: [],
    };
  }

  const totalInstallments = Math.max(sortedInstallments.length, 1);

  const schedule: ReceiptInstallmentScheduleItem[] = sortedInstallments.map(
    (inst) => {
      const remaining = Math.max(0, inst.amountInr - inst.paidAmountInr);
      const isPartial = inst.paidAmountInr > 0 && remaining > 0;
      const displayStatus = isPartial ? 'PARTIAL' : inst.status;
      return {
        installmentNumber: inst.installmentNumber,
        label: `Installment ${inst.installmentNumber} of ${totalInstallments}`,
        dueDate: inst.dueDate,
        paidDate:
          inst.paidAmountInr > 0
            ? (inst.id === receipt.installmentId
                ? receipt.paymentDate
                : inst.updatedAt
              ).slice(0, 10)
            : null,
        amountInr: inst.amountInr,
        paidAmountInr: inst.paidAmountInr,
        remainingAmountInr: remaining,
        status: displayStatus,
      };
    }
  );

  // Match the installment directly linked to this receipt, or best-fit active installment
  let matched = receipt.installmentId
    ? sortedInstallments.find((inst) => inst.id === receipt.installmentId) ??
      null
    : null;

  if (!matched && sortedInstallments.length > 0) {
    matched =
      sortedInstallments.find(
        (inst) =>
          inst.paidAmountInr > 0 && inst.amountInr - inst.paidAmountInr > 0
      ) ??
      [...sortedInstallments].reverse().find((inst) => inst.paidAmountInr > 0) ??
      sortedInstallments[0] ??
      null;
  }

  const currentNumber = matched?.installmentNumber ?? 1;
  const currentLabel = `Installment ${currentNumber} of ${totalInstallments}`;
  const currentPaidTowards = matched
    ? Math.min(receipt.amountInr, matched.paidAmountInr || receipt.amountInr)
    : receipt.amountInr;
  const remainingInCurrent = matched
    ? Math.max(0, matched.amountInr - matched.paidAmountInr)
    : 0;

  // Next upcoming unpaid or partial installment
  const nextUpcoming =
    schedule.find(
      (item) =>
        item.remainingAmountInr > 0 &&
        (item.installmentNumber > currentNumber || remainingInCurrent > 0)
    ) ??
    schedule.find((item) => item.remainingAmountInr > 0) ??
    null;

  return {
    isInstallmentPlan: true,
    paymentPlanType: 'Installments',
    totalInstallments,
    currentInstallmentNumber: currentNumber,
    currentInstallmentLabel: currentLabel,
    dueDate: matched?.dueDate ?? null,
    paidDate:
      matched && matched.paidAmountInr > 0
        ? (matched.id === receipt.installmentId
            ? receipt.paymentDate
            : matched.updatedAt
          ).slice(0, 10)
        : receipt.paymentDate.slice(0, 10),
    amountPaidTowardsInstallmentInr: currentPaidTowards,
    remainingInCurrentInstallmentInr: remainingInCurrent,
    nextDueDate: nextUpcoming?.dueDate ?? null,
    nextDueAmountInr: nextUpcoming?.remainingAmountInr ?? 0,
    schedule,
  };
}

/**
 * Generates a transparent installment schedule for Public Admission / Pay Now confirmation receipts
 * based on the chosen payment plan option (One-Time, 2 Installments, or 3 Installments).
 */
export function buildInstallmentScheduleForPublicPlan(
  netPayableInr: number,
  amountPaidNowInr: number,
  option: PublicInstallmentOption,
  paymentDateIso: string
): ReceiptInstallmentSummary {
  const safeNet = Math.max(0, Math.round(netPayableInr));
  const safePaid = Math.max(
    0,
    Math.min(safeNet || Math.round(amountPaidNowInr), Math.round(amountPaidNowInr))
  );
  const startDate = paymentDateIso.slice(0, 10);

  if (option === 'ONE_TIME') {
    const remaining = Math.max(0, safeNet - safePaid);
    return {
      isInstallmentPlan: false,
      paymentPlanType: 'One-Time',
      totalInstallments: 1,
      currentInstallmentNumber: null,
      currentInstallmentLabel: null,
      dueDate: startDate,
      paidDate: safePaid > 0 ? startDate : null,
      amountPaidTowardsInstallmentInr: safePaid,
      remainingInCurrentInstallmentInr: remaining,
      nextDueDate: remaining > 0 ? addDaysIso(startDate, 7) : null,
      nextDueAmountInr: remaining,
      schedule: [],
    };
  }

  const count = option === 'THREE_INSTALLMENTS' ? 3 : 2;
  const baseAmt = Math.floor(safeNet / count);
  const remainder = safeNet - baseAmt * count;

  let remainingPaidPool = safePaid;
  const schedule: ReceiptInstallmentScheduleItem[] = [];

  for (let i = 1; i <= count; i += 1) {
    const dueAmt = i === 1 ? baseAmt + remainder : baseAmt;
    const paidForThis = Math.min(dueAmt, remainingPaidPool);
    remainingPaidPool = Math.max(0, remainingPaidPool - paidForThis);
    const remForThis = Math.max(0, dueAmt - paidForThis);
    const dueDate = i === 1 ? startDate : addDaysIso(startDate, (i - 1) * 30);

    let status = i === 1 ? 'DUE' : 'UPCOMING';
    if (dueAmt > 0 && paidForThis >= dueAmt) {
      status = 'PAID';
    } else if (paidForThis > 0) {
      status = 'PARTIAL';
    }

    schedule.push({
      installmentNumber: i,
      label: `Installment ${i} of ${count}`,
      dueDate,
      paidDate: paidForThis > 0 ? startDate : null,
      amountInr: dueAmt,
      paidAmountInr: paidForThis,
      remainingAmountInr: remForThis,
      status,
    });
  }

  const currentItem =
    schedule.find((item) => item.status === 'PARTIAL') ??
    [...schedule].reverse().find((item) => item.paidAmountInr > 0) ??
    schedule[0]!;

  const nextUpcoming =
    schedule.find((item) => item.remainingAmountInr > 0) ?? null;

  return {
    isInstallmentPlan: true,
    paymentPlanType: 'Installments',
    totalInstallments: count,
    currentInstallmentNumber: currentItem.installmentNumber,
    currentInstallmentLabel: currentItem.label,
    dueDate: currentItem.dueDate,
    paidDate: currentItem.paidDate,
    amountPaidTowardsInstallmentInr: currentItem.paidAmountInr,
    remainingInCurrentInstallmentInr: currentItem.remainingAmountInr,
    nextDueDate: nextUpcoming?.dueDate ?? null,
    nextDueAmountInr: nextUpcoming?.remainingAmountInr ?? 0,
    schedule,
  };
}

/**
 * Builds a complete, unified receipt bundle for Public Admission & Pay Now confirmation flows
 * so the exact same Official Fee Receipt modal and A4 PDF generator work seamlessly without
 * hitting admin-only APIs or mutating existing ledger records.
 */
export function buildProvisionalPublicReceipt(
  input: BuildProvisionalPublicReceiptInput
): ProvisionalReceiptBundle {
  const nowIso = input.paymentDateIso || new Date().toISOString();
  const receiptNumber =
    input.receiptNumber || generateOfficialReceiptNumber(input.referenceId);
  const studentCode =
    input.studentCode?.trim() || input.referenceId.trim() || 'PROVISIONAL';
  const courseCode = resolveCourseCodeForReceipt(
    input.courseTitle,
    input.courseSlug
  );

  const onlineFeeInr = Math.max(0, Math.round(input.onlineFeeInr));
  const optionalClassroomOpted = Boolean(input.optionalClassroomOpted);
  const optionalClassroomFeeInr = optionalClassroomOpted
    ? Math.max(0, Math.round(input.optionalClassroomFeeInr ?? 0))
    : 0;
  const grossFeeInr = onlineFeeInr + optionalClassroomFeeInr;
  const discountInr = Math.max(0, Math.round(input.discountInr ?? 0));
  const netPayableInr = Math.max(0, grossFeeInr - discountInr);
  const amountPaidNowInr = Math.max(0, Math.round(input.amountPaidNowInr));
  const balanceDueInr = Math.max(0, netPayableInr - amountPaidNowInr);
  const installmentOption = input.installmentOption ?? 'ONE_TIME';

  const installmentSummary = buildInstallmentScheduleForPublicPlan(
    netPayableInr || amountPaidNowInr,
    amountPaidNowInr,
    installmentOption,
    nowIso
  );

  const planId = `pub-plan-${input.referenceId}`;
  const studentId = `pub-stu-${studentCode}`;

  const feePlan: StudentFeePlanDto = {
    id: planId,
    enrollmentId: `pub-enr-${input.referenceId}`,
    enrollmentCode: input.referenceId,
    studentId,
    studentCode,
    studentName: input.studentName,
    courseId: input.courseSlug || courseCode.toLowerCase(),
    courseTitle: input.courseTitle,
    onlineFeeInr: onlineFeeInr || amountPaidNowInr,
    optionalClassroomOpted,
    optionalClassroomFeeInr,
    grossFeeInr: grossFeeInr || amountPaidNowInr,
    discountInr,
    netPayableInr: netPayableInr || amountPaidNowInr,
    paidAmountInr: amountPaidNowInr,
    balanceDueInr,
    planType: installmentSummary.isInstallmentPlan ? 'INSTALLMENT' : 'FULL',
    status:
      amountPaidNowInr <= 0
        ? 'PENDING'
        : balanceDueInr <= 0
          ? 'PAID'
          : 'PARTIAL',
    notes: input.remarks ?? null,
    installments: installmentSummary.schedule.map((item) => {
      const dtoStatus: FeeInstallmentStatus =
        item.status === 'PAID'
          ? 'PAID'
          : item.status === 'PARTIAL' || item.status === 'DUE'
            ? 'DUE'
            : 'UPCOMING';
      return {
        id: `pub-inst-${input.referenceId}-${item.installmentNumber}`,
        feePlanId: planId,
        installmentNumber: item.installmentNumber,
        dueDate: item.dueDate,
        amountInr: item.amountInr,
        paidAmountInr: item.paidAmountInr,
        remainingAmountInr: item.remainingAmountInr,
        status: dtoStatus,
        remarks: item.label,
        createdAt: nowIso,
        updatedAt: item.paidDate ? `${item.paidDate}T12:00:00.000Z` : nowIso,
      };
    }),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const receipt: FeePaymentReceiptDto = {
    id: `pub-rcp-${input.referenceId}`,
    receiptNumber,
    feePlanId: planId,
    installmentId: feePlan.installments[0]?.id ?? null,
    studentId,
    studentCode,
    studentName: input.studentName,
    courseTitle: input.courseTitle,
    feeComponent: optionalClassroomOpted ? 'COMBINED' : 'ONLINE_FEE',
    amountInr: amountPaidNowInr,
    paymentMode: input.paymentMode,
    transactionRef: input.transactionRef ?? null,
    bankName: null,
    depositDate: nowIso.slice(0, 10),
    paymentDate: nowIso,
    remarks: input.remarks ?? null,
    recordedBy: 'PUBLIC_PORTAL',
    recordedByLabel: 'Empower Educare Online Admission & Fee Desk',
    refundedAmountInr: 0,
    isVoided: false,
    voidReason: null,
    supersededByReceiptNumber: null,
    replacesReceiptNumber: null,
    createdAt: nowIso,
  };

  const student: StudentSummaryDto = {
    id: studentId,
    studentCode,
    fullName: input.studentName,
    mobile: input.studentMobile?.trim() || '',
    email: input.studentEmail?.trim() || null,
    dateOfBirth: null,
    cityOrArea: input.studentAddress?.trim() || 'Varanasi, Uttar Pradesh',
    qualification: null,
    status: 'ACTIVE',
    guardianName: input.guardianName?.trim() || null,
    guardianMobile: null,
    enrollmentCount: 1,
    totalNetPayableInr: feePlan.netPayableInr,
    totalPaidInr: amountPaidNowInr,
    totalBalanceDueInr: balanceDueInr,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    receipt,
    feePlan,
    student,
    courseCode,
    batchName: input.batchName?.trim() || null,
    installmentSummary,
    paymentStatusOverride: input.statusLabel,
  };
}

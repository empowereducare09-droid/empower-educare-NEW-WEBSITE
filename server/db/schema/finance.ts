import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { adminUsers } from './admin.js';
import { courses } from './courses.js';
import { courseEnrollments, students } from './crm.js';
import type {
  ReconciledInstallmentEntry,
  ReconciledModuleExamRecord,
  ReconciledPlacementDetails,
  ReconciledStudentDocument,
} from '../../crm/reconciledRegister.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 4.0 STUDENT MANAGEMENT, FEES & FINANCE SCHEMA
 *
 * Normalized financial & student-operations tables inside `empower_master_admin`:
 * - `student_profiles`: 1:1 extension complementing `students` with guardian details, address & status
 * - `student_fee_plans`: Separated Online vs Optional Classroom fee tracking + net/paid/balance invariants
 * - `fee_installments`: Structured installment schedule with due dates and payment progress
 * - `fee_payments`: IMMUTABLE append-only receipt ledger (enforced by DB trigger + REVOKE in migration 0007)
 * - `fee_refunds`: IMMUTABLE append-only refund ledger (enforced by DB trigger + REVOKE in migration 0007)
 * - `office_expenses`: Operational expense register with approval workflow
 */

export const studentStatusEnum = pgEnum('student_status', [
  'ACTIVE',
  'ON_HOLD',
  'PAUSED',
  'COMPLETED',
  'DROPPED',
  'ALUMNI',
]);

export const feePlanTypeEnum = pgEnum('fee_plan_type', ['FULL', 'INSTALLMENT']);

export const feePlanStatusEnum = pgEnum('fee_plan_status', [
  'PENDING',
  'PARTIAL',
  'PAID',
  'OVERDUE',
  'REFUNDED',
]);

export const feeInstallmentStatusEnum = pgEnum('fee_installment_status', [
  'UPCOMING',
  'DUE',
  'OVERDUE',
  'PAID',
  'WAIVED',
]);

export const paymentModeEnum = pgEnum('payment_mode', [
  'CASH',
  'UPI',
  'BANK_TRANSFER',
  'CARD',
  'RAZORPAY',
  'CHEQUE',
]);

export const expenseCategoryEnum = pgEnum('expense_category', [
  'RENT',
  'UTILITIES',
  'SALARIES',
  'MARKETING',
  'SOFTWARE',
  'EQUIPMENT',
  'PRINTING',
  'MAINTENANCE',
  'TRAVEL',
  'MISCELLANEOUS',
]);

export const expenseApprovalStatusEnum = pgEnum('expense_approval_status', [
  'PENDING',
  'APPROVED',
  'REJECTED',
]);

export const feePaymentSubmissionMethodEnum = pgEnum('fee_payment_submission_method', [
  'UPI_QR',
  'RAZORPAY',
]);

export const feePaymentSubmissionStatusEnum = pgEnum('fee_payment_submission_status', [
  'PENDING_VERIFICATION',
  'VERIFIED',
  'REJECTED',
]);

export type StudentStatus = (typeof studentStatusEnum.enumValues)[number];
export type FeePlanType = (typeof feePlanTypeEnum.enumValues)[number];
export type FeePlanStatus = (typeof feePlanStatusEnum.enumValues)[number];
export type FeeInstallmentStatus = (typeof feeInstallmentStatusEnum.enumValues)[number];
export type PaymentMode = (typeof paymentModeEnum.enumValues)[number];
export type ExpenseCategory = (typeof expenseCategoryEnum.enumValues)[number];
export type ExpenseApprovalStatus = (typeof expenseApprovalStatusEnum.enumValues)[number];
export type FeePaymentSubmissionMethod =
  (typeof feePaymentSubmissionMethodEnum.enumValues)[number];
export type FeePaymentSubmissionStatus =
  (typeof feePaymentSubmissionStatusEnum.enumValues)[number];

export const studentProfiles = pgTable(
  'student_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    guardianName: varchar('guardian_name', { length: 120 }),
    guardianMobile: varchar('guardian_mobile', { length: 20 }),
    guardianRelation: varchar('guardian_relation', { length: 64 }),
    address: text('address'),
    status: studentStatusEnum('status').default('ACTIVE').notNull(),
    remarks: text('remarks'),
    registrationNo: varchar('registration_no', { length: 64 }),
    rollNo: varchar('roll_no', { length: 64 }),
    admissionDate: varchar('admission_date', { length: 10 }),
    academicQualification: varchar('academic_qualification', { length: 120 }),
    batchTiming: varchar('batch_timing', { length: 100 }),
    kitIssued: boolean('kit_issued').default(false).notNull(),
    kitIssuedDate: varchar('kit_issued_date', { length: 10 }),
    studyMaterialIssued: boolean('study_material_issued').default(false).notNull(),
    studyMaterialIssuedDate: varchar('study_material_issued_date', { length: 10 }),
    giftOffered: boolean('gift_offered').default(false).notNull(),
    giftNotes: varchar('gift_notes', { length: 300 }),
    installmentsJson: jsonb('installments_json')
      .$type<ReconciledInstallmentEntry[]>()
      .default([])
      .notNull(),
    moduleExamRecordsJson: jsonb('module_exam_records_json')
      .$type<ReconciledModuleExamRecord[]>()
      .default([])
      .notNull(),
    overallPercentage: integer('overall_percentage'),
    finalGrade: varchar('final_grade', { length: 24 }),
    placementDetails: jsonb('placement_details')
      .$type<ReconciledPlacementDetails | null>()
      .default(null),
    studentPhotoUrl: text('student_photo_url'),
    documentsJson: jsonb('documents_json')
      .$type<ReconciledStudentDocument[]>()
      .default([])
      .notNull(),
    updatedByUserId: uuid('updated_by_user_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('student_profiles_student_id_uidx').on(table.studentId),
    index('student_profiles_status_idx').on(table.status),
  ]
);

export const studentFeePlans = pgTable(
  'student_fee_plans',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    enrollmentId: uuid('enrollment_id')
      .notNull()
      .references(() => courseEnrollments.id, { onDelete: 'restrict' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' }),
    courseId: uuid('course_id').references(() => courses.id, { onDelete: 'set null' }),
    onlineFeeInr: integer('online_fee_inr').default(0).notNull(),
    optionalClassroomOpted: boolean('optional_classroom_opted').default(false).notNull(),
    optionalClassroomFeeInr: integer('optional_classroom_fee_inr').default(0).notNull(),
    grossFeeInr: integer('gross_fee_inr').notNull(),
    discountInr: integer('discount_inr').default(0).notNull(),
    netPayableInr: integer('net_payable_inr').notNull(),
    paidAmountInr: integer('paid_amount_inr').default(0).notNull(),
    balanceDueInr: integer('balance_due_inr').notNull(),
    planType: feePlanTypeEnum('plan_type').default('FULL').notNull(),
    status: feePlanStatusEnum('status').default('PENDING').notNull(),
    notes: text('notes'),
    createdByUserId: uuid('created_by_user_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('student_fee_plans_enrollment_uidx').on(table.enrollmentId),
    index('student_fee_plans_student_idx').on(table.studentId),
    index('student_fee_plans_status_idx').on(table.status),
    check(
      'student_fee_plans_amounts_non_negative_chk',
      sql`${table.onlineFeeInr} >= 0 AND ${table.optionalClassroomFeeInr} >= 0 AND ${table.grossFeeInr} >= 0 AND ${table.discountInr} >= 0 AND ${table.netPayableInr} >= 0 AND ${table.paidAmountInr} >= 0`
    ),
    check('student_fee_plans_balance_due_non_negative_chk', sql`${table.balanceDueInr} >= 0`),
    check(
      'student_fee_plans_paid_lte_net_chk',
      sql`${table.paidAmountInr} <= ${table.netPayableInr}`
    ),
    check(
      'student_fee_plans_balance_reconciled_chk',
      sql`${table.balanceDueInr} = ${table.netPayableInr} - ${table.paidAmountInr}`
    ),
  ]
);

export const feeInstallments = pgTable(
  'fee_installments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    feePlanId: uuid('fee_plan_id')
      .notNull()
      .references(() => studentFeePlans.id, { onDelete: 'cascade' }),
    installmentNumber: integer('installment_number').notNull(),
    dueDate: timestamp('due_date', { withTimezone: true }).notNull(),
    amountInr: integer('amount_inr').notNull(),
    paidAmountInr: integer('paid_amount_inr').default(0).notNull(),
    status: feeInstallmentStatusEnum('status').default('UPCOMING').notNull(),
    remarks: text('remarks'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('fee_installments_plan_number_uidx').on(
      table.feePlanId,
      table.installmentNumber
    ),
    index('fee_installments_due_date_idx').on(table.dueDate),
    index('fee_installments_status_idx').on(table.status),
    check('fee_installments_number_positive_chk', sql`${table.installmentNumber} >= 1`),
    check('fee_installments_amount_positive_chk', sql`${table.amountInr} > 0`),
    check(
      'fee_installments_paid_bounds_chk',
      sql`${table.paidAmountInr} >= 0 AND ${table.paidAmountInr} <= ${table.amountInr}`
    ),
  ]
);

export const feePayments = pgTable(
  'fee_payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    receiptNumber: varchar('receipt_number', { length: 40 }).notNull(),
    feePlanId: uuid('fee_plan_id')
      .notNull()
      .references(() => studentFeePlans.id, { onDelete: 'restrict' }),
    installmentId: uuid('installment_id').references(() => feeInstallments.id, {
      onDelete: 'restrict',
    }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' }),
    feeComponent: varchar('fee_component', { length: 32 }).default('COMBINED').notNull(),
    amountInr: integer('amount_inr').notNull(),
    paymentMode: paymentModeEnum('payment_mode').notNull(),
    transactionRef: varchar('transaction_ref', { length: 120 }),
    bankName: text('bank_name'),
    depositDate: varchar('deposit_date', { length: 10 }),
    replacesPaymentId: uuid('replaces_payment_id').references(
      (): AnyPgColumn => feePayments.id,
      { onDelete: 'restrict' }
    ),
    paymentDate: timestamp('payment_date', { withTimezone: true }).defaultNow().notNull(),
    remarks: text('remarks'),
    recordedBy: uuid('recorded_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('fee_payments_receipt_number_uidx').on(table.receiptNumber),
    index('fee_payments_fee_plan_idx').on(table.feePlanId),
    index('fee_payments_student_idx').on(table.studentId),
    index('fee_payments_payment_date_idx').on(table.paymentDate),
    check('fee_payments_amount_positive_chk', sql`${table.amountInr} > 0`),
  ]
);

export const feeRefunds = pgTable(
  'fee_refunds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    refundNumber: varchar('refund_number', { length: 40 }).notNull(),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => feePayments.id, { onDelete: 'restrict' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' }),
    amountInr: integer('amount_inr').notNull(),
    reason: text('reason').notNull(),
    refundMode: paymentModeEnum('refund_mode').notNull(),
    approvedBy: uuid('approved_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    refundedAt: timestamp('refunded_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('fee_refunds_refund_number_uidx').on(table.refundNumber),
    index('fee_refunds_payment_idx').on(table.paymentId),
    index('fee_refunds_student_idx').on(table.studentId),
    check('fee_refunds_amount_positive_chk', sql`${table.amountInr} > 0`),
  ]
);

export const officeExpenses = pgTable(
  'office_expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    expenseNumber: varchar('expense_number', { length: 40 }).notNull(),
    category: expenseCategoryEnum('category').notNull(),
    vendorName: varchar('vendor_name', { length: 160 }).notNull(),
    amountInr: integer('amount_inr').notNull(),
    expenseDate: timestamp('expense_date', { withTimezone: true }).notNull(),
    paymentMode: paymentModeEnum('payment_mode').notNull(),
    description: text('description').notNull(),
    approvalStatus: expenseApprovalStatusEnum('approval_status').default('PENDING').notNull(),
    recordedBy: uuid('recorded_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    approvedBy: uuid('approved_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('office_expenses_expense_number_uidx').on(table.expenseNumber),
    index('office_expenses_category_idx').on(table.category),
    index('office_expenses_date_idx').on(table.expenseDate),
    index('office_expenses_approval_status_idx').on(table.approvalStatus),
    check('office_expenses_amount_positive_chk', sql`${table.amountInr} > 0`),
  ]
);

export const bankDeposits = pgTable(
  'bank_deposits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    depositCode: varchar('deposit_code', { length: 40 }).notNull(),
    amountInr: integer('amount_inr').notNull(),
    bankAccountName: text('bank_account_name').notNull(),
    depositDate: varchar('deposit_date', { length: 10 }).notNull(),
    slipOrUtrRef: varchar('slip_or_utr_ref', { length: 120 }),
    depositedBy: varchar('deposited_by', { length: 120 }),
    notes: text('notes'),
    recordedBy: uuid('recorded_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('bank_deposits_deposit_code_uidx').on(table.depositCode),
    index('bank_deposits_deposit_date_idx').on(table.depositDate),
    check('bank_deposits_amount_positive_chk', sql`${table.amountInr} > 0`),
  ]
);

export const feePaymentCorrections = pgTable(
  'fee_payment_corrections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    voidedPaymentId: uuid('voided_payment_id')
      .notNull()
      .references(() => feePayments.id, { onDelete: 'restrict' }),
    replacementPaymentId: uuid('replacement_payment_id')
      .notNull()
      .references(() => feePayments.id, { onDelete: 'restrict' }),
    correctionReason: text('correction_reason').notNull(),
    correctedBy: uuid('corrected_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    correctedAt: timestamp('corrected_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('fee_payment_corrections_voided_uidx').on(table.voidedPaymentId),
    uniqueIndex('fee_payment_corrections_replacement_uidx').on(table.replacementPaymentId),
  ]
);

export const feePaymentSubmissions = pgTable(
  'fee_payment_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    submissionRef: varchar('submission_ref', { length: 40 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 128 }),
    paymentMethod: feePaymentSubmissionMethodEnum('payment_method').default('UPI_QR').notNull(),
    studentOrAdmissionId: varchar('student_or_admission_id', { length: 64 }),
    studentName: varchar('student_name', { length: 120 }).notNull(),
    mobile: varchar('mobile', { length: 20 }).notNull(),
    courseSlug: varchar('course_slug', { length: 140 }).notNull(),
    courseTitle: varchar('course_title', { length: 220 }).notNull(),
    amountInr: integer('amount_inr').notNull(),
    utrOrReference: varchar('utr_or_reference', { length: 120 }).notNull(),
    gatewayOrderId: varchar('gateway_order_id', { length: 120 }),
    gatewayPaymentId: varchar('gateway_payment_id', { length: 120 }),
    paymentDate: varchar('payment_date', { length: 10 }).notNull(),
    notes: text('notes'),
    status: feePaymentSubmissionStatusEnum('status').default('PENDING_VERIFICATION').notNull(),
    gatewaySignatureVerified: boolean('gateway_signature_verified').default(false).notNull(),
    submittedAtIst: varchar('submitted_at_ist', { length: 64 }).notNull(),
    verifiedBy: uuid('verified_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    verificationRemark: text('verification_remark'),
    linkedFeePlanId: uuid('linked_fee_plan_id').references(() => studentFeePlans.id, {
      onDelete: 'set null',
    }),
    linkedReceiptId: uuid('linked_receipt_id').references(() => feePayments.id, {
      onDelete: 'set null',
    }),
    linkedReceiptNumber: varchar('linked_receipt_number', { length: 40 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('fee_payment_submissions_ref_uidx').on(table.submissionRef),
    index('fee_payment_submissions_status_idx').on(table.status),
    index('fee_payment_submissions_created_idx').on(table.createdAt),
    check(
      'fee_payment_submissions_amount_positive_chk',
      sql`${table.amountInr} > 0 AND ${table.amountInr} <= 10000000`
    ),
  ]
);

export type StudentProfileRecord = typeof studentProfiles.$inferSelect;
export type StudentFeePlanRecord = typeof studentFeePlans.$inferSelect;
export type FeeInstallmentRecord = typeof feeInstallments.$inferSelect;
export type FeePaymentRecord = typeof feePayments.$inferSelect;
export type FeeRefundRecord = typeof feeRefunds.$inferSelect;
export type OfficeExpenseRecord = typeof officeExpenses.$inferSelect;
export type BankDepositRecord = typeof bankDeposits.$inferSelect;
export type FeePaymentCorrectionRecord = typeof feePaymentCorrections.$inferSelect;
export type FeePaymentSubmissionRecord = typeof feePaymentSubmissions.$inferSelect;

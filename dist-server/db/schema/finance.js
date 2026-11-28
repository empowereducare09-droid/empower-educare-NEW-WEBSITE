import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, varchar, } from 'drizzle-orm/pg-core';
import { adminUsers } from './admin.js';
import { courses } from './courses.js';
import { courseEnrollments, students } from './crm.js';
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
export const studentProfiles = pgTable('student_profiles', {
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
    updatedByUserId: uuid('updated_by_user_id').references(() => adminUsers.id, {
        onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
    uniqueIndex('student_profiles_student_id_uidx').on(table.studentId),
    index('student_profiles_status_idx').on(table.status),
]);
export const studentFeePlans = pgTable('student_fee_plans', {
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
}, (table) => [
    uniqueIndex('student_fee_plans_enrollment_uidx').on(table.enrollmentId),
    index('student_fee_plans_student_idx').on(table.studentId),
    index('student_fee_plans_status_idx').on(table.status),
    check('student_fee_plans_amounts_non_negative_chk', sql `${table.onlineFeeInr} >= 0 AND ${table.optionalClassroomFeeInr} >= 0 AND ${table.grossFeeInr} >= 0 AND ${table.discountInr} >= 0 AND ${table.netPayableInr} >= 0 AND ${table.paidAmountInr} >= 0`),
    check('student_fee_plans_balance_due_non_negative_chk', sql `${table.balanceDueInr} >= 0`),
    check('student_fee_plans_paid_lte_net_chk', sql `${table.paidAmountInr} <= ${table.netPayableInr}`),
    check('student_fee_plans_balance_reconciled_chk', sql `${table.balanceDueInr} = ${table.netPayableInr} - ${table.paidAmountInr}`),
]);
export const feeInstallments = pgTable('fee_installments', {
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
}, (table) => [
    uniqueIndex('fee_installments_plan_number_uidx').on(table.feePlanId, table.installmentNumber),
    index('fee_installments_due_date_idx').on(table.dueDate),
    index('fee_installments_status_idx').on(table.status),
    check('fee_installments_number_positive_chk', sql `${table.installmentNumber} >= 1`),
    check('fee_installments_amount_positive_chk', sql `${table.amountInr} > 0`),
    check('fee_installments_paid_bounds_chk', sql `${table.paidAmountInr} >= 0 AND ${table.paidAmountInr} <= ${table.amountInr}`),
]);
export const feePayments = pgTable('fee_payments', {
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
    paymentDate: timestamp('payment_date', { withTimezone: true }).defaultNow().notNull(),
    remarks: text('remarks'),
    recordedBy: uuid('recorded_by').references(() => adminUsers.id, {
        onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
    uniqueIndex('fee_payments_receipt_number_uidx').on(table.receiptNumber),
    index('fee_payments_fee_plan_idx').on(table.feePlanId),
    index('fee_payments_student_idx').on(table.studentId),
    index('fee_payments_payment_date_idx').on(table.paymentDate),
    check('fee_payments_amount_positive_chk', sql `${table.amountInr} > 0`),
]);
export const feeRefunds = pgTable('fee_refunds', {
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
}, (table) => [
    uniqueIndex('fee_refunds_refund_number_uidx').on(table.refundNumber),
    index('fee_refunds_payment_idx').on(table.paymentId),
    index('fee_refunds_student_idx').on(table.studentId),
    check('fee_refunds_amount_positive_chk', sql `${table.amountInr} > 0`),
]);
export const officeExpenses = pgTable('office_expenses', {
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
}, (table) => [
    uniqueIndex('office_expenses_expense_number_uidx').on(table.expenseNumber),
    index('office_expenses_category_idx').on(table.category),
    index('office_expenses_date_idx').on(table.expenseDate),
    index('office_expenses_approval_status_idx').on(table.approvalStatus),
    check('office_expenses_amount_positive_chk', sql `${table.amountInr} > 0`),
]);
//# sourceMappingURL=finance.js.map
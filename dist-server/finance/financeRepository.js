import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gte, like, lte, sql } from 'drizzle-orm';
import { adminUsers } from '../db/schema/admin.js';
import { admissions, courseEnrollments, students, } from '../db/schema/crm.js';
import { feeInstallments, feePayments, feeRefunds, officeExpenses, studentFeePlans, studentProfiles, } from '../db/schema/finance.js';
import { generateExpenseNumber, generateReceiptNumber, generateRefundNumber, PAYMENT_MODES, } from './financeValidation.js';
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
    statusCode;
    code;
    constructor(statusCode, code, message) {
        super(message);
        this.name = 'FinanceRepositoryError';
        this.statusCode = statusCode;
        this.code = code;
    }
}
function startOfUtcDay(date) {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}
function resolveTargetMonth(month, now) {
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
function isInMonth(date, year, monthIndex) {
    return date.getUTCFullYear() === year && date.getUTCMonth() === monthIndex;
}
function computeInstallmentStatus(amountInr, paidAmountInr, dueDate, now, currentStatus) {
    if (currentStatus === 'WAIVED')
        return 'WAIVED';
    if (paidAmountInr >= amountInr)
        return 'PAID';
    const todayStart = startOfUtcDay(now).getTime();
    const dueStart = startOfUtcDay(dueDate).getTime();
    if (dueStart < todayStart)
        return 'OVERDUE';
    if (dueStart === todayStart)
        return 'DUE';
    return 'UPCOMING';
}
function computeFeePlanStatus(netPayableInr, paidAmountInr, installments, now, options) {
    if (options?.refundedAll && paidAmountInr === 0) {
        return 'REFUNDED';
    }
    if (paidAmountInr >= netPayableInr) {
        return 'PAID';
    }
    const todayStart = startOfUtcDay(now).getTime();
    const hasOverdueInstallment = installments.some((inst) => inst.status !== 'WAIVED' &&
        inst.paidAmountInr < inst.amountInr &&
        startOfUtcDay(inst.dueDate).getTime() < todayStart);
    if (hasOverdueInstallment) {
        return 'OVERDUE';
    }
    if (paidAmountInr > 0) {
        return 'PARTIAL';
    }
    return 'PENDING';
}
function extractTrailingSequence(code) {
    if (!code)
        return 0;
    const parts = code.split('-');
    const last = parts[parts.length - 1];
    const parsed = Number.parseInt(last ?? '', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}
function normalizeFeeComponent(raw) {
    if (raw === 'ONLINE_FEE' || raw === 'OPTIONAL_CLASSROOM_FEE' || raw === 'COMBINED') {
        return raw;
    }
    return 'COMBINED';
}
function buildPaymentFingerprint(input) {
    return [
        input.feePlanId,
        input.installmentId ?? 'none',
        String(input.amountInr),
        input.paymentMode,
        input.feeComponent,
    ].join('|');
}
function paginate(items, page, pageSize) {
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
const MAX_IDEMPOTENCY_ENTRIES = 5000;
function recordIdempotencyEntry(cache, key, entry) {
    if (cache.size >= MAX_IDEMPOTENCY_ENTRIES) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey)
            cache.delete(oldestKey);
    }
    cache.set(key, entry);
}
export function createDrizzleFinanceRepository(db) {
    const paymentIdempotencyCache = new Map();
    async function loadAdminLabelMap() {
        const rows = await db
            .select({
            id: adminUsers.id,
            displayName: adminUsers.displayName,
            email: adminUsers.email,
        })
            .from(adminUsers);
        const map = new Map();
        for (const row of rows) {
            map.set(row.id, row.displayName || row.email);
        }
        return map;
    }
    async function hydrateFeePlans(filter) {
        const conditions = [];
        if (filter?.studentId)
            conditions.push(eq(studentFeePlans.studentId, filter.studentId));
        if (filter?.feePlanId)
            conditions.push(eq(studentFeePlans.id, filter.feePlanId));
        const planRows = conditions.length > 0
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
        if (planRows.length === 0)
            return [];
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
        const installmentsByPlan = new Map();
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
    async function hydrateReceipts(filter) {
        const conditions = [];
        if (filter?.studentId)
            conditions.push(eq(feePayments.studentId, filter.studentId));
        if (filter?.feePlanId)
            conditions.push(eq(feePayments.feePlanId, filter.feePlanId));
        if (filter?.receiptId)
            conditions.push(eq(feePayments.id, filter.receiptId));
        if (filter?.paymentMode)
            conditions.push(eq(feePayments.paymentMode, filter.paymentMode));
        if (filter?.dateFrom)
            conditions.push(gte(feePayments.paymentDate, filter.dateFrom));
        if (filter?.dateTo)
            conditions.push(lte(feePayments.paymentDate, filter.dateTo));
        const rows = conditions.length > 0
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
        if (rows.length === 0)
            return [];
        const [adminMap, refundRows] = await Promise.all([
            loadAdminLabelMap(),
            db.select({ paymentId: feeRefunds.paymentId, amountInr: feeRefunds.amountInr }).from(feeRefunds),
        ]);
        const refundedByPayment = new Map();
        for (const r of refundRows) {
            refundedByPayment.set(r.paymentId, (refundedByPayment.get(r.paymentId) ?? 0) + r.amountInr);
        }
        return rows.map(({ payment, student, enrollment }) => ({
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
            paymentDate: payment.paymentDate.toISOString(),
            remarks: payment.remarks,
            recordedBy: payment.recordedBy,
            recordedByLabel: payment.recordedBy ? (adminMap.get(payment.recordedBy) ?? null) : null,
            refundedAmountInr: refundedByPayment.get(payment.id) ?? 0,
            createdAt: payment.createdAt.toISOString(),
        }));
    }
    async function hydrateRefunds(filter) {
        const conditions = [];
        if (filter?.studentId)
            conditions.push(eq(feeRefunds.studentId, filter.studentId));
        if (filter?.paymentId)
            conditions.push(eq(feeRefunds.paymentId, filter.paymentId));
        const rows = conditions.length > 0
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
        if (rows.length === 0)
            return [];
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
    function mapExpenseRow(row, adminMap) {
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
    async function nextReceiptSequence(tx, year) {
        const prefix = `RCP-${year}-%`;
        const [latest] = await tx
            .select({ receiptNumber: feePayments.receiptNumber })
            .from(feePayments)
            .where(like(feePayments.receiptNumber, prefix))
            .orderBy(desc(feePayments.receiptNumber))
            .limit(1);
        return extractTrailingSequence(latest?.receiptNumber) + 1;
    }
    async function nextRefundSequence(tx, year) {
        const prefix = `RFD-${year}-%`;
        const [latest] = await tx
            .select({ refundNumber: feeRefunds.refundNumber })
            .from(feeRefunds)
            .where(like(feeRefunds.refundNumber, prefix))
            .orderBy(desc(feeRefunds.refundNumber))
            .limit(1);
        return extractTrailingSequence(latest?.refundNumber) + 1;
    }
    async function nextExpenseSequence(tx, year) {
        const prefix = `EXP-${year}-%`;
        const [latest] = await tx
            .select({ expenseNumber: officeExpenses.expenseNumber })
            .from(officeExpenses)
            .where(like(officeExpenses.expenseNumber, prefix))
            .orderBy(desc(officeExpenses.expenseNumber))
            .limit(1);
        return extractTrailingSequence(latest?.expenseNumber) + 1;
    }
    async function buildStudent360(studentId) {
        const [studentRow] = await db
            .select()
            .from(students)
            .where(eq(students.id, studentId))
            .limit(1);
        if (!studentRow)
            return null;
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
        const profile = {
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
        const student = {
            id: studentRow.id,
            studentCode: studentRow.studentCode,
            fullName: studentRow.fullName,
            mobile: studentRow.mobile,
            email: studentRow.email,
            cityOrArea: studentRow.cityOrArea,
            qualification: studentRow.qualification,
            status: profile.status,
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
            const enrollCountMap = new Map();
            for (const e of enrollmentRows) {
                enrollCountMap.set(e.studentId, (enrollCountMap.get(e.studentId) ?? 0) + 1);
            }
            const feeAggMap = new Map();
            for (const p of planRows) {
                const cur = feeAggMap.get(p.studentId) ?? { net: 0, paid: 0, balance: 0 };
                cur.net += p.netPayableInr;
                cur.paid += p.paidAmountInr;
                cur.balance += p.balanceDueInr;
                feeAggMap.set(p.studentId, cur);
            }
            const searchTerm = params.search?.trim().toLowerCase() ?? '';
            const mapped = [];
            for (const s of studentRows) {
                const prof = profileMap.get(s.id);
                const status = prof?.status ?? 'ACTIVE';
                if (params.status && status !== params.status)
                    continue;
                if (searchTerm) {
                    const matches = s.studentCode.toLowerCase().includes(searchTerm) ||
                        s.fullName.toLowerCase().includes(searchTerm) ||
                        s.mobile.toLowerCase().includes(searchTerm) ||
                        (s.email ?? '').toLowerCase().includes(searchTerm) ||
                        (prof?.guardianName ?? '').toLowerCase().includes(searchTerm);
                    if (!matches)
                        continue;
                }
                const agg = feeAggMap.get(s.id) ?? { net: 0, paid: 0, balance: 0 };
                mapped.push({
                    id: s.id,
                    studentCode: s.studentCode,
                    fullName: s.fullName,
                    mobile: s.mobile,
                    email: s.email,
                    cityOrArea: s.cityOrArea,
                    qualification: s.qualification,
                    status,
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
                const previousStatus = existingProfile?.status ?? 'ACTIVE';
                const nextStatus = input.patch.status ?? previousStatus;
                if (existingProfile) {
                    await tx
                        .update(studentProfiles)
                        .set({
                        ...(input.patch.guardianName !== undefined
                            ? { guardianName: input.patch.guardianName }
                            : {}),
                        ...(input.patch.guardianMobile !== undefined
                            ? { guardianMobile: input.patch.guardianMobile }
                            : {}),
                        ...(input.patch.guardianRelation !== undefined
                            ? { guardianRelation: input.patch.guardianRelation }
                            : {}),
                        ...(input.patch.address !== undefined ? { address: input.patch.address } : {}),
                        ...(input.patch.status !== undefined ? { status: input.patch.status } : {}),
                        ...(input.patch.remarks !== undefined ? { remarks: input.patch.remarks } : {}),
                        updatedByUserId: input.actorUserId,
                        updatedAt: input.now,
                    })
                        .where(eq(studentProfiles.id, existingProfile.id));
                }
                else {
                    await tx.insert(studentProfiles).values({
                        studentId: input.studentId,
                        guardianName: input.patch.guardianName ?? null,
                        guardianMobile: input.patch.guardianMobile ?? null,
                        guardianRelation: input.patch.guardianRelation ?? null,
                        address: input.patch.address ?? null,
                        status: nextStatus,
                        remarks: input.patch.remarks ?? null,
                        updatedByUserId: input.actorUserId,
                        createdAt: input.now,
                        updatedAt: input.now,
                    });
                }
                await tx
                    .update(students)
                    .set({ updatedAt: input.now })
                    .where(eq(students.id, input.studentId));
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
            const [plans, installments, payments, refunds, expenses] = await Promise.all([
                db.select().from(studentFeePlans),
                db.select().from(feeInstallments),
                db.select().from(feePayments),
                db.select().from(feeRefunds),
                db.select().from(officeExpenses),
            ]);
            const totalCollectionsInr = payments.reduce((sum, p) => sum + p.amountInr, 0);
            const totalRefundsInr = refunds.reduce((sum, r) => sum + r.amountInr, 0);
            const netCollectionsInr = totalCollectionsInr - totalRefundsInr;
            const outstandingDuesInr = plans
                .filter((p) => p.status !== 'REFUNDED')
                .reduce((sum, p) => sum + p.balanceDueInr, 0);
            const overdueDuesInr = installments
                .filter((i) => i.status !== 'WAIVED' &&
                i.paidAmountInr < i.amountInr &&
                startOfUtcDay(i.dueDate).getTime() < todayStartMs)
                .reduce((sum, i) => sum + (i.amountInr - i.paidAmountInr), 0);
            const monthlyPaymentsInr = payments
                .filter((p) => isInMonth(p.paymentDate, target.year, target.monthIndex))
                .reduce((sum, p) => sum + p.amountInr, 0);
            const monthlyRefundsInr = refunds
                .filter((r) => isInMonth(r.refundedAt, target.year, target.monthIndex))
                .reduce((sum, r) => sum + r.amountInr, 0);
            const monthlyRevenueInr = monthlyPaymentsInr - monthlyRefundsInr;
            const approvedExpensesInr = expenses
                .filter((e) => e.approvalStatus === 'APPROVED')
                .reduce((sum, e) => sum + e.amountInr, 0);
            const pendingExpensesInr = expenses
                .filter((e) => e.approvalStatus === 'PENDING')
                .reduce((sum, e) => sum + e.amountInr, 0);
            const monthlyApprovedExpensesInr = expenses
                .filter((e) => e.approvalStatus === 'APPROVED' &&
                isInMonth(e.expenseDate, target.year, target.monthIndex))
                .reduce((sum, e) => sum + e.amountInr, 0);
            const modeTotals = new Map();
            for (const mode of PAYMENT_MODES) {
                modeTotals.set(mode, { totalInr: 0, count: 0 });
            }
            for (const p of payments) {
                const entry = modeTotals.get(p.paymentMode);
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
                activeFeePlansCount: plans.filter((p) => p.status !== 'REFUNDED').length,
                paidFeePlansCount: plans.filter((p) => p.status === 'PAID').length,
                overdueFeePlansCount: plans.filter((p) => p.status === 'OVERDUE').length,
                totalReceiptsCount: payments.length,
                modeBreakdown: PAYMENT_MODES.map((mode) => ({
                    paymentMode: mode,
                    totalInr: modeTotals.get(mode).totalInr,
                    count: modeTotals.get(mode).count,
                })),
            };
        },
        async listFeePlans(params) {
            const all = await hydrateFeePlans({ studentId: params.studentId });
            const search = params.search?.trim().toLowerCase() ?? '';
            const filtered = all.filter((plan) => {
                if (params.status && plan.status !== params.status)
                    return false;
                if (params.planType && plan.planType !== params.planType)
                    return false;
                if (search) {
                    const hit = plan.studentName.toLowerCase().includes(search) ||
                        plan.studentCode.toLowerCase().includes(search) ||
                        plan.enrollmentCode.toLowerCase().includes(search) ||
                        plan.courseTitle.toLowerCase().includes(search);
                    if (!hit)
                        return false;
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
                    throw new FinanceRepositoryError(404, 'ENROLLMENT_NOT_FOUND', 'Course enrollment not found for fee plan.');
                }
                if (input.studentId && input.studentId !== enrollment.studentId) {
                    throw new FinanceRepositoryError(400, 'STUDENT_ENROLLMENT_MISMATCH', 'Provided studentId does not match the specified enrollment.');
                }
                const [existingPlan] = await tx
                    .select({ id: studentFeePlans.id })
                    .from(studentFeePlans)
                    .where(eq(studentFeePlans.enrollmentId, input.enrollmentId))
                    .limit(1);
                if (existingPlan) {
                    throw new FinanceRepositoryError(409, 'FEE_PLAN_ALREADY_EXISTS', 'A fee plan already exists for this course enrollment.');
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
                const initialStatus = computeFeePlanStatus(netPayableInr, 0, preparedInstallments, input.now);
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
                const insertedInstallments = [];
                for (const inst of preparedInstallments) {
                    const [createdInst] = await tx
                        .insert(feeInstallments)
                        .values({
                        feePlanId: insertedPlan.id,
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
                        id: createdInst.id,
                        feePlanId: createdInst.feePlanId,
                        installmentNumber: createdInst.installmentNumber,
                        dueDate: createdInst.dueDate.toISOString(),
                        amountInr: createdInst.amountInr,
                        paidAmountInr: createdInst.paidAmountInr,
                        remainingAmountInr: createdInst.amountInr,
                        status: createdInst.status,
                        remarks: createdInst.remarks,
                        createdAt: createdInst.createdAt.toISOString(),
                        updatedAt: createdInst.updatedAt.toISOString(),
                    });
                }
                const dto = {
                    id: insertedPlan.id,
                    enrollmentId: insertedPlan.enrollmentId,
                    enrollmentCode: enrollment.enrollmentCode,
                    studentId: insertedPlan.studentId,
                    studentCode: studentRow.studentCode,
                    studentName: studentRow.fullName,
                    courseId: insertedPlan.courseId,
                    courseTitle: enrollment.courseTitle,
                    onlineFeeInr: insertedPlan.onlineFeeInr,
                    optionalClassroomOpted: insertedPlan.optionalClassroomOpted,
                    optionalClassroomFeeInr: insertedPlan.optionalClassroomFeeInr,
                    grossFeeInr: insertedPlan.grossFeeInr,
                    discountInr: insertedPlan.discountInr,
                    netPayableInr: insertedPlan.netPayableInr,
                    paidAmountInr: insertedPlan.paidAmountInr,
                    balanceDueInr: insertedPlan.balanceDueInr,
                    planType: insertedPlan.planType,
                    status: insertedPlan.status,
                    notes: insertedPlan.notes,
                    installments: insertedInstallments,
                    createdAt: insertedPlan.createdAt.toISOString(),
                    updatedAt: insertedPlan.updatedAt.toISOString(),
                };
                if (input.onAudit) {
                    await input.onAudit(dto, tx);
                }
                return insertedPlan.id;
            });
            const hydrated = await hydrateFeePlans({ feePlanId: createdId });
            return hydrated[0];
        },
        async recordFeePayment(input) {
            const fingerprint = buildPaymentFingerprint(input);
            const cached = paymentIdempotencyCache.get(input.idempotencyKey);
            if (cached) {
                if (cached.fingerprint !== fingerprint) {
                    throw new FinanceRepositoryError(409, 'IDEMPOTENCY_KEY_CONFLICT', 'This Idempotency-Key was already used for a different payment payload.');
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
                    throw new FinanceRepositoryError(400, 'PAYMENT_EXCEEDS_BALANCE', `Payment amount (INR ${input.amountInr}) exceeds remaining balance due (INR ${plan.balanceDueInr}).`);
                }
                const planInstallments = await tx
                    .select()
                    .from(feeInstallments)
                    .where(eq(feeInstallments.feePlanId, plan.id))
                    .orderBy(asc(feeInstallments.installmentNumber));
                let targetInstallment = null;
                if (input.installmentId) {
                    targetInstallment =
                        planInstallments.find((i) => i.id === input.installmentId) ?? null;
                    if (!targetInstallment) {
                        throw new FinanceRepositoryError(404, 'INSTALLMENT_NOT_FOUND', 'Installment does not belong to the specified fee plan.');
                    }
                    if (targetInstallment.status === 'WAIVED') {
                        throw new FinanceRepositoryError(400, 'INSTALLMENT_WAIVED', 'Cannot collect payment against a waived installment.');
                    }
                    const instRemaining = targetInstallment.amountInr - targetInstallment.paidAmountInr;
                    if (input.amountInr > instRemaining) {
                        throw new FinanceRepositoryError(400, 'PAYMENT_EXCEEDS_INSTALLMENT', `Payment amount (INR ${input.amountInr}) exceeds installment remaining balance (INR ${instRemaining}).`);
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
                    throw new FinanceRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student or enrollment record missing for fee plan.');
                }
                const seq = await nextReceiptSequence(tx, input.paymentDate.getUTCFullYear());
                const receiptNumber = generateReceiptNumber(seq, input.paymentDate);
                const updatedInstallmentStates = planInstallments.map((inst) => {
                    if (targetInstallment && inst.id === targetInstallment.id) {
                        const nextInstPaid = inst.paidAmountInr + input.amountInr;
                        return {
                            ...inst,
                            paidAmountInr: nextInstPaid,
                            status: computeInstallmentStatus(inst.amountInr, nextInstPaid, inst.dueDate, input.now, inst.status),
                        };
                    }
                    return inst;
                });
                const nextPaidInr = plan.paidAmountInr + input.amountInr;
                const nextBalanceInr = plan.netPayableInr - nextPaidInr;
                const nextPlanStatus = computeFeePlanStatus(plan.netPayableInr, nextPaidInr, updatedInstallmentStates, input.now);
                const [updatedPlan] = await tx
                    .update(studentFeePlans)
                    .set({
                    paidAmountInr: nextPaidInr,
                    balanceDueInr: nextBalanceInr,
                    status: nextPlanStatus,
                    updatedAt: input.now,
                })
                    .where(and(eq(studentFeePlans.id, plan.id), sql `${studentFeePlans.balanceDueInr} >= ${input.amountInr}`))
                    .returning();
                if (!updatedPlan) {
                    throw new FinanceRepositoryError(409, 'BALANCE_CONCURRENT_CONFLICT', 'Fee plan balance changed concurrently; please refresh and retry.');
                }
                if (targetInstallment) {
                    const updatedInstState = updatedInstallmentStates.find((i) => i.id === targetInstallment.id);
                    const [updatedInstRow] = await tx
                        .update(feeInstallments)
                        .set({
                        paidAmountInr: updatedInstState.paidAmountInr,
                        status: updatedInstState.status,
                        updatedAt: input.now,
                    })
                        .where(and(eq(feeInstallments.id, targetInstallment.id), sql `(${feeInstallments.amountInr} - ${feeInstallments.paidAmountInr}) >= ${input.amountInr}`))
                        .returning();
                    if (!updatedInstRow) {
                        throw new FinanceRepositoryError(409, 'INSTALLMENT_CONCURRENT_CONFLICT', 'Installment balance changed concurrently; please refresh and retry.');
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
                    paymentDate: input.paymentDate,
                    remarks: input.remarks,
                    recordedBy: input.actorUserId,
                    createdAt: input.now,
                })
                    .returning();
                const receiptDto = {
                    id: insertedPayment.id,
                    receiptNumber: insertedPayment.receiptNumber,
                    feePlanId: insertedPayment.feePlanId,
                    installmentId: insertedPayment.installmentId,
                    studentId: insertedPayment.studentId,
                    studentCode: studentRow.studentCode,
                    studentName: studentRow.fullName,
                    courseTitle: enrollmentRow.courseTitle,
                    feeComponent: normalizeFeeComponent(insertedPayment.feeComponent),
                    amountInr: insertedPayment.amountInr,
                    paymentMode: insertedPayment.paymentMode,
                    transactionRef: insertedPayment.transactionRef,
                    paymentDate: insertedPayment.paymentDate.toISOString(),
                    remarks: insertedPayment.remarks,
                    recordedBy: insertedPayment.recordedBy,
                    recordedByLabel: insertedPayment.recordedBy
                        ? (adminMap.get(insertedPayment.recordedBy) ?? null)
                        : null,
                    refundedAmountInr: 0,
                    createdAt: insertedPayment.createdAt.toISOString(),
                };
                const planDto = {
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
                return insertedPayment.id;
            });
            recordIdempotencyEntry(paymentIdempotencyCache, input.idempotencyKey, {
                paymentId: recordedPaymentId,
                fingerprint,
                createdAtMs: input.now.getTime(),
            });
            const receipt = (await hydrateReceipts({ receiptId: recordedPaymentId }))[0];
            const feePlan = (await hydrateFeePlans({ feePlanId: input.feePlanId }))[0];
            return { receipt, feePlan, deduplicated: false };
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
                ? all.filter((r) => r.receiptNumber.toLowerCase().includes(search) ||
                    r.studentCode.toLowerCase().includes(search) ||
                    r.studentName.toLowerCase().includes(search) ||
                    r.courseTitle.toLowerCase().includes(search))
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
                    throw new FinanceRepositoryError(400, 'REFUND_EXCEEDS_RECEIPT', `Refund amount (INR ${input.amountInr}) exceeds refundable balance on receipt ${payment.receiptNumber} (INR ${maxRefundableOnReceipt}).`);
                }
                if (input.amountInr > plan.paidAmountInr) {
                    throw new FinanceRepositoryError(400, 'REFUND_EXCEEDS_PAID_BALANCE', `Refund amount (INR ${input.amountInr}) exceeds fee plan paid balance (INR ${plan.paidAmountInr}).`);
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
                            status: computeInstallmentStatus(inst.amountInr, nextPaid, inst.dueDate, input.now, inst.status),
                        };
                    }
                    return inst;
                });
                const nextPaidInr = plan.paidAmountInr - input.amountInr;
                const nextBalanceInr = plan.netPayableInr - nextPaidInr;
                const nextPlanStatus = computeFeePlanStatus(plan.netPayableInr, nextPaidInr, updatedInstallmentStates, input.now, { refundedAll: nextPaidInr === 0 });
                const [updatedPlan] = await tx
                    .update(studentFeePlans)
                    .set({
                    paidAmountInr: nextPaidInr,
                    balanceDueInr: nextBalanceInr,
                    status: nextPlanStatus,
                    updatedAt: input.now,
                })
                    .where(and(eq(studentFeePlans.id, plan.id), sql `${studentFeePlans.paidAmountInr} >= ${input.amountInr}`))
                    .returning();
                if (!updatedPlan) {
                    throw new FinanceRepositoryError(409, 'REFUND_CONCURRENT_CONFLICT', 'Fee plan paid balance changed concurrently; please refresh and retry.');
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
                const refundDto = {
                    id: insertedRefund.id,
                    refundNumber: insertedRefund.refundNumber,
                    paymentId: insertedRefund.paymentId,
                    receiptNumber: payment.receiptNumber,
                    studentId: insertedRefund.studentId,
                    studentCode: studentRow.studentCode,
                    studentName: studentRow.fullName,
                    amountInr: insertedRefund.amountInr,
                    reason: insertedRefund.reason,
                    refundMode: insertedRefund.refundMode,
                    approvedBy: insertedRefund.approvedBy,
                    approvedByLabel: insertedRefund.approvedBy
                        ? (adminMap.get(insertedRefund.approvedBy) ?? null)
                        : null,
                    refundedAt: insertedRefund.refundedAt.toISOString(),
                    createdAt: insertedRefund.createdAt.toISOString(),
                };
                const receiptDto = {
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
                    paymentDate: payment.paymentDate.toISOString(),
                    remarks: payment.remarks,
                    recordedBy: payment.recordedBy,
                    recordedByLabel: payment.recordedBy ? (adminMap.get(payment.recordedBy) ?? null) : null,
                    refundedAmountInr: alreadyRefunded + input.amountInr,
                    createdAt: payment.createdAt.toISOString(),
                };
                const planDto = {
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
            const feePlan = (await hydrateFeePlans({ feePlanId: result.feePlanId }))[0];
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
            if (params.category)
                conditions.push(eq(officeExpenses.category, params.category));
            if (params.approvalStatus) {
                conditions.push(eq(officeExpenses.approvalStatus, params.approvalStatus));
            }
            if (params.paymentMode)
                conditions.push(eq(officeExpenses.paymentMode, params.paymentMode));
            if (params.dateFrom)
                conditions.push(gte(officeExpenses.expenseDate, params.dateFrom));
            if (params.dateTo)
                conditions.push(lte(officeExpenses.expenseDate, params.dateTo));
            const rows = conditions.length > 0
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
                if (!search)
                    return true;
                return (e.expenseNumber.toLowerCase().includes(search) ||
                    e.vendorName.toLowerCase().includes(search) ||
                    e.description.toLowerCase().includes(search));
            });
            return paginate(mapped, params.page, params.pageSize);
        },
        async getOfficeExpenseById(expenseId) {
            const [row] = await db
                .select()
                .from(officeExpenses)
                .where(eq(officeExpenses.id, expenseId))
                .limit(1);
            if (!row)
                return null;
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
                const dto = mapExpenseRow(inserted, adminMap);
                if (input.onAudit) {
                    await input.onAudit(dto, tx);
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
                    throw new FinanceRepositoryError(409, 'EXPENSE_ALREADY_REVIEWED', `Expense ${existing.expenseNumber} has already been marked ${existing.approvalStatus}.`);
                }
                const [updated] = await tx
                    .update(officeExpenses)
                    .set({
                    approvalStatus: input.decision,
                    approvedBy: input.actorUserId,
                    approvedAt: input.now,
                    updatedAt: input.now,
                })
                    .where(and(eq(officeExpenses.id, existing.id), eq(officeExpenses.approvalStatus, 'PENDING')))
                    .returning();
                if (!updated) {
                    throw new FinanceRepositoryError(409, 'EXPENSE_ALREADY_REVIEWED', 'Expense approval status changed concurrently.');
                }
                const dto = mapExpenseRow(updated, adminMap);
                if (input.onAudit) {
                    await input.onAudit(dto, existing.approvalStatus, tx);
                }
                return dto;
            });
        },
    };
}
/**
 * Deterministic In-Memory Finance Repository with full parity to DrizzleFinanceRepository
 * for unit and integration testing without requiring a live PostgreSQL server.
 */
export class InMemoryFinanceRepository {
    adminLabels = new Map();
    studentsMap = new Map();
    profilesMap = new Map();
    enrollmentsMap = new Map();
    feePlansMap = new Map();
    receiptsMap = new Map();
    refundsMap = new Map();
    expensesMap = new Map();
    idempotencyMap = new Map();
    sequenceCounters = new Map();
    seedAdminUser(user) {
        this.adminLabels.set(user.id, user.displayName || user.email);
    }
    seedStudent(seed) {
        const createdAt = seed.createdAt ?? new Date();
        this.studentsMap.set(seed.id, {
            id: seed.id,
            studentCode: seed.studentCode,
            fullName: seed.fullName,
            mobile: seed.mobile,
            email: seed.email ?? null,
            cityOrArea: seed.cityOrArea ?? null,
            qualification: seed.qualification ?? null,
            createdAt,
            updatedAt: createdAt,
        });
    }
    seedEnrollment(seed) {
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
    nextSequence(prefix, year) {
        const key = `${prefix}-${year}`;
        const next = (this.sequenceCounters.get(key) ?? 0) + 1;
        this.sequenceCounters.set(key, next);
        return next;
    }
    getAdminLabel(id) {
        if (!id)
            return null;
        return this.adminLabels.get(id) ?? id;
    }
    getProfileOrDefault(studentId) {
        return (this.profilesMap.get(studentId) ?? {
            studentId,
            guardianName: null,
            guardianMobile: null,
            guardianRelation: null,
            address: null,
            status: 'ACTIVE',
            remarks: null,
            updatedByUserId: null,
            updatedAt: null,
        });
    }
    buildSummary(studentId) {
        const s = this.studentsMap.get(studentId);
        if (!s)
            return null;
        const prof = this.getProfileOrDefault(studentId);
        const enrollments = Array.from(this.enrollmentsMap.values()).filter((e) => e.studentId === studentId);
        const plans = Array.from(this.feePlansMap.values()).filter((p) => p.studentId === studentId);
        return {
            id: s.id,
            studentCode: s.studentCode,
            fullName: s.fullName,
            mobile: s.mobile,
            email: s.email,
            cityOrArea: s.cityOrArea,
            qualification: s.qualification,
            status: prof.status,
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
    async listStudents(params) {
        const search = params.search?.trim().toLowerCase() ?? '';
        const list = Array.from(this.studentsMap.keys())
            .map((id) => this.buildSummary(id))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .filter((s) => {
            if (params.status && s.status !== params.status)
                return false;
            if (search) {
                const hit = s.studentCode.toLowerCase().includes(search) ||
                    s.fullName.toLowerCase().includes(search) ||
                    s.mobile.toLowerCase().includes(search) ||
                    (s.email ?? '').toLowerCase().includes(search) ||
                    (s.guardianName ?? '').toLowerCase().includes(search);
                if (!hit)
                    return false;
            }
            return true;
        });
        return paginate(list, params.page, params.pageSize);
    }
    async getStudent360(studentId) {
        const summary = this.buildSummary(studentId);
        if (!summary)
            return null;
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
    async updateStudentProfile(input) {
        const student = this.studentsMap.get(input.studentId);
        if (!student) {
            throw new FinanceRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
        }
        const existing = this.getProfileOrDefault(input.studentId);
        const previousStatus = existing.status;
        const nextStatus = input.patch.status ?? previousStatus;
        const updated = {
            studentId: input.studentId,
            guardianName: input.patch.guardianName !== undefined ? input.patch.guardianName : existing.guardianName,
            guardianMobile: input.patch.guardianMobile !== undefined
                ? input.patch.guardianMobile
                : existing.guardianMobile,
            guardianRelation: input.patch.guardianRelation !== undefined
                ? input.patch.guardianRelation
                : existing.guardianRelation,
            address: input.patch.address !== undefined ? input.patch.address : existing.address,
            status: nextStatus,
            remarks: input.patch.remarks !== undefined ? input.patch.remarks : existing.remarks,
            updatedByUserId: input.actorUserId,
            updatedAt: input.now.toISOString(),
        };
        this.profilesMap.set(input.studentId, updated);
        student.updatedAt = input.now;
        if (input.onAudit) {
            await input.onAudit(student.studentCode, previousStatus, nextStatus);
        }
        return (await this.getStudent360(input.studentId));
    }
    async getFinanceSummary(params) {
        const target = resolveTargetMonth(params.month, params.now);
        const todayStartMs = startOfUtcDay(params.now).getTime();
        const plans = Array.from(this.feePlansMap.values());
        const payments = Array.from(this.receiptsMap.values());
        const refunds = Array.from(this.refundsMap.values());
        const expenses = Array.from(this.expensesMap.values());
        const totalCollectionsInr = payments.reduce((sum, p) => sum + p.amountInr, 0);
        const totalRefundsInr = refunds.reduce((sum, r) => sum + r.amountInr, 0);
        const netCollectionsInr = totalCollectionsInr - totalRefundsInr;
        const outstandingDuesInr = plans
            .filter((p) => p.status !== 'REFUNDED')
            .reduce((sum, p) => sum + p.balanceDueInr, 0);
        let overdueDuesInr = 0;
        for (const plan of plans) {
            for (const inst of plan.installments) {
                if (inst.status !== 'WAIVED' &&
                    inst.paidAmountInr < inst.amountInr &&
                    startOfUtcDay(new Date(inst.dueDate)).getTime() < todayStartMs) {
                    overdueDuesInr += inst.amountInr - inst.paidAmountInr;
                }
            }
        }
        const monthlyPaymentsInr = payments
            .filter((p) => isInMonth(new Date(p.paymentDate), target.year, target.monthIndex))
            .reduce((sum, p) => sum + p.amountInr, 0);
        const monthlyRefundsInr = refunds
            .filter((r) => isInMonth(new Date(r.refundedAt), target.year, target.monthIndex))
            .reduce((sum, r) => sum + r.amountInr, 0);
        const monthlyRevenueInr = monthlyPaymentsInr - monthlyRefundsInr;
        const approvedExpensesInr = expenses
            .filter((e) => e.approvalStatus === 'APPROVED')
            .reduce((sum, e) => sum + e.amountInr, 0);
        const pendingExpensesInr = expenses
            .filter((e) => e.approvalStatus === 'PENDING')
            .reduce((sum, e) => sum + e.amountInr, 0);
        const monthlyApprovedExpensesInr = expenses
            .filter((e) => e.approvalStatus === 'APPROVED' &&
            isInMonth(new Date(e.expenseDate), target.year, target.monthIndex))
            .reduce((sum, e) => sum + e.amountInr, 0);
        const modeTotals = new Map();
        for (const mode of PAYMENT_MODES) {
            modeTotals.set(mode, { totalInr: 0, count: 0 });
        }
        for (const p of payments) {
            const entry = modeTotals.get(p.paymentMode);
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
            activeFeePlansCount: plans.filter((p) => p.status !== 'REFUNDED').length,
            paidFeePlansCount: plans.filter((p) => p.status === 'PAID').length,
            overdueFeePlansCount: plans.filter((p) => p.status === 'OVERDUE').length,
            totalReceiptsCount: payments.length,
            modeBreakdown: PAYMENT_MODES.map((mode) => ({
                paymentMode: mode,
                totalInr: modeTotals.get(mode).totalInr,
                count: modeTotals.get(mode).count,
            })),
        };
    }
    async listFeePlans(params) {
        const search = params.search?.trim().toLowerCase() ?? '';
        const filtered = Array.from(this.feePlansMap.values())
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .filter((plan) => {
            if (params.studentId && plan.studentId !== params.studentId)
                return false;
            if (params.status && plan.status !== params.status)
                return false;
            if (params.planType && plan.planType !== params.planType)
                return false;
            if (search) {
                const hit = plan.studentName.toLowerCase().includes(search) ||
                    plan.studentCode.toLowerCase().includes(search) ||
                    plan.enrollmentCode.toLowerCase().includes(search) ||
                    plan.courseTitle.toLowerCase().includes(search);
                if (!hit)
                    return false;
            }
            return true;
        });
        return paginate(filtered, params.page, params.pageSize);
    }
    async getFeePlanById(feePlanId) {
        return this.feePlansMap.get(feePlanId) ?? null;
    }
    async createFeePlan(input) {
        const enrollment = this.enrollmentsMap.get(input.enrollmentId);
        if (!enrollment) {
            throw new FinanceRepositoryError(404, 'ENROLLMENT_NOT_FOUND', 'Course enrollment not found for fee plan.');
        }
        if (input.studentId && input.studentId !== enrollment.studentId) {
            throw new FinanceRepositoryError(400, 'STUDENT_ENROLLMENT_MISMATCH', 'Provided studentId does not match the specified enrollment.');
        }
        const duplicate = Array.from(this.feePlansMap.values()).find((p) => p.enrollmentId === input.enrollmentId);
        if (duplicate) {
            throw new FinanceRepositoryError(409, 'FEE_PLAN_ALREADY_EXISTS', 'A fee plan already exists for this course enrollment.');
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
        const preparedInstallments = (input.installments ?? []).map((inst, idx) => ({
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
        }));
        const status = computeFeePlanStatus(netPayableInr, 0, preparedInstallments.map((i) => ({
            amountInr: i.amountInr,
            paidAmountInr: i.paidAmountInr,
            dueDate: new Date(i.dueDate),
            status: i.status,
        })), input.now);
        const plan = {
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
    async recordFeePayment(input) {
        const fingerprint = buildPaymentFingerprint(input);
        const cached = this.idempotencyMap.get(input.idempotencyKey);
        if (cached) {
            if (cached.fingerprint !== fingerprint) {
                throw new FinanceRepositoryError(409, 'IDEMPOTENCY_KEY_CONFLICT', 'This Idempotency-Key was already used for a different payment payload.');
            }
            const existingReceipt = this.receiptsMap.get(cached.paymentId);
            if (existingReceipt) {
                const existingPlan = this.feePlansMap.get(existingReceipt.feePlanId);
                return { receipt: existingReceipt, feePlan: existingPlan, deduplicated: true };
            }
        }
        const plan = this.feePlansMap.get(input.feePlanId);
        if (!plan) {
            throw new FinanceRepositoryError(404, 'FEE_PLAN_NOT_FOUND', 'Student fee plan not found.');
        }
        if (input.amountInr > plan.balanceDueInr) {
            throw new FinanceRepositoryError(400, 'PAYMENT_EXCEEDS_BALANCE', `Payment amount (INR ${input.amountInr}) exceeds remaining balance due (INR ${plan.balanceDueInr}).`);
        }
        let targetInst = null;
        if (input.installmentId) {
            targetInst = plan.installments.find((i) => i.id === input.installmentId) ?? null;
            if (!targetInst) {
                throw new FinanceRepositoryError(404, 'INSTALLMENT_NOT_FOUND', 'Installment does not belong to the specified fee plan.');
            }
            if (targetInst.status === 'WAIVED') {
                throw new FinanceRepositoryError(400, 'INSTALLMENT_WAIVED', 'Cannot collect payment against a waived installment.');
            }
            if (input.amountInr > targetInst.remainingAmountInr) {
                throw new FinanceRepositoryError(400, 'PAYMENT_EXCEEDS_INSTALLMENT', `Payment amount (INR ${input.amountInr}) exceeds installment remaining balance (INR ${targetInst.remainingAmountInr}).`);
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
                    status: computeInstallmentStatus(inst.amountInr, nextInstPaid, new Date(inst.dueDate), input.now, inst.status),
                    updatedAt: isoNow,
                };
            }
            return inst;
        });
        const nextPaidInr = plan.paidAmountInr + input.amountInr;
        const nextBalanceInr = plan.netPayableInr - nextPaidInr;
        const nextStatus = computeFeePlanStatus(plan.netPayableInr, nextPaidInr, updatedInstallments.map((i) => ({
            amountInr: i.amountInr,
            paidAmountInr: i.paidAmountInr,
            dueDate: new Date(i.dueDate),
            status: i.status,
        })), input.now);
        const updatedPlan = {
            ...plan,
            paidAmountInr: nextPaidInr,
            balanceDueInr: nextBalanceInr,
            status: nextStatus,
            installments: updatedInstallments,
            updatedAt: isoNow,
        };
        const seq = this.nextSequence('RCP', input.paymentDate.getUTCFullYear());
        const receipt = {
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
            paymentDate: input.paymentDate.toISOString(),
            remarks: input.remarks,
            recordedBy: input.actorUserId,
            recordedByLabel: this.getAdminLabel(input.actorUserId),
            refundedAmountInr: 0,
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
    async listReceipts(params) {
        const search = params.search?.trim().toLowerCase() ?? '';
        const filtered = Array.from(this.receiptsMap.values())
            .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate))
            .filter((r) => {
            if (params.studentId && r.studentId !== params.studentId)
                return false;
            if (params.feePlanId && r.feePlanId !== params.feePlanId)
                return false;
            if (params.paymentMode && r.paymentMode !== params.paymentMode)
                return false;
            const pDate = new Date(r.paymentDate).getTime();
            if (params.dateFrom && pDate < params.dateFrom.getTime())
                return false;
            if (params.dateTo && pDate > params.dateTo.getTime())
                return false;
            if (search) {
                const hit = r.receiptNumber.toLowerCase().includes(search) ||
                    r.studentCode.toLowerCase().includes(search) ||
                    r.studentName.toLowerCase().includes(search) ||
                    r.courseTitle.toLowerCase().includes(search);
                if (!hit)
                    return false;
            }
            return true;
        });
        return paginate(filtered, params.page, params.pageSize);
    }
    async getReceiptById(receiptId) {
        return this.receiptsMap.get(receiptId) ?? null;
    }
    async issueFeeRefund(input) {
        const receipt = this.receiptsMap.get(input.paymentId);
        if (!receipt) {
            throw new FinanceRepositoryError(404, 'RECEIPT_NOT_FOUND', 'Fee receipt not found.');
        }
        const plan = this.feePlansMap.get(receipt.feePlanId);
        if (!plan) {
            throw new FinanceRepositoryError(404, 'FEE_PLAN_NOT_FOUND', 'Student fee plan not found.');
        }
        const maxRefundable = receipt.amountInr - receipt.refundedAmountInr;
        if (input.amountInr > maxRefundable) {
            throw new FinanceRepositoryError(400, 'REFUND_EXCEEDS_RECEIPT', `Refund amount (INR ${input.amountInr}) exceeds refundable balance on receipt ${receipt.receiptNumber} (INR ${maxRefundable}).`);
        }
        if (input.amountInr > plan.paidAmountInr) {
            throw new FinanceRepositoryError(400, 'REFUND_EXCEEDS_PAID_BALANCE', `Refund amount (INR ${input.amountInr}) exceeds fee plan paid balance (INR ${plan.paidAmountInr}).`);
        }
        const isoNow = input.now.toISOString();
        const updatedInstallments = plan.installments.map((inst) => {
            if (receipt.installmentId && inst.id === receipt.installmentId) {
                const nextPaid = Math.max(0, inst.paidAmountInr - input.amountInr);
                return {
                    ...inst,
                    paidAmountInr: nextPaid,
                    remainingAmountInr: Math.max(0, inst.amountInr - nextPaid),
                    status: computeInstallmentStatus(inst.amountInr, nextPaid, new Date(inst.dueDate), input.now, inst.status),
                    updatedAt: isoNow,
                };
            }
            return inst;
        });
        const nextPaidInr = plan.paidAmountInr - input.amountInr;
        const nextBalanceInr = plan.netPayableInr - nextPaidInr;
        const nextStatus = computeFeePlanStatus(plan.netPayableInr, nextPaidInr, updatedInstallments.map((i) => ({
            amountInr: i.amountInr,
            paidAmountInr: i.paidAmountInr,
            dueDate: new Date(i.dueDate),
            status: i.status,
        })), input.now, { refundedAll: nextPaidInr === 0 });
        const updatedPlan = {
            ...plan,
            paidAmountInr: nextPaidInr,
            balanceDueInr: nextBalanceInr,
            status: nextStatus,
            installments: updatedInstallments,
            updatedAt: isoNow,
        };
        const updatedReceipt = {
            ...receipt,
            refundedAmountInr: receipt.refundedAmountInr + input.amountInr,
        };
        const seq = this.nextSequence('RFD', input.refundedAt.getUTCFullYear());
        const refund = {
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
    async listRefunds(params) {
        const filtered = Array.from(this.refundsMap.values())
            .sort((a, b) => b.refundedAt.localeCompare(a.refundedAt))
            .filter((r) => {
            if (params.studentId && r.studentId !== params.studentId)
                return false;
            if (params.paymentId && r.paymentId !== params.paymentId)
                return false;
            return true;
        });
        return paginate(filtered, params.page, params.pageSize);
    }
    async listOfficeExpenses(params) {
        const search = params.search?.trim().toLowerCase() ?? '';
        const filtered = Array.from(this.expensesMap.values())
            .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate))
            .filter((e) => {
            if (params.category && e.category !== params.category)
                return false;
            if (params.approvalStatus && e.approvalStatus !== params.approvalStatus)
                return false;
            if (params.paymentMode && e.paymentMode !== params.paymentMode)
                return false;
            const eDate = new Date(e.expenseDate).getTime();
            if (params.dateFrom && eDate < params.dateFrom.getTime())
                return false;
            if (params.dateTo && eDate > params.dateTo.getTime())
                return false;
            if (search) {
                const hit = e.expenseNumber.toLowerCase().includes(search) ||
                    e.vendorName.toLowerCase().includes(search) ||
                    e.description.toLowerCase().includes(search);
                if (!hit)
                    return false;
            }
            return true;
        });
        return paginate(filtered, params.page, params.pageSize);
    }
    async getOfficeExpenseById(expenseId) {
        return this.expensesMap.get(expenseId) ?? null;
    }
    async createOfficeExpense(input) {
        const seq = this.nextSequence('EXP', input.expenseDate.getUTCFullYear());
        const isoNow = input.now.toISOString();
        const expense = {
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
    async reviewOfficeExpense(input) {
        const existing = this.expensesMap.get(input.expenseId);
        if (!existing) {
            throw new FinanceRepositoryError(404, 'EXPENSE_NOT_FOUND', 'Office expense not found.');
        }
        if (existing.approvalStatus !== 'PENDING') {
            throw new FinanceRepositoryError(409, 'EXPENSE_ALREADY_REVIEWED', `Expense ${existing.expenseNumber} has already been marked ${existing.approvalStatus}.`);
        }
        const isoNow = input.now.toISOString();
        const updated = {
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
}
//# sourceMappingURL=financeRepository.js.map
import { randomUUID } from 'node:crypto';
import { and, desc, eq, ilike, or } from 'drizzle-orm';
import { adminUsers } from '../db/schema/admin.js';
import { admissions, courseEnrollments, crmLeadFollowups, crmLeads, crmLeadStatusHistory, students, } from '../db/schema/crm.js';
export class CrmRepositoryError extends Error {
    statusCode;
    code;
    constructor(statusCode, code, message) {
        super(message);
        this.name = 'CrmRepositoryError';
        this.statusCode = statusCode;
        this.code = code;
    }
}
function generateShortCode(prefix, now) {
    const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const suffix = randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
    return `${prefix}-${ym}-${suffix}`;
}
function computeNetPayable(onlineFeeInr, optionalClassroomOpted, optionalClassroomFeeInr, discountInr) {
    if (onlineFeeInr === null && (!optionalClassroomOpted || optionalClassroomFeeInr === null)) {
        return null;
    }
    const gross = (onlineFeeInr ?? 0) + (optionalClassroomOpted ? (optionalClassroomFeeInr ?? 0) : 0);
    return Math.max(0, gross - Math.max(0, discountInr));
}
function isSameUtcDay(a, b) {
    return (a.getUTCFullYear() === b.getUTCFullYear() &&
        a.getUTCMonth() === b.getUTCMonth() &&
        a.getUTCDate() === b.getUTCDate());
}
const CLOSED_STATUSES = new Set([
    'CONVERTED',
    'LOST',
    'NOT_INTERESTED',
    'ARCHIVED',
]);
function filterLeadByTab(lead, tab, actorUserId, now) {
    if (tab === 'all')
        return true;
    if (tab === 'my_leads')
        return lead.assignedCounselorId === actorUserId;
    if (tab === 'hot_leads') {
        return (!CLOSED_STATUSES.has(lead.status) &&
            (lead.priority === 'HOT' || lead.priority === 'HIGH'));
    }
    if (!lead.nextFollowUpAt || CLOSED_STATUSES.has(lead.status))
        return false;
    const due = new Date(lead.nextFollowUpAt);
    if (tab === 'today_followups')
        return isSameUtcDay(due, now);
    if (tab === 'overdue')
        return due.getTime() < now.getTime() && !isSameUtcDay(due, now);
    return true;
}
export function createDrizzleCrmRepository(db) {
    async function loadCounselorMap() {
        const rows = await db
            .select({
            id: adminUsers.id,
            displayName: adminUsers.displayName,
            email: adminUsers.email,
        })
            .from(adminUsers);
        const map = new Map();
        for (const r of rows) {
            map.set(r.id, r.displayName || r.email);
        }
        return map;
    }
    function mapLeadRow(row, counselorMap) {
        return {
            id: row.id,
            leadRef: row.leadRef,
            fullName: row.fullName,
            mobile: row.mobile,
            email: row.email,
            cityOrArea: row.cityOrArea,
            qualification: row.qualification,
            organizationName: row.organizationName,
            courseSlug: row.courseSlug,
            courseTitle: row.courseTitle,
            learningMode: row.learningMode,
            source: row.source,
            sourceDetail: row.sourceDetail,
            utmSource: row.utmSource,
            utmMedium: row.utmMedium,
            utmCampaign: row.utmCampaign,
            status: row.status,
            priority: row.priority,
            assignedCounselorId: row.assignedCounselorId,
            assignedCounselorLabel: row.assignedCounselorId
                ? (counselorMap.get(row.assignedCounselorId) ?? null)
                : null,
            nextFollowUpAt: row.nextFollowUpAt ? row.nextFollowUpAt.toISOString() : null,
            lastContactedAt: row.lastContactedAt ? row.lastContactedAt.toISOString() : null,
            message: row.message,
            closureReason: row.closureReason,
            convertedAdmissionId: row.convertedAdmissionId,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async function buildLeadDetail(leadId) {
        const [row] = await db.select().from(crmLeads).where(eq(crmLeads.id, leadId)).limit(1);
        if (!row)
            return null;
        const counselorMap = await loadCounselorMap();
        const followUpRows = await db
            .select()
            .from(crmLeadFollowups)
            .where(eq(crmLeadFollowups.leadId, leadId))
            .orderBy(desc(crmLeadFollowups.createdAt));
        const historyRows = await db
            .select()
            .from(crmLeadStatusHistory)
            .where(eq(crmLeadStatusHistory.leadId, leadId))
            .orderBy(desc(crmLeadStatusHistory.createdAt));
        return {
            ...mapLeadRow(row, counselorMap),
            followUps: followUpRows.map((f) => ({
                id: f.id,
                leadId: f.leadId,
                counselorUserId: f.counselorUserId,
                counselorLabel: f.counselorUserId ? (counselorMap.get(f.counselorUserId) ?? null) : null,
                channel: f.channel,
                summary: f.summary,
                outcome: f.outcome,
                nextFollowUpAt: f.nextFollowUpAt ? f.nextFollowUpAt.toISOString() : null,
                createdAt: f.createdAt.toISOString(),
            })),
            statusHistory: historyRows.map((h) => ({
                id: h.id,
                leadId: h.leadId,
                previousStatus: h.previousStatus,
                nextStatus: h.nextStatus,
                reason: h.reason,
                changedByUserId: h.changedByUserId,
                changedByLabel: h.changedByUserId ? (counselorMap.get(h.changedByUserId) ?? null) : null,
                createdAt: h.createdAt.toISOString(),
            })),
        };
    }
    async function hydrateAdmission(admissionId) {
        const rows = await db
            .select({
            admission: admissions,
            student: students,
        })
            .from(admissions)
            .innerJoin(students, eq(admissions.studentId, students.id))
            .where(eq(admissions.id, admissionId))
            .limit(1);
        const match = rows[0];
        if (!match)
            return null;
        const [enr] = await db
            .select()
            .from(courseEnrollments)
            .where(eq(courseEnrollments.admissionId, admissionId))
            .limit(1);
        const a = match.admission;
        const s = match.student;
        return {
            id: a.id,
            admissionNumber: a.admissionNumber,
            studentId: s.id,
            studentCode: s.studentCode,
            studentName: s.fullName,
            studentMobile: s.mobile,
            studentEmail: s.email,
            sourceLeadId: a.sourceLeadId,
            courseSlug: a.courseSlug,
            courseTitle: a.courseTitle,
            learningMode: a.learningMode,
            batchCode: a.batchCode,
            campusLocation: a.campusLocation,
            onlineFeeInr: a.onlineFeeInr,
            optionalClassroomOpted: a.optionalClassroomOpted,
            optionalClassroomFeeInr: a.optionalClassroomFeeInr,
            discountInr: a.discountInr,
            netPayableInr: a.netPayableInr,
            paymentSummaryNote: a.paymentSummaryNote,
            admissionStatus: a.admissionStatus,
            digitalAccessStatus: a.digitalAccessStatus,
            digitalAccessMonths: a.digitalAccessMonths,
            remarks: a.remarks,
            admittedAt: a.admittedAt.toISOString(),
            createdAt: a.createdAt.toISOString(),
            updatedAt: a.updatedAt.toISOString(),
            enrollment: enr
                ? {
                    id: enr.id,
                    enrollmentCode: enr.enrollmentCode,
                    admissionId: enr.admissionId,
                    studentId: enr.studentId,
                    courseSlug: enr.courseSlug,
                    courseTitle: enr.courseTitle,
                    learningMode: enr.learningMode,
                    batchCode: enr.batchCode,
                    digitalAccessStatus: enr.digitalAccessStatus,
                    accessValidUntil: enr.accessValidUntil ? enr.accessValidUntil.toISOString() : null,
                    createdAt: enr.createdAt.toISOString(),
                }
                : null,
        };
    }
    return {
        async getDashboardKpis(actorUserId, now) {
            const all = await db.select().from(crmLeads);
            const counselorMap = new Map();
            const mapped = all.map((r) => mapLeadRow(r, counselorMap));
            const totalLeads = mapped.length;
            const newLeads = mapped.filter((l) => l.status === 'NEW').length;
            const myLeads = mapped.filter((l) => l.assignedCounselorId === actorUserId).length;
            const todayFollowUps = mapped.filter((l) => filterLeadByTab(l, 'today_followups', actorUserId, now)).length;
            const overdueFollowUps = mapped.filter((l) => filterLeadByTab(l, 'overdue', actorUserId, now)).length;
            const hotLeads = mapped.filter((l) => filterLeadByTab(l, 'hot_leads', actorUserId, now)).length;
            const convertedLeads = mapped.filter((l) => l.status === 'CONVERTED').length;
            const conversionRatePercent = totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 1000) / 10 : 0;
            return {
                totalLeads,
                newLeads,
                myLeads,
                todayFollowUps,
                overdueFollowUps,
                hotLeads,
                convertedLeads,
                conversionRatePercent,
            };
        },
        async listCounselors() {
            const rows = await db
                .select({
                id: adminUsers.id,
                email: adminUsers.email,
                displayName: adminUsers.displayName,
            })
                .from(adminUsers)
                .where(eq(adminUsers.status, 'active'));
            return rows;
        },
        async listLeads(params) {
            const counselorMap = await loadCounselorMap();
            const conditions = [];
            if (params.status)
                conditions.push(eq(crmLeads.status, params.status));
            if (params.priority)
                conditions.push(eq(crmLeads.priority, params.priority));
            if (params.source)
                conditions.push(eq(crmLeads.source, params.source));
            if (params.assignedCounselorId) {
                conditions.push(eq(crmLeads.assignedCounselorId, params.assignedCounselorId));
            }
            if (params.search && params.search.trim()) {
                const pattern = `%${params.search.trim()}%`;
                conditions.push(or(ilike(crmLeads.fullName, pattern), ilike(crmLeads.mobile, pattern), ilike(crmLeads.leadRef, pattern), ilike(crmLeads.courseTitle, pattern)));
            }
            const rows = conditions.length > 0
                ? await db
                    .select()
                    .from(crmLeads)
                    .where(and(...conditions))
                    .orderBy(desc(crmLeads.createdAt))
                : await db.select().from(crmLeads).orderBy(desc(crmLeads.createdAt));
            const filtered = rows
                .map((r) => mapLeadRow(r, counselorMap))
                .filter((l) => filterLeadByTab(l, params.tab, params.actorUserId, params.now));
            const total = filtered.length;
            const totalPages = Math.max(1, Math.ceil(total / params.pageSize));
            const offset = (params.page - 1) * params.pageSize;
            return {
                items: filtered.slice(offset, offset + params.pageSize),
                page: params.page,
                pageSize: params.pageSize,
                total,
                totalPages,
            };
        },
        async getLeadDetail(leadId) {
            return buildLeadDetail(leadId);
        },
        async createLead(input, onAudit) {
            if (input.idempotencyKey) {
                const [existing] = await db
                    .select()
                    .from(crmLeads)
                    .where(eq(crmLeads.idempotencyKey, input.idempotencyKey))
                    .limit(1);
                if (existing) {
                    const map = await loadCounselorMap();
                    return { lead: mapLeadRow(existing, map), deduplicated: true };
                }
            }
            const leadRef = generateShortCode('EE-LEAD', input.now);
            const counselorMap = await loadCounselorMap();
            const created = await db.transaction(async (tx) => {
                const [inserted] = await tx
                    .insert(crmLeads)
                    .values({
                    leadRef,
                    idempotencyKey: input.idempotencyKey ?? null,
                    fullName: input.fullName,
                    mobile: input.mobile,
                    email: input.email,
                    cityOrArea: input.cityOrArea,
                    qualification: input.qualification,
                    organizationName: input.organizationName,
                    courseSlug: input.courseSlug,
                    courseTitle: input.courseTitle,
                    learningMode: input.learningMode,
                    source: input.source,
                    sourceDetail: input.sourceDetail,
                    utmSource: input.utmSource,
                    utmMedium: input.utmMedium,
                    utmCampaign: input.utmCampaign,
                    status: 'NEW',
                    priority: input.priority,
                    assignedCounselorId: input.assignedCounselorId,
                    nextFollowUpAt: input.nextFollowUpAt,
                    message: input.message,
                    quizPayload: input.quizPayload ?? null,
                    createdByUserId: input.createdByUserId,
                    createdAt: input.now,
                    updatedAt: input.now,
                })
                    .returning();
                if (!inserted) {
                    throw new CrmRepositoryError(409, 'LEAD_CREATE_FAILED', 'Failed to create CRM lead.');
                }
                await tx.insert(crmLeadStatusHistory).values({
                    leadId: inserted.id,
                    previousStatus: null,
                    nextStatus: 'NEW',
                    reason: 'Lead captured',
                    changedByUserId: input.createdByUserId,
                    createdAt: input.now,
                });
                const dto = mapLeadRow(inserted, counselorMap);
                if (onAudit)
                    await onAudit(dto, tx);
                return dto;
            });
            return { lead: created, deduplicated: false };
        },
        async updateLead(params) {
            const counselorMap = await loadCounselorMap();
            return db.transaction(async (tx) => {
                const [updated] = await tx
                    .update(crmLeads)
                    .set({
                    ...params.patch,
                    updatedAt: params.now,
                })
                    .where(eq(crmLeads.id, params.leadId))
                    .returning();
                if (!updated) {
                    throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
                }
                const dto = mapLeadRow(updated, counselorMap);
                if (params.onAudit)
                    await params.onAudit(dto, tx);
                return dto;
            });
        },
        async assignLead(params) {
            const counselorMap = await loadCounselorMap();
            return db.transaction(async (tx) => {
                const [existing] = await tx
                    .select()
                    .from(crmLeads)
                    .where(eq(crmLeads.id, params.leadId))
                    .limit(1);
                if (!existing) {
                    throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
                }
                const [updated] = await tx
                    .update(crmLeads)
                    .set({
                    assignedCounselorId: params.counselorUserId,
                    updatedAt: params.now,
                })
                    .where(eq(crmLeads.id, params.leadId))
                    .returning();
                const dto = mapLeadRow(updated, counselorMap);
                if (params.onAudit)
                    await params.onAudit(dto, existing.assignedCounselorId, tx);
                return dto;
            });
        },
        async transitionLeadStatus(params) {
            const counselorMap = await loadCounselorMap();
            await db.transaction(async (tx) => {
                const [existing] = await tx
                    .select()
                    .from(crmLeads)
                    .where(eq(crmLeads.id, params.leadId))
                    .limit(1);
                if (!existing) {
                    throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
                }
                const [updated] = await tx
                    .update(crmLeads)
                    .set({
                    status: params.nextStatus,
                    closureReason: params.nextStatus === 'LOST' || params.nextStatus === 'NOT_INTERESTED'
                        ? params.reason
                        : existing.closureReason,
                    nextFollowUpAt: params.nextFollowUpAt !== null ? params.nextFollowUpAt : existing.nextFollowUpAt,
                    updatedAt: params.now,
                })
                    .where(eq(crmLeads.id, params.leadId))
                    .returning();
                await tx.insert(crmLeadStatusHistory).values({
                    leadId: params.leadId,
                    previousStatus: existing.status,
                    nextStatus: params.nextStatus,
                    reason: params.reason,
                    changedByUserId: params.actorUserId,
                    createdAt: params.now,
                });
                const dto = mapLeadRow(updated, counselorMap);
                if (params.onAudit)
                    await params.onAudit(dto, existing.status, tx);
            });
            const detail = await buildLeadDetail(params.leadId);
            if (!detail) {
                throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
            }
            return detail;
        },
        async logFollowUp(params) {
            const counselorMap = await loadCounselorMap();
            const followUp = await db.transaction(async (tx) => {
                const [existing] = await tx
                    .select()
                    .from(crmLeads)
                    .where(eq(crmLeads.id, params.leadId))
                    .limit(1);
                if (!existing) {
                    throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
                }
                const [inserted] = await tx
                    .insert(crmLeadFollowups)
                    .values({
                    leadId: params.leadId,
                    counselorUserId: params.actorUserId,
                    channel: params.channel,
                    summary: params.summary,
                    outcome: params.outcome,
                    nextFollowUpAt: params.nextFollowUpAt,
                    createdAt: params.now,
                })
                    .returning();
                const [updated] = await tx
                    .update(crmLeads)
                    .set({
                    lastContactedAt: params.now,
                    nextFollowUpAt: params.nextFollowUpAt ?? existing.nextFollowUpAt,
                    status: existing.status === 'NEW' ? 'CONTACTED' : existing.status,
                    updatedAt: params.now,
                })
                    .where(eq(crmLeads.id, params.leadId))
                    .returning();
                const followUpDto = {
                    id: inserted.id,
                    leadId: inserted.leadId,
                    counselorUserId: inserted.counselorUserId,
                    counselorLabel: inserted.counselorUserId
                        ? (counselorMap.get(inserted.counselorUserId) ?? null)
                        : null,
                    channel: inserted.channel,
                    summary: inserted.summary,
                    outcome: inserted.outcome,
                    nextFollowUpAt: inserted.nextFollowUpAt ? inserted.nextFollowUpAt.toISOString() : null,
                    createdAt: inserted.createdAt.toISOString(),
                };
                if (params.onAudit) {
                    await params.onAudit(mapLeadRow(updated, counselorMap), followUpDto, tx);
                }
                return followUpDto;
            });
            const detail = await buildLeadDetail(params.leadId);
            return { lead: detail, followUp };
        },
        async convertLeadToAdmission(input, onAudit) {
            const counselorMap = await loadCounselorMap();
            const admissionId = await db.transaction(async (tx) => {
                const [lead] = await tx
                    .select()
                    .from(crmLeads)
                    .where(eq(crmLeads.id, input.leadId))
                    .limit(1);
                if (!lead) {
                    throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
                }
                if (lead.status === 'CONVERTED' && lead.convertedAdmissionId) {
                    throw new CrmRepositoryError(409, 'LEAD_ALREADY_CONVERTED', 'This lead has already been converted to an admission.');
                }
                const studentCode = generateShortCode('EE-STU', input.now);
                const [student] = await tx
                    .insert(students)
                    .values({
                    studentCode,
                    fullName: lead.fullName,
                    mobile: lead.mobile,
                    email: lead.email,
                    cityOrArea: lead.cityOrArea,
                    qualification: lead.qualification,
                    sourceLeadId: lead.id,
                    createdAt: input.now,
                    updatedAt: input.now,
                })
                    .returning();
                const admissionNumber = generateShortCode('EE-ADM', input.now);
                const netPayableInr = computeNetPayable(input.onlineFeeInr, input.optionalClassroomOpted, input.optionalClassroomFeeInr, input.discountInr);
                const [adm] = await tx
                    .insert(admissions)
                    .values({
                    admissionNumber,
                    studentId: student.id,
                    sourceLeadId: lead.id,
                    courseSlug: input.courseSlug,
                    courseTitle: input.courseTitle,
                    learningMode: input.learningMode,
                    batchCode: input.batchCode,
                    campusLocation: input.campusLocation,
                    onlineFeeInr: input.onlineFeeInr,
                    optionalClassroomOpted: input.optionalClassroomOpted,
                    optionalClassroomFeeInr: input.optionalClassroomFeeInr,
                    discountInr: input.discountInr,
                    netPayableInr,
                    paymentSummaryNote: input.paymentSummaryNote,
                    admissionStatus: 'CONFIRMED',
                    digitalAccessStatus: input.digitalAccessStatus,
                    digitalAccessMonths: input.digitalAccessMonths,
                    counselorUserId: input.actorUserId,
                    remarks: input.remarks,
                    admittedAt: input.now,
                    createdAt: input.now,
                    updatedAt: input.now,
                })
                    .returning();
                const enrollmentCode = generateShortCode('EE-ENR', input.now);
                const accessValidUntil = input.digitalAccessMonths !== null
                    ? new Date(input.now.getTime() + input.digitalAccessMonths * 30 * 24 * 60 * 60 * 1000)
                    : null;
                const [enr] = await tx
                    .insert(courseEnrollments)
                    .values({
                    enrollmentCode,
                    admissionId: adm.id,
                    studentId: student.id,
                    courseSlug: input.courseSlug,
                    courseTitle: input.courseTitle,
                    learningMode: input.learningMode,
                    batchCode: input.batchCode,
                    digitalAccessStatus: input.digitalAccessStatus,
                    accessValidUntil,
                    createdAt: input.now,
                    updatedAt: input.now,
                })
                    .returning();
                const [updatedLead] = await tx
                    .update(crmLeads)
                    .set({
                    status: 'CONVERTED',
                    convertedAdmissionId: adm.id,
                    updatedAt: input.now,
                })
                    .where(eq(crmLeads.id, lead.id))
                    .returning();
                await tx.insert(crmLeadStatusHistory).values({
                    leadId: lead.id,
                    previousStatus: lead.status,
                    nextStatus: 'CONVERTED',
                    reason: `Converted to Admission ${admissionNumber}`,
                    changedByUserId: input.actorUserId,
                    createdAt: input.now,
                });
                const admDto = {
                    id: adm.id,
                    admissionNumber: adm.admissionNumber,
                    studentId: student.id,
                    studentCode: student.studentCode,
                    studentName: student.fullName,
                    studentMobile: student.mobile,
                    studentEmail: student.email,
                    sourceLeadId: lead.id,
                    courseSlug: adm.courseSlug,
                    courseTitle: adm.courseTitle,
                    learningMode: adm.learningMode,
                    batchCode: adm.batchCode,
                    campusLocation: adm.campusLocation,
                    onlineFeeInr: adm.onlineFeeInr,
                    optionalClassroomOpted: adm.optionalClassroomOpted,
                    optionalClassroomFeeInr: adm.optionalClassroomFeeInr,
                    discountInr: adm.discountInr,
                    netPayableInr: adm.netPayableInr,
                    paymentSummaryNote: adm.paymentSummaryNote,
                    admissionStatus: adm.admissionStatus,
                    digitalAccessStatus: adm.digitalAccessStatus,
                    digitalAccessMonths: adm.digitalAccessMonths,
                    remarks: adm.remarks,
                    admittedAt: adm.admittedAt.toISOString(),
                    createdAt: adm.createdAt.toISOString(),
                    updatedAt: adm.updatedAt.toISOString(),
                    enrollment: {
                        id: enr.id,
                        enrollmentCode: enr.enrollmentCode,
                        admissionId: enr.admissionId,
                        studentId: enr.studentId,
                        courseSlug: enr.courseSlug,
                        courseTitle: enr.courseTitle,
                        learningMode: enr.learningMode,
                        batchCode: enr.batchCode,
                        digitalAccessStatus: enr.digitalAccessStatus,
                        accessValidUntil: enr.accessValidUntil ? enr.accessValidUntil.toISOString() : null,
                        createdAt: enr.createdAt.toISOString(),
                    },
                };
                if (onAudit) {
                    await onAudit(admDto, mapLeadRow(updatedLead, counselorMap), tx);
                }
                return adm.id;
            });
            const admission = await hydrateAdmission(admissionId);
            const lead = await buildLeadDetail(input.leadId);
            return { admission: admission, lead: lead };
        },
        async listAdmissions(params) {
            const allRows = await db
                .select({ id: admissions.id })
                .from(admissions)
                .orderBy(desc(admissions.admittedAt));
            const hydrated = [];
            for (const r of allRows) {
                const dto = await hydrateAdmission(r.id);
                if (!dto)
                    continue;
                if (params.status && dto.admissionStatus !== params.status)
                    continue;
                if (params.digitalAccessStatus &&
                    dto.digitalAccessStatus !== params.digitalAccessStatus) {
                    continue;
                }
                if (params.learningMode && dto.learningMode !== params.learningMode)
                    continue;
                if (params.search && params.search.trim()) {
                    const q = params.search.trim().toLowerCase();
                    const match = dto.admissionNumber.toLowerCase().includes(q) ||
                        dto.studentCode.toLowerCase().includes(q) ||
                        dto.studentName.toLowerCase().includes(q) ||
                        dto.courseTitle.toLowerCase().includes(q) ||
                        (dto.batchCode ?? '').toLowerCase().includes(q);
                    if (!match)
                        continue;
                }
                hydrated.push(dto);
            }
            const total = hydrated.length;
            const totalPages = Math.max(1, Math.ceil(total / params.pageSize));
            const offset = (params.page - 1) * params.pageSize;
            return {
                items: hydrated.slice(offset, offset + params.pageSize),
                page: params.page,
                pageSize: params.pageSize,
                total,
                totalPages,
            };
        },
        async getAdmissionById(admissionId) {
            return hydrateAdmission(admissionId);
        },
        async updateAdmission(params) {
            await db.transaction(async (tx) => {
                const [existing] = await tx
                    .select()
                    .from(admissions)
                    .where(eq(admissions.id, params.admissionId))
                    .limit(1);
                if (!existing) {
                    throw new CrmRepositoryError(404, 'ADMISSION_NOT_FOUND', 'Admission record not found.');
                }
                const nextOnlineFee = params.patch.onlineFeeInr !== undefined
                    ? params.patch.onlineFeeInr
                    : existing.onlineFeeInr;
                const nextClassroomOpted = params.patch.optionalClassroomOpted !== undefined
                    ? params.patch.optionalClassroomOpted
                    : existing.optionalClassroomOpted;
                const nextClassroomFee = nextClassroomOpted
                    ? params.patch.optionalClassroomFeeInr !== undefined
                        ? params.patch.optionalClassroomFeeInr
                        : existing.optionalClassroomFeeInr
                    : null;
                const nextDiscount = params.patch.discountInr !== undefined ? params.patch.discountInr : existing.discountInr;
                const nextNetPayable = computeNetPayable(nextOnlineFee, nextClassroomOpted, nextClassroomFee, nextDiscount);
                const nextDigitalMonths = params.patch.digitalAccessMonths !== undefined
                    ? params.patch.digitalAccessMonths
                    : existing.digitalAccessMonths;
                await tx
                    .update(admissions)
                    .set({
                    ...params.patch,
                    onlineFeeInr: nextOnlineFee,
                    optionalClassroomOpted: nextClassroomOpted,
                    optionalClassroomFeeInr: nextClassroomFee,
                    discountInr: nextDiscount,
                    netPayableInr: nextNetPayable,
                    digitalAccessMonths: nextDigitalMonths,
                    updatedAt: params.now,
                })
                    .where(eq(admissions.id, params.admissionId));
                if (params.patch.digitalAccessStatus ||
                    params.patch.batchCode !== undefined ||
                    params.patch.digitalAccessMonths !== undefined) {
                    const accessValidUntil = params.patch.digitalAccessMonths !== undefined
                        ? nextDigitalMonths !== null
                            ? new Date(existing.admittedAt.getTime() + nextDigitalMonths * 30 * 24 * 60 * 60 * 1000)
                            : null
                        : undefined;
                    await tx
                        .update(courseEnrollments)
                        .set({
                        ...(params.patch.digitalAccessStatus
                            ? { digitalAccessStatus: params.patch.digitalAccessStatus }
                            : {}),
                        ...(params.patch.batchCode !== undefined
                            ? { batchCode: params.patch.batchCode }
                            : {}),
                        ...(accessValidUntil !== undefined ? { accessValidUntil } : {}),
                        updatedAt: params.now,
                    })
                        .where(eq(courseEnrollments.admissionId, params.admissionId));
                }
                if (params.onAudit) {
                    const dto = await hydrateAdmission(params.admissionId);
                    if (dto)
                        await params.onAudit(dto, tx);
                }
            });
            const hydrated = await hydrateAdmission(params.admissionId);
            if (!hydrated) {
                throw new CrmRepositoryError(404, 'ADMISSION_NOT_FOUND', 'Admission record not found.');
            }
            return hydrated;
        },
    };
}
/**
 * Deterministic In-Memory Repository used in automated backend unit/integration tests.
 */
export class InMemoryCrmRepository {
    counselors = [];
    leads = new Map();
    idempotencyMap = new Map();
    followUps = new Map();
    statusHistory = new Map();
    admissionsMap = new Map();
    seedCounselor(counselor) {
        this.counselors.push(counselor);
    }
    getCounselorLabel(id) {
        if (!id)
            return null;
        const found = this.counselors.find((c) => c.id === id);
        return found ? (found.displayName || found.email) : id;
    }
    async getDashboardKpis(actorUserId, now) {
        const all = Array.from(this.leads.values());
        const totalLeads = all.length;
        const convertedLeads = all.filter((l) => l.status === 'CONVERTED').length;
        return {
            totalLeads,
            newLeads: all.filter((l) => l.status === 'NEW').length,
            myLeads: all.filter((l) => l.assignedCounselorId === actorUserId).length,
            todayFollowUps: all.filter((l) => filterLeadByTab(l, 'today_followups', actorUserId, now))
                .length,
            overdueFollowUps: all.filter((l) => filterLeadByTab(l, 'overdue', actorUserId, now)).length,
            hotLeads: all.filter((l) => filterLeadByTab(l, 'hot_leads', actorUserId, now)).length,
            convertedLeads,
            conversionRatePercent: totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 1000) / 10 : 0,
        };
    }
    async listCounselors() {
        return [...this.counselors];
    }
    async listLeads(params) {
        let items = Array.from(this.leads.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        items = items.filter((l) => filterLeadByTab(l, params.tab, params.actorUserId, params.now));
        if (params.status)
            items = items.filter((l) => l.status === params.status);
        if (params.priority)
            items = items.filter((l) => l.priority === params.priority);
        if (params.source)
            items = items.filter((l) => l.source === params.source);
        if (params.assignedCounselorId) {
            items = items.filter((l) => l.assignedCounselorId === params.assignedCounselorId);
        }
        if (params.search && params.search.trim()) {
            const q = params.search.trim().toLowerCase();
            items = items.filter((l) => l.fullName.toLowerCase().includes(q) ||
                l.mobile.includes(q) ||
                l.leadRef.toLowerCase().includes(q) ||
                (l.courseTitle ?? '').toLowerCase().includes(q));
        }
        const total = items.length;
        const totalPages = Math.max(1, Math.ceil(total / params.pageSize));
        const start = (params.page - 1) * params.pageSize;
        return {
            items: items.slice(start, start + params.pageSize),
            page: params.page,
            pageSize: params.pageSize,
            total,
            totalPages,
        };
    }
    async getLeadDetail(leadId) {
        const lead = this.leads.get(leadId);
        if (!lead)
            return null;
        return {
            ...lead,
            followUps: [...(this.followUps.get(leadId) ?? [])],
            statusHistory: [...(this.statusHistory.get(leadId) ?? [])],
        };
    }
    async createLead(input, onAudit) {
        if (input.idempotencyKey && this.idempotencyMap.has(input.idempotencyKey)) {
            const existingId = this.idempotencyMap.get(input.idempotencyKey);
            const existing = this.leads.get(existingId);
            if (existing)
                return { lead: existing, deduplicated: true };
        }
        const id = randomUUID();
        const lead = {
            id,
            leadRef: generateShortCode('EE-LEAD', input.now),
            fullName: input.fullName,
            mobile: input.mobile,
            email: input.email,
            cityOrArea: input.cityOrArea,
            qualification: input.qualification,
            organizationName: input.organizationName,
            courseSlug: input.courseSlug,
            courseTitle: input.courseTitle,
            learningMode: input.learningMode,
            source: input.source,
            sourceDetail: input.sourceDetail,
            utmSource: input.utmSource,
            utmMedium: input.utmMedium,
            utmCampaign: input.utmCampaign,
            status: 'NEW',
            priority: input.priority,
            assignedCounselorId: input.assignedCounselorId,
            assignedCounselorLabel: this.getCounselorLabel(input.assignedCounselorId),
            nextFollowUpAt: input.nextFollowUpAt ? input.nextFollowUpAt.toISOString() : null,
            lastContactedAt: null,
            message: input.message,
            closureReason: null,
            convertedAdmissionId: null,
            createdAt: input.now.toISOString(),
            updatedAt: input.now.toISOString(),
        };
        this.leads.set(id, lead);
        if (input.idempotencyKey)
            this.idempotencyMap.set(input.idempotencyKey, id);
        this.followUps.set(id, []);
        this.statusHistory.set(id, [
            {
                id: randomUUID(),
                leadId: id,
                previousStatus: null,
                nextStatus: 'NEW',
                reason: 'Lead captured',
                changedByUserId: input.createdByUserId,
                changedByLabel: this.getCounselorLabel(input.createdByUserId),
                createdAt: input.now.toISOString(),
            },
        ]);
        if (onAudit)
            await onAudit(lead);
        return { lead, deduplicated: false };
    }
    async updateLead(params) {
        const existing = this.leads.get(params.leadId);
        if (!existing)
            throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
        const updated = {
            ...existing,
            fullName: params.patch.fullName ?? existing.fullName,
            email: params.patch.email !== undefined ? params.patch.email : existing.email,
            cityOrArea: params.patch.cityOrArea !== undefined ? params.patch.cityOrArea : existing.cityOrArea,
            qualification: params.patch.qualification !== undefined
                ? params.patch.qualification
                : existing.qualification,
            courseSlug: params.patch.courseSlug !== undefined ? params.patch.courseSlug : existing.courseSlug,
            courseTitle: params.patch.courseTitle !== undefined ? params.patch.courseTitle : existing.courseTitle,
            learningMode: params.patch.learningMode ?? existing.learningMode,
            priority: params.patch.priority ?? existing.priority,
            nextFollowUpAt: params.patch.nextFollowUpAt !== undefined
                ? params.patch.nextFollowUpAt
                    ? params.patch.nextFollowUpAt.toISOString()
                    : null
                : existing.nextFollowUpAt,
            message: params.patch.message !== undefined ? params.patch.message : existing.message,
            updatedAt: params.now.toISOString(),
        };
        this.leads.set(params.leadId, updated);
        if (params.onAudit)
            await params.onAudit(updated);
        return updated;
    }
    async assignLead(params) {
        const existing = this.leads.get(params.leadId);
        if (!existing)
            throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
        const updated = {
            ...existing,
            assignedCounselorId: params.counselorUserId,
            assignedCounselorLabel: this.getCounselorLabel(params.counselorUserId),
            updatedAt: params.now.toISOString(),
        };
        this.leads.set(params.leadId, updated);
        if (params.onAudit)
            await params.onAudit(updated, existing.assignedCounselorId);
        return updated;
    }
    async transitionLeadStatus(params) {
        const existing = this.leads.get(params.leadId);
        if (!existing)
            throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
        const updated = {
            ...existing,
            status: params.nextStatus,
            closureReason: params.nextStatus === 'LOST' || params.nextStatus === 'NOT_INTERESTED'
                ? params.reason
                : existing.closureReason,
            nextFollowUpAt: params.nextFollowUpAt
                ? params.nextFollowUpAt.toISOString()
                : existing.nextFollowUpAt,
            updatedAt: params.now.toISOString(),
        };
        this.leads.set(params.leadId, updated);
        const list = this.statusHistory.get(params.leadId) ?? [];
        list.unshift({
            id: randomUUID(),
            leadId: params.leadId,
            previousStatus: existing.status,
            nextStatus: params.nextStatus,
            reason: params.reason,
            changedByUserId: params.actorUserId,
            changedByLabel: this.getCounselorLabel(params.actorUserId),
            createdAt: params.now.toISOString(),
        });
        this.statusHistory.set(params.leadId, list);
        if (params.onAudit)
            await params.onAudit(updated, existing.status);
        return (await this.getLeadDetail(params.leadId));
    }
    async logFollowUp(params) {
        const existing = this.leads.get(params.leadId);
        if (!existing)
            throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
        const followUp = {
            id: randomUUID(),
            leadId: params.leadId,
            counselorUserId: params.actorUserId,
            counselorLabel: this.getCounselorLabel(params.actorUserId),
            channel: params.channel,
            summary: params.summary,
            outcome: params.outcome,
            nextFollowUpAt: params.nextFollowUpAt ? params.nextFollowUpAt.toISOString() : null,
            createdAt: params.now.toISOString(),
        };
        const list = this.followUps.get(params.leadId) ?? [];
        list.unshift(followUp);
        this.followUps.set(params.leadId, list);
        const updated = {
            ...existing,
            status: existing.status === 'NEW' ? 'CONTACTED' : existing.status,
            lastContactedAt: params.now.toISOString(),
            nextFollowUpAt: params.nextFollowUpAt
                ? params.nextFollowUpAt.toISOString()
                : existing.nextFollowUpAt,
            updatedAt: params.now.toISOString(),
        };
        this.leads.set(params.leadId, updated);
        if (params.onAudit)
            await params.onAudit(updated, followUp);
        return { lead: (await this.getLeadDetail(params.leadId)), followUp };
    }
    async convertLeadToAdmission(input, onAudit) {
        const lead = this.leads.get(input.leadId);
        if (!lead)
            throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
        if (lead.status === 'CONVERTED' && lead.convertedAdmissionId) {
            throw new CrmRepositoryError(409, 'LEAD_ALREADY_CONVERTED', 'This lead has already been converted to an admission.');
        }
        const studentId = randomUUID();
        const studentCode = generateShortCode('EE-STU', input.now);
        const admissionId = randomUUID();
        const admissionNumber = generateShortCode('EE-ADM', input.now);
        const enrollmentCode = generateShortCode('EE-ENR', input.now);
        const netPayableInr = computeNetPayable(input.onlineFeeInr, input.optionalClassroomOpted, input.optionalClassroomFeeInr, input.discountInr);
        const accessValidUntil = input.digitalAccessMonths !== null
            ? new Date(input.now.getTime() + input.digitalAccessMonths * 30 * 24 * 60 * 60 * 1000).toISOString()
            : null;
        const admission = {
            id: admissionId,
            admissionNumber,
            studentId,
            studentCode,
            studentName: lead.fullName,
            studentMobile: lead.mobile,
            studentEmail: lead.email,
            sourceLeadId: lead.id,
            courseSlug: input.courseSlug,
            courseTitle: input.courseTitle,
            learningMode: input.learningMode,
            batchCode: input.batchCode,
            campusLocation: input.campusLocation,
            onlineFeeInr: input.onlineFeeInr,
            optionalClassroomOpted: input.optionalClassroomOpted,
            optionalClassroomFeeInr: input.optionalClassroomFeeInr,
            discountInr: input.discountInr,
            netPayableInr,
            paymentSummaryNote: input.paymentSummaryNote,
            admissionStatus: 'CONFIRMED',
            digitalAccessStatus: input.digitalAccessStatus,
            digitalAccessMonths: input.digitalAccessMonths,
            remarks: input.remarks,
            admittedAt: input.now.toISOString(),
            createdAt: input.now.toISOString(),
            updatedAt: input.now.toISOString(),
            enrollment: {
                id: randomUUID(),
                enrollmentCode,
                admissionId,
                studentId,
                courseSlug: input.courseSlug,
                courseTitle: input.courseTitle,
                learningMode: input.learningMode,
                batchCode: input.batchCode,
                digitalAccessStatus: input.digitalAccessStatus,
                accessValidUntil,
                createdAt: input.now.toISOString(),
            },
        };
        this.admissionsMap.set(admissionId, admission);
        const updatedLead = {
            ...lead,
            status: 'CONVERTED',
            convertedAdmissionId: admissionId,
            updatedAt: input.now.toISOString(),
        };
        this.leads.set(lead.id, updatedLead);
        const hist = this.statusHistory.get(lead.id) ?? [];
        hist.unshift({
            id: randomUUID(),
            leadId: lead.id,
            previousStatus: lead.status,
            nextStatus: 'CONVERTED',
            reason: `Converted to Admission ${admissionNumber}`,
            changedByUserId: input.actorUserId,
            changedByLabel: this.getCounselorLabel(input.actorUserId),
            createdAt: input.now.toISOString(),
        });
        this.statusHistory.set(lead.id, hist);
        if (onAudit)
            await onAudit(admission, updatedLead);
        return { admission, lead: (await this.getLeadDetail(lead.id)) };
    }
    async listAdmissions(params) {
        let items = Array.from(this.admissionsMap.values()).sort((a, b) => b.admittedAt.localeCompare(a.admittedAt));
        if (params.status)
            items = items.filter((a) => a.admissionStatus === params.status);
        if (params.digitalAccessStatus) {
            items = items.filter((a) => a.digitalAccessStatus === params.digitalAccessStatus);
        }
        if (params.learningMode) {
            items = items.filter((a) => a.learningMode === params.learningMode);
        }
        if (params.search && params.search.trim()) {
            const q = params.search.trim().toLowerCase();
            items = items.filter((a) => a.admissionNumber.toLowerCase().includes(q) ||
                a.studentCode.toLowerCase().includes(q) ||
                a.studentName.toLowerCase().includes(q) ||
                a.courseTitle.toLowerCase().includes(q) ||
                (a.batchCode ?? '').toLowerCase().includes(q));
        }
        const total = items.length;
        const totalPages = Math.max(1, Math.ceil(total / params.pageSize));
        const start = (params.page - 1) * params.pageSize;
        return {
            items: items.slice(start, start + params.pageSize),
            page: params.page,
            pageSize: params.pageSize,
            total,
            totalPages,
        };
    }
    async getAdmissionById(admissionId) {
        return this.admissionsMap.get(admissionId) ?? null;
    }
    async updateAdmission(params) {
        const existing = this.admissionsMap.get(params.admissionId);
        if (!existing) {
            throw new CrmRepositoryError(404, 'ADMISSION_NOT_FOUND', 'Admission record not found.');
        }
        const nextOnlineFee = params.patch.onlineFeeInr !== undefined ? params.patch.onlineFeeInr : existing.onlineFeeInr;
        const nextClassroomOpted = params.patch.optionalClassroomOpted !== undefined
            ? params.patch.optionalClassroomOpted
            : existing.optionalClassroomOpted;
        const nextClassroomFee = nextClassroomOpted
            ? params.patch.optionalClassroomFeeInr !== undefined
                ? params.patch.optionalClassroomFeeInr
                : existing.optionalClassroomFeeInr
            : null;
        const nextDiscount = params.patch.discountInr !== undefined ? params.patch.discountInr : existing.discountInr;
        const nextNetPayable = computeNetPayable(nextOnlineFee, nextClassroomOpted, nextClassroomFee, nextDiscount);
        const nextDigitalMonths = params.patch.digitalAccessMonths !== undefined
            ? params.patch.digitalAccessMonths
            : existing.digitalAccessMonths;
        const nextAccessValidUntil = params.patch.digitalAccessMonths !== undefined
            ? nextDigitalMonths !== null
                ? new Date(new Date(existing.admittedAt).getTime() +
                    nextDigitalMonths * 30 * 24 * 60 * 60 * 1000).toISOString()
                : null
            : existing.enrollment?.accessValidUntil ?? null;
        const updated = {
            ...existing,
            batchCode: params.patch.batchCode !== undefined ? params.patch.batchCode : existing.batchCode,
            campusLocation: params.patch.campusLocation !== undefined
                ? params.patch.campusLocation
                : existing.campusLocation,
            onlineFeeInr: nextOnlineFee,
            optionalClassroomOpted: nextClassroomOpted,
            optionalClassroomFeeInr: nextClassroomFee,
            discountInr: nextDiscount,
            netPayableInr: nextNetPayable,
            digitalAccessMonths: nextDigitalMonths,
            admissionStatus: params.patch.admissionStatus ?? existing.admissionStatus,
            digitalAccessStatus: params.patch.digitalAccessStatus ?? existing.digitalAccessStatus,
            paymentSummaryNote: params.patch.paymentSummaryNote !== undefined
                ? params.patch.paymentSummaryNote
                : existing.paymentSummaryNote,
            remarks: params.patch.remarks !== undefined ? params.patch.remarks : existing.remarks,
            updatedAt: params.now.toISOString(),
            enrollment: existing.enrollment
                ? {
                    ...existing.enrollment,
                    batchCode: params.patch.batchCode !== undefined
                        ? params.patch.batchCode
                        : existing.enrollment.batchCode,
                    digitalAccessStatus: params.patch.digitalAccessStatus ?? existing.enrollment.digitalAccessStatus,
                    accessValidUntil: nextAccessValidUntil,
                }
                : null,
        };
        this.admissionsMap.set(params.admissionId, updated);
        if (params.onAudit)
            await params.onAudit(updated);
        return updated;
    }
}
//# sourceMappingURL=crmRepository.js.map
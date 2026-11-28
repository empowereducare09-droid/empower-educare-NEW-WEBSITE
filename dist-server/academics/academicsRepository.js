import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, like, sql } from 'drizzle-orm';
import { adminUsers } from '../db/schema/admin.js';
import { academicBatches, academicNotices, batchStudentAssignments, batchTimetableSlots, studentAttendanceRecords, } from '../db/schema/academics.js';
import { courses } from '../db/schema/courses.js';
import { courseEnrollments, students } from '../db/schema/crm.js';
import { generateBatchCode, generateNoticeCode, } from './academicsValidation.js';
/**
 * EMPOWER EDUCARE — PHASE 5.0 ACADEMIC OPERATIONS REPOSITORY
 *
 * Implements both Drizzle PostgreSQL persistence and a deterministic in-memory
 * repository with full interface parity for automated testing without a live DB.
 *
 * Key invariants enforced in both Drizzle and In-Memory implementations:
 * - Batch capacity bounds (`enrolled_count <= max_capacity`) enforced atomically.
 * - Student transfer atomically marks prior ACTIVE assignment as TRANSFERRED,
 *   decrements old batch `enrolled_count`, and increments target batch `enrolled_count`.
 * - Attendance upsert per `(batch_id, student_id, attendance_date)` restricted to
 *   actively assigned cohort students, with accurate live attendance percentages.
 * - `BATCH_SPECIFIC` notices must reference an existing batch.
 */
export class AcademicsRepositoryError extends Error {
    statusCode;
    code;
    constructor(statusCode, code, message) {
        super(message);
        this.name = 'AcademicsRepositoryError';
        this.statusCode = statusCode;
        this.code = code;
    }
}
const DAY_ORDER = {
    MON: 1,
    TUE: 2,
    WED: 3,
    THU: 4,
    FRI: 5,
    SAT: 6,
    SUN: 7,
};
function sortTimetableSlots(slots) {
    return [...slots].sort((a, b) => {
        const dayDiff = DAY_ORDER[a.dayOfWeek] - DAY_ORDER[b.dayOfWeek];
        if (dayDiff !== 0)
            return dayDiff;
        return a.startTime.localeCompare(b.startTime);
    });
}
function paginate(items, page, pageSize) {
    const offset = (page - 1) * pageSize;
    return {
        items: items.slice(offset, offset + pageSize),
        total: items.length,
        page,
        pageSize,
    };
}
function isAttendedStatus(status) {
    return status === 'PRESENT' || status === 'LATE';
}
function computePercent(numerator, denominator) {
    if (denominator <= 0)
        return 0;
    return Math.round((numerator / denominator) * 1000) / 10;
}
function isNoticeActiveAt(publishedAt, expiresAt, now) {
    const nowMs = now.getTime();
    if (publishedAt.getTime() > nowMs)
        return false;
    if (expiresAt && expiresAt.getTime() < nowMs)
        return false;
    return true;
}
function parseSequenceTail(code) {
    const tail = code.split('-').pop();
    const parsed = tail ? Number.parseInt(tail, 10) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}
// =============================================================================
// DRIZZLE POSTGRESQL REPOSITORY
// =============================================================================
export function createDrizzleAcademicsRepository(db) {
    async function loadAdminLabels() {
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
    async function loadCourseTitles() {
        const rows = await db
            .select({ id: courses.id, name: courses.name })
            .from(courses);
        const map = new Map();
        for (const r of rows) {
            map.set(r.id, r.name);
        }
        return map;
    }
    async function getNextBatchCode(tx, year) {
        const prefix = `BCH-${year}-`;
        const rows = await tx
            .select({ batchCode: academicBatches.batchCode })
            .from(academicBatches)
            .where(like(academicBatches.batchCode, `${prefix}%`));
        let maxSeq = 0;
        for (const row of rows) {
            maxSeq = Math.max(maxSeq, parseSequenceTail(row.batchCode));
        }
        return generateBatchCode(year, maxSeq + 1);
    }
    async function getNextNoticeCode(tx, year) {
        const prefix = `NTC-${year}-`;
        const rows = await tx
            .select({ noticeCode: academicNotices.noticeCode })
            .from(academicNotices)
            .where(like(academicNotices.noticeCode, `${prefix}%`));
        let maxSeq = 0;
        for (const row of rows) {
            maxSeq = Math.max(maxSeq, parseSequenceTail(row.noticeCode));
        }
        return generateNoticeCode(year, maxSeq + 1);
    }
    async function hydrateBatchDetail(batchId) {
        const [batchRow] = await db
            .select()
            .from(academicBatches)
            .where(eq(academicBatches.id, batchId))
            .limit(1);
        if (!batchRow)
            return null;
        const [courseTitles, slotRows, assignmentRows, attendanceRows] = await Promise.all([
            loadCourseTitles(),
            db
                .select()
                .from(batchTimetableSlots)
                .where(eq(batchTimetableSlots.batchId, batchId)),
            db
                .select({
                assignment: batchStudentAssignments,
                student: students,
                enrollment: courseEnrollments,
            })
                .from(batchStudentAssignments)
                .innerJoin(students, eq(batchStudentAssignments.studentId, students.id))
                .innerJoin(courseEnrollments, eq(batchStudentAssignments.enrollmentId, courseEnrollments.id))
                .where(eq(batchStudentAssignments.batchId, batchId))
                .orderBy(asc(students.fullName)),
            db
                .select({
                studentId: studentAttendanceRecords.studentId,
                status: studentAttendanceRecords.status,
            })
                .from(studentAttendanceRecords)
                .where(eq(studentAttendanceRecords.batchId, batchId)),
        ]);
        const attendanceByStudent = new Map();
        for (const att of attendanceRows) {
            const current = attendanceByStudent.get(att.studentId) ?? {
                attended: 0,
                total: 0,
            };
            current.total += 1;
            if (isAttendedStatus(att.status)) {
                current.attended += 1;
            }
            attendanceByStudent.set(att.studentId, current);
        }
        const timetableSlots = sortTimetableSlots(slotRows.map((slot) => ({
            id: slot.id,
            batchId: slot.batchId,
            dayOfWeek: slot.dayOfWeek,
            startTime: slot.startTime,
            endTime: slot.endTime,
            topicOrRoom: slot.topicOrRoom,
            facultyName: slot.facultyName,
        })));
        const roster = assignmentRows.map((row) => {
            const stats = attendanceByStudent.get(row.student.id) ?? {
                attended: 0,
                total: 0,
            };
            return {
                assignmentId: row.assignment.id,
                batchId: row.assignment.batchId,
                studentId: row.student.id,
                studentCode: row.student.studentCode,
                studentName: row.student.fullName,
                studentMobile: row.student.mobile,
                enrollmentId: row.enrollment.id,
                enrollmentCode: row.enrollment.enrollmentCode,
                courseTitle: row.enrollment.courseTitle,
                assignedDate: row.assignment.assignedDate,
                status: row.assignment.status,
                transferNote: row.assignment.transferNote,
                attendedSessions: stats.attended,
                totalSessions: stats.total,
                attendancePercent: computePercent(stats.attended, stats.total),
            };
        });
        return {
            id: batchRow.id,
            batchCode: batchRow.batchCode,
            batchName: batchRow.batchName,
            courseId: batchRow.courseId,
            courseTitle: batchRow.courseId
                ? (courseTitles.get(batchRow.courseId) ?? null)
                : null,
            mode: batchRow.mode,
            classroomLabel: batchRow.classroomLabel,
            facultyName: batchRow.facultyName,
            maxCapacity: batchRow.maxCapacity,
            enrolledCount: batchRow.enrolledCount,
            availableSeats: Math.max(0, batchRow.maxCapacity - batchRow.enrolledCount),
            startDate: batchRow.startDate,
            endDate: batchRow.endDate,
            scheduleSummary: batchRow.scheduleSummary,
            status: batchRow.status,
            slotCount: timetableSlots.length,
            createdAt: batchRow.createdAt.toISOString(),
            updatedAt: batchRow.updatedAt.toISOString(),
            timetableSlots,
            students: roster,
        };
    }
    async function hydrateAttendanceSheet(batchId, attendanceDate) {
        const [batchRow] = await db
            .select()
            .from(academicBatches)
            .where(eq(academicBatches.id, batchId))
            .limit(1);
        if (!batchRow)
            return null;
        const [adminLabels, activeRoster, allBatchAttendance] = await Promise.all([
            loadAdminLabels(),
            db
                .select({
                assignment: batchStudentAssignments,
                student: students,
                enrollment: courseEnrollments,
            })
                .from(batchStudentAssignments)
                .innerJoin(students, eq(batchStudentAssignments.studentId, students.id))
                .innerJoin(courseEnrollments, eq(batchStudentAssignments.enrollmentId, courseEnrollments.id))
                .where(and(eq(batchStudentAssignments.batchId, batchId), eq(batchStudentAssignments.status, 'ACTIVE')))
                .orderBy(asc(students.fullName)),
            db
                .select()
                .from(studentAttendanceRecords)
                .where(eq(studentAttendanceRecords.batchId, batchId)),
        ]);
        const dateRecordByStudent = new Map();
        const overallByStudent = new Map();
        for (const rec of allBatchAttendance) {
            const stats = overallByStudent.get(rec.studentId) ?? {
                attended: 0,
                total: 0,
            };
            stats.total += 1;
            if (isAttendedStatus(rec.status))
                stats.attended += 1;
            overallByStudent.set(rec.studentId, stats);
            if (rec.attendanceDate === attendanceDate) {
                dateRecordByStudent.set(rec.studentId, rec);
            }
        }
        let presentCount = 0;
        let absentCount = 0;
        let lateCount = 0;
        let excusedCount = 0;
        let markedCount = 0;
        const entries = activeRoster.map((row) => {
            const rec = dateRecordByStudent.get(row.student.id) ?? null;
            const overall = overallByStudent.get(row.student.id) ?? {
                attended: 0,
                total: 0,
            };
            if (rec) {
                markedCount += 1;
                if (rec.status === 'PRESENT')
                    presentCount += 1;
                else if (rec.status === 'ABSENT')
                    absentCount += 1;
                else if (rec.status === 'LATE')
                    lateCount += 1;
                else if (rec.status === 'EXCUSED')
                    excusedCount += 1;
            }
            return {
                studentId: row.student.id,
                studentCode: row.student.studentCode,
                studentName: row.student.fullName,
                enrollmentCode: row.enrollment.enrollmentCode,
                status: rec?.status ?? null,
                remarks: rec?.remarks ?? null,
                markedBy: rec?.markedBy ?? null,
                markedByLabel: rec?.markedBy ? (adminLabels.get(rec.markedBy) ?? null) : null,
                markedAt: rec ? rec.markedAt.toISOString() : null,
                overallAttendancePercent: computePercent(overall.attended, overall.total),
            };
        });
        return {
            batchId: batchRow.id,
            batchCode: batchRow.batchCode,
            batchName: batchRow.batchName,
            attendanceDate,
            summary: {
                totalStudents: entries.length,
                markedCount,
                presentCount,
                absentCount,
                lateCount,
                excusedCount,
                attendancePercent: computePercent(presentCount + lateCount, markedCount),
            },
            entries,
        };
    }
    return {
        async getOverviewKpis({ date, now }) {
            const [batches, todayAttendance, notices] = await Promise.all([
                db.select().from(academicBatches),
                db
                    .select({ status: studentAttendanceRecords.status })
                    .from(studentAttendanceRecords)
                    .where(eq(studentAttendanceRecords.attendanceDate, date)),
                db.select().from(academicNotices),
            ]);
            let activeBatches = 0;
            let upcomingBatches = 0;
            let totalSeatedStudents = 0;
            let totalCapacitySeats = 0;
            for (const b of batches) {
                if (b.status === 'ACTIVE') {
                    activeBatches += 1;
                    totalSeatedStudents += b.enrolledCount;
                    totalCapacitySeats += b.maxCapacity;
                }
                else if (b.status === 'UPCOMING') {
                    upcomingBatches += 1;
                    totalSeatedStudents += b.enrolledCount;
                    totalCapacitySeats += b.maxCapacity;
                }
            }
            const todayMarked = todayAttendance.length;
            const todayPresentOrLate = todayAttendance.filter((a) => isAttendedStatus(a.status)).length;
            let activeNoticesCount = 0;
            let urgentNoticesCount = 0;
            for (const n of notices) {
                if (isNoticeActiveAt(n.publishedAt, n.expiresAt, now)) {
                    activeNoticesCount += 1;
                    if (n.priority === 'URGENT')
                        urgentNoticesCount += 1;
                }
            }
            return {
                date,
                totalBatches: batches.length,
                activeBatches,
                upcomingBatches,
                totalSeatedStudents,
                totalCapacitySeats,
                seatUtilizationPercent: computePercent(totalSeatedStudents, totalCapacitySeats),
                todayAttendanceMarkedCount: todayMarked,
                todayPresentOrLateCount: todayPresentOrLate,
                todayAttendancePercent: computePercent(todayPresentOrLate, todayMarked),
                activeNoticesCount,
                urgentNoticesCount,
            };
        },
        async listBatches(params) {
            const [batchRows, courseTitles, slotRows] = await Promise.all([
                db
                    .select()
                    .from(academicBatches)
                    .orderBy(desc(academicBatches.createdAt)),
                loadCourseTitles(),
                db
                    .select({ batchId: batchTimetableSlots.batchId })
                    .from(batchTimetableSlots),
            ]);
            const slotCountMap = new Map();
            for (const s of slotRows) {
                slotCountMap.set(s.batchId, (slotCountMap.get(s.batchId) ?? 0) + 1);
            }
            const search = params.search?.trim().toLowerCase() ?? '';
            const filtered = batchRows
                .map((row) => ({
                id: row.id,
                batchCode: row.batchCode,
                batchName: row.batchName,
                courseId: row.courseId,
                courseTitle: row.courseId ? (courseTitles.get(row.courseId) ?? null) : null,
                mode: row.mode,
                classroomLabel: row.classroomLabel,
                facultyName: row.facultyName,
                maxCapacity: row.maxCapacity,
                enrolledCount: row.enrolledCount,
                availableSeats: Math.max(0, row.maxCapacity - row.enrolledCount),
                startDate: row.startDate,
                endDate: row.endDate,
                scheduleSummary: row.scheduleSummary,
                status: row.status,
                slotCount: slotCountMap.get(row.id) ?? 0,
                createdAt: row.createdAt.toISOString(),
                updatedAt: row.updatedAt.toISOString(),
            }))
                .filter((b) => {
                if (params.status && b.status !== params.status)
                    return false;
                if (params.mode && b.mode !== params.mode)
                    return false;
                if (params.courseId && b.courseId !== params.courseId)
                    return false;
                if (search) {
                    const hit = b.batchCode.toLowerCase().includes(search) ||
                        b.batchName.toLowerCase().includes(search) ||
                        b.facultyName.toLowerCase().includes(search) ||
                        (b.courseTitle ?? '').toLowerCase().includes(search) ||
                        (b.classroomLabel ?? '').toLowerCase().includes(search);
                    if (!hit)
                        return false;
                }
                return true;
            });
            return paginate(filtered, params.page, params.pageSize);
        },
        async getBatchDetail(batchId) {
            return hydrateBatchDetail(batchId);
        },
        async createBatch(input) {
            const courseTitles = await loadCourseTitles();
            if (input.courseId && !courseTitles.has(input.courseId)) {
                throw new AcademicsRepositoryError(404, 'COURSE_NOT_FOUND', 'Referenced course was not found.');
            }
            const createdBatchId = await db.transaction(async (tx) => {
                const batchCode = input.batchCode ??
                    (await getNextBatchCode(tx, input.now.getUTCFullYear()));
                const [existingCode] = await tx
                    .select({ id: academicBatches.id })
                    .from(academicBatches)
                    .where(eq(academicBatches.batchCode, batchCode))
                    .limit(1);
                if (existingCode) {
                    throw new AcademicsRepositoryError(409, 'BATCH_CODE_CONFLICT', `Batch code ${batchCode} already exists.`);
                }
                const [inserted] = await tx
                    .insert(academicBatches)
                    .values({
                    batchCode,
                    batchName: input.batchName,
                    courseId: input.courseId ?? null,
                    mode: input.mode,
                    classroomLabel: input.classroomLabel ?? null,
                    facultyName: input.facultyName,
                    maxCapacity: input.maxCapacity,
                    enrolledCount: 0,
                    startDate: input.startDate,
                    endDate: input.endDate ?? null,
                    scheduleSummary: input.scheduleSummary ?? null,
                    status: input.status,
                    createdAt: input.now,
                    updatedAt: input.now,
                })
                    .returning();
                const insertedSlots = [];
                if (input.timetableSlots.length > 0) {
                    const rows = await tx
                        .insert(batchTimetableSlots)
                        .values(input.timetableSlots.map((slot) => ({
                        batchId: inserted.id,
                        dayOfWeek: slot.dayOfWeek,
                        startTime: slot.startTime,
                        endTime: slot.endTime,
                        topicOrRoom: slot.topicOrRoom,
                        facultyName: slot.facultyName,
                        createdAt: input.now,
                        updatedAt: input.now,
                    })))
                        .returning();
                    for (const s of rows) {
                        insertedSlots.push({
                            id: s.id,
                            batchId: s.batchId,
                            dayOfWeek: s.dayOfWeek,
                            startTime: s.startTime,
                            endTime: s.endTime,
                            topicOrRoom: s.topicOrRoom,
                            facultyName: s.facultyName,
                        });
                    }
                }
                const detail = {
                    id: inserted.id,
                    batchCode: inserted.batchCode,
                    batchName: inserted.batchName,
                    courseId: inserted.courseId,
                    courseTitle: inserted.courseId
                        ? (courseTitles.get(inserted.courseId) ?? null)
                        : null,
                    mode: inserted.mode,
                    classroomLabel: inserted.classroomLabel,
                    facultyName: inserted.facultyName,
                    maxCapacity: inserted.maxCapacity,
                    enrolledCount: inserted.enrolledCount,
                    availableSeats: inserted.maxCapacity,
                    startDate: inserted.startDate,
                    endDate: inserted.endDate,
                    scheduleSummary: inserted.scheduleSummary,
                    status: inserted.status,
                    slotCount: insertedSlots.length,
                    createdAt: inserted.createdAt.toISOString(),
                    updatedAt: inserted.updatedAt.toISOString(),
                    timetableSlots: sortTimetableSlots(insertedSlots),
                    students: [],
                };
                if (input.onAudit) {
                    await input.onAudit(detail, tx);
                }
                return inserted.id;
            });
            return (await hydrateBatchDetail(createdBatchId));
        },
        async updateBatch(input) {
            const courseTitles = await loadCourseTitles();
            if (input.courseId && !courseTitles.has(input.courseId)) {
                throw new AcademicsRepositoryError(404, 'COURSE_NOT_FOUND', 'Referenced course was not found.');
            }
            await db.transaction(async (tx) => {
                const [existing] = await tx
                    .select()
                    .from(academicBatches)
                    .where(eq(academicBatches.id, input.batchId))
                    .limit(1);
                if (!existing) {
                    throw new AcademicsRepositoryError(404, 'BATCH_NOT_FOUND', 'Academic batch not found.');
                }
                const nextMaxCapacity = input.maxCapacity ?? existing.maxCapacity;
                if (nextMaxCapacity < existing.enrolledCount) {
                    throw new AcademicsRepositoryError(400, 'CAPACITY_BELOW_ENROLLED', `Batch max capacity (${nextMaxCapacity}) cannot be less than currently enrolled students (${existing.enrolledCount}).`);
                }
                const nextStartDate = input.startDate ?? existing.startDate;
                const nextEndDate = input.endDate !== undefined ? input.endDate : existing.endDate;
                if (nextEndDate && nextEndDate < nextStartDate) {
                    throw new AcademicsRepositoryError(400, 'INVALID_DATE_RANGE', 'Batch end date cannot be earlier than start date.');
                }
                const changedFields = [];
                if (input.batchName !== undefined)
                    changedFields.push('batchName');
                if (input.courseId !== undefined)
                    changedFields.push('courseId');
                if (input.mode !== undefined)
                    changedFields.push('mode');
                if (input.classroomLabel !== undefined)
                    changedFields.push('classroomLabel');
                if (input.facultyName !== undefined)
                    changedFields.push('facultyName');
                if (input.maxCapacity !== undefined)
                    changedFields.push('maxCapacity');
                if (input.startDate !== undefined)
                    changedFields.push('startDate');
                if (input.endDate !== undefined)
                    changedFields.push('endDate');
                if (input.scheduleSummary !== undefined)
                    changedFields.push('scheduleSummary');
                if (input.status !== undefined)
                    changedFields.push('status');
                if (input.timetableSlots !== undefined)
                    changedFields.push('timetableSlots');
                const [updated] = await tx
                    .update(academicBatches)
                    .set({
                    batchName: input.batchName ?? existing.batchName,
                    courseId: input.courseId !== undefined ? input.courseId : existing.courseId,
                    mode: input.mode ?? existing.mode,
                    classroomLabel: input.classroomLabel !== undefined
                        ? input.classroomLabel
                        : existing.classroomLabel,
                    facultyName: input.facultyName ?? existing.facultyName,
                    maxCapacity: nextMaxCapacity,
                    startDate: nextStartDate,
                    endDate: nextEndDate,
                    scheduleSummary: input.scheduleSummary !== undefined
                        ? input.scheduleSummary
                        : existing.scheduleSummary,
                    status: input.status ?? existing.status,
                    updatedAt: input.now,
                })
                    .where(eq(academicBatches.id, existing.id))
                    .returning();
                let nextSlotsCount = 0;
                if (input.timetableSlots !== undefined) {
                    await tx
                        .delete(batchTimetableSlots)
                        .where(eq(batchTimetableSlots.batchId, existing.id));
                    if (input.timetableSlots.length > 0) {
                        await tx.insert(batchTimetableSlots).values(input.timetableSlots.map((slot) => ({
                            batchId: existing.id,
                            dayOfWeek: slot.dayOfWeek,
                            startTime: slot.startTime,
                            endTime: slot.endTime,
                            topicOrRoom: slot.topicOrRoom,
                            facultyName: slot.facultyName,
                            createdAt: input.now,
                            updatedAt: input.now,
                        })));
                    }
                    nextSlotsCount = input.timetableSlots.length;
                }
                else {
                    const existingSlots = await tx
                        .select({ id: batchTimetableSlots.id })
                        .from(batchTimetableSlots)
                        .where(eq(batchTimetableSlots.batchId, existing.id));
                    nextSlotsCount = existingSlots.length;
                }
                if (input.onAudit) {
                    const auditBatch = {
                        id: updated.id,
                        batchCode: updated.batchCode,
                        batchName: updated.batchName,
                        courseId: updated.courseId,
                        courseTitle: updated.courseId
                            ? (courseTitles.get(updated.courseId) ?? null)
                            : null,
                        mode: updated.mode,
                        classroomLabel: updated.classroomLabel,
                        facultyName: updated.facultyName,
                        maxCapacity: updated.maxCapacity,
                        enrolledCount: updated.enrolledCount,
                        availableSeats: Math.max(0, updated.maxCapacity - updated.enrolledCount),
                        startDate: updated.startDate,
                        endDate: updated.endDate,
                        scheduleSummary: updated.scheduleSummary,
                        status: updated.status,
                        slotCount: nextSlotsCount,
                        createdAt: updated.createdAt.toISOString(),
                        updatedAt: updated.updatedAt.toISOString(),
                        timetableSlots: [],
                        students: [],
                    };
                    await input.onAudit({
                        batch: auditBatch,
                        previousStatus: existing.status,
                        changedFields,
                    }, tx);
                }
            });
            return (await hydrateBatchDetail(input.batchId));
        },
        async assignOrTransferStudent(input) {
            const txResult = await db.transaction(async (tx) => {
                const [targetBatch] = await tx
                    .select()
                    .from(academicBatches)
                    .where(eq(academicBatches.id, input.batchId))
                    .limit(1);
                if (!targetBatch) {
                    throw new AcademicsRepositoryError(404, 'BATCH_NOT_FOUND', 'Target academic batch not found.');
                }
                if (targetBatch.status === 'COMPLETED' ||
                    targetBatch.status === 'CANCELLED') {
                    throw new AcademicsRepositoryError(400, 'BATCH_NOT_ACCEPTING_STUDENTS', `Cannot assign students to a ${targetBatch.status.toLowerCase()} batch.`);
                }
                const [studentRow] = await tx
                    .select()
                    .from(students)
                    .where(eq(students.id, input.studentId))
                    .limit(1);
                if (!studentRow) {
                    throw new AcademicsRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
                }
                const [enrollmentRow] = await tx
                    .select()
                    .from(courseEnrollments)
                    .where(eq(courseEnrollments.id, input.enrollmentId))
                    .limit(1);
                if (!enrollmentRow) {
                    throw new AcademicsRepositoryError(404, 'ENROLLMENT_NOT_FOUND', 'Course enrollment record not found.');
                }
                if (enrollmentRow.studentId !== studentRow.id) {
                    throw new AcademicsRepositoryError(400, 'ENROLLMENT_STUDENT_MISMATCH', 'Provided enrollment does not belong to the specified student.');
                }
                const existingActive = await tx
                    .select()
                    .from(batchStudentAssignments)
                    .where(and(eq(batchStudentAssignments.enrollmentId, enrollmentRow.id), eq(batchStudentAssignments.status, 'ACTIVE')))
                    .limit(1);
                let previousBatchCode = null;
                if (existingActive[0]) {
                    if (existingActive[0].batchId === targetBatch.id) {
                        throw new AcademicsRepositoryError(409, 'ALREADY_ASSIGNED_TO_BATCH', 'Student enrollment is already actively assigned to this batch.');
                    }
                    const [oldBatch] = await tx
                        .select()
                        .from(academicBatches)
                        .where(eq(academicBatches.id, existingActive[0].batchId))
                        .limit(1);
                    previousBatchCode = oldBatch?.batchCode ?? null;
                    await tx
                        .update(batchStudentAssignments)
                        .set({
                        status: 'TRANSFERRED',
                        transferNote: input.transferNote ??
                            `Transferred to ${targetBatch.batchCode}`,
                        updatedAt: input.now,
                    })
                        .where(eq(batchStudentAssignments.id, existingActive[0].id));
                    await tx
                        .update(academicBatches)
                        .set({
                        enrolledCount: sql `GREATEST(0, ${academicBatches.enrolledCount} - 1)`,
                        updatedAt: input.now,
                    })
                        .where(eq(academicBatches.id, existingActive[0].batchId));
                }
                // Atomic capacity check & increment on target batch
                const [incrementedBatch] = await tx
                    .update(academicBatches)
                    .set({
                    enrolledCount: sql `${academicBatches.enrolledCount} + 1`,
                    updatedAt: input.now,
                })
                    .where(and(eq(academicBatches.id, targetBatch.id), sql `${academicBatches.enrolledCount} < ${academicBatches.maxCapacity}`))
                    .returning();
                if (!incrementedBatch) {
                    throw new AcademicsRepositoryError(409, 'BATCH_CAPACITY_FULL', `Batch ${targetBatch.batchCode} has reached maximum capacity (${targetBatch.maxCapacity}).`);
                }
                const [insertedAssignment] = await tx
                    .insert(batchStudentAssignments)
                    .values({
                    batchId: targetBatch.id,
                    studentId: studentRow.id,
                    enrollmentId: enrollmentRow.id,
                    assignedDate: input.assignedDate,
                    status: 'ACTIVE',
                    transferNote: input.transferNote ?? null,
                    createdAt: input.now,
                    updatedAt: input.now,
                })
                    .returning();
                const assignmentDto = {
                    assignmentId: insertedAssignment.id,
                    batchId: targetBatch.id,
                    studentId: studentRow.id,
                    studentCode: studentRow.studentCode,
                    studentName: studentRow.fullName,
                    studentMobile: studentRow.mobile,
                    enrollmentId: enrollmentRow.id,
                    enrollmentCode: enrollmentRow.enrollmentCode,
                    courseTitle: enrollmentRow.courseTitle,
                    assignedDate: insertedAssignment.assignedDate,
                    status: insertedAssignment.status,
                    transferNote: insertedAssignment.transferNote,
                    attendedSessions: 0,
                    totalSessions: 0,
                    attendancePercent: 0,
                };
                if (input.onAudit) {
                    const auditBatch = {
                        id: incrementedBatch.id,
                        batchCode: incrementedBatch.batchCode,
                        batchName: incrementedBatch.batchName,
                        courseId: incrementedBatch.courseId,
                        courseTitle: null,
                        mode: incrementedBatch.mode,
                        classroomLabel: incrementedBatch.classroomLabel,
                        facultyName: incrementedBatch.facultyName,
                        maxCapacity: incrementedBatch.maxCapacity,
                        enrolledCount: incrementedBatch.enrolledCount,
                        availableSeats: Math.max(0, incrementedBatch.maxCapacity - incrementedBatch.enrolledCount),
                        startDate: incrementedBatch.startDate,
                        endDate: incrementedBatch.endDate,
                        scheduleSummary: incrementedBatch.scheduleSummary,
                        status: incrementedBatch.status,
                        slotCount: 0,
                        createdAt: incrementedBatch.createdAt.toISOString(),
                        updatedAt: incrementedBatch.updatedAt.toISOString(),
                        timetableSlots: [],
                        students: [],
                    };
                    await input.onAudit({
                        batch: auditBatch,
                        assignment: assignmentDto,
                        previousBatchCode,
                    }, tx);
                }
                return {
                    assignmentId: insertedAssignment.id,
                    previousBatchCode,
                };
            });
            const batch = (await hydrateBatchDetail(input.batchId));
            const assignment = batch.students.find((s) => s.assignmentId === txResult.assignmentId);
            return {
                batch,
                assignment,
                transferredFromBatchCode: txResult.previousBatchCode,
            };
        },
        async getBatchAttendanceSheet({ batchId, attendanceDate }) {
            return hydrateAttendanceSheet(batchId, attendanceDate);
        },
        async markBatchAttendance(input) {
            await db.transaction(async (tx) => {
                const [batchRow] = await tx
                    .select()
                    .from(academicBatches)
                    .where(eq(academicBatches.id, input.batchId))
                    .limit(1);
                if (!batchRow) {
                    throw new AcademicsRepositoryError(404, 'BATCH_NOT_FOUND', 'Academic batch not found.');
                }
                const activeAssignments = await tx
                    .select({ studentId: batchStudentAssignments.studentId })
                    .from(batchStudentAssignments)
                    .where(and(eq(batchStudentAssignments.batchId, input.batchId), eq(batchStudentAssignments.status, 'ACTIVE')));
                const activeStudentIds = new Set(activeAssignments.map((a) => a.studentId));
                for (const entry of input.entries) {
                    if (!activeStudentIds.has(entry.studentId)) {
                        throw new AcademicsRepositoryError(400, 'STUDENT_NOT_IN_BATCH', 'One or more students are not actively assigned to this batch.');
                    }
                }
                let presentCount = 0;
                let absentCount = 0;
                let lateCount = 0;
                let excusedCount = 0;
                for (const entry of input.entries) {
                    if (entry.status === 'PRESENT')
                        presentCount += 1;
                    else if (entry.status === 'ABSENT')
                        absentCount += 1;
                    else if (entry.status === 'LATE')
                        lateCount += 1;
                    else if (entry.status === 'EXCUSED')
                        excusedCount += 1;
                    await tx
                        .insert(studentAttendanceRecords)
                        .values({
                        batchId: input.batchId,
                        studentId: entry.studentId,
                        attendanceDate: input.attendanceDate,
                        status: entry.status,
                        remarks: entry.remarks ?? null,
                        markedBy: input.actorUserId,
                        markedAt: input.now,
                    })
                        .onConflictDoUpdate({
                        target: [
                            studentAttendanceRecords.batchId,
                            studentAttendanceRecords.studentId,
                            studentAttendanceRecords.attendanceDate,
                        ],
                        set: {
                            status: entry.status,
                            remarks: entry.remarks ?? null,
                            markedBy: input.actorUserId,
                            markedAt: input.now,
                        },
                    });
                }
                if (input.onAudit) {
                    const auditSheet = {
                        batchId: batchRow.id,
                        batchCode: batchRow.batchCode,
                        batchName: batchRow.batchName,
                        attendanceDate: input.attendanceDate,
                        summary: {
                            totalStudents: activeStudentIds.size,
                            markedCount: input.entries.length,
                            presentCount,
                            absentCount,
                            lateCount,
                            excusedCount,
                            attendancePercent: computePercent(presentCount + lateCount, input.entries.length),
                        },
                        entries: [],
                    };
                    await input.onAudit(auditSheet, tx);
                }
            });
            return (await hydrateAttendanceSheet(input.batchId, input.attendanceDate));
        },
        async listNotices(params) {
            const [noticeRows, adminLabels] = await Promise.all([
                db
                    .select()
                    .from(academicNotices)
                    .orderBy(desc(academicNotices.publishedAt)),
                loadAdminLabels(),
            ]);
            const batchIds = [
                ...new Set(noticeRows
                    .map((n) => n.batchId)
                    .filter((id) => Boolean(id))),
            ];
            const batchMap = new Map();
            if (batchIds.length > 0) {
                const batchRows = await db
                    .select({
                    id: academicBatches.id,
                    batchCode: academicBatches.batchCode,
                    batchName: academicBatches.batchName,
                })
                    .from(academicBatches)
                    .where(inArray(academicBatches.id, batchIds));
                for (const b of batchRows) {
                    batchMap.set(b.id, { code: b.batchCode, name: b.batchName });
                }
            }
            const search = params.search?.trim().toLowerCase() ?? '';
            const filtered = noticeRows
                .map((n) => {
                const b = n.batchId ? batchMap.get(n.batchId) : null;
                return {
                    id: n.id,
                    noticeCode: n.noticeCode,
                    title: n.title,
                    body: n.body,
                    audience: n.audience,
                    batchId: n.batchId,
                    batchCode: b?.code ?? null,
                    batchName: b?.name ?? null,
                    priority: n.priority,
                    publishedAt: n.publishedAt.toISOString(),
                    expiresAt: n.expiresAt ? n.expiresAt.toISOString() : null,
                    isActive: isNoticeActiveAt(n.publishedAt, n.expiresAt, params.now),
                    createdBy: n.createdBy,
                    createdByLabel: n.createdBy ? (adminLabels.get(n.createdBy) ?? null) : null,
                    createdAt: n.createdAt.toISOString(),
                    updatedAt: n.updatedAt.toISOString(),
                };
            })
                .filter((n) => {
                if (params.audience && n.audience !== params.audience)
                    return false;
                if (params.priority && n.priority !== params.priority)
                    return false;
                if (params.batchId && n.batchId !== params.batchId)
                    return false;
                if (params.activeOnly && !n.isActive)
                    return false;
                if (search) {
                    const hit = n.noticeCode.toLowerCase().includes(search) ||
                        n.title.toLowerCase().includes(search) ||
                        n.body.toLowerCase().includes(search);
                    if (!hit)
                        return false;
                }
                return true;
            });
            return paginate(filtered, params.page, params.pageSize);
        },
        async createNotice(input) {
            const adminLabels = await loadAdminLabels();
            const created = await db.transaction(async (tx) => {
                let batchMeta = null;
                if (input.batchId) {
                    const [b] = await tx
                        .select({
                        id: academicBatches.id,
                        batchCode: academicBatches.batchCode,
                        batchName: academicBatches.batchName,
                    })
                        .from(academicBatches)
                        .where(eq(academicBatches.id, input.batchId))
                        .limit(1);
                    if (!b) {
                        throw new AcademicsRepositoryError(404, 'BATCH_NOT_FOUND', 'Referenced academic batch for notice not found.');
                    }
                    batchMeta = { code: b.batchCode, name: b.batchName };
                }
                const noticeCode = await getNextNoticeCode(tx, input.now.getUTCFullYear());
                const [inserted] = await tx
                    .insert(academicNotices)
                    .values({
                    noticeCode,
                    title: input.title,
                    body: input.body,
                    audience: input.audience,
                    batchId: input.batchId ?? null,
                    priority: input.priority,
                    publishedAt: input.publishedAt,
                    expiresAt: input.expiresAt ?? null,
                    createdBy: input.actorUserId,
                    createdAt: input.now,
                    updatedAt: input.now,
                })
                    .returning();
                const dto = {
                    id: inserted.id,
                    noticeCode: inserted.noticeCode,
                    title: inserted.title,
                    body: inserted.body,
                    audience: inserted.audience,
                    batchId: inserted.batchId,
                    batchCode: batchMeta?.code ?? null,
                    batchName: batchMeta?.name ?? null,
                    priority: inserted.priority,
                    publishedAt: inserted.publishedAt.toISOString(),
                    expiresAt: inserted.expiresAt ? inserted.expiresAt.toISOString() : null,
                    isActive: isNoticeActiveAt(inserted.publishedAt, inserted.expiresAt, input.now),
                    createdBy: inserted.createdBy,
                    createdByLabel: inserted.createdBy
                        ? (adminLabels.get(inserted.createdBy) ?? null)
                        : null,
                    createdAt: inserted.createdAt.toISOString(),
                    updatedAt: inserted.updatedAt.toISOString(),
                };
                if (input.onAudit) {
                    await input.onAudit(dto, tx);
                }
                return dto;
            });
            return created;
        },
    };
}
export class InMemoryAcademicsRepository {
    adminLabels = new Map();
    courseTitles = new Map();
    studentsMap = new Map();
    enrollmentsMap = new Map();
    batchesMap = new Map();
    slotsMap = new Map();
    assignmentsMap = new Map();
    attendanceMap = new Map();
    noticesMap = new Map();
    sequenceCounters = new Map();
    seedAdminUser(user) {
        this.adminLabels.set(user.id, user.displayName || user.email);
    }
    seedCourse(course) {
        this.courseTitles.set(course.id, course.name);
    }
    seedStudent(student) {
        this.studentsMap.set(student.id, { ...student });
    }
    seedEnrollment(enrollment) {
        this.enrollmentsMap.set(enrollment.id, { ...enrollment });
    }
    nextSequence(prefix, year) {
        const key = `${prefix}-${year}`;
        const next = (this.sequenceCounters.get(key) ?? 0) + 1;
        this.sequenceCounters.set(key, next);
        return next;
    }
    toBatchSummary(row) {
        const slots = this.slotsMap.get(row.id) ?? [];
        return {
            id: row.id,
            batchCode: row.batchCode,
            batchName: row.batchName,
            courseId: row.courseId,
            courseTitle: row.courseId ? (this.courseTitles.get(row.courseId) ?? null) : null,
            mode: row.mode,
            classroomLabel: row.classroomLabel,
            facultyName: row.facultyName,
            maxCapacity: row.maxCapacity,
            enrolledCount: row.enrolledCount,
            availableSeats: Math.max(0, row.maxCapacity - row.enrolledCount),
            startDate: row.startDate,
            endDate: row.endDate,
            scheduleSummary: row.scheduleSummary,
            status: row.status,
            slotCount: slots.length,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    buildBatchDetail(batchId) {
        const row = this.batchesMap.get(batchId);
        if (!row)
            return null;
        const slots = sortTimetableSlots(this.slotsMap.get(batchId) ?? []);
        const attendanceStats = new Map();
        for (const att of this.attendanceMap.values()) {
            if (att.batchId !== batchId)
                continue;
            const cur = attendanceStats.get(att.studentId) ?? {
                attended: 0,
                total: 0,
            };
            cur.total += 1;
            if (isAttendedStatus(att.status))
                cur.attended += 1;
            attendanceStats.set(att.studentId, cur);
        }
        const roster = Array.from(this.assignmentsMap.values())
            .filter((a) => a.batchId === batchId)
            .map((a) => {
            const student = this.studentsMap.get(a.studentId);
            const enrollment = this.enrollmentsMap.get(a.enrollmentId);
            const stats = attendanceStats.get(a.studentId) ?? {
                attended: 0,
                total: 0,
            };
            return {
                assignmentId: a.id,
                batchId: a.batchId,
                studentId: student.id,
                studentCode: student.studentCode,
                studentName: student.fullName,
                studentMobile: student.mobile,
                enrollmentId: enrollment.id,
                enrollmentCode: enrollment.enrollmentCode,
                courseTitle: enrollment.courseTitle,
                assignedDate: a.assignedDate,
                status: a.status,
                transferNote: a.transferNote,
                attendedSessions: stats.attended,
                totalSessions: stats.total,
                attendancePercent: computePercent(stats.attended, stats.total),
            };
        })
            .sort((a, b) => a.studentName.localeCompare(b.studentName));
        return {
            ...this.toBatchSummary(row),
            timetableSlots: slots,
            students: roster,
        };
    }
    buildAttendanceSheet(batchId, attendanceDate) {
        const batch = this.batchesMap.get(batchId);
        if (!batch)
            return null;
        const overallByStudent = new Map();
        const dateByStudent = new Map();
        for (const att of this.attendanceMap.values()) {
            if (att.batchId !== batchId)
                continue;
            const cur = overallByStudent.get(att.studentId) ?? {
                attended: 0,
                total: 0,
            };
            cur.total += 1;
            if (isAttendedStatus(att.status))
                cur.attended += 1;
            overallByStudent.set(att.studentId, cur);
            if (att.attendanceDate === attendanceDate) {
                dateByStudent.set(att.studentId, att);
            }
        }
        const activeAssignments = Array.from(this.assignmentsMap.values()).filter((a) => a.batchId === batchId && a.status === 'ACTIVE');
        let presentCount = 0;
        let absentCount = 0;
        let lateCount = 0;
        let excusedCount = 0;
        let markedCount = 0;
        const entries = activeAssignments
            .map((a) => {
            const student = this.studentsMap.get(a.studentId);
            const enrollment = this.enrollmentsMap.get(a.enrollmentId);
            const rec = dateByStudent.get(a.studentId) ?? null;
            const overall = overallByStudent.get(a.studentId) ?? {
                attended: 0,
                total: 0,
            };
            if (rec) {
                markedCount += 1;
                if (rec.status === 'PRESENT')
                    presentCount += 1;
                else if (rec.status === 'ABSENT')
                    absentCount += 1;
                else if (rec.status === 'LATE')
                    lateCount += 1;
                else if (rec.status === 'EXCUSED')
                    excusedCount += 1;
            }
            return {
                studentId: student.id,
                studentCode: student.studentCode,
                studentName: student.fullName,
                enrollmentCode: enrollment.enrollmentCode,
                status: rec?.status ?? null,
                remarks: rec?.remarks ?? null,
                markedBy: rec?.markedBy ?? null,
                markedByLabel: rec?.markedBy
                    ? (this.adminLabels.get(rec.markedBy) ?? rec.markedBy)
                    : null,
                markedAt: rec ? rec.markedAt.toISOString() : null,
                overallAttendancePercent: computePercent(overall.attended, overall.total),
            };
        })
            .sort((a, b) => a.studentName.localeCompare(b.studentName));
        return {
            batchId: batch.id,
            batchCode: batch.batchCode,
            batchName: batch.batchName,
            attendanceDate,
            summary: {
                totalStudents: entries.length,
                markedCount,
                presentCount,
                absentCount,
                lateCount,
                excusedCount,
                attendancePercent: computePercent(presentCount + lateCount, markedCount),
            },
            entries,
        };
    }
    async getOverviewKpis({ date, now, }) {
        let activeBatches = 0;
        let upcomingBatches = 0;
        let totalSeatedStudents = 0;
        let totalCapacitySeats = 0;
        for (const b of this.batchesMap.values()) {
            if (b.status === 'ACTIVE') {
                activeBatches += 1;
                totalSeatedStudents += b.enrolledCount;
                totalCapacitySeats += b.maxCapacity;
            }
            else if (b.status === 'UPCOMING') {
                upcomingBatches += 1;
                totalSeatedStudents += b.enrolledCount;
                totalCapacitySeats += b.maxCapacity;
            }
        }
        const todayRecords = Array.from(this.attendanceMap.values()).filter((a) => a.attendanceDate === date);
        const todayPresentOrLate = todayRecords.filter((a) => isAttendedStatus(a.status)).length;
        let activeNoticesCount = 0;
        let urgentNoticesCount = 0;
        for (const n of this.noticesMap.values()) {
            if (isNoticeActiveAt(n.publishedAt, n.expiresAt, now)) {
                activeNoticesCount += 1;
                if (n.priority === 'URGENT')
                    urgentNoticesCount += 1;
            }
        }
        return {
            date,
            totalBatches: this.batchesMap.size,
            activeBatches,
            upcomingBatches,
            totalSeatedStudents,
            totalCapacitySeats,
            seatUtilizationPercent: computePercent(totalSeatedStudents, totalCapacitySeats),
            todayAttendanceMarkedCount: todayRecords.length,
            todayPresentOrLateCount: todayPresentOrLate,
            todayAttendancePercent: computePercent(todayPresentOrLate, todayRecords.length),
            activeNoticesCount,
            urgentNoticesCount,
        };
    }
    async listBatches(params) {
        const search = params.search?.trim().toLowerCase() ?? '';
        const list = Array.from(this.batchesMap.values())
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .map((row) => this.toBatchSummary(row))
            .filter((b) => {
            if (params.status && b.status !== params.status)
                return false;
            if (params.mode && b.mode !== params.mode)
                return false;
            if (params.courseId && b.courseId !== params.courseId)
                return false;
            if (search) {
                const hit = b.batchCode.toLowerCase().includes(search) ||
                    b.batchName.toLowerCase().includes(search) ||
                    b.facultyName.toLowerCase().includes(search) ||
                    (b.courseTitle ?? '').toLowerCase().includes(search) ||
                    (b.classroomLabel ?? '').toLowerCase().includes(search);
                if (!hit)
                    return false;
            }
            return true;
        });
        return paginate(list, params.page, params.pageSize);
    }
    async getBatchDetail(batchId) {
        return this.buildBatchDetail(batchId);
    }
    async createBatch(input) {
        if (input.courseId && !this.courseTitles.has(input.courseId)) {
            throw new AcademicsRepositoryError(404, 'COURSE_NOT_FOUND', 'Referenced course was not found.');
        }
        const batchCode = input.batchCode ??
            generateBatchCode(input.now.getUTCFullYear(), this.nextSequence('BCH', input.now.getUTCFullYear()));
        for (const existing of this.batchesMap.values()) {
            if (existing.batchCode === batchCode) {
                throw new AcademicsRepositoryError(409, 'BATCH_CODE_CONFLICT', `Batch code ${batchCode} already exists.`);
            }
        }
        const id = randomUUID();
        const row = {
            id,
            batchCode,
            batchName: input.batchName,
            courseId: input.courseId ?? null,
            mode: input.mode,
            classroomLabel: input.classroomLabel ?? null,
            facultyName: input.facultyName,
            maxCapacity: input.maxCapacity,
            enrolledCount: 0,
            startDate: input.startDate,
            endDate: input.endDate ?? null,
            scheduleSummary: input.scheduleSummary ?? null,
            status: input.status,
            createdAt: input.now,
            updatedAt: input.now,
        };
        const slots = input.timetableSlots.map((s) => ({
            id: randomUUID(),
            batchId: id,
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime,
            endTime: s.endTime,
            topicOrRoom: s.topicOrRoom,
            facultyName: s.facultyName,
        }));
        this.batchesMap.set(id, row);
        this.slotsMap.set(id, slots);
        const detail = this.buildBatchDetail(id);
        if (input.onAudit) {
            await input.onAudit(detail);
        }
        return detail;
    }
    async updateBatch(input) {
        const existing = this.batchesMap.get(input.batchId);
        if (!existing) {
            throw new AcademicsRepositoryError(404, 'BATCH_NOT_FOUND', 'Academic batch not found.');
        }
        if (input.courseId && !this.courseTitles.has(input.courseId)) {
            throw new AcademicsRepositoryError(404, 'COURSE_NOT_FOUND', 'Referenced course was not found.');
        }
        const nextMaxCapacity = input.maxCapacity ?? existing.maxCapacity;
        if (nextMaxCapacity < existing.enrolledCount) {
            throw new AcademicsRepositoryError(400, 'CAPACITY_BELOW_ENROLLED', `Batch max capacity (${nextMaxCapacity}) cannot be less than currently enrolled students (${existing.enrolledCount}).`);
        }
        const nextStartDate = input.startDate ?? existing.startDate;
        const nextEndDate = input.endDate !== undefined ? input.endDate : existing.endDate;
        if (nextEndDate && nextEndDate < nextStartDate) {
            throw new AcademicsRepositoryError(400, 'INVALID_DATE_RANGE', 'Batch end date cannot be earlier than start date.');
        }
        const previousStatus = existing.status;
        const changedFields = [];
        if (input.batchName !== undefined)
            changedFields.push('batchName');
        if (input.courseId !== undefined)
            changedFields.push('courseId');
        if (input.mode !== undefined)
            changedFields.push('mode');
        if (input.classroomLabel !== undefined)
            changedFields.push('classroomLabel');
        if (input.facultyName !== undefined)
            changedFields.push('facultyName');
        if (input.maxCapacity !== undefined)
            changedFields.push('maxCapacity');
        if (input.startDate !== undefined)
            changedFields.push('startDate');
        if (input.endDate !== undefined)
            changedFields.push('endDate');
        if (input.scheduleSummary !== undefined)
            changedFields.push('scheduleSummary');
        if (input.status !== undefined)
            changedFields.push('status');
        if (input.timetableSlots !== undefined)
            changedFields.push('timetableSlots');
        existing.batchName = input.batchName ?? existing.batchName;
        existing.courseId =
            input.courseId !== undefined ? input.courseId : existing.courseId;
        existing.mode = input.mode ?? existing.mode;
        existing.classroomLabel =
            input.classroomLabel !== undefined
                ? input.classroomLabel
                : existing.classroomLabel;
        existing.facultyName = input.facultyName ?? existing.facultyName;
        existing.maxCapacity = nextMaxCapacity;
        existing.startDate = nextStartDate;
        existing.endDate = nextEndDate;
        existing.scheduleSummary =
            input.scheduleSummary !== undefined
                ? input.scheduleSummary
                : existing.scheduleSummary;
        existing.status = input.status ?? existing.status;
        existing.updatedAt = input.now;
        if (input.timetableSlots !== undefined) {
            this.slotsMap.set(existing.id, input.timetableSlots.map((s) => ({
                id: randomUUID(),
                batchId: existing.id,
                dayOfWeek: s.dayOfWeek,
                startTime: s.startTime,
                endTime: s.endTime,
                topicOrRoom: s.topicOrRoom,
                facultyName: s.facultyName,
            })));
        }
        const detail = this.buildBatchDetail(existing.id);
        if (input.onAudit) {
            await input.onAudit({ batch: detail, previousStatus, changedFields });
        }
        return detail;
    }
    async assignOrTransferStudent(input) {
        const targetBatch = this.batchesMap.get(input.batchId);
        if (!targetBatch) {
            throw new AcademicsRepositoryError(404, 'BATCH_NOT_FOUND', 'Target academic batch not found.');
        }
        if (targetBatch.status === 'COMPLETED' ||
            targetBatch.status === 'CANCELLED') {
            throw new AcademicsRepositoryError(400, 'BATCH_NOT_ACCEPTING_STUDENTS', `Cannot assign students to a ${targetBatch.status.toLowerCase()} batch.`);
        }
        const student = this.studentsMap.get(input.studentId);
        if (!student) {
            throw new AcademicsRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student record not found.');
        }
        const enrollment = this.enrollmentsMap.get(input.enrollmentId);
        if (!enrollment) {
            throw new AcademicsRepositoryError(404, 'ENROLLMENT_NOT_FOUND', 'Course enrollment record not found.');
        }
        if (enrollment.studentId !== student.id) {
            throw new AcademicsRepositoryError(400, 'ENROLLMENT_STUDENT_MISMATCH', 'Provided enrollment does not belong to the specified student.');
        }
        const existingActive = Array.from(this.assignmentsMap.values()).find((a) => a.enrollmentId === enrollment.id && a.status === 'ACTIVE');
        if (existingActive && existingActive.batchId === targetBatch.id) {
            throw new AcademicsRepositoryError(409, 'ALREADY_ASSIGNED_TO_BATCH', 'Student enrollment is already actively assigned to this batch.');
        }
        if (targetBatch.enrolledCount >= targetBatch.maxCapacity) {
            throw new AcademicsRepositoryError(409, 'BATCH_CAPACITY_FULL', `Batch ${targetBatch.batchCode} has reached maximum capacity (${targetBatch.maxCapacity}).`);
        }
        let previousBatchCode = null;
        if (existingActive) {
            const oldBatch = this.batchesMap.get(existingActive.batchId);
            previousBatchCode = oldBatch?.batchCode ?? null;
            existingActive.status = 'TRANSFERRED';
            existingActive.transferNote =
                input.transferNote ?? `Transferred to ${targetBatch.batchCode}`;
            existingActive.updatedAt = input.now;
            if (oldBatch) {
                oldBatch.enrolledCount = Math.max(0, oldBatch.enrolledCount - 1);
                oldBatch.updatedAt = input.now;
            }
        }
        targetBatch.enrolledCount += 1;
        targetBatch.updatedAt = input.now;
        const newAssignmentId = randomUUID();
        this.assignmentsMap.set(newAssignmentId, {
            id: newAssignmentId,
            batchId: targetBatch.id,
            studentId: student.id,
            enrollmentId: enrollment.id,
            assignedDate: input.assignedDate,
            status: 'ACTIVE',
            transferNote: input.transferNote ?? null,
            createdAt: input.now,
            updatedAt: input.now,
        });
        const batch = this.buildBatchDetail(targetBatch.id);
        const assignment = batch.students.find((s) => s.assignmentId === newAssignmentId);
        if (input.onAudit) {
            await input.onAudit({ batch, assignment, previousBatchCode });
        }
        return {
            batch,
            assignment,
            transferredFromBatchCode: previousBatchCode,
        };
    }
    async getBatchAttendanceSheet(params) {
        return this.buildAttendanceSheet(params.batchId, params.attendanceDate);
    }
    async markBatchAttendance(input) {
        const batch = this.batchesMap.get(input.batchId);
        if (!batch) {
            throw new AcademicsRepositoryError(404, 'BATCH_NOT_FOUND', 'Academic batch not found.');
        }
        const activeStudentIds = new Set(Array.from(this.assignmentsMap.values())
            .filter((a) => a.batchId === input.batchId && a.status === 'ACTIVE')
            .map((a) => a.studentId));
        for (const entry of input.entries) {
            if (!activeStudentIds.has(entry.studentId)) {
                throw new AcademicsRepositoryError(400, 'STUDENT_NOT_IN_BATCH', 'One or more students are not actively assigned to this batch.');
            }
        }
        for (const entry of input.entries) {
            const key = `${input.batchId}:${entry.studentId}:${input.attendanceDate}`;
            const existing = this.attendanceMap.get(key);
            this.attendanceMap.set(key, {
                id: existing?.id ?? randomUUID(),
                batchId: input.batchId,
                studentId: entry.studentId,
                attendanceDate: input.attendanceDate,
                status: entry.status,
                remarks: entry.remarks ?? null,
                markedBy: input.actorUserId,
                markedAt: input.now,
            });
        }
        const sheet = this.buildAttendanceSheet(input.batchId, input.attendanceDate);
        if (input.onAudit) {
            await input.onAudit(sheet);
        }
        return sheet;
    }
    async listNotices(params) {
        const search = params.search?.trim().toLowerCase() ?? '';
        const list = Array.from(this.noticesMap.values())
            .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
            .map((n) => {
            const b = n.batchId ? this.batchesMap.get(n.batchId) : null;
            return {
                id: n.id,
                noticeCode: n.noticeCode,
                title: n.title,
                body: n.body,
                audience: n.audience,
                batchId: n.batchId,
                batchCode: b?.batchCode ?? null,
                batchName: b?.batchName ?? null,
                priority: n.priority,
                publishedAt: n.publishedAt.toISOString(),
                expiresAt: n.expiresAt ? n.expiresAt.toISOString() : null,
                isActive: isNoticeActiveAt(n.publishedAt, n.expiresAt, params.now),
                createdBy: n.createdBy,
                createdByLabel: n.createdBy
                    ? (this.adminLabels.get(n.createdBy) ?? n.createdBy)
                    : null,
                createdAt: n.createdAt.toISOString(),
                updatedAt: n.updatedAt.toISOString(),
            };
        })
            .filter((n) => {
            if (params.audience && n.audience !== params.audience)
                return false;
            if (params.priority && n.priority !== params.priority)
                return false;
            if (params.batchId && n.batchId !== params.batchId)
                return false;
            if (params.activeOnly && !n.isActive)
                return false;
            if (search) {
                const hit = n.noticeCode.toLowerCase().includes(search) ||
                    n.title.toLowerCase().includes(search) ||
                    n.body.toLowerCase().includes(search);
                if (!hit)
                    return false;
            }
            return true;
        });
        return paginate(list, params.page, params.pageSize);
    }
    async createNotice(input) {
        let batch = null;
        if (input.batchId) {
            batch = this.batchesMap.get(input.batchId) ?? null;
            if (!batch) {
                throw new AcademicsRepositoryError(404, 'BATCH_NOT_FOUND', 'Referenced academic batch for notice not found.');
            }
        }
        const id = randomUUID();
        const noticeCode = generateNoticeCode(input.now.getUTCFullYear(), this.nextSequence('NTC', input.now.getUTCFullYear()));
        const row = {
            id,
            noticeCode,
            title: input.title,
            body: input.body,
            audience: input.audience,
            batchId: input.batchId ?? null,
            priority: input.priority,
            publishedAt: input.publishedAt,
            expiresAt: input.expiresAt ?? null,
            createdBy: input.actorUserId,
            createdAt: input.now,
            updatedAt: input.now,
        };
        this.noticesMap.set(id, row);
        const dto = {
            id: row.id,
            noticeCode: row.noticeCode,
            title: row.title,
            body: row.body,
            audience: row.audience,
            batchId: row.batchId,
            batchCode: batch?.batchCode ?? null,
            batchName: batch?.batchName ?? null,
            priority: row.priority,
            publishedAt: row.publishedAt.toISOString(),
            expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
            isActive: isNoticeActiveAt(row.publishedAt, row.expiresAt, input.now),
            createdBy: row.createdBy,
            createdByLabel: row.createdBy
                ? (this.adminLabels.get(row.createdBy) ?? row.createdBy)
                : null,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
        if (input.onAudit) {
            await input.onAudit(dto);
        }
        return dto;
    }
}
//# sourceMappingURL=academicsRepository.js.map
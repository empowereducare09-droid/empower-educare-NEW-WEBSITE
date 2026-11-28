import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, like, sql } from 'drizzle-orm';
import { studentAttendanceRecords } from '../db/schema/academics.js';
import { adminUsers } from '../db/schema/admin.js';
import { courses } from '../db/schema/courses.js';
import { courseEnrollments, students, } from '../db/schema/crm.js';
import { studentFeePlans } from '../db/schema/finance.js';
import { lmsAssignments, lmsAssignmentSubmissions, lmsCourseModules, lmsLessonProgress, lmsLessons, lmsStudyMaterials, } from '../db/schema/lms.js';
import { generateAssignmentCode, generateMaterialCode, } from './lmsValidation.js';
/**
 * EMPOWER EDUCARE — PHASE 6.0 STUDENT LMS REPOSITORY
 *
 * Implements both Drizzle PostgreSQL persistence and a deterministic in-memory
 * repository with full interface parity for automated testing without a live DB.
 *
 * Key invariants enforced in both Drizzle and In-Memory implementations:
 * - Course-enrolment & digital-access validation (`digital_access_granted` &
 *   `digital_access_status = 'ACTIVE'` & unexpired `access_valid_until`) before
 *   exposing course curriculum, lessons, view-only materials, progress updates,
 *   or assignment submissions to students.
 * - Only published modules/lessons/assignments and active study materials are
 *   surfaced in the Student Portal.
 * - Grading enforces `marks_awarded <= assignment.max_marks`.
 * - Upsert on `(student_id, lesson_id)` calculates live completion percentages
 *   against published lessons in the course.
 */
export class LmsRepositoryError extends Error {
    statusCode;
    code;
    constructor(statusCode, code, message) {
        super(message);
        this.name = 'LmsRepositoryError';
        this.statusCode = statusCode;
        this.code = code;
    }
}
function isPgUniqueViolation(err) {
    if (!err || typeof err !== 'object')
        return false;
    const record = err;
    return record.code === '23505' || record.cause?.code === '23505';
}
function computePercent(numerator, denominator) {
    if (denominator <= 0)
        return 0;
    return Math.min(100, Math.round((numerator / denominator) * 100));
}
function isDigitalAccessActive(digitalAccessStatus, accessValidUntil, now, digitalAccessGrantedFlag) {
    if (digitalAccessGrantedFlag === false)
        return false;
    if (digitalAccessStatus !== 'ACTIVE')
        return false;
    if (accessValidUntil && accessValidUntil.getTime() < now.getTime()) {
        return false;
    }
    return true;
}
function parseCodeSeq(code, prefix) {
    const suffix = code.slice(prefix.length);
    const num = Number.parseInt(suffix, 10);
    return Number.isFinite(num) && num > 0 ? num : 0;
}
// =============================================================================
// DRIZZLE POSTGRESQL IMPLEMENTATION
// =============================================================================
function requireRow(row, label) {
    if (!row) {
        throw new Error(`Expected database row for ${label}, received empty result.`);
    }
    return row;
}
export function createDrizzleLmsRepository(db) {
    async function nextMaterialCodeTx(tx, year) {
        const prefix = `MAT-${year}-`;
        const rows = await tx
            .select({ code: lmsStudyMaterials.materialCode })
            .from(lmsStudyMaterials)
            .where(like(lmsStudyMaterials.materialCode, `${prefix}%`));
        let maxSeq = 0;
        for (const r of rows) {
            maxSeq = Math.max(maxSeq, parseCodeSeq(r.code, prefix));
        }
        return generateMaterialCode(year, maxSeq + 1);
    }
    async function nextAssignmentCodeTx(tx, year) {
        const prefix = `ASN-${year}-`;
        const rows = await tx
            .select({ code: lmsAssignments.assignmentCode })
            .from(lmsAssignments)
            .where(like(lmsAssignments.assignmentCode, `${prefix}%`));
        let maxSeq = 0;
        for (const r of rows) {
            maxSeq = Math.max(maxSeq, parseCodeSeq(r.code, prefix));
        }
        return generateAssignmentCode(year, maxSeq + 1);
    }
    async function assertActiveStudentEnrollment(executor, studentId, courseId, now) {
        const enrollmentRows = await executor
            .select()
            .from(courseEnrollments)
            .where(and(eq(courseEnrollments.studentId, studentId), eq(courseEnrollments.courseId, courseId)))
            .orderBy(desc(courseEnrollments.createdAt));
        const active = enrollmentRows.find((e) => isDigitalAccessActive(e.digitalAccessStatus, e.accessValidUntil, now));
        if (!active) {
            throw new LmsRepositoryError(403, 'DIGITAL_ACCESS_LOCKED', 'Active digital course access is required to view or interact with this LMS course.');
        }
        return active;
    }
    function mapLessonRow(row) {
        return {
            id: row.id,
            moduleId: row.moduleId,
            courseId: row.courseId,
            lessonNumber: row.lessonNumber,
            title: row.title,
            contentType: row.contentType,
            summary: row.summary,
            bodyMarkdown: row.bodyMarkdown,
            videoEmbedUrl: row.videoEmbedUrl,
            durationMinutes: row.durationMinutes,
            isPreview: row.isPreview,
            isPublished: row.isPublished,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async function mapSubmissionDto(executor, submissionRow) {
        const [assignmentRow] = await executor
            .select()
            .from(lmsAssignments)
            .where(eq(lmsAssignments.id, submissionRow.assignmentId))
            .limit(1);
        const [courseRow] = assignmentRow
            ? await executor
                .select()
                .from(courses)
                .where(eq(courses.id, assignmentRow.courseId))
                .limit(1)
            : [undefined];
        const [studentRow] = await executor
            .select()
            .from(students)
            .where(eq(students.id, submissionRow.studentId))
            .limit(1);
        const [enrollmentRow] = await executor
            .select()
            .from(courseEnrollments)
            .where(eq(courseEnrollments.id, submissionRow.enrollmentId))
            .limit(1);
        const [graderRow] = submissionRow.gradedBy
            ? await executor
                .select()
                .from(adminUsers)
                .where(eq(adminUsers.id, submissionRow.gradedBy))
                .limit(1)
            : [undefined];
        const maxMarks = assignmentRow?.maxMarks ?? 100;
        const passingMarks = assignmentRow?.passingMarks ?? 0;
        const passed = submissionRow.status === 'GRADED' && submissionRow.marksAwarded !== null
            ? submissionRow.marksAwarded >= passingMarks
            : null;
        return {
            id: submissionRow.id,
            assignmentId: submissionRow.assignmentId,
            assignmentCode: assignmentRow?.assignmentCode ?? 'UNKNOWN',
            assignmentTitle: assignmentRow?.title ?? 'Assignment',
            courseId: assignmentRow?.courseId ?? '',
            courseCode: courseRow?.courseCode ?? '',
            courseTitle: courseRow?.name ?? 'Course',
            maxMarks,
            passingMarks,
            studentId: submissionRow.studentId,
            studentCode: studentRow?.studentCode ?? '',
            studentName: studentRow?.fullName ?? 'Student',
            enrollmentId: submissionRow.enrollmentId,
            enrollmentCode: enrollmentRow?.enrollmentCode ?? '',
            submissionText: submissionRow.submissionText,
            attachmentRef: submissionRow.attachmentRef,
            status: submissionRow.status,
            marksAwarded: submissionRow.marksAwarded,
            passed,
            facultyFeedback: submissionRow.facultyFeedback,
            gradedBy: submissionRow.gradedBy,
            gradedByLabel: graderRow
                ? graderRow.displayName || graderRow.email
                : null,
            submittedAt: submissionRow.submittedAt.toISOString(),
            gradedAt: submissionRow.gradedAt
                ? submissionRow.gradedAt.toISOString()
                : null,
            updatedAt: submissionRow.updatedAt.toISOString(),
        };
    }
    return {
        async findStudentById(studentId) {
            const [row] = await db
                .select()
                .from(students)
                .where(eq(students.id, studentId))
                .limit(1);
            if (!row)
                return null;
            return {
                studentId: row.id,
                studentCode: row.studentCode,
                fullName: row.fullName,
                email: row.email,
                mobile: row.mobile,
            };
        },
        async findStudentByEmail(email) {
            const normalized = email.trim().toLowerCase();
            const [row] = await db
                .select()
                .from(students)
                .where(sql `lower(${students.email}) = ${normalized}`)
                .limit(1);
            if (!row)
                return null;
            return {
                studentId: row.id,
                studentCode: row.studentCode,
                fullName: row.fullName,
                email: row.email,
                mobile: row.mobile,
            };
        },
        async findStudentByCode(studentCode) {
            const normalized = studentCode.trim().toUpperCase();
            const [row] = await db
                .select()
                .from(students)
                .where(sql `upper(${students.studentCode}) = ${normalized}`)
                .limit(1);
            if (!row)
                return null;
            return {
                studentId: row.id,
                studentCode: row.studentCode,
                fullName: row.fullName,
                email: row.email,
                mobile: row.mobile,
            };
        },
        async listAdminLmsCourses({ page, pageSize, search }) {
            const allCourses = await db
                .select({
                id: courses.id,
                courseCode: courses.courseCode,
                slug: courses.slug,
                title: courses.name,
            })
                .from(courses)
                .orderBy(asc(courses.displayOrder), asc(courses.name));
            const searchLower = search?.trim().toLowerCase();
            const filteredCourses = searchLower
                ? allCourses.filter((c) => c.title.toLowerCase().includes(searchLower) ||
                    c.courseCode.toLowerCase().includes(searchLower) ||
                    c.slug.toLowerCase().includes(searchLower))
                : allCourses;
            const total = filteredCourses.length;
            const offset = (page - 1) * pageSize;
            const pageCourses = filteredCourses.slice(offset, offset + pageSize);
            const courseIds = pageCourses.map((c) => c.id);
            if (courseIds.length === 0) {
                return { items: [], total, page, pageSize };
            }
            const [modulesRows, lessonsRows, materialsRows, assignmentsRows, enrollmentsRows] = await Promise.all([
                db
                    .select()
                    .from(lmsCourseModules)
                    .where(inArray(lmsCourseModules.courseId, courseIds)),
                db
                    .select()
                    .from(lmsLessons)
                    .where(inArray(lmsLessons.courseId, courseIds)),
                db
                    .select()
                    .from(lmsStudyMaterials)
                    .where(inArray(lmsStudyMaterials.courseId, courseIds)),
                db
                    .select()
                    .from(lmsAssignments)
                    .where(inArray(lmsAssignments.courseId, courseIds)),
                db
                    .select()
                    .from(courseEnrollments)
                    .where(inArray(courseEnrollments.courseId, courseIds)),
            ]);
            const assignmentIds = assignmentsRows.map((a) => a.id);
            const submissionsRows = assignmentIds.length > 0
                ? await db
                    .select()
                    .from(lmsAssignmentSubmissions)
                    .where(inArray(lmsAssignmentSubmissions.assignmentId, assignmentIds))
                : [];
            const assignmentToCourse = new Map(assignmentsRows.map((a) => [a.id, a.courseId]));
            const items = pageCourses.map((c) => {
                const cMods = modulesRows.filter((m) => m.courseId === c.id);
                const cLessons = lessonsRows.filter((l) => l.courseId === c.id);
                const cMats = materialsRows.filter((m) => m.courseId === c.id && m.isActive);
                const cAssigns = assignmentsRows.filter((a) => a.courseId === c.id);
                const cPendingSubs = submissionsRows.filter((s) => assignmentToCourse.get(s.assignmentId) === c.id &&
                    (s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW'));
                const activeLearners = new Set(enrollmentsRows
                    .filter((e) => e.courseId === c.id && e.digitalAccessStatus === 'ACTIVE')
                    .map((e) => e.studentId));
                return {
                    courseId: c.id,
                    courseCode: c.courseCode,
                    courseSlug: c.slug,
                    courseTitle: c.title,
                    moduleCount: cMods.length,
                    publishedModuleCount: cMods.filter((m) => m.isPublished).length,
                    lessonCount: cLessons.length,
                    publishedLessonCount: cLessons.filter((l) => l.isPublished).length,
                    materialCount: cMats.length,
                    assignmentCount: cAssigns.length,
                    pendingSubmissionsCount: cPendingSubs.length,
                    activeLearnersCount: activeLearners.size,
                };
            });
            return { items, total, page, pageSize };
        },
        async getAdminCourseCurriculum(courseId) {
            const [courseRow] = await db
                .select({
                id: courses.id,
                courseCode: courses.courseCode,
                slug: courses.slug,
                title: courses.name,
            })
                .from(courses)
                .where(eq(courses.id, courseId))
                .limit(1);
            if (!courseRow)
                return null;
            const [modulesRows, lessonsRows, materialsRows, assignmentsRows] = await Promise.all([
                db
                    .select()
                    .from(lmsCourseModules)
                    .where(eq(lmsCourseModules.courseId, courseId))
                    .orderBy(asc(lmsCourseModules.moduleNumber)),
                db
                    .select()
                    .from(lmsLessons)
                    .where(eq(lmsLessons.courseId, courseId))
                    .orderBy(asc(lmsLessons.lessonNumber)),
                db
                    .select()
                    .from(lmsStudyMaterials)
                    .where(eq(lmsStudyMaterials.courseId, courseId))
                    .orderBy(desc(lmsStudyMaterials.createdAt)),
                db
                    .select()
                    .from(lmsAssignments)
                    .where(eq(lmsAssignments.courseId, courseId))
                    .orderBy(desc(lmsAssignments.createdAt)),
            ]);
            const moduleTitleById = new Map(modulesRows.map((m) => [m.id, m.title]));
            const assignmentIds = assignmentsRows.map((a) => a.id);
            const submissionsRows = assignmentIds.length > 0
                ? await db
                    .select()
                    .from(lmsAssignmentSubmissions)
                    .where(inArray(lmsAssignmentSubmissions.assignmentId, assignmentIds))
                : [];
            const modulesDto = modulesRows.map((m) => ({
                id: m.id,
                courseId: m.courseId,
                moduleNumber: m.moduleNumber,
                title: m.title,
                description: m.description,
                isPublished: m.isPublished,
                createdAt: m.createdAt.toISOString(),
                updatedAt: m.updatedAt.toISOString(),
                lessons: lessonsRows
                    .filter((l) => l.moduleId === m.id)
                    .sort((a, b) => a.lessonNumber - b.lessonNumber)
                    .map(mapLessonRow),
            }));
            const materialsDto = materialsRows.map((mat) => ({
                id: mat.id,
                materialCode: mat.materialCode,
                courseId: mat.courseId,
                moduleId: mat.moduleId,
                moduleTitle: mat.moduleId
                    ? (moduleTitleById.get(mat.moduleId) ?? null)
                    : null,
                title: mat.title,
                resourceType: mat.resourceType,
                viewOnlyUrl: mat.viewOnlyUrl,
                versionLabel: mat.versionLabel,
                isActive: mat.isActive,
                createdAt: mat.createdAt.toISOString(),
                updatedAt: mat.updatedAt.toISOString(),
            }));
            const assignmentsDto = assignmentsRows.map((asn) => {
                const subs = submissionsRows.filter((s) => s.assignmentId === asn.id);
                return {
                    id: asn.id,
                    assignmentCode: asn.assignmentCode,
                    courseId: asn.courseId,
                    moduleId: asn.moduleId,
                    moduleTitle: asn.moduleId
                        ? (moduleTitleById.get(asn.moduleId) ?? null)
                        : null,
                    title: asn.title,
                    instructions: asn.instructions,
                    maxMarks: asn.maxMarks,
                    passingMarks: asn.passingMarks,
                    dueDaysFromEnrolment: asn.dueDaysFromEnrolment,
                    isPublished: asn.isPublished,
                    submissionCount: subs.length,
                    pendingReviewCount: subs.filter((s) => s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW').length,
                    createdAt: asn.createdAt.toISOString(),
                    updatedAt: asn.updatedAt.toISOString(),
                };
            });
            return {
                courseId: courseRow.id,
                courseCode: courseRow.courseCode,
                courseSlug: courseRow.slug,
                courseTitle: courseRow.title,
                modules: modulesDto,
                studyMaterials: materialsDto,
                assignments: assignmentsDto,
            };
        },
        async createModule(input) {
            return db.transaction(async (tx) => {
                const [courseRow] = await tx
                    .select({ id: courses.id, courseCode: courses.courseCode })
                    .from(courses)
                    .where(eq(courses.id, input.courseId))
                    .limit(1);
                if (!courseRow) {
                    throw new LmsRepositoryError(404, 'COURSE_NOT_FOUND', 'Target course does not exist.');
                }
                try {
                    const [insertedRow] = await tx
                        .insert(lmsCourseModules)
                        .values({
                        courseId: input.courseId,
                        moduleNumber: input.moduleNumber,
                        title: input.title,
                        description: input.description ?? null,
                        isPublished: input.isPublished,
                        createdAt: input.now,
                        updatedAt: input.now,
                    })
                        .returning();
                    const inserted = requireRow(insertedRow, 'lms_course_modules insert');
                    const dto = {
                        id: inserted.id,
                        courseId: inserted.courseId,
                        moduleNumber: inserted.moduleNumber,
                        title: inserted.title,
                        description: inserted.description,
                        isPublished: inserted.isPublished,
                        createdAt: inserted.createdAt.toISOString(),
                        updatedAt: inserted.updatedAt.toISOString(),
                        lessons: [],
                    };
                    if (input.onAudit) {
                        await input.onAudit({ module: dto, courseCode: courseRow.courseCode }, tx);
                    }
                    return dto;
                }
                catch (err) {
                    if (isPgUniqueViolation(err)) {
                        throw new LmsRepositoryError(409, 'MODULE_NUMBER_EXISTS', `Module #${input.moduleNumber} already exists for this course.`);
                    }
                    throw err;
                }
            });
        },
        async updateModule(input) {
            return db.transaction(async (tx) => {
                const [existing] = await tx
                    .select()
                    .from(lmsCourseModules)
                    .where(eq(lmsCourseModules.id, input.moduleId))
                    .limit(1);
                if (!existing) {
                    throw new LmsRepositoryError(404, 'MODULE_NOT_FOUND', 'LMS course module not found.');
                }
                try {
                    const [updatedRow] = await tx
                        .update(lmsCourseModules)
                        .set({
                        moduleNumber: input.moduleNumber ?? existing.moduleNumber,
                        title: input.title ?? existing.title,
                        description: input.description !== undefined
                            ? input.description
                            : existing.description,
                        isPublished: input.isPublished !== undefined
                            ? input.isPublished
                            : existing.isPublished,
                        updatedAt: input.now,
                    })
                        .where(eq(lmsCourseModules.id, input.moduleId))
                        .returning();
                    const updated = requireRow(updatedRow, 'lms_course_modules update');
                    const lessonsRows = await tx
                        .select()
                        .from(lmsLessons)
                        .where(eq(lmsLessons.moduleId, updated.id))
                        .orderBy(asc(lmsLessons.lessonNumber));
                    return {
                        id: updated.id,
                        courseId: updated.courseId,
                        moduleNumber: updated.moduleNumber,
                        title: updated.title,
                        description: updated.description,
                        isPublished: updated.isPublished,
                        createdAt: updated.createdAt.toISOString(),
                        updatedAt: updated.updatedAt.toISOString(),
                        lessons: lessonsRows.map(mapLessonRow),
                    };
                }
                catch (err) {
                    if (isPgUniqueViolation(err)) {
                        throw new LmsRepositoryError(409, 'MODULE_NUMBER_EXISTS', `Module #${input.moduleNumber} already exists for this course.`);
                    }
                    throw err;
                }
            });
        },
        async createLesson(input) {
            return db.transaction(async (tx) => {
                const [moduleRow] = await tx
                    .select()
                    .from(lmsCourseModules)
                    .where(eq(lmsCourseModules.id, input.moduleId))
                    .limit(1);
                if (!moduleRow) {
                    throw new LmsRepositoryError(404, 'MODULE_NOT_FOUND', 'Target LMS module not found.');
                }
                try {
                    const [insertedRow] = await tx
                        .insert(lmsLessons)
                        .values({
                        moduleId: moduleRow.id,
                        courseId: moduleRow.courseId,
                        lessonNumber: input.lessonNumber,
                        title: input.title,
                        contentType: input.contentType,
                        summary: input.summary ?? null,
                        bodyMarkdown: input.bodyMarkdown ?? null,
                        videoEmbedUrl: input.videoEmbedUrl ?? null,
                        durationMinutes: input.durationMinutes,
                        isPreview: input.isPreview,
                        isPublished: input.isPublished,
                        createdAt: input.now,
                        updatedAt: input.now,
                    })
                        .returning();
                    const inserted = requireRow(insertedRow, 'lms_lessons insert');
                    const dto = mapLessonRow(inserted);
                    if (input.onAudit && dto.isPublished) {
                        await input.onAudit(dto, tx);
                    }
                    return dto;
                }
                catch (err) {
                    if (isPgUniqueViolation(err)) {
                        throw new LmsRepositoryError(409, 'LESSON_NUMBER_EXISTS', `Lesson #${input.lessonNumber} already exists in this module.`);
                    }
                    throw err;
                }
            });
        },
        async updateLesson(input) {
            return db.transaction(async (tx) => {
                const [existing] = await tx
                    .select()
                    .from(lmsLessons)
                    .where(eq(lmsLessons.id, input.lessonId))
                    .limit(1);
                if (!existing) {
                    throw new LmsRepositoryError(404, 'LESSON_NOT_FOUND', 'LMS lesson not found.');
                }
                const nextContentType = input.contentType ?? existing.contentType;
                const nextIsPublished = input.isPublished !== undefined
                    ? input.isPublished
                    : existing.isPublished;
                const nextVideoEmbedUrl = input.videoEmbedUrl !== undefined
                    ? input.videoEmbedUrl
                    : existing.videoEmbedUrl;
                if (nextContentType === 'VIDEO' &&
                    nextIsPublished &&
                    !nextVideoEmbedUrl) {
                    throw new LmsRepositoryError(400, 'VIDEO_EMBED_REQUIRED', 'Published VIDEO lessons must provide a valid HTTPS videoEmbedUrl.');
                }
                try {
                    const [updatedRow] = await tx
                        .update(lmsLessons)
                        .set({
                        lessonNumber: input.lessonNumber ?? existing.lessonNumber,
                        title: input.title ?? existing.title,
                        contentType: nextContentType,
                        summary: input.summary !== undefined ? input.summary : existing.summary,
                        bodyMarkdown: input.bodyMarkdown !== undefined
                            ? input.bodyMarkdown
                            : existing.bodyMarkdown,
                        videoEmbedUrl: nextVideoEmbedUrl,
                        durationMinutes: input.durationMinutes ?? existing.durationMinutes,
                        isPreview: input.isPreview !== undefined
                            ? input.isPreview
                            : existing.isPreview,
                        isPublished: nextIsPublished,
                        updatedAt: input.now,
                    })
                        .where(eq(lmsLessons.id, input.lessonId))
                        .returning();
                    const updated = requireRow(updatedRow, 'lms_lessons update');
                    const dto = mapLessonRow(updated);
                    if (input.onAudit && dto.isPublished) {
                        await input.onAudit(dto, tx);
                    }
                    return dto;
                }
                catch (err) {
                    if (isPgUniqueViolation(err)) {
                        throw new LmsRepositoryError(409, 'LESSON_NUMBER_EXISTS', `Lesson #${input.lessonNumber} already exists in this module.`);
                    }
                    throw err;
                }
            });
        },
        async createStudyMaterial(input) {
            return db.transaction(async (tx) => {
                const [courseRow] = await tx
                    .select({ id: courses.id })
                    .from(courses)
                    .where(eq(courses.id, input.courseId))
                    .limit(1);
                if (!courseRow) {
                    throw new LmsRepositoryError(404, 'COURSE_NOT_FOUND', 'Target course does not exist.');
                }
                let moduleTitle = null;
                if (input.moduleId) {
                    const [modRow] = await tx
                        .select()
                        .from(lmsCourseModules)
                        .where(and(eq(lmsCourseModules.id, input.moduleId), eq(lmsCourseModules.courseId, input.courseId)))
                        .limit(1);
                    if (!modRow) {
                        throw new LmsRepositoryError(400, 'INVALID_MODULE_FOR_COURSE', 'Specified module does not belong to this course.');
                    }
                    moduleTitle = modRow.title;
                }
                const materialCode = input.materialCode ??
                    (await nextMaterialCodeTx(tx, input.now.getUTCFullYear()));
                try {
                    const [insertedRow] = await tx
                        .insert(lmsStudyMaterials)
                        .values({
                        materialCode,
                        courseId: input.courseId,
                        moduleId: input.moduleId ?? null,
                        title: input.title,
                        resourceType: input.resourceType,
                        viewOnlyUrl: input.viewOnlyUrl,
                        versionLabel: input.versionLabel,
                        isActive: input.isActive,
                        createdAt: input.now,
                        updatedAt: input.now,
                    })
                        .returning();
                    const inserted = requireRow(insertedRow, 'lms_study_materials insert');
                    const dto = {
                        id: inserted.id,
                        materialCode: inserted.materialCode,
                        courseId: inserted.courseId,
                        moduleId: inserted.moduleId,
                        moduleTitle,
                        title: inserted.title,
                        resourceType: inserted.resourceType,
                        viewOnlyUrl: inserted.viewOnlyUrl,
                        versionLabel: inserted.versionLabel,
                        isActive: inserted.isActive,
                        createdAt: inserted.createdAt.toISOString(),
                        updatedAt: inserted.updatedAt.toISOString(),
                    };
                    if (input.onAudit) {
                        await input.onAudit(dto, tx);
                    }
                    return dto;
                }
                catch (err) {
                    if (isPgUniqueViolation(err)) {
                        throw new LmsRepositoryError(409, 'MATERIAL_CODE_EXISTS', `Study material code ${materialCode} already exists.`);
                    }
                    throw err;
                }
            });
        },
        async updateStudyMaterial(input) {
            return db.transaction(async (tx) => {
                const [existing] = await tx
                    .select()
                    .from(lmsStudyMaterials)
                    .where(eq(lmsStudyMaterials.id, input.materialId))
                    .limit(1);
                if (!existing) {
                    throw new LmsRepositoryError(404, 'MATERIAL_NOT_FOUND', 'Study material not found.');
                }
                const nextModuleId = input.moduleId !== undefined ? input.moduleId : existing.moduleId;
                let moduleTitle = null;
                if (nextModuleId) {
                    const [modRow] = await tx
                        .select()
                        .from(lmsCourseModules)
                        .where(and(eq(lmsCourseModules.id, nextModuleId), eq(lmsCourseModules.courseId, existing.courseId)))
                        .limit(1);
                    if (!modRow) {
                        throw new LmsRepositoryError(400, 'INVALID_MODULE_FOR_COURSE', 'Specified module does not belong to this course.');
                    }
                    moduleTitle = modRow.title;
                }
                const [updatedRow] = await tx
                    .update(lmsStudyMaterials)
                    .set({
                    moduleId: nextModuleId,
                    title: input.title ?? existing.title,
                    resourceType: input.resourceType ?? existing.resourceType,
                    viewOnlyUrl: input.viewOnlyUrl ?? existing.viewOnlyUrl,
                    versionLabel: input.versionLabel ?? existing.versionLabel,
                    isActive: input.isActive !== undefined ? input.isActive : existing.isActive,
                    updatedAt: input.now,
                })
                    .where(eq(lmsStudyMaterials.id, input.materialId))
                    .returning();
                const updated = requireRow(updatedRow, 'lms_study_materials update');
                const dto = {
                    id: updated.id,
                    materialCode: updated.materialCode,
                    courseId: updated.courseId,
                    moduleId: updated.moduleId,
                    moduleTitle,
                    title: updated.title,
                    resourceType: updated.resourceType,
                    viewOnlyUrl: updated.viewOnlyUrl,
                    versionLabel: updated.versionLabel,
                    isActive: updated.isActive,
                    createdAt: updated.createdAt.toISOString(),
                    updatedAt: updated.updatedAt.toISOString(),
                };
                if (input.onAudit && dto.isActive) {
                    await input.onAudit(dto, tx);
                }
                return dto;
            });
        },
        async createAssignment(input) {
            return db.transaction(async (tx) => {
                const [courseRow] = await tx
                    .select({ id: courses.id })
                    .from(courses)
                    .where(eq(courses.id, input.courseId))
                    .limit(1);
                if (!courseRow) {
                    throw new LmsRepositoryError(404, 'COURSE_NOT_FOUND', 'Target course does not exist.');
                }
                let moduleTitle = null;
                if (input.moduleId) {
                    const [modRow] = await tx
                        .select()
                        .from(lmsCourseModules)
                        .where(and(eq(lmsCourseModules.id, input.moduleId), eq(lmsCourseModules.courseId, input.courseId)))
                        .limit(1);
                    if (!modRow) {
                        throw new LmsRepositoryError(400, 'INVALID_MODULE_FOR_COURSE', 'Specified module does not belong to this course.');
                    }
                    moduleTitle = modRow.title;
                }
                const assignmentCode = input.assignmentCode ??
                    (await nextAssignmentCodeTx(tx, input.now.getUTCFullYear()));
                try {
                    const [insertedRow] = await tx
                        .insert(lmsAssignments)
                        .values({
                        assignmentCode,
                        courseId: input.courseId,
                        moduleId: input.moduleId ?? null,
                        title: input.title,
                        instructions: input.instructions,
                        maxMarks: input.maxMarks,
                        passingMarks: input.passingMarks,
                        dueDaysFromEnrolment: input.dueDaysFromEnrolment ?? null,
                        isPublished: input.isPublished,
                        createdAt: input.now,
                        updatedAt: input.now,
                    })
                        .returning();
                    const inserted = requireRow(insertedRow, 'lms_assignments insert');
                    return {
                        id: inserted.id,
                        assignmentCode: inserted.assignmentCode,
                        courseId: inserted.courseId,
                        moduleId: inserted.moduleId,
                        moduleTitle,
                        title: inserted.title,
                        instructions: inserted.instructions,
                        maxMarks: inserted.maxMarks,
                        passingMarks: inserted.passingMarks,
                        dueDaysFromEnrolment: inserted.dueDaysFromEnrolment,
                        isPublished: inserted.isPublished,
                        submissionCount: 0,
                        pendingReviewCount: 0,
                        createdAt: inserted.createdAt.toISOString(),
                        updatedAt: inserted.updatedAt.toISOString(),
                    };
                }
                catch (err) {
                    if (isPgUniqueViolation(err)) {
                        throw new LmsRepositoryError(409, 'ASSIGNMENT_CODE_EXISTS', `Assignment code ${assignmentCode} already exists.`);
                    }
                    throw err;
                }
            });
        },
        async updateAssignment(input) {
            return db.transaction(async (tx) => {
                const [existing] = await tx
                    .select()
                    .from(lmsAssignments)
                    .where(eq(lmsAssignments.id, input.assignmentId))
                    .limit(1);
                if (!existing) {
                    throw new LmsRepositoryError(404, 'ASSIGNMENT_NOT_FOUND', 'LMS assignment not found.');
                }
                const nextMaxMarks = input.maxMarks ?? existing.maxMarks;
                const nextPassingMarks = input.passingMarks ?? existing.passingMarks;
                if (nextPassingMarks > nextMaxMarks) {
                    throw new LmsRepositoryError(400, 'INVALID_MARKS_RANGE', 'passingMarks cannot exceed maxMarks.');
                }
                const nextModuleId = input.moduleId !== undefined ? input.moduleId : existing.moduleId;
                let moduleTitle = null;
                if (nextModuleId) {
                    const [modRow] = await tx
                        .select()
                        .from(lmsCourseModules)
                        .where(and(eq(lmsCourseModules.id, nextModuleId), eq(lmsCourseModules.courseId, existing.courseId)))
                        .limit(1);
                    if (!modRow) {
                        throw new LmsRepositoryError(400, 'INVALID_MODULE_FOR_COURSE', 'Specified module does not belong to this course.');
                    }
                    moduleTitle = modRow.title;
                }
                const [updatedRow] = await tx
                    .update(lmsAssignments)
                    .set({
                    moduleId: nextModuleId,
                    title: input.title ?? existing.title,
                    instructions: input.instructions ?? existing.instructions,
                    maxMarks: nextMaxMarks,
                    passingMarks: nextPassingMarks,
                    dueDaysFromEnrolment: input.dueDaysFromEnrolment !== undefined
                        ? input.dueDaysFromEnrolment
                        : existing.dueDaysFromEnrolment,
                    isPublished: input.isPublished !== undefined
                        ? input.isPublished
                        : existing.isPublished,
                    updatedAt: input.now,
                })
                    .where(eq(lmsAssignments.id, input.assignmentId))
                    .returning();
                const updated = requireRow(updatedRow, 'lms_assignments update');
                const subs = await tx
                    .select()
                    .from(lmsAssignmentSubmissions)
                    .where(eq(lmsAssignmentSubmissions.assignmentId, updated.id));
                return {
                    id: updated.id,
                    assignmentCode: updated.assignmentCode,
                    courseId: updated.courseId,
                    moduleId: updated.moduleId,
                    moduleTitle,
                    title: updated.title,
                    instructions: updated.instructions,
                    maxMarks: updated.maxMarks,
                    passingMarks: updated.passingMarks,
                    dueDaysFromEnrolment: updated.dueDaysFromEnrolment,
                    isPublished: updated.isPublished,
                    submissionCount: subs.length,
                    pendingReviewCount: subs.filter((s) => s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW').length,
                    createdAt: updated.createdAt.toISOString(),
                    updatedAt: updated.updatedAt.toISOString(),
                };
            });
        },
        async listAssignmentSubmissions({ page, pageSize, courseId, assignmentId, status, search, }) {
            const allSubmissions = await db
                .select()
                .from(lmsAssignmentSubmissions)
                .orderBy(desc(lmsAssignmentSubmissions.submittedAt));
            const dtos = await Promise.all(allSubmissions.map((s) => mapSubmissionDto(db, s)));
            const searchLower = search?.trim().toLowerCase();
            const filtered = dtos.filter((item) => {
                if (courseId && item.courseId !== courseId)
                    return false;
                if (assignmentId && item.assignmentId !== assignmentId)
                    return false;
                if (status && item.status !== status)
                    return false;
                if (searchLower) {
                    const hay = `${item.assignmentCode} ${item.assignmentTitle} ${item.studentCode} ${item.studentName} ${item.courseTitle}`.toLowerCase();
                    if (!hay.includes(searchLower))
                        return false;
                }
                return true;
            });
            const total = filtered.length;
            const offset = (page - 1) * pageSize;
            return {
                items: filtered.slice(offset, offset + pageSize),
                total,
                page,
                pageSize,
            };
        },
        async gradeAssignmentSubmission(input) {
            return db.transaction(async (tx) => {
                const [submission] = await tx
                    .select()
                    .from(lmsAssignmentSubmissions)
                    .where(eq(lmsAssignmentSubmissions.id, input.submissionId))
                    .limit(1);
                if (!submission) {
                    throw new LmsRepositoryError(404, 'SUBMISSION_NOT_FOUND', 'Assignment submission not found.');
                }
                const [assignment] = await tx
                    .select()
                    .from(lmsAssignments)
                    .where(eq(lmsAssignments.id, submission.assignmentId))
                    .limit(1);
                if (!assignment) {
                    throw new LmsRepositoryError(404, 'ASSIGNMENT_NOT_FOUND', 'Associated LMS assignment not found.');
                }
                const awarded = input.status === 'GRADED' ? (input.marksAwarded ?? null) : null;
                if (awarded !== null && awarded > assignment.maxMarks) {
                    throw new LmsRepositoryError(400, 'MARKS_EXCEED_MAX', `marksAwarded (${awarded}) cannot exceed assignment maxMarks (${assignment.maxMarks}).`);
                }
                const [updatedRow] = await tx
                    .update(lmsAssignmentSubmissions)
                    .set({
                    status: input.status,
                    marksAwarded: awarded,
                    facultyFeedback: input.facultyFeedback,
                    gradedBy: input.gradedByUserId,
                    gradedAt: input.now,
                    updatedAt: input.now,
                })
                    .where(eq(lmsAssignmentSubmissions.id, input.submissionId))
                    .returning();
                const updated = requireRow(updatedRow, 'lms_assignment_submissions grade');
                const dto = await mapSubmissionDto(tx, updated);
                if (input.onAudit) {
                    await input.onAudit(dto, tx);
                }
                return dto;
            });
        },
        async getStudentDashboard({ studentId, now }) {
            const [studentRow] = await db
                .select()
                .from(students)
                .where(eq(students.id, studentId))
                .limit(1);
            if (!studentRow) {
                throw new LmsRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student profile not found.');
            }
            const [enrollmentsRows, attendanceRows, feePlanRows] = await Promise.all([
                db
                    .select()
                    .from(courseEnrollments)
                    .where(eq(courseEnrollments.studentId, studentId))
                    .orderBy(desc(courseEnrollments.createdAt)),
                db
                    .select()
                    .from(studentAttendanceRecords)
                    .where(eq(studentAttendanceRecords.studentId, studentId)),
                db
                    .select()
                    .from(studentFeePlans)
                    .where(eq(studentFeePlans.studentId, studentId)),
            ]);
            const activeEnrollments = enrollmentsRows.filter((e) => e.courseId !== null &&
                isDigitalAccessActive(e.digitalAccessStatus, e.accessValidUntil, now));
            const courseIds = [
                ...new Set(activeEnrollments
                    .map((e) => e.courseId)
                    .filter((id) => id !== null)),
            ];
            const [courseRows, modulesRows, lessonsRows, progressRows, assignmentsRows, submissionsRows,] = courseIds.length > 0
                ? await Promise.all([
                    db
                        .select()
                        .from(courses)
                        .where(inArray(courses.id, courseIds)),
                    db
                        .select()
                        .from(lmsCourseModules)
                        .where(and(inArray(lmsCourseModules.courseId, courseIds), eq(lmsCourseModules.isPublished, true)))
                        .orderBy(asc(lmsCourseModules.moduleNumber)),
                    db
                        .select()
                        .from(lmsLessons)
                        .where(and(inArray(lmsLessons.courseId, courseIds), eq(lmsLessons.isPublished, true)))
                        .orderBy(asc(lmsLessons.lessonNumber)),
                    db
                        .select()
                        .from(lmsLessonProgress)
                        .where(eq(lmsLessonProgress.studentId, studentId)),
                    db
                        .select()
                        .from(lmsAssignments)
                        .where(and(inArray(lmsAssignments.courseId, courseIds), eq(lmsAssignments.isPublished, true))),
                    db
                        .select()
                        .from(lmsAssignmentSubmissions)
                        .where(eq(lmsAssignmentSubmissions.studentId, studentId)),
                ])
                : [[], [], [], [], [], []];
            const courseById = new Map(courseRows.map((c) => [c.id, c]));
            const progressByLessonId = new Map(progressRows.map((p) => [p.lessonId, p]));
            const submissionByAssignmentId = new Map(submissionsRows.map((s) => [s.assignmentId, s]));
            let totalPublishedLessonsCount = 0;
            let completedLessonsCount = 0;
            let totalPendingAssignments = 0;
            let resumeCandidate = null;
            const enrolledCourses = activeEnrollments.map((enr) => {
                const cid = enr.courseId;
                const cRow = courseById.get(cid);
                const pubMods = modulesRows
                    .filter((m) => m.courseId === cid)
                    .sort((a, b) => a.moduleNumber - b.moduleNumber);
                const pubModIds = new Set(pubMods.map((m) => m.id));
                const orderedLessons = [];
                for (const mod of pubMods) {
                    const modLessons = lessonsRows
                        .filter((l) => l.moduleId === mod.id && pubModIds.has(l.moduleId))
                        .sort((a, b) => a.lessonNumber - b.lessonNumber);
                    for (const lesson of modLessons) {
                        orderedLessons.push({ mod, lesson });
                    }
                }
                const totalCourseLessons = orderedLessons.length;
                let completedCourseLessons = 0;
                let nextLesson = null;
                for (const item of orderedLessons) {
                    const prog = progressByLessonId.get(item.lesson.id);
                    if (prog?.status === 'COMPLETED') {
                        completedCourseLessons += 1;
                    }
                    else if (!nextLesson) {
                        nextLesson = {
                            courseId: cid,
                            courseTitle: cRow?.name ?? enr.courseTitle,
                            moduleId: item.mod.id,
                            moduleTitle: item.mod.title,
                            lessonId: item.lesson.id,
                            lessonTitle: item.lesson.title,
                            contentType: item.lesson.contentType,
                            watchSeconds: prog?.watchSeconds ?? 0,
                            status: prog?.status ?? 'NOT_STARTED',
                        };
                    }
                    if (prog && prog.status === 'IN_PROGRESS') {
                        const ts = prog.updatedAt.getTime();
                        if (!resumeCandidate || ts > resumeCandidate.sortTs) {
                            resumeCandidate = {
                                sortTs: ts,
                                dto: {
                                    courseId: cid,
                                    courseTitle: cRow?.name ?? enr.courseTitle,
                                    moduleId: item.mod.id,
                                    moduleTitle: item.mod.title,
                                    lessonId: item.lesson.id,
                                    lessonTitle: item.lesson.title,
                                    contentType: item.lesson.contentType,
                                    watchSeconds: prog.watchSeconds,
                                    status: prog.status,
                                },
                            };
                        }
                    }
                }
                totalPublishedLessonsCount += totalCourseLessons;
                completedLessonsCount += completedCourseLessons;
                const cAssignments = assignmentsRows.filter((a) => a.courseId === cid);
                let pendingAssignmentsCount = 0;
                let gradedAssignmentsCount = 0;
                for (const asn of cAssignments) {
                    const sub = submissionByAssignmentId.get(asn.id);
                    if (!sub || sub.status === 'RESUBMIT_REQUIRED') {
                        pendingAssignmentsCount += 1;
                    }
                    else if (sub.status === 'GRADED') {
                        gradedAssignmentsCount += 1;
                    }
                }
                totalPendingAssignments += pendingAssignmentsCount;
                return {
                    enrollmentId: enr.id,
                    enrollmentCode: enr.enrollmentCode,
                    courseId: cid,
                    courseCode: cRow?.courseCode ?? enr.courseSlug.toUpperCase(),
                    courseSlug: cRow?.slug ?? enr.courseSlug,
                    courseTitle: cRow?.name ?? enr.courseTitle,
                    learningMode: enr.learningMode,
                    batchCode: enr.batchCode,
                    digitalAccessStatus: enr.digitalAccessStatus,
                    digitalAccessGranted: true,
                    accessValidUntil: enr.accessValidUntil
                        ? enr.accessValidUntil.toISOString()
                        : null,
                    totalPublishedLessons: totalCourseLessons,
                    completedLessons: completedCourseLessons,
                    completionPercent: computePercent(completedCourseLessons, totalCourseLessons),
                    pendingAssignmentsCount,
                    gradedAssignmentsCount,
                    nextLesson,
                };
            });
            const resumeLearning = resumeCandidate?.dto ??
                enrolledCourses.find((c) => c.nextLesson !== null)?.nextLesson ??
                null;
            const totalAttendanceSessions = attendanceRows.length;
            const attendedSessions = attendanceRows.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
            const totalFeeNetPayableInr = feePlanRows.reduce((sum, p) => sum + p.netPayableInr, 0);
            const totalFeePaidInr = feePlanRows.reduce((sum, p) => sum + p.paidAmountInr, 0);
            const totalFeeBalanceDueInr = feePlanRows.reduce((sum, p) => sum + p.balanceDueInr, 0);
            return {
                student: {
                    studentId: studentRow.id,
                    studentCode: studentRow.studentCode,
                    fullName: studentRow.fullName,
                    email: studentRow.email,
                    mobile: studentRow.mobile,
                },
                kpis: {
                    enrolledActiveCoursesCount: enrolledCourses.length,
                    overallCompletionPercent: computePercent(completedLessonsCount, totalPublishedLessonsCount),
                    completedLessonsCount,
                    totalPublishedLessonsCount,
                    pendingAssignmentsCount: totalPendingAssignments,
                    attendancePercent: computePercent(attendedSessions, totalAttendanceSessions),
                    attendedSessions,
                    totalAttendanceSessions,
                    totalFeeNetPayableInr,
                    totalFeePaidInr,
                    totalFeeBalanceDueInr,
                },
                resumeLearning,
                enrolledCourses,
            };
        },
        async getStudentCoursePlayer({ studentId, courseId, now }) {
            const enrollment = await assertActiveStudentEnrollment(db, studentId, courseId, now);
            const [courseRow] = await db
                .select()
                .from(courses)
                .where(eq(courses.id, courseId))
                .limit(1);
            if (!courseRow) {
                throw new LmsRepositoryError(404, 'COURSE_NOT_FOUND', 'Course not found.');
            }
            const [modulesRows, lessonsRows, materialsRows, assignmentsRows, progressRows, submissionsRows,] = await Promise.all([
                db
                    .select()
                    .from(lmsCourseModules)
                    .where(and(eq(lmsCourseModules.courseId, courseId), eq(lmsCourseModules.isPublished, true)))
                    .orderBy(asc(lmsCourseModules.moduleNumber)),
                db
                    .select()
                    .from(lmsLessons)
                    .where(and(eq(lmsLessons.courseId, courseId), eq(lmsLessons.isPublished, true)))
                    .orderBy(asc(lmsLessons.lessonNumber)),
                db
                    .select()
                    .from(lmsStudyMaterials)
                    .where(and(eq(lmsStudyMaterials.courseId, courseId), eq(lmsStudyMaterials.isActive, true)))
                    .orderBy(desc(lmsStudyMaterials.createdAt)),
                db
                    .select()
                    .from(lmsAssignments)
                    .where(and(eq(lmsAssignments.courseId, courseId), eq(lmsAssignments.isPublished, true)))
                    .orderBy(asc(lmsAssignments.createdAt)),
                db
                    .select()
                    .from(lmsLessonProgress)
                    .where(and(eq(lmsLessonProgress.studentId, studentId), eq(lmsLessonProgress.courseId, courseId))),
                db
                    .select()
                    .from(lmsAssignmentSubmissions)
                    .where(eq(lmsAssignmentSubmissions.studentId, studentId)),
            ]);
            const moduleTitleById = new Map(modulesRows.map((m) => [m.id, m.title]));
            const progressByLessonId = new Map(progressRows.map((p) => [p.lessonId, p]));
            const submissionByAssignmentId = new Map(submissionsRows.map((s) => [s.assignmentId, s]));
            let totalPublishedLessons = 0;
            let completedLessons = 0;
            const playerModules = modulesRows.map((mod) => {
                const modLessons = lessonsRows
                    .filter((l) => l.moduleId === mod.id)
                    .sort((a, b) => a.lessonNumber - b.lessonNumber);
                let modCompleted = 0;
                const mappedLessons = modLessons.map((l) => {
                    const prog = progressByLessonId.get(l.id);
                    const status = prog?.status ?? 'NOT_STARTED';
                    if (status === 'COMPLETED')
                        modCompleted += 1;
                    return {
                        id: l.id,
                        moduleId: l.moduleId,
                        lessonNumber: l.lessonNumber,
                        title: l.title,
                        contentType: l.contentType,
                        summary: l.summary,
                        bodyMarkdown: l.bodyMarkdown,
                        videoEmbedUrl: l.videoEmbedUrl,
                        durationMinutes: l.durationMinutes,
                        isPreview: l.isPreview,
                        progress: {
                            status,
                            watchSeconds: prog?.watchSeconds ?? 0,
                            completedAt: prog?.completedAt
                                ? prog.completedAt.toISOString()
                                : null,
                            updatedAt: prog?.updatedAt
                                ? prog.updatedAt.toISOString()
                                : null,
                        },
                    };
                });
                totalPublishedLessons += mappedLessons.length;
                completedLessons += modCompleted;
                return {
                    id: mod.id,
                    moduleNumber: mod.moduleNumber,
                    title: mod.title,
                    description: mod.description,
                    completedLessons: modCompleted,
                    totalLessons: mappedLessons.length,
                    lessons: mappedLessons,
                };
            });
            const studyMaterials = materialsRows.map((mat) => ({
                id: mat.id,
                materialCode: mat.materialCode,
                courseId: mat.courseId,
                moduleId: mat.moduleId,
                moduleTitle: mat.moduleId
                    ? (moduleTitleById.get(mat.moduleId) ?? null)
                    : null,
                title: mat.title,
                resourceType: mat.resourceType,
                viewOnlyUrl: mat.viewOnlyUrl,
                versionLabel: mat.versionLabel,
                isActive: mat.isActive,
                createdAt: mat.createdAt.toISOString(),
                updatedAt: mat.updatedAt.toISOString(),
            }));
            const playerAssignments = assignmentsRows.map((asn) => {
                const sub = submissionByAssignmentId.get(asn.id);
                return {
                    id: asn.id,
                    assignmentCode: asn.assignmentCode,
                    moduleId: asn.moduleId,
                    moduleTitle: asn.moduleId
                        ? (moduleTitleById.get(asn.moduleId) ?? null)
                        : null,
                    title: asn.title,
                    instructions: asn.instructions,
                    maxMarks: asn.maxMarks,
                    passingMarks: asn.passingMarks,
                    dueDaysFromEnrolment: asn.dueDaysFromEnrolment,
                    submission: sub
                        ? {
                            id: sub.id,
                            status: sub.status,
                            submissionText: sub.submissionText,
                            attachmentRef: sub.attachmentRef,
                            marksAwarded: sub.marksAwarded,
                            passed: sub.status === 'GRADED' && sub.marksAwarded !== null
                                ? sub.marksAwarded >= asn.passingMarks
                                : null,
                            facultyFeedback: sub.facultyFeedback,
                            submittedAt: sub.submittedAt.toISOString(),
                            gradedAt: sub.gradedAt ? sub.gradedAt.toISOString() : null,
                        }
                        : null,
                };
            });
            return {
                enrollmentId: enrollment.id,
                enrollmentCode: enrollment.enrollmentCode,
                courseId: courseRow.id,
                courseCode: courseRow.courseCode,
                courseSlug: courseRow.slug,
                courseTitle: courseRow.name,
                learningMode: enrollment.learningMode,
                batchCode: enrollment.batchCode,
                digitalAccessStatus: enrollment.digitalAccessStatus,
                digitalAccessGranted: true,
                accessValidUntil: enrollment.accessValidUntil
                    ? enrollment.accessValidUntil.toISOString()
                    : null,
                totalPublishedLessons,
                completedLessons,
                completionPercent: computePercent(completedLessons, totalPublishedLessons),
                modules: playerModules,
                studyMaterials,
                assignments: playerAssignments,
            };
        },
        async listStudentCourseMaterials({ studentId, courseId, now }) {
            await assertActiveStudentEnrollment(db, studentId, courseId, now);
            const [modulesRows, materialsRows] = await Promise.all([
                db
                    .select({ id: lmsCourseModules.id, title: lmsCourseModules.title })
                    .from(lmsCourseModules)
                    .where(eq(lmsCourseModules.courseId, courseId)),
                db
                    .select()
                    .from(lmsStudyMaterials)
                    .where(and(eq(lmsStudyMaterials.courseId, courseId), eq(lmsStudyMaterials.isActive, true)))
                    .orderBy(desc(lmsStudyMaterials.createdAt)),
            ]);
            const moduleTitleById = new Map(modulesRows.map((m) => [m.id, m.title]));
            return materialsRows.map((mat) => ({
                id: mat.id,
                materialCode: mat.materialCode,
                courseId: mat.courseId,
                moduleId: mat.moduleId,
                moduleTitle: mat.moduleId
                    ? (moduleTitleById.get(mat.moduleId) ?? null)
                    : null,
                title: mat.title,
                resourceType: mat.resourceType,
                viewOnlyUrl: mat.viewOnlyUrl,
                versionLabel: mat.versionLabel,
                isActive: mat.isActive,
                createdAt: mat.createdAt.toISOString(),
                updatedAt: mat.updatedAt.toISOString(),
            }));
        },
        async upsertStudentLessonProgress(input) {
            return db.transaction(async (tx) => {
                const [lessonRow] = await tx
                    .select()
                    .from(lmsLessons)
                    .where(eq(lmsLessons.id, input.lessonId))
                    .limit(1);
                if (!lessonRow || !lessonRow.isPublished) {
                    throw new LmsRepositoryError(404, 'LESSON_NOT_FOUND', 'Published lesson not found.');
                }
                const [moduleRow] = await tx
                    .select()
                    .from(lmsCourseModules)
                    .where(eq(lmsCourseModules.id, lessonRow.moduleId))
                    .limit(1);
                if (!moduleRow || !moduleRow.isPublished) {
                    throw new LmsRepositoryError(404, 'LESSON_NOT_FOUND', 'Published lesson not found.');
                }
                const enrollment = await assertActiveStudentEnrollment(tx, input.studentId, lessonRow.courseId, input.now);
                const [studentRow] = await tx
                    .select({ studentCode: students.studentCode })
                    .from(students)
                    .where(eq(students.id, input.studentId))
                    .limit(1);
                const [existing] = await tx
                    .select()
                    .from(lmsLessonProgress)
                    .where(and(eq(lmsLessonProgress.studentId, input.studentId), eq(lmsLessonProgress.lessonId, input.lessonId)))
                    .limit(1);
                const wasCompleted = existing?.status === 'COMPLETED';
                const nextWatchSeconds = existing
                    ? Math.max(existing.watchSeconds, input.watchSeconds)
                    : input.watchSeconds;
                const completedAt = input.status === 'COMPLETED'
                    ? (existing?.completedAt ?? input.now)
                    : null;
                let saved;
                if (existing) {
                    const [updatedRow] = await tx
                        .update(lmsLessonProgress)
                        .set({
                        enrollmentId: enrollment.id,
                        status: input.status,
                        watchSeconds: nextWatchSeconds,
                        completedAt,
                        updatedAt: input.now,
                    })
                        .where(eq(lmsLessonProgress.id, existing.id))
                        .returning();
                    saved = requireRow(updatedRow, 'lms_lesson_progress update');
                }
                else {
                    const [insertedRow] = await tx
                        .insert(lmsLessonProgress)
                        .values({
                        studentId: input.studentId,
                        enrollmentId: enrollment.id,
                        courseId: lessonRow.courseId,
                        lessonId: lessonRow.id,
                        status: input.status,
                        watchSeconds: nextWatchSeconds,
                        completedAt,
                        updatedAt: input.now,
                    })
                        .returning();
                    saved = requireRow(insertedRow, 'lms_lesson_progress insert');
                }
                const [pubModules, pubLessons, courseProgress] = await Promise.all([
                    tx
                        .select({ id: lmsCourseModules.id })
                        .from(lmsCourseModules)
                        .where(and(eq(lmsCourseModules.courseId, lessonRow.courseId), eq(lmsCourseModules.isPublished, true))),
                    tx
                        .select({ id: lmsLessons.id, moduleId: lmsLessons.moduleId })
                        .from(lmsLessons)
                        .where(and(eq(lmsLessons.courseId, lessonRow.courseId), eq(lmsLessons.isPublished, true))),
                    tx
                        .select()
                        .from(lmsLessonProgress)
                        .where(and(eq(lmsLessonProgress.studentId, input.studentId), eq(lmsLessonProgress.courseId, lessonRow.courseId))),
                ]);
                const pubModSet = new Set(pubModules.map((m) => m.id));
                const activePubLessonIds = new Set(pubLessons.filter((l) => pubModSet.has(l.moduleId)).map((l) => l.id));
                const totalPublishedLessons = activePubLessonIds.size;
                const completedLessons = courseProgress.filter((p) => activePubLessonIds.has(p.lessonId) && p.status === 'COMPLETED').length;
                const courseCompletionPercent = computePercent(completedLessons, totalPublishedLessons);
                const newlyCompleted = !wasCompleted && saved.status === 'COMPLETED';
                const result = {
                    id: saved.id,
                    studentId: saved.studentId,
                    studentCode: studentRow?.studentCode ?? '',
                    enrollmentId: saved.enrollmentId,
                    enrollmentCode: enrollment.enrollmentCode,
                    courseId: saved.courseId,
                    lessonId: saved.lessonId,
                    status: saved.status,
                    watchSeconds: saved.watchSeconds,
                    completedAt: saved.completedAt ? saved.completedAt.toISOString() : null,
                    updatedAt: saved.updatedAt.toISOString(),
                    completedLessons,
                    totalPublishedLessons,
                    courseCompletionPercent,
                    newlyCompleted,
                };
                if (input.onAudit && newlyCompleted) {
                    await input.onAudit(result, tx);
                }
                return result;
            });
        },
        async submitStudentAssignment(input) {
            return db.transaction(async (tx) => {
                const [assignment] = await tx
                    .select()
                    .from(lmsAssignments)
                    .where(eq(lmsAssignments.id, input.assignmentId))
                    .limit(1);
                if (!assignment) {
                    throw new LmsRepositoryError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment not found.');
                }
                if (!assignment.isPublished) {
                    throw new LmsRepositoryError(403, 'ASSIGNMENT_NOT_PUBLISHED', 'This assignment is not published for student submissions.');
                }
                const enrollment = await assertActiveStudentEnrollment(tx, input.studentId, assignment.courseId, input.now);
                const [existing] = await tx
                    .select()
                    .from(lmsAssignmentSubmissions)
                    .where(and(eq(lmsAssignmentSubmissions.assignmentId, assignment.id), eq(lmsAssignmentSubmissions.studentId, input.studentId)))
                    .limit(1);
                if (existing && existing.status === 'GRADED') {
                    throw new LmsRepositoryError(409, 'SUBMISSION_ALREADY_GRADED', 'This assignment submission has already been graded and cannot be overwritten.');
                }
                let saved;
                if (existing) {
                    const [updatedRow] = await tx
                        .update(lmsAssignmentSubmissions)
                        .set({
                        enrollmentId: enrollment.id,
                        submissionText: input.submissionText,
                        attachmentRef: input.attachmentRef ?? null,
                        status: 'SUBMITTED',
                        submittedAt: input.now,
                        updatedAt: input.now,
                    })
                        .where(eq(lmsAssignmentSubmissions.id, existing.id))
                        .returning();
                    saved = requireRow(updatedRow, 'lms_assignment_submissions update');
                }
                else {
                    const [insertedRow] = await tx
                        .insert(lmsAssignmentSubmissions)
                        .values({
                        assignmentId: assignment.id,
                        studentId: input.studentId,
                        enrollmentId: enrollment.id,
                        submissionText: input.submissionText,
                        attachmentRef: input.attachmentRef ?? null,
                        status: 'SUBMITTED',
                        submittedAt: input.now,
                        updatedAt: input.now,
                    })
                        .returning();
                    saved = requireRow(insertedRow, 'lms_assignment_submissions insert');
                }
                return mapSubmissionDto(tx, saved);
            });
        },
    };
}
export function createInMemoryLmsRepository(seed = {}) {
    const courseMap = new Map();
    for (const c of seed.courses ?? []) {
        courseMap.set(c.id, c);
    }
    const studentMap = new Map();
    for (const s of seed.students ?? []) {
        studentMap.set(s.id, s);
    }
    const enrollmentsList = [
        ...(seed.enrollments ?? []),
    ];
    const attendanceList = [
        ...(seed.attendance ?? []),
    ];
    const feePlansList = [...(seed.feePlans ?? [])];
    const adminLabels = new Map(seed.adminLabels ?? []);
    const modulesMap = new Map();
    const lessonsMap = new Map();
    const materialsMap = new Map();
    const progressMap = new Map();
    const assignmentsMap = new Map();
    const submissionsMap = new Map();
    function toLessonDto(l) {
        return {
            id: l.id,
            moduleId: l.moduleId,
            courseId: l.courseId,
            lessonNumber: l.lessonNumber,
            title: l.title,
            contentType: l.contentType,
            summary: l.summary,
            bodyMarkdown: l.bodyMarkdown,
            videoEmbedUrl: l.videoEmbedUrl,
            durationMinutes: l.durationMinutes,
            isPreview: l.isPreview,
            isPublished: l.isPublished,
            createdAt: l.createdAt.toISOString(),
            updatedAt: l.updatedAt.toISOString(),
        };
    }
    function toModuleDto(m) {
        const lessons = [...lessonsMap.values()]
            .filter((l) => l.moduleId === m.id)
            .sort((a, b) => a.lessonNumber - b.lessonNumber)
            .map(toLessonDto);
        return {
            id: m.id,
            courseId: m.courseId,
            moduleNumber: m.moduleNumber,
            title: m.title,
            description: m.description,
            isPublished: m.isPublished,
            createdAt: m.createdAt.toISOString(),
            updatedAt: m.updatedAt.toISOString(),
            lessons,
        };
    }
    function toMaterialDto(mat) {
        const mod = mat.moduleId ? modulesMap.get(mat.moduleId) : undefined;
        return {
            id: mat.id,
            materialCode: mat.materialCode,
            courseId: mat.courseId,
            moduleId: mat.moduleId,
            moduleTitle: mod?.title ?? null,
            title: mat.title,
            resourceType: mat.resourceType,
            viewOnlyUrl: mat.viewOnlyUrl,
            versionLabel: mat.versionLabel,
            isActive: mat.isActive,
            createdAt: mat.createdAt.toISOString(),
            updatedAt: mat.updatedAt.toISOString(),
        };
    }
    function toAssignmentDto(asn) {
        const mod = asn.moduleId ? modulesMap.get(asn.moduleId) : undefined;
        const subs = [...submissionsMap.values()].filter((s) => s.assignmentId === asn.id);
        return {
            id: asn.id,
            assignmentCode: asn.assignmentCode,
            courseId: asn.courseId,
            moduleId: asn.moduleId,
            moduleTitle: mod?.title ?? null,
            title: asn.title,
            instructions: asn.instructions,
            maxMarks: asn.maxMarks,
            passingMarks: asn.passingMarks,
            dueDaysFromEnrolment: asn.dueDaysFromEnrolment,
            isPublished: asn.isPublished,
            submissionCount: subs.length,
            pendingReviewCount: subs.filter((s) => s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW').length,
            createdAt: asn.createdAt.toISOString(),
            updatedAt: asn.updatedAt.toISOString(),
        };
    }
    function toSubmissionDto(sub) {
        const asn = assignmentsMap.get(sub.assignmentId);
        const course = asn ? courseMap.get(asn.courseId) : undefined;
        const student = studentMap.get(sub.studentId);
        const enr = enrollmentsList.find((e) => e.id === sub.enrollmentId);
        const passingMarks = asn?.passingMarks ?? 0;
        return {
            id: sub.id,
            assignmentId: sub.assignmentId,
            assignmentCode: asn?.assignmentCode ?? 'UNKNOWN',
            assignmentTitle: asn?.title ?? 'Assignment',
            courseId: asn?.courseId ?? '',
            courseCode: course?.courseCode ?? '',
            courseTitle: course?.title ?? 'Course',
            maxMarks: asn?.maxMarks ?? 100,
            passingMarks,
            studentId: sub.studentId,
            studentCode: student?.studentCode ?? '',
            studentName: student?.fullName ?? 'Student',
            enrollmentId: sub.enrollmentId,
            enrollmentCode: enr?.enrollmentCode ?? '',
            submissionText: sub.submissionText,
            attachmentRef: sub.attachmentRef,
            status: sub.status,
            marksAwarded: sub.marksAwarded,
            passed: sub.status === 'GRADED' && sub.marksAwarded !== null
                ? sub.marksAwarded >= passingMarks
                : null,
            facultyFeedback: sub.facultyFeedback,
            gradedBy: sub.gradedBy,
            gradedByLabel: sub.gradedBy
                ? (adminLabels.get(sub.gradedBy) ?? 'Faculty Evaluator')
                : null,
            submittedAt: sub.submittedAt.toISOString(),
            gradedAt: sub.gradedAt ? sub.gradedAt.toISOString() : null,
            updatedAt: sub.updatedAt.toISOString(),
        };
    }
    function assertActiveEnrollmentMem(studentId, courseId, now) {
        const match = enrollmentsList.find((e) => e.studentId === studentId &&
            e.courseId === courseId &&
            isDigitalAccessActive(e.digitalAccessStatus, e.accessValidUntil ?? null, now, e.digitalAccessGranted));
        if (!match) {
            throw new LmsRepositoryError(403, 'DIGITAL_ACCESS_LOCKED', 'Active digital course access is required to view or interact with this LMS course.');
        }
        return match;
    }
    function nextMaterialCodeMem(year) {
        const prefix = `MAT-${year}-`;
        let maxSeq = 0;
        for (const m of materialsMap.values()) {
            if (m.materialCode.startsWith(prefix)) {
                maxSeq = Math.max(maxSeq, parseCodeSeq(m.materialCode, prefix));
            }
        }
        return generateMaterialCode(year, maxSeq + 1);
    }
    function nextAssignmentCodeMem(year) {
        const prefix = `ASN-${year}-`;
        let maxSeq = 0;
        for (const a of assignmentsMap.values()) {
            if (a.assignmentCode.startsWith(prefix)) {
                maxSeq = Math.max(maxSeq, parseCodeSeq(a.assignmentCode, prefix));
            }
        }
        return generateAssignmentCode(year, maxSeq + 1);
    }
    return {
        async findStudentById(studentId) {
            const s = studentMap.get(studentId);
            if (!s)
                return null;
            return {
                studentId: s.id,
                studentCode: s.studentCode,
                fullName: s.fullName,
                email: s.email,
                mobile: s.mobile,
            };
        },
        async findStudentByEmail(email) {
            const target = email.trim().toLowerCase();
            for (const s of studentMap.values()) {
                if (s.email && s.email.toLowerCase() === target) {
                    return {
                        studentId: s.id,
                        studentCode: s.studentCode,
                        fullName: s.fullName,
                        email: s.email,
                        mobile: s.mobile,
                    };
                }
            }
            return null;
        },
        async findStudentByCode(studentCode) {
            const target = studentCode.trim().toUpperCase();
            for (const s of studentMap.values()) {
                if (s.studentCode.toUpperCase() === target) {
                    return {
                        studentId: s.id,
                        studentCode: s.studentCode,
                        fullName: s.fullName,
                        email: s.email,
                        mobile: s.mobile,
                    };
                }
            }
            return null;
        },
        async listAdminLmsCourses({ page, pageSize, search }) {
            const searchLower = search?.trim().toLowerCase();
            const sorted = [...courseMap.values()]
                .sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999) ||
                a.title.localeCompare(b.title))
                .filter((c) => {
                if (!searchLower)
                    return true;
                return (c.title.toLowerCase().includes(searchLower) ||
                    c.courseCode.toLowerCase().includes(searchLower) ||
                    c.slug.toLowerCase().includes(searchLower));
            });
            const total = sorted.length;
            const offset = (page - 1) * pageSize;
            const pageItems = sorted.slice(offset, offset + pageSize).map((c) => {
                const cMods = [...modulesMap.values()].filter((m) => m.courseId === c.id);
                const cLessons = [...lessonsMap.values()].filter((l) => l.courseId === c.id);
                const cMats = [...materialsMap.values()].filter((m) => m.courseId === c.id && m.isActive);
                const cAssigns = [...assignmentsMap.values()].filter((a) => a.courseId === c.id);
                const cAssignIds = new Set(cAssigns.map((a) => a.id));
                const pendingSubs = [...submissionsMap.values()].filter((s) => cAssignIds.has(s.assignmentId) &&
                    (s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW'));
                const activeLearners = new Set(enrollmentsList
                    .filter((e) => e.courseId === c.id &&
                    e.digitalAccessStatus === 'ACTIVE' &&
                    e.digitalAccessGranted !== false)
                    .map((e) => e.studentId));
                return {
                    courseId: c.id,
                    courseCode: c.courseCode,
                    courseSlug: c.slug,
                    courseTitle: c.title,
                    moduleCount: cMods.length,
                    publishedModuleCount: cMods.filter((m) => m.isPublished).length,
                    lessonCount: cLessons.length,
                    publishedLessonCount: cLessons.filter((l) => l.isPublished).length,
                    materialCount: cMats.length,
                    assignmentCount: cAssigns.length,
                    pendingSubmissionsCount: pendingSubs.length,
                    activeLearnersCount: activeLearners.size,
                };
            });
            return { items: pageItems, total, page, pageSize };
        },
        async getAdminCourseCurriculum(courseId) {
            const course = courseMap.get(courseId);
            if (!course)
                return null;
            const modules = [...modulesMap.values()]
                .filter((m) => m.courseId === courseId)
                .sort((a, b) => a.moduleNumber - b.moduleNumber)
                .map(toModuleDto);
            const studyMaterials = [...materialsMap.values()]
                .filter((m) => m.courseId === courseId)
                .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
                .map(toMaterialDto);
            const assignments = [...assignmentsMap.values()]
                .filter((a) => a.courseId === courseId)
                .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
                .map(toAssignmentDto);
            return {
                courseId: course.id,
                courseCode: course.courseCode,
                courseSlug: course.slug,
                courseTitle: course.title,
                modules,
                studyMaterials,
                assignments,
            };
        },
        async createModule(input) {
            const course = courseMap.get(input.courseId);
            if (!course) {
                throw new LmsRepositoryError(404, 'COURSE_NOT_FOUND', 'Target course does not exist.');
            }
            for (const existing of modulesMap.values()) {
                if (existing.courseId === input.courseId &&
                    existing.moduleNumber === input.moduleNumber) {
                    throw new LmsRepositoryError(409, 'MODULE_NUMBER_EXISTS', `Module #${input.moduleNumber} already exists for this course.`);
                }
            }
            const stored = {
                id: randomUUID(),
                courseId: input.courseId,
                moduleNumber: input.moduleNumber,
                title: input.title,
                description: input.description ?? null,
                isPublished: input.isPublished,
                createdAt: input.now,
                updatedAt: input.now,
            };
            modulesMap.set(stored.id, stored);
            const dto = toModuleDto(stored);
            if (input.onAudit) {
                try {
                    await input.onAudit({ module: dto, courseCode: course.courseCode });
                }
                catch (err) {
                    modulesMap.delete(stored.id);
                    throw err;
                }
            }
            return dto;
        },
        async updateModule(input) {
            const existing = modulesMap.get(input.moduleId);
            if (!existing) {
                throw new LmsRepositoryError(404, 'MODULE_NOT_FOUND', 'LMS course module not found.');
            }
            if (input.moduleNumber !== undefined &&
                input.moduleNumber !== existing.moduleNumber) {
                for (const other of modulesMap.values()) {
                    if (other.id !== existing.id &&
                        other.courseId === existing.courseId &&
                        other.moduleNumber === input.moduleNumber) {
                        throw new LmsRepositoryError(409, 'MODULE_NUMBER_EXISTS', `Module #${input.moduleNumber} already exists for this course.`);
                    }
                }
            }
            existing.moduleNumber = input.moduleNumber ?? existing.moduleNumber;
            existing.title = input.title ?? existing.title;
            if (input.description !== undefined) {
                existing.description = input.description;
            }
            if (input.isPublished !== undefined) {
                existing.isPublished = input.isPublished;
            }
            existing.updatedAt = input.now;
            return toModuleDto(existing);
        },
        async createLesson(input) {
            const mod = modulesMap.get(input.moduleId);
            if (!mod) {
                throw new LmsRepositoryError(404, 'MODULE_NOT_FOUND', 'Target LMS module not found.');
            }
            for (const existing of lessonsMap.values()) {
                if (existing.moduleId === mod.id &&
                    existing.lessonNumber === input.lessonNumber) {
                    throw new LmsRepositoryError(409, 'LESSON_NUMBER_EXISTS', `Lesson #${input.lessonNumber} already exists in this module.`);
                }
            }
            const stored = {
                id: randomUUID(),
                moduleId: mod.id,
                courseId: mod.courseId,
                lessonNumber: input.lessonNumber,
                title: input.title,
                contentType: input.contentType,
                summary: input.summary ?? null,
                bodyMarkdown: input.bodyMarkdown ?? null,
                videoEmbedUrl: input.videoEmbedUrl ?? null,
                durationMinutes: input.durationMinutes,
                isPreview: input.isPreview,
                isPublished: input.isPublished,
                createdAt: input.now,
                updatedAt: input.now,
            };
            lessonsMap.set(stored.id, stored);
            const dto = toLessonDto(stored);
            if (input.onAudit && dto.isPublished) {
                try {
                    await input.onAudit(dto);
                }
                catch (err) {
                    lessonsMap.delete(stored.id);
                    throw err;
                }
            }
            return dto;
        },
        async updateLesson(input) {
            const existing = lessonsMap.get(input.lessonId);
            if (!existing) {
                throw new LmsRepositoryError(404, 'LESSON_NOT_FOUND', 'LMS lesson not found.');
            }
            const nextContentType = input.contentType ?? existing.contentType;
            const nextIsPublished = input.isPublished !== undefined
                ? input.isPublished
                : existing.isPublished;
            const nextVideoEmbedUrl = input.videoEmbedUrl !== undefined
                ? input.videoEmbedUrl
                : existing.videoEmbedUrl;
            if (nextContentType === 'VIDEO' &&
                nextIsPublished &&
                !nextVideoEmbedUrl) {
                throw new LmsRepositoryError(400, 'VIDEO_EMBED_REQUIRED', 'Published VIDEO lessons must provide a valid HTTPS videoEmbedUrl.');
            }
            if (input.lessonNumber !== undefined &&
                input.lessonNumber !== existing.lessonNumber) {
                for (const other of lessonsMap.values()) {
                    if (other.id !== existing.id &&
                        other.moduleId === existing.moduleId &&
                        other.lessonNumber === input.lessonNumber) {
                        throw new LmsRepositoryError(409, 'LESSON_NUMBER_EXISTS', `Lesson #${input.lessonNumber} already exists in this module.`);
                    }
                }
            }
            const snapshot = { ...existing };
            existing.lessonNumber = input.lessonNumber ?? existing.lessonNumber;
            existing.title = input.title ?? existing.title;
            existing.contentType = nextContentType;
            if (input.summary !== undefined)
                existing.summary = input.summary;
            if (input.bodyMarkdown !== undefined) {
                existing.bodyMarkdown = input.bodyMarkdown;
            }
            existing.videoEmbedUrl = nextVideoEmbedUrl;
            existing.durationMinutes =
                input.durationMinutes ?? existing.durationMinutes;
            if (input.isPreview !== undefined)
                existing.isPreview = input.isPreview;
            existing.isPublished = nextIsPublished;
            existing.updatedAt = input.now;
            const dto = toLessonDto(existing);
            if (input.onAudit && dto.isPublished) {
                try {
                    await input.onAudit(dto);
                }
                catch (err) {
                    Object.assign(existing, snapshot);
                    throw err;
                }
            }
            return dto;
        },
        async createStudyMaterial(input) {
            if (!courseMap.has(input.courseId)) {
                throw new LmsRepositoryError(404, 'COURSE_NOT_FOUND', 'Target course does not exist.');
            }
            if (input.moduleId) {
                const mod = modulesMap.get(input.moduleId);
                if (!mod || mod.courseId !== input.courseId) {
                    throw new LmsRepositoryError(400, 'INVALID_MODULE_FOR_COURSE', 'Specified module does not belong to this course.');
                }
            }
            const code = input.materialCode ?? nextMaterialCodeMem(input.now.getUTCFullYear());
            for (const existing of materialsMap.values()) {
                if (existing.materialCode === code) {
                    throw new LmsRepositoryError(409, 'MATERIAL_CODE_EXISTS', `Study material code ${code} already exists.`);
                }
            }
            const stored = {
                id: randomUUID(),
                materialCode: code,
                courseId: input.courseId,
                moduleId: input.moduleId ?? null,
                title: input.title,
                resourceType: input.resourceType,
                viewOnlyUrl: input.viewOnlyUrl,
                versionLabel: input.versionLabel,
                isActive: input.isActive,
                createdAt: input.now,
                updatedAt: input.now,
            };
            materialsMap.set(stored.id, stored);
            const dto = toMaterialDto(stored);
            if (input.onAudit) {
                try {
                    await input.onAudit(dto);
                }
                catch (err) {
                    materialsMap.delete(stored.id);
                    throw err;
                }
            }
            return dto;
        },
        async updateStudyMaterial(input) {
            const existing = materialsMap.get(input.materialId);
            if (!existing) {
                throw new LmsRepositoryError(404, 'MATERIAL_NOT_FOUND', 'Study material not found.');
            }
            const nextModuleId = input.moduleId !== undefined ? input.moduleId : existing.moduleId;
            if (nextModuleId) {
                const mod = modulesMap.get(nextModuleId);
                if (!mod || mod.courseId !== existing.courseId) {
                    throw new LmsRepositoryError(400, 'INVALID_MODULE_FOR_COURSE', 'Specified module does not belong to this course.');
                }
            }
            const snapshot = { ...existing };
            existing.moduleId = nextModuleId;
            existing.title = input.title ?? existing.title;
            existing.resourceType = input.resourceType ?? existing.resourceType;
            existing.viewOnlyUrl = input.viewOnlyUrl ?? existing.viewOnlyUrl;
            existing.versionLabel = input.versionLabel ?? existing.versionLabel;
            if (input.isActive !== undefined)
                existing.isActive = input.isActive;
            existing.updatedAt = input.now;
            const dto = toMaterialDto(existing);
            if (input.onAudit && dto.isActive) {
                try {
                    await input.onAudit(dto);
                }
                catch (err) {
                    Object.assign(existing, snapshot);
                    throw err;
                }
            }
            return dto;
        },
        async createAssignment(input) {
            if (!courseMap.has(input.courseId)) {
                throw new LmsRepositoryError(404, 'COURSE_NOT_FOUND', 'Target course does not exist.');
            }
            if (input.moduleId) {
                const mod = modulesMap.get(input.moduleId);
                if (!mod || mod.courseId !== input.courseId) {
                    throw new LmsRepositoryError(400, 'INVALID_MODULE_FOR_COURSE', 'Specified module does not belong to this course.');
                }
            }
            const code = input.assignmentCode ??
                nextAssignmentCodeMem(input.now.getUTCFullYear());
            for (const existing of assignmentsMap.values()) {
                if (existing.assignmentCode === code) {
                    throw new LmsRepositoryError(409, 'ASSIGNMENT_CODE_EXISTS', `Assignment code ${code} already exists.`);
                }
            }
            const stored = {
                id: randomUUID(),
                assignmentCode: code,
                courseId: input.courseId,
                moduleId: input.moduleId ?? null,
                title: input.title,
                instructions: input.instructions,
                maxMarks: input.maxMarks,
                passingMarks: input.passingMarks,
                dueDaysFromEnrolment: input.dueDaysFromEnrolment ?? null,
                isPublished: input.isPublished,
                createdAt: input.now,
                updatedAt: input.now,
            };
            assignmentsMap.set(stored.id, stored);
            return toAssignmentDto(stored);
        },
        async updateAssignment(input) {
            const existing = assignmentsMap.get(input.assignmentId);
            if (!existing) {
                throw new LmsRepositoryError(404, 'ASSIGNMENT_NOT_FOUND', 'LMS assignment not found.');
            }
            const nextMaxMarks = input.maxMarks ?? existing.maxMarks;
            const nextPassingMarks = input.passingMarks ?? existing.passingMarks;
            if (nextPassingMarks > nextMaxMarks) {
                throw new LmsRepositoryError(400, 'INVALID_MARKS_RANGE', 'passingMarks cannot exceed maxMarks.');
            }
            const nextModuleId = input.moduleId !== undefined ? input.moduleId : existing.moduleId;
            if (nextModuleId) {
                const mod = modulesMap.get(nextModuleId);
                if (!mod || mod.courseId !== existing.courseId) {
                    throw new LmsRepositoryError(400, 'INVALID_MODULE_FOR_COURSE', 'Specified module does not belong to this course.');
                }
            }
            existing.moduleId = nextModuleId;
            existing.title = input.title ?? existing.title;
            existing.instructions = input.instructions ?? existing.instructions;
            existing.maxMarks = nextMaxMarks;
            existing.passingMarks = nextPassingMarks;
            if (input.dueDaysFromEnrolment !== undefined) {
                existing.dueDaysFromEnrolment = input.dueDaysFromEnrolment;
            }
            if (input.isPublished !== undefined) {
                existing.isPublished = input.isPublished;
            }
            existing.updatedAt = input.now;
            return toAssignmentDto(existing);
        },
        async listAssignmentSubmissions({ page, pageSize, courseId, assignmentId, status, search, }) {
            const searchLower = search?.trim().toLowerCase();
            const filtered = [...submissionsMap.values()]
                .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime())
                .map(toSubmissionDto)
                .filter((item) => {
                if (courseId && item.courseId !== courseId)
                    return false;
                if (assignmentId && item.assignmentId !== assignmentId)
                    return false;
                if (status && item.status !== status)
                    return false;
                if (searchLower) {
                    const hay = `${item.assignmentCode} ${item.assignmentTitle} ${item.studentCode} ${item.studentName} ${item.courseTitle}`.toLowerCase();
                    if (!hay.includes(searchLower))
                        return false;
                }
                return true;
            });
            const total = filtered.length;
            const offset = (page - 1) * pageSize;
            return {
                items: filtered.slice(offset, offset + pageSize),
                total,
                page,
                pageSize,
            };
        },
        async gradeAssignmentSubmission(input) {
            const existing = submissionsMap.get(input.submissionId);
            if (!existing) {
                throw new LmsRepositoryError(404, 'SUBMISSION_NOT_FOUND', 'Assignment submission not found.');
            }
            const assignment = assignmentsMap.get(existing.assignmentId);
            if (!assignment) {
                throw new LmsRepositoryError(404, 'ASSIGNMENT_NOT_FOUND', 'Associated LMS assignment not found.');
            }
            const awarded = input.status === 'GRADED' ? (input.marksAwarded ?? null) : null;
            if (awarded !== null && awarded > assignment.maxMarks) {
                throw new LmsRepositoryError(400, 'MARKS_EXCEED_MAX', `marksAwarded (${awarded}) cannot exceed assignment maxMarks (${assignment.maxMarks}).`);
            }
            const snapshot = { ...existing };
            existing.status = input.status;
            existing.marksAwarded = awarded;
            existing.facultyFeedback = input.facultyFeedback;
            existing.gradedBy = input.gradedByUserId;
            existing.gradedAt = input.now;
            existing.updatedAt = input.now;
            const dto = toSubmissionDto(existing);
            if (input.onAudit) {
                try {
                    await input.onAudit(dto);
                }
                catch (err) {
                    Object.assign(existing, snapshot);
                    throw err;
                }
            }
            return dto;
        },
        async getStudentDashboard({ studentId, now }) {
            const student = studentMap.get(studentId);
            if (!student) {
                throw new LmsRepositoryError(404, 'STUDENT_NOT_FOUND', 'Student profile not found.');
            }
            const activeEnrollments = enrollmentsList.filter((e) => e.studentId === studentId &&
                isDigitalAccessActive(e.digitalAccessStatus, e.accessValidUntil ?? null, now, e.digitalAccessGranted));
            let totalPublishedLessonsCount = 0;
            let completedLessonsCount = 0;
            let totalPendingAssignments = 0;
            let resumeCandidate = null;
            const enrolledCourses = activeEnrollments.map((enr) => {
                const cid = enr.courseId;
                const course = courseMap.get(cid);
                const pubMods = [...modulesMap.values()]
                    .filter((m) => m.courseId === cid && m.isPublished)
                    .sort((a, b) => a.moduleNumber - b.moduleNumber);
                const orderedLessons = [];
                for (const mod of pubMods) {
                    const modLessons = [...lessonsMap.values()]
                        .filter((l) => l.moduleId === mod.id && l.isPublished)
                        .sort((a, b) => a.lessonNumber - b.lessonNumber);
                    for (const lesson of modLessons) {
                        orderedLessons.push({ mod, lesson });
                    }
                }
                let completedCourseLessons = 0;
                let nextLesson = null;
                for (const item of orderedLessons) {
                    const prog = progressMap.get(`${studentId}:${item.lesson.id}`);
                    if (prog?.status === 'COMPLETED') {
                        completedCourseLessons += 1;
                    }
                    else if (!nextLesson) {
                        nextLesson = {
                            courseId: cid,
                            courseTitle: course?.title ?? enr.courseTitle,
                            moduleId: item.mod.id,
                            moduleTitle: item.mod.title,
                            lessonId: item.lesson.id,
                            lessonTitle: item.lesson.title,
                            contentType: item.lesson.contentType,
                            watchSeconds: prog?.watchSeconds ?? 0,
                            status: prog?.status ?? 'NOT_STARTED',
                        };
                    }
                    if (prog && prog.status === 'IN_PROGRESS') {
                        const ts = prog.updatedAt.getTime();
                        if (!resumeCandidate || ts > resumeCandidate.sortTs) {
                            resumeCandidate = {
                                sortTs: ts,
                                dto: {
                                    courseId: cid,
                                    courseTitle: course?.title ?? enr.courseTitle,
                                    moduleId: item.mod.id,
                                    moduleTitle: item.mod.title,
                                    lessonId: item.lesson.id,
                                    lessonTitle: item.lesson.title,
                                    contentType: item.lesson.contentType,
                                    watchSeconds: prog.watchSeconds,
                                    status: prog.status,
                                },
                            };
                        }
                    }
                }
                totalPublishedLessonsCount += orderedLessons.length;
                completedLessonsCount += completedCourseLessons;
                const cAssignments = [...assignmentsMap.values()].filter((a) => a.courseId === cid && a.isPublished);
                let pendingAssignmentsCount = 0;
                let gradedAssignmentsCount = 0;
                for (const asn of cAssignments) {
                    const sub = [...submissionsMap.values()].find((s) => s.assignmentId === asn.id && s.studentId === studentId);
                    if (!sub || sub.status === 'RESUBMIT_REQUIRED') {
                        pendingAssignmentsCount += 1;
                    }
                    else if (sub.status === 'GRADED') {
                        gradedAssignmentsCount += 1;
                    }
                }
                totalPendingAssignments += pendingAssignmentsCount;
                return {
                    enrollmentId: enr.id,
                    enrollmentCode: enr.enrollmentCode,
                    courseId: cid,
                    courseCode: course?.courseCode ?? enr.courseSlug.toUpperCase(),
                    courseSlug: course?.slug ?? enr.courseSlug,
                    courseTitle: course?.title ?? enr.courseTitle,
                    learningMode: enr.learningMode,
                    batchCode: enr.batchCode ?? null,
                    digitalAccessStatus: enr.digitalAccessStatus,
                    digitalAccessGranted: true,
                    accessValidUntil: enr.accessValidUntil
                        ? enr.accessValidUntil.toISOString()
                        : null,
                    totalPublishedLessons: orderedLessons.length,
                    completedLessons: completedCourseLessons,
                    completionPercent: computePercent(completedCourseLessons, orderedLessons.length),
                    pendingAssignmentsCount,
                    gradedAssignmentsCount,
                    nextLesson,
                };
            });
            const resumeLearning = resumeCandidate?.dto ??
                enrolledCourses.find((c) => c.nextLesson !== null)?.nextLesson ??
                null;
            const sAttendance = attendanceList.filter((a) => a.studentId === studentId);
            const attendedSessions = sAttendance.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
            const sFees = feePlansList.filter((f) => f.studentId === studentId);
            const totalFeeNetPayableInr = sFees.reduce((sum, f) => sum + f.netPayableInr, 0);
            const totalFeePaidInr = sFees.reduce((sum, f) => sum + f.paidAmountInr, 0);
            const totalFeeBalanceDueInr = sFees.reduce((sum, f) => sum + f.balanceDueInr, 0);
            return {
                student: {
                    studentId: student.id,
                    studentCode: student.studentCode,
                    fullName: student.fullName,
                    email: student.email,
                    mobile: student.mobile,
                },
                kpis: {
                    enrolledActiveCoursesCount: enrolledCourses.length,
                    overallCompletionPercent: computePercent(completedLessonsCount, totalPublishedLessonsCount),
                    completedLessonsCount,
                    totalPublishedLessonsCount,
                    pendingAssignmentsCount: totalPendingAssignments,
                    attendancePercent: computePercent(attendedSessions, sAttendance.length),
                    attendedSessions,
                    totalAttendanceSessions: sAttendance.length,
                    totalFeeNetPayableInr,
                    totalFeePaidInr,
                    totalFeeBalanceDueInr,
                },
                resumeLearning,
                enrolledCourses,
            };
        },
        async getStudentCoursePlayer({ studentId, courseId, now }) {
            const enrollment = assertActiveEnrollmentMem(studentId, courseId, now);
            const course = courseMap.get(courseId);
            if (!course) {
                throw new LmsRepositoryError(404, 'COURSE_NOT_FOUND', 'Course not found.');
            }
            const pubMods = [...modulesMap.values()]
                .filter((m) => m.courseId === courseId && m.isPublished)
                .sort((a, b) => a.moduleNumber - b.moduleNumber);
            let totalPublishedLessons = 0;
            let completedLessons = 0;
            const modules = pubMods.map((mod) => {
                const modLessons = [...lessonsMap.values()]
                    .filter((l) => l.moduleId === mod.id && l.isPublished)
                    .sort((a, b) => a.lessonNumber - b.lessonNumber);
                let modCompleted = 0;
                const lessons = modLessons.map((l) => {
                    const prog = progressMap.get(`${studentId}:${l.id}`);
                    const status = prog?.status ?? 'NOT_STARTED';
                    if (status === 'COMPLETED')
                        modCompleted += 1;
                    return {
                        id: l.id,
                        moduleId: l.moduleId,
                        lessonNumber: l.lessonNumber,
                        title: l.title,
                        contentType: l.contentType,
                        summary: l.summary,
                        bodyMarkdown: l.bodyMarkdown,
                        videoEmbedUrl: l.videoEmbedUrl,
                        durationMinutes: l.durationMinutes,
                        isPreview: l.isPreview,
                        progress: {
                            status,
                            watchSeconds: prog?.watchSeconds ?? 0,
                            completedAt: prog?.completedAt
                                ? prog.completedAt.toISOString()
                                : null,
                            updatedAt: prog?.updatedAt ? prog.updatedAt.toISOString() : null,
                        },
                    };
                });
                totalPublishedLessons += lessons.length;
                completedLessons += modCompleted;
                return {
                    id: mod.id,
                    moduleNumber: mod.moduleNumber,
                    title: mod.title,
                    description: mod.description,
                    completedLessons: modCompleted,
                    totalLessons: lessons.length,
                    lessons,
                };
            });
            const studyMaterials = [...materialsMap.values()]
                .filter((m) => m.courseId === courseId && m.isActive)
                .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
                .map(toMaterialDto);
            const assignments = [
                ...assignmentsMap.values(),
            ]
                .filter((a) => a.courseId === courseId && a.isPublished)
                .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
                .map((asn) => {
                const mod = asn.moduleId ? modulesMap.get(asn.moduleId) : undefined;
                const sub = [...submissionsMap.values()].find((s) => s.assignmentId === asn.id && s.studentId === studentId);
                return {
                    id: asn.id,
                    assignmentCode: asn.assignmentCode,
                    moduleId: asn.moduleId,
                    moduleTitle: mod?.title ?? null,
                    title: asn.title,
                    instructions: asn.instructions,
                    maxMarks: asn.maxMarks,
                    passingMarks: asn.passingMarks,
                    dueDaysFromEnrolment: asn.dueDaysFromEnrolment,
                    submission: sub
                        ? {
                            id: sub.id,
                            status: sub.status,
                            submissionText: sub.submissionText,
                            attachmentRef: sub.attachmentRef,
                            marksAwarded: sub.marksAwarded,
                            passed: sub.status === 'GRADED' && sub.marksAwarded !== null
                                ? sub.marksAwarded >= asn.passingMarks
                                : null,
                            facultyFeedback: sub.facultyFeedback,
                            submittedAt: sub.submittedAt.toISOString(),
                            gradedAt: sub.gradedAt ? sub.gradedAt.toISOString() : null,
                        }
                        : null,
                };
            });
            return {
                enrollmentId: enrollment.id,
                enrollmentCode: enrollment.enrollmentCode,
                courseId: course.id,
                courseCode: course.courseCode,
                courseSlug: course.slug,
                courseTitle: course.title,
                learningMode: enrollment.learningMode,
                batchCode: enrollment.batchCode ?? null,
                digitalAccessStatus: enrollment.digitalAccessStatus,
                digitalAccessGranted: true,
                accessValidUntil: enrollment.accessValidUntil
                    ? enrollment.accessValidUntil.toISOString()
                    : null,
                totalPublishedLessons,
                completedLessons,
                completionPercent: computePercent(completedLessons, totalPublishedLessons),
                modules,
                studyMaterials,
                assignments,
            };
        },
        async listStudentCourseMaterials({ studentId, courseId, now }) {
            assertActiveEnrollmentMem(studentId, courseId, now);
            return [...materialsMap.values()]
                .filter((m) => m.courseId === courseId && m.isActive)
                .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
                .map(toMaterialDto);
        },
        async upsertStudentLessonProgress(input) {
            const lesson = lessonsMap.get(input.lessonId);
            if (!lesson || !lesson.isPublished) {
                throw new LmsRepositoryError(404, 'LESSON_NOT_FOUND', 'Published lesson not found.');
            }
            const mod = modulesMap.get(lesson.moduleId);
            if (!mod || !mod.isPublished) {
                throw new LmsRepositoryError(404, 'LESSON_NOT_FOUND', 'Published lesson not found.');
            }
            const enrollment = assertActiveEnrollmentMem(input.studentId, lesson.courseId, input.now);
            const student = studentMap.get(input.studentId);
            const key = `${input.studentId}:${lesson.id}`;
            const existing = progressMap.get(key);
            const wasCompleted = existing?.status === 'COMPLETED';
            const nextWatchSeconds = existing
                ? Math.max(existing.watchSeconds, input.watchSeconds)
                : input.watchSeconds;
            const completedAt = input.status === 'COMPLETED'
                ? (existing?.completedAt ?? input.now)
                : null;
            const snapshot = existing ? { ...existing } : null;
            const saved = existing
                ? {
                    ...existing,
                    enrollmentId: enrollment.id,
                    status: input.status,
                    watchSeconds: nextWatchSeconds,
                    completedAt,
                    updatedAt: input.now,
                }
                : {
                    id: randomUUID(),
                    studentId: input.studentId,
                    enrollmentId: enrollment.id,
                    courseId: lesson.courseId,
                    lessonId: lesson.id,
                    status: input.status,
                    watchSeconds: nextWatchSeconds,
                    completedAt,
                    updatedAt: input.now,
                };
            progressMap.set(key, saved);
            const pubModIds = new Set([...modulesMap.values()]
                .filter((m) => m.courseId === lesson.courseId && m.isPublished)
                .map((m) => m.id));
            const pubLessonIds = new Set([...lessonsMap.values()]
                .filter((l) => l.courseId === lesson.courseId &&
                l.isPublished &&
                pubModIds.has(l.moduleId))
                .map((l) => l.id));
            let completedLessons = 0;
            for (const lId of pubLessonIds) {
                if (progressMap.get(`${input.studentId}:${lId}`)?.status === 'COMPLETED') {
                    completedLessons += 1;
                }
            }
            const totalPublishedLessons = pubLessonIds.size;
            const courseCompletionPercent = computePercent(completedLessons, totalPublishedLessons);
            const newlyCompleted = !wasCompleted && saved.status === 'COMPLETED';
            const result = {
                id: saved.id,
                studentId: saved.studentId,
                studentCode: student?.studentCode ?? '',
                enrollmentId: saved.enrollmentId,
                enrollmentCode: enrollment.enrollmentCode,
                courseId: saved.courseId,
                lessonId: saved.lessonId,
                status: saved.status,
                watchSeconds: saved.watchSeconds,
                completedAt: saved.completedAt ? saved.completedAt.toISOString() : null,
                updatedAt: saved.updatedAt.toISOString(),
                completedLessons,
                totalPublishedLessons,
                courseCompletionPercent,
                newlyCompleted,
            };
            if (input.onAudit && newlyCompleted) {
                try {
                    await input.onAudit(result);
                }
                catch (err) {
                    if (snapshot)
                        progressMap.set(key, snapshot);
                    else
                        progressMap.delete(key);
                    throw err;
                }
            }
            return result;
        },
        async submitStudentAssignment(input) {
            const assignment = assignmentsMap.get(input.assignmentId);
            if (!assignment) {
                throw new LmsRepositoryError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment not found.');
            }
            if (!assignment.isPublished) {
                throw new LmsRepositoryError(403, 'ASSIGNMENT_NOT_PUBLISHED', 'This assignment is not published for student submissions.');
            }
            const enrollment = assertActiveEnrollmentMem(input.studentId, assignment.courseId, input.now);
            const existing = [...submissionsMap.values()].find((s) => s.assignmentId === assignment.id && s.studentId === input.studentId);
            if (existing && existing.status === 'GRADED') {
                throw new LmsRepositoryError(409, 'SUBMISSION_ALREADY_GRADED', 'This assignment submission has already been graded and cannot be overwritten.');
            }
            if (existing) {
                existing.enrollmentId = enrollment.id;
                existing.submissionText = input.submissionText;
                existing.attachmentRef = input.attachmentRef ?? null;
                existing.status = 'SUBMITTED';
                existing.submittedAt = input.now;
                existing.updatedAt = input.now;
                return toSubmissionDto(existing);
            }
            const stored = {
                id: randomUUID(),
                assignmentId: assignment.id,
                studentId: input.studentId,
                enrollmentId: enrollment.id,
                submissionText: input.submissionText,
                attachmentRef: input.attachmentRef ?? null,
                status: 'SUBMITTED',
                marksAwarded: null,
                facultyFeedback: null,
                gradedBy: null,
                submittedAt: input.now,
                gradedAt: null,
                updatedAt: input.now,
            };
            submissionsMap.set(stored.id, stored);
            return toSubmissionDto(stored);
        },
    };
}
//# sourceMappingURL=lmsRepository.js.map
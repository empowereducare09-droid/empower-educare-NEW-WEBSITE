import { boolean, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, varchar, } from 'drizzle-orm/pg-core';
import { adminUsers } from './admin.js';
import { courses } from './courses.js';
/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 3.0 CRM & ADMISSIONS SCHEMA
 *
 * Covers the complete Lead-to-Admission lifecycle inside the independent
 * `empower_master_admin` PostgreSQL database:
 * - `crm_leads` (10 lifecycle statuses, attribution/UTM, idempotency protection)
 * - `crm_lead_followups` (counselor call/WhatsApp/visit activity log)
 * - `crm_lead_status_history` (append-only status transition log with mandatory LOST/NOT_INTERESTED reason)
 * - `students` (confirmed student master profiles)
 * - `admissions` (confirmed admission records with Online vs Optional Classroom fee separation)
 * - `course_enrollments` (student course enrollments & digital access validity tracking)
 */
export const crmLeadStatusEnum = pgEnum('crm_lead_status', [
    'NEW',
    'CONTACTED',
    'INTERESTED',
    'FOLLOW_UP_REQUIRED',
    'COUNSELING_SCHEDULED',
    'ADMISSION_IN_PROGRESS',
    'CONVERTED',
    'NOT_INTERESTED',
    'LOST',
    'ARCHIVED',
]);
export const crmLeadPriorityEnum = pgEnum('crm_lead_priority', [
    'LOW',
    'MEDIUM',
    'HIGH',
    'HOT',
]);
export const crmLeadSourceEnum = pgEnum('crm_lead_source', [
    'WEBSITE_ADMISSION_FORM',
    'WEBSITE_CONTACT_FORM',
    'CAREER_QUIZ',
    'PHONE_CALL',
    'CAMPUS_WALKIN',
    'WHATSAPP',
    'REFERRAL',
    'PARTNER',
    'MANUAL_ADMIN',
]);
export const crmFollowUpChannelEnum = pgEnum('crm_followup_channel', [
    'CALL',
    'WHATSAPP',
    'EMAIL',
    'CAMPUS_VISIT',
    'ONLINE_COUNSELING',
    'NOTE',
]);
export const admissionStatusEnum = pgEnum('admission_status', [
    'PROVISIONAL',
    'CONFIRMED',
    'ACTIVE',
    'COMPLETED',
    'ON_HOLD',
    'CANCELLED',
]);
export const digitalAccessStatusEnum = pgEnum('digital_access_status', [
    'PENDING_ACTIVATION',
    'ACTIVE',
    'EXPIRED',
    'REVOKED',
]);
export const crmLeads = pgTable('crm_leads', {
    id: uuid('id').defaultRandom().primaryKey(),
    leadRef: varchar('lead_ref', { length: 32 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 128 }),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    mobile: varchar('mobile', { length: 20 }).notNull(),
    email: varchar('email', { length: 160 }),
    cityOrArea: varchar('city_or_area', { length: 140 }),
    qualification: varchar('qualification', { length: 120 }),
    organizationName: varchar('organization_name', { length: 160 }),
    courseId: uuid('course_id').references(() => courses.id, { onDelete: 'set null' }),
    courseSlug: varchar('course_slug', { length: 140 }),
    courseTitle: varchar('course_title', { length: 220 }),
    learningMode: varchar('learning_mode', { length: 32 }).default('Online').notNull(),
    source: crmLeadSourceEnum('source').default('WEBSITE_ADMISSION_FORM').notNull(),
    sourceDetail: varchar('source_detail', { length: 160 }),
    utmSource: varchar('utm_source', { length: 120 }),
    utmMedium: varchar('utm_medium', { length: 120 }),
    utmCampaign: varchar('utm_campaign', { length: 120 }),
    status: crmLeadStatusEnum('status').default('NEW').notNull(),
    priority: crmLeadPriorityEnum('priority').default('MEDIUM').notNull(),
    assignedCounselorId: uuid('assigned_counselor_id').references(() => adminUsers.id, {
        onDelete: 'set null',
    }),
    nextFollowUpAt: timestamp('next_follow_up_at', { withTimezone: true }),
    lastContactedAt: timestamp('last_contacted_at', { withTimezone: true }),
    message: text('message'),
    quizPayload: jsonb('quiz_payload').$type().default(null),
    closureReason: text('closure_reason'),
    convertedAdmissionId: uuid('converted_admission_id'),
    consentAccepted: boolean('consent_accepted').default(true).notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => adminUsers.id, {
        onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
    uniqueIndex('crm_leads_lead_ref_uidx').on(table.leadRef),
    uniqueIndex('crm_leads_idempotency_key_uidx').on(table.idempotencyKey),
    index('crm_leads_status_idx').on(table.status),
    index('crm_leads_assigned_idx').on(table.assignedCounselorId),
    index('crm_leads_next_followup_idx').on(table.nextFollowUpAt),
    index('crm_leads_mobile_idx').on(table.mobile),
]);
export const crmLeadFollowups = pgTable('crm_lead_followups', {
    id: uuid('id').defaultRandom().primaryKey(),
    leadId: uuid('lead_id')
        .notNull()
        .references(() => crmLeads.id, { onDelete: 'cascade' }),
    counselorUserId: uuid('counselor_user_id').references(() => adminUsers.id, {
        onDelete: 'set null',
    }),
    channel: crmFollowUpChannelEnum('channel').default('CALL').notNull(),
    summary: text('summary').notNull(),
    outcome: varchar('outcome', { length: 160 }),
    nextFollowUpAt: timestamp('next_follow_up_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [index('crm_lead_followups_lead_idx').on(table.leadId)]);
export const crmLeadStatusHistory = pgTable('crm_lead_status_history', {
    id: uuid('id').defaultRandom().primaryKey(),
    leadId: uuid('lead_id')
        .notNull()
        .references(() => crmLeads.id, { onDelete: 'cascade' }),
    previousStatus: crmLeadStatusEnum('previous_status'),
    nextStatus: crmLeadStatusEnum('next_status').notNull(),
    reason: text('reason'),
    changedByUserId: uuid('changed_by_user_id').references(() => adminUsers.id, {
        onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [index('crm_lead_status_history_lead_idx').on(table.leadId)]);
export const students = pgTable('students', {
    id: uuid('id').defaultRandom().primaryKey(),
    studentCode: varchar('student_code', { length: 32 }).notNull(),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    mobile: varchar('mobile', { length: 20 }).notNull(),
    email: varchar('email', { length: 160 }),
    cityOrArea: varchar('city_or_area', { length: 140 }),
    qualification: varchar('qualification', { length: 120 }),
    sourceLeadId: uuid('source_lead_id').references(() => crmLeads.id, {
        onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
    uniqueIndex('students_student_code_uidx').on(table.studentCode),
    index('students_mobile_idx').on(table.mobile),
]);
export const admissions = pgTable('admissions', {
    id: uuid('id').defaultRandom().primaryKey(),
    admissionNumber: varchar('admission_number', { length: 32 }).notNull(),
    studentId: uuid('student_id')
        .notNull()
        .references(() => students.id, { onDelete: 'restrict' }),
    sourceLeadId: uuid('source_lead_id').references(() => crmLeads.id, {
        onDelete: 'set null',
    }),
    courseId: uuid('course_id').references(() => courses.id, { onDelete: 'set null' }),
    courseSlug: varchar('course_slug', { length: 140 }).notNull(),
    courseTitle: varchar('course_title', { length: 220 }).notNull(),
    learningMode: varchar('learning_mode', { length: 32 }).notNull(),
    batchCode: varchar('batch_code', { length: 64 }),
    campusLocation: varchar('campus_location', { length: 120 }),
    onlineFeeInr: integer('online_fee_inr'),
    optionalClassroomOpted: boolean('optional_classroom_opted').default(false).notNull(),
    optionalClassroomFeeInr: integer('optional_classroom_fee_inr'),
    discountInr: integer('discount_inr').default(0).notNull(),
    netPayableInr: integer('net_payable_inr'),
    paymentSummaryNote: varchar('payment_summary_note', { length: 300 }),
    admissionStatus: admissionStatusEnum('admission_status').default('CONFIRMED').notNull(),
    digitalAccessStatus: digitalAccessStatusEnum('digital_access_status')
        .default('PENDING_ACTIVATION')
        .notNull(),
    digitalAccessMonths: integer('digital_access_months'),
    counselorUserId: uuid('counselor_user_id').references(() => adminUsers.id, {
        onDelete: 'set null',
    }),
    remarks: text('remarks'),
    admittedAt: timestamp('admitted_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
    uniqueIndex('admissions_admission_number_uidx').on(table.admissionNumber),
    index('admissions_student_idx').on(table.studentId),
    index('admissions_status_idx').on(table.admissionStatus),
]);
export const courseEnrollments = pgTable('course_enrollments', {
    id: uuid('id').defaultRandom().primaryKey(),
    enrollmentCode: varchar('enrollment_code', { length: 32 }).notNull(),
    admissionId: uuid('admission_id')
        .notNull()
        .references(() => admissions.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
        .notNull()
        .references(() => students.id, { onDelete: 'restrict' }),
    courseId: uuid('course_id').references(() => courses.id, { onDelete: 'set null' }),
    courseSlug: varchar('course_slug', { length: 140 }).notNull(),
    courseTitle: varchar('course_title', { length: 220 }).notNull(),
    learningMode: varchar('learning_mode', { length: 32 }).notNull(),
    batchCode: varchar('batch_code', { length: 64 }),
    digitalAccessStatus: digitalAccessStatusEnum('digital_access_status')
        .default('PENDING_ACTIVATION')
        .notNull(),
    accessValidUntil: timestamp('access_valid_until', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
    uniqueIndex('course_enrollments_code_uidx').on(table.enrollmentCode),
    index('course_enrollments_admission_idx').on(table.admissionId),
    index('course_enrollments_student_idx').on(table.studentId),
]);
//# sourceMappingURL=crm.js.map
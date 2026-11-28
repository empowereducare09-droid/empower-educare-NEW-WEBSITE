import { randomUUID } from 'node:crypto';
import { and, desc, eq, ilike, ne, or } from 'drizzle-orm';
import type { MasterAdminDb, MasterAdminTransaction } from '../db/client.js';
import { adminUsers } from '../db/schema/admin.js';
import { academicBatches, batchStudentAssignments } from '../db/schema/academics.js';
import { courses, courseSlugAliases } from '../db/schema/courses.js';
import {
  admissions,
  courseEnrollments,
  crmLeadFollowups,
  crmLeads,
  crmLeadStatusHistory,
  students,
  type AdmissionStatus,
  type CrmFollowUpChannel,
  type CrmLeadPriority,
  type CrmLeadSource,
  type CrmLeadStatus,
  type CrmLeadTemperature,
  type DigitalAccessStatus,
} from '../db/schema/crm.js';
import { deriveDefaultLeadTemperature, normalizeMobile } from './crmValidation.js';
import { studentProfiles } from '../db/schema/finance.js';
import {
  buildPrivateStudentDocsFolderPath,
  DEFAULT_RECONCILED_REGISTER_FIELDS,
  extractReconciledRegisterFields,
  type ReconciledRegisterFields,
  type ReconciledStudentDocument,
  type ReconciledStudentDocumentType,
} from './reconciledRegister.js';

export class CrmRepositoryError extends Error {
  readonly statusCode: 400 | 404 | 409;
  readonly code: string;

  constructor(statusCode: 400 | 404 | 409, code: string, message: string) {
    super(message);
    this.name = 'CrmRepositoryError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface CrmCounselorDto {
  readonly id: string;
  readonly email: string;
  readonly displayName: string | null;
}

export interface CrmFollowUpDto {
  readonly id: string;
  readonly leadId: string;
  readonly counselorUserId: string | null;
  readonly counselorLabel: string | null;
  readonly channel: CrmFollowUpChannel;
  readonly summary: string;
  readonly outcome: string | null;
  readonly nextFollowUpAt: string | null;
  readonly createdAt: string;
}

export interface CrmStatusHistoryDto {
  readonly id: string;
  readonly leadId: string;
  readonly previousStatus: CrmLeadStatus | null;
  readonly nextStatus: CrmLeadStatus;
  readonly reason: string | null;
  readonly changedByUserId: string | null;
  readonly changedByLabel: string | null;
  readonly createdAt: string;
}

export interface CrmLeadDto {
  readonly id: string;
  readonly leadRef: string;
  readonly fullName: string;
  readonly mobile: string;
  readonly email: string | null;
  readonly cityOrArea: string | null;
  readonly qualification: string | null;
  readonly organizationName: string | null;
  readonly courseSlug: string | null;
  readonly courseTitle: string | null;
  readonly learningMode: string;
  readonly source: CrmLeadSource;
  readonly sourceDetail: string | null;
  readonly utmSource: string | null;
  readonly utmMedium: string | null;
  readonly utmCampaign: string | null;
  readonly status: CrmLeadStatus;
  readonly priority: CrmLeadPriority;
  readonly temperature: CrmLeadTemperature;
  readonly assignedCounselorId: string | null;
  readonly assignedCounselorLabel: string | null;
  readonly nextFollowUpAt: string | null;
  readonly nextAction: string | null;
  readonly lastContactedAt: string | null;
  readonly message: string | null;
  readonly remarks: string | null;
  readonly closureReason: string | null;
  readonly convertedAdmissionId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CrmLeadDetailDto extends CrmLeadDto {
  readonly followUps: readonly CrmFollowUpDto[];
  readonly statusHistory: readonly CrmStatusHistoryDto[];
}

export type CrmDuplicateMatchReason = 'PHONE' | 'EMAIL' | 'NAME';

export interface CrmDuplicateMatchDto {
  readonly id: string;
  readonly leadRef: string;
  readonly fullName: string;
  readonly mobile: string;
  readonly email: string | null;
  readonly status: CrmLeadStatus;
  readonly courseTitle: string | null;
  readonly assignedCounselorLabel: string | null;
  readonly matchedReasons: readonly CrmDuplicateMatchReason[];
  readonly createdAt: string;
}

export interface CrmDashboardKpisDto {
  readonly totalLeads: number;
  readonly newLeads: number;
  readonly myLeads: number;
  readonly todayFollowUps: number;
  readonly overdueFollowUps: number;
  readonly hotLeads: number;
  readonly convertedLeads: number;
  readonly conversionRatePercent: number;
  readonly pipelineCounts?: Readonly<Record<CrmLeadStatus, number>>;
  readonly temperatureCounts?: Readonly<Record<CrmLeadTemperature, number>>;
}

export interface StudentDto {
  readonly id: string;
  readonly studentCode: string;
  readonly fullName: string;
  readonly mobile: string;
  readonly email: string | null;
  readonly cityOrArea: string | null;
  readonly qualification: string | null;
  readonly createdAt: string;
}

export interface CourseEnrollmentDto {
  readonly id: string;
  readonly enrollmentCode: string;
  readonly admissionId: string;
  readonly studentId: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: string;
  readonly batchCode: string | null;
  readonly digitalAccessStatus: DigitalAccessStatus;
  readonly accessValidUntil: string | null;
  readonly createdAt: string;
}

export interface AdmissionDto extends ReconciledRegisterFields {
  readonly id: string;
  readonly admissionNumber: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly studentMobile: string;
  readonly studentEmail: string | null;
  readonly studentDateOfBirth?: string | null;
  readonly studentGender?: string | null;
  readonly studentAddress?: string | null;
  readonly applicationSource?: string | null;
  readonly sourceLeadId: string | null;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: string;
  readonly batchCode: string | null;
  readonly campusLocation: string | null;
  readonly onlineFeeInr: number | null;
  readonly optionalClassroomOpted: boolean;
  readonly optionalClassroomFeeInr: number | null;
  readonly discountInr: number;
  readonly netPayableInr: number | null;
  readonly paymentSummaryNote: string | null;
  readonly admissionStatus: AdmissionStatus;
  readonly digitalAccessStatus: DigitalAccessStatus;
  readonly digitalAccessMonths: number | null;
  readonly remarks: string | null;
  readonly admittedAt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly enrollment: CourseEnrollmentDto | null;
}

export interface PaginatedCrmResult<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface CreateLeadInput {
  readonly idempotencyKey?: string | null;
  readonly fullName: string;
  readonly mobile: string;
  readonly email: string | null;
  readonly cityOrArea: string | null;
  readonly qualification: string | null;
  readonly organizationName: string | null;
  readonly courseSlug: string | null;
  readonly courseTitle: string | null;
  readonly learningMode: string;
  readonly source: CrmLeadSource;
  readonly sourceDetail: string | null;
  readonly utmSource: string | null;
  readonly utmMedium: string | null;
  readonly utmCampaign: string | null;
  readonly priority: CrmLeadPriority;
  readonly temperature?: CrmLeadTemperature;
  readonly assignedCounselorId: string | null;
  readonly nextFollowUpAt: Date | null;
  readonly nextAction?: string | null;
  readonly message: string | null;
  readonly remarks?: string | null;
  readonly quizPayload?: Record<string, unknown> | null;
  readonly createdByUserId: string | null;
  readonly now: Date;
}

export interface ConvertLeadToAdmissionInput {
  readonly leadId: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: string;
  readonly batchCode: string | null;
  readonly campusLocation: string | null;
  readonly onlineFeeInr: number | null;
  readonly optionalClassroomOpted: boolean;
  readonly optionalClassroomFeeInr: number | null;
  readonly discountInr: number;
  readonly paymentSummaryNote: string | null;
  readonly digitalAccessMonths: number | null;
  readonly digitalAccessStatus: DigitalAccessStatus;
  readonly remarks: string | null;
  readonly actorUserId: string;
  readonly now: Date;
}

export interface CrmAdmissionsRepository {
  getDashboardKpis(actorUserId: string, now: Date): Promise<CrmDashboardKpisDto>;
  listCounselors(): Promise<readonly CrmCounselorDto[]>;
  listLeads(params: {
    readonly tab: 'all' | 'my_leads' | 'today_followups' | 'overdue' | 'hot_leads';
    readonly status?: CrmLeadStatus;
    readonly priority?: CrmLeadPriority;
    readonly temperature?: CrmLeadTemperature;
    readonly source?: CrmLeadSource;
    readonly assignedCounselorId?: string;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
    readonly actorUserId: string;
    readonly now: Date;
  }): Promise<PaginatedCrmResult<CrmLeadDto>>;
  findPotentialDuplicates(params: {
    readonly mobile?: string | null;
    readonly email?: string | null;
    readonly fullName?: string | null;
    readonly excludeLeadId?: string | null;
  }): Promise<readonly CrmDuplicateMatchDto[]>;
  getLeadDetail(leadId: string): Promise<CrmLeadDetailDto | null>;
  createLead(
    input: CreateLeadInput,
    onAudit?: (lead: CrmLeadDto, tx?: MasterAdminTransaction) => Promise<void>
  ): Promise<{ readonly lead: CrmLeadDto; readonly deduplicated: boolean }>;
  updateLead(params: {
    readonly leadId: string;
    readonly patch: Partial<{
      readonly fullName: string;
      readonly mobile: string;
      readonly email: string | null;
      readonly cityOrArea: string | null;
      readonly qualification: string | null;
      readonly organizationName: string | null;
      readonly courseSlug: string | null;
      readonly courseTitle: string | null;
      readonly learningMode: string;
      readonly source: CrmLeadSource;
      readonly sourceDetail: string | null;
      readonly priority: CrmLeadPriority;
      readonly temperature: CrmLeadTemperature;
      readonly assignedCounselorId: string | null;
      readonly nextFollowUpAt: Date | null;
      readonly nextAction: string | null;
      readonly message: string | null;
      readonly remarks: string | null;
    }>;
    readonly now: Date;
    readonly onAudit?: (lead: CrmLeadDto, tx?: MasterAdminTransaction) => Promise<void>;
  }): Promise<CrmLeadDto>;
  assignLead(params: {
    readonly leadId: string;
    readonly counselorUserId: string | null;
    readonly now: Date;
    readonly onAudit?: (
      lead: CrmLeadDto,
      previousCounselorId: string | null,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<CrmLeadDto>;
  transitionLeadStatus(params: {
    readonly leadId: string;
    readonly nextStatus: CrmLeadStatus;
    readonly reason: string | null;
    readonly nextFollowUpAt: Date | null;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      lead: CrmLeadDto,
      previousStatus: CrmLeadStatus,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<CrmLeadDetailDto>;
  logFollowUp(params: {
    readonly leadId: string;
    readonly channel: CrmFollowUpChannel;
    readonly summary: string;
    readonly outcome: string | null;
    readonly nextFollowUpAt: Date | null;
    readonly nextAction?: string | null;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (
      lead: CrmLeadDto,
      followUp: CrmFollowUpDto,
      tx?: MasterAdminTransaction
    ) => Promise<void>;
  }): Promise<{ readonly lead: CrmLeadDetailDto; readonly followUp: CrmFollowUpDto }>;
  convertLeadToAdmission(
    input: ConvertLeadToAdmissionInput,
    onAudit?: (
      admission: AdmissionDto,
      lead: CrmLeadDto,
      tx?: MasterAdminTransaction
    ) => Promise<void>
  ): Promise<{ readonly admission: AdmissionDto; readonly lead: CrmLeadDetailDto }>;
  listAdmissions(params: {
    readonly status?: AdmissionStatus;
    readonly digitalAccessStatus?: DigitalAccessStatus;
    readonly learningMode?: 'Online' | 'Classroom' | 'Hybrid';
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedCrmResult<AdmissionDto>>;
  getAdmissionById(admissionId: string): Promise<AdmissionDto | null>;
  updateAdmission(params: {
    readonly admissionId: string;
    readonly patch: Partial<{
      readonly learningMode: 'Online' | 'Classroom' | 'Hybrid';
      readonly batchCode: string | null;
      readonly campusLocation: string | null;
      readonly onlineFeeInr: number | null;
      readonly optionalClassroomOpted: boolean;
      readonly optionalClassroomFeeInr: number | null;
      readonly discountInr: number;
      readonly digitalAccessMonths: number | null;
      readonly admissionStatus: AdmissionStatus;
      readonly digitalAccessStatus: DigitalAccessStatus;
      readonly paymentSummaryNote: string | null;
      readonly remarks: string | null;
    } & ReconciledRegisterFields>;
    readonly now: Date;
    readonly onAudit?: (admission: AdmissionDto, tx?: MasterAdminTransaction) => Promise<void>;
  }): Promise<AdmissionDto>;
  enrollExistingStudent(
    input: EnrollExistingStudentInput,
    onAudit?: (admission: AdmissionDto, tx?: MasterAdminTransaction) => Promise<void>
  ): Promise<AdmissionDto>;
  submitPublicAdmissionApplication(
    input: SubmitPublicAdmissionInput,
    onAudit?: (admission: AdmissionDto, tx?: MasterAdminTransaction) => Promise<void>
  ): Promise<{ readonly admission: AdmissionDto; readonly deduplicated: boolean }>;
}

export interface SubmitPublicAdmissionDocumentInput {
  readonly title: string;
  readonly documentType: ReconciledStudentDocumentType;
  readonly fileName: string;
  readonly mimeType: string;
  readonly dataUrl: string;
}

export interface SubmitPublicAdmissionInput {
  readonly idempotencyKey?: string | null;
  readonly studentName: string;
  readonly dateOfBirth: string;
  readonly gender: string;
  readonly mobile: string;
  readonly email: string | null;
  readonly residentialAddress: string;
  readonly academicQualification: string;
  readonly guardianName: string;
  readonly guardianContact: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: 'Online' | 'Classroom' | 'Hybrid';
  readonly preferredBatchTiming: string;
  readonly studentPhotoUrl: string | null;
  readonly supportingDocuments: readonly SubmitPublicAdmissionDocumentInput[];
  readonly remarks: string | null;
  readonly now: Date;
}

export interface EnrollExistingStudentInput {
  readonly studentId: string;
  readonly courseId: string;
  readonly courseTitle: string | null;
  readonly learningMode: 'Online' | 'Classroom' | 'Hybrid';
  readonly onlineFeeInr: number | null;
  readonly optionalClassroomOpted: boolean;
  readonly optionalClassroomFeeInr: number | null;
  readonly discountInr: number;
  readonly digitalAccessMonths: number | null;
  readonly digitalAccessStatus: DigitalAccessStatus;
  readonly batchId: string | null;
  readonly campusLocation: string | null;
  readonly paymentSummaryNote: string | null;
  readonly remarks: string | null;
  readonly actorUserId: string;
  readonly now: Date;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuidString(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

function generateShortCode(prefix: string, now: Date): string {
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const suffix = randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
  return `${prefix}-${ym}-${suffix}`;
}

function computeNetPayable(
  onlineFeeInr: number | null,
  optionalClassroomOpted: boolean,
  optionalClassroomFeeInr: number | null,
  discountInr: number
): number | null {
  if (onlineFeeInr === null && (!optionalClassroomOpted || optionalClassroomFeeInr === null)) {
    return null;
  }
  const gross =
    (onlineFeeInr ?? 0) + (optionalClassroomOpted ? (optionalClassroomFeeInr ?? 0) : 0);
  return Math.max(0, gross - Math.max(0, discountInr));
}

function isSameUtcDay(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

const CLOSED_STATUSES = new Set<CrmLeadStatus>([
  'CONVERTED',
  'LOST',
  'NOT_INTERESTED',
  'ARCHIVED',
]);

function normalizeComparableName(raw?: string | null): string {
  return (raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function buildPipelineAndTemperatureCounts(leads: readonly CrmLeadDto[]): {
  readonly pipelineCounts: Record<CrmLeadStatus, number>;
  readonly temperatureCounts: Record<CrmLeadTemperature, number>;
} {
  const pipelineCounts: Record<CrmLeadStatus, number> = {
    NEW: 0,
    CONTACTED: 0,
    INTERESTED: 0,
    FOLLOW_UP_REQUIRED: 0,
    COUNSELING_SCHEDULED: 0,
    ADMISSION_IN_PROGRESS: 0,
    CONVERTED: 0,
    NOT_INTERESTED: 0,
    LOST: 0,
    ARCHIVED: 0,
  };
  const temperatureCounts: Record<CrmLeadTemperature, number> = {
    HOT: 0,
    WARM: 0,
    COLD: 0,
  };
  for (const lead of leads) {
    pipelineCounts[lead.status] = (pipelineCounts[lead.status] ?? 0) + 1;
    const temp = lead.temperature ?? deriveDefaultLeadTemperature(lead.priority);
    temperatureCounts[temp] = (temperatureCounts[temp] ?? 0) + 1;
  }
  return { pipelineCounts, temperatureCounts };
}

function matchPotentialDuplicates(
  leads: readonly CrmLeadDto[],
  params: {
    readonly mobile?: string | null;
    readonly email?: string | null;
    readonly fullName?: string | null;
    readonly excludeLeadId?: string | null;
  }
): readonly CrmDuplicateMatchDto[] {
  const mobileDigits = params.mobile ? normalizeMobile(params.mobile) : '';
  const hasMobile = mobileDigits.length >= 10;
  const normalizedEmail = (params.email ?? '').trim().toLowerCase();
  const hasEmail = normalizedEmail.includes('@') && normalizedEmail.length >= 5;
  const normalizedName = normalizeComparableName(params.fullName);
  const hasName = normalizedName.length >= 3;

  if (!hasMobile && !hasEmail && !hasName) {
    return [];
  }

  const matches: CrmDuplicateMatchDto[] = [];
  for (const lead of leads) {
    if (params.excludeLeadId && lead.id === params.excludeLeadId) continue;
    const reasons: CrmDuplicateMatchReason[] = [];
    if (hasMobile && normalizeMobile(lead.mobile) === mobileDigits) {
      reasons.push('PHONE');
    }
    if (hasEmail && lead.email && lead.email.trim().toLowerCase() === normalizedEmail) {
      reasons.push('EMAIL');
    }
    if (hasName && normalizeComparableName(lead.fullName) === normalizedName) {
      reasons.push('NAME');
    }
    if (reasons.length > 0) {
      matches.push({
        id: lead.id,
        leadRef: lead.leadRef,
        fullName: lead.fullName,
        mobile: lead.mobile,
        email: lead.email,
        status: lead.status,
        courseTitle: lead.courseTitle,
        assignedCounselorLabel: lead.assignedCounselorLabel,
        matchedReasons: reasons,
        createdAt: lead.createdAt,
      });
    }
  }
  return matches.slice(0, 10);
}

function filterLeadByTab(
  lead: {
    readonly status: CrmLeadStatus;
    readonly priority: CrmLeadPriority;
    readonly temperature?: CrmLeadTemperature;
    readonly assignedCounselorId: string | null;
    readonly nextFollowUpAt: string | null;
  },
  tab: 'all' | 'my_leads' | 'today_followups' | 'overdue' | 'hot_leads',
  actorUserId: string,
  now: Date
): boolean {
  if (tab === 'all') return true;
  if (tab === 'my_leads') return lead.assignedCounselorId === actorUserId;
  if (tab === 'hot_leads') {
    const temp = lead.temperature ?? deriveDefaultLeadTemperature(lead.priority);
    return !CLOSED_STATUSES.has(lead.status) && (temp === 'HOT' || lead.priority === 'HOT');
  }
  if (!lead.nextFollowUpAt || CLOSED_STATUSES.has(lead.status)) return false;
  const due = new Date(lead.nextFollowUpAt);
  if (tab === 'today_followups') return isSameUtcDay(due, now);
  if (tab === 'overdue') return due.getTime() < now.getTime() && !isSameUtcDay(due, now);
  return true;
}

export function createDrizzleCrmRepository(db: MasterAdminDb): CrmAdmissionsRepository {
  async function loadCounselorMap(): Promise<Map<string, string>> {
    const rows = await db
      .select({
        id: adminUsers.id,
        displayName: adminUsers.displayName,
        email: adminUsers.email,
      })
      .from(adminUsers);
    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(r.id, r.displayName || r.email);
    }
    return map;
  }

  function mapLeadRow(
    row: typeof crmLeads.$inferSelect,
    counselorMap: Map<string, string>
  ): CrmLeadDto {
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
      temperature: row.temperature ?? deriveDefaultLeadTemperature(row.priority),
      assignedCounselorId: row.assignedCounselorId,
      assignedCounselorLabel: row.assignedCounselorId
        ? (counselorMap.get(row.assignedCounselorId) ?? null)
        : null,
      nextFollowUpAt: row.nextFollowUpAt ? row.nextFollowUpAt.toISOString() : null,
      nextAction: row.nextAction ?? null,
      lastContactedAt: row.lastContactedAt ? row.lastContactedAt.toISOString() : null,
      message: row.message,
      remarks: row.remarks ?? null,
      closureReason: row.closureReason,
      convertedAdmissionId: row.convertedAdmissionId,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async function buildLeadDetail(leadId: string): Promise<CrmLeadDetailDto | null> {
    const [row] = await db.select().from(crmLeads).where(eq(crmLeads.id, leadId)).limit(1);
    if (!row) return null;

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

  async function hydrateAdmission(admissionId: string): Promise<AdmissionDto | null> {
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
    if (!match) return null;

    const [enr] = await db
      .select()
      .from(courseEnrollments)
      .where(eq(courseEnrollments.admissionId, admissionId))
      .limit(1);

    const a = match.admission;
    const s = match.student;
    const [profile] = await db
      .select({ address: studentProfiles.address })
      .from(studentProfiles)
      .where(eq(studentProfiles.studentId, s.id))
      .limit(1);
    const genderMatch = a.remarks?.match(/Gender:\s*([^|\n]+)/i);
    const isOnlinePublicApp = Boolean(a.remarks?.includes('[ONLINE_ADMISSION_FORM]'));
    return {
      ...extractReconciledRegisterFields(a),
      id: a.id,
      admissionNumber: a.admissionNumber,
      studentId: s.id,
      studentCode: s.studentCode,
      studentName: s.fullName,
      studentMobile: s.mobile,
      studentEmail: s.email,
      studentDateOfBirth: s.dateOfBirth ?? null,
      studentGender: genderMatch?.[1]?.trim() ?? null,
      studentAddress: profile?.address ?? s.cityOrArea ?? null,
      applicationSource: isOnlinePublicApp
        ? 'ONLINE_ADMISSION_FORM'
        : a.sourceLeadId
          ? 'COUNSELOR_CONVERTED'
          : 'ADMIN_MANUAL',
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
      const counselorMap = new Map<string, string>();
      const mapped = all.map((r) => mapLeadRow(r, counselorMap));
      const totalLeads = mapped.length;
      const newLeads = mapped.filter((l) => l.status === 'NEW').length;
      const myLeads = mapped.filter((l) => l.assignedCounselorId === actorUserId).length;
      const todayFollowUps = mapped.filter((l) =>
        filterLeadByTab(l, 'today_followups', actorUserId, now)
      ).length;
      const overdueFollowUps = mapped.filter((l) =>
        filterLeadByTab(l, 'overdue', actorUserId, now)
      ).length;
      const hotLeads = mapped.filter((l) =>
        filterLeadByTab(l, 'hot_leads', actorUserId, now)
      ).length;
      const convertedLeads = mapped.filter((l) => l.status === 'CONVERTED').length;
      const conversionRatePercent =
        totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 1000) / 10 : 0;
      const { pipelineCounts, temperatureCounts } = buildPipelineAndTemperatureCounts(mapped);

      return {
        totalLeads,
        newLeads,
        myLeads,
        todayFollowUps,
        overdueFollowUps,
        hotLeads,
        convertedLeads,
        conversionRatePercent,
        pipelineCounts,
        temperatureCounts,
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
      if (params.status) conditions.push(eq(crmLeads.status, params.status));
      if (params.priority) conditions.push(eq(crmLeads.priority, params.priority));
      if (params.temperature) conditions.push(eq(crmLeads.temperature, params.temperature));
      if (params.source) conditions.push(eq(crmLeads.source, params.source));
      if (params.assignedCounselorId) {
        conditions.push(eq(crmLeads.assignedCounselorId, params.assignedCounselorId));
      }
      if (params.search && params.search.trim()) {
        const pattern = `%${params.search.trim()}%`;
        conditions.push(
          or(
            ilike(crmLeads.fullName, pattern),
            ilike(crmLeads.mobile, pattern),
            ilike(crmLeads.leadRef, pattern),
            ilike(crmLeads.courseTitle, pattern)
          )
        );
      }

      const rows =
        conditions.length > 0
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

    async findPotentialDuplicates(params) {
      const counselorMap = await loadCounselorMap();
      const rows = await db.select().from(crmLeads).orderBy(desc(crmLeads.createdAt));
      return matchPotentialDuplicates(
        rows.map((r) => mapLeadRow(r, counselorMap)),
        params
      );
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
            temperature: input.temperature ?? deriveDefaultLeadTemperature(input.priority),
            assignedCounselorId: input.assignedCounselorId,
            nextFollowUpAt: input.nextFollowUpAt,
            nextAction: input.nextAction ?? null,
            message: input.message,
            remarks: input.remarks ?? null,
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
        if (onAudit) await onAudit(dto, tx);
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
        if (params.onAudit) await params.onAudit(dto, tx);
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
        const dto = mapLeadRow(updated!, counselorMap);
        if (params.onAudit) await params.onAudit(dto, existing.assignedCounselorId, tx);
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
            closureReason:
              params.nextStatus === 'LOST' || params.nextStatus === 'NOT_INTERESTED'
                ? params.reason
                : existing.closureReason,
            nextFollowUpAt:
              params.nextFollowUpAt !== null ? params.nextFollowUpAt : existing.nextFollowUpAt,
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

        const dto = mapLeadRow(updated!, counselorMap);
        if (params.onAudit) await params.onAudit(dto, existing.status, tx);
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
            nextAction:
              params.nextAction !== undefined ? params.nextAction : existing.nextAction,
            status: existing.status === 'NEW' ? 'CONTACTED' : existing.status,
            updatedAt: params.now,
          })
          .where(eq(crmLeads.id, params.leadId))
          .returning();

        const followUpDto: CrmFollowUpDto = {
          id: inserted!.id,
          leadId: inserted!.leadId,
          counselorUserId: inserted!.counselorUserId,
          counselorLabel: inserted!.counselorUserId
            ? (counselorMap.get(inserted!.counselorUserId) ?? null)
            : null,
          channel: inserted!.channel,
          summary: inserted!.summary,
          outcome: inserted!.outcome,
          nextFollowUpAt: inserted!.nextFollowUpAt ? inserted!.nextFollowUpAt.toISOString() : null,
          createdAt: inserted!.createdAt.toISOString(),
        };

        if (params.onAudit) {
          await params.onAudit(mapLeadRow(updated!, counselorMap), followUpDto, tx);
        }
        return followUpDto;
      });

      const detail = await buildLeadDetail(params.leadId);
      return { lead: detail!, followUp };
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
          throw new CrmRepositoryError(
            409,
            'LEAD_ALREADY_CONVERTED',
            'This lead has already been converted to an admission.'
          );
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
        const netPayableInr = computeNetPayable(
          input.onlineFeeInr,
          input.optionalClassroomOpted,
          input.optionalClassroomFeeInr,
          input.discountInr
        );

        const [adm] = await tx
          .insert(admissions)
          .values({
            admissionNumber,
            studentId: student!.id,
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
            admissionDate: input.now.toISOString().slice(0, 10),
            academicQualification: lead.qualification ?? null,
            admittedAt: input.now,
            createdAt: input.now,
            updatedAt: input.now,
          })
          .returning();

        const enrollmentCode = generateShortCode('EE-ENR', input.now);
        const accessValidUntil =
          input.digitalAccessMonths !== null
            ? new Date(
                input.now.getTime() + input.digitalAccessMonths * 30 * 24 * 60 * 60 * 1000
              )
            : null;

        const [enr] = await tx
          .insert(courseEnrollments)
          .values({
            enrollmentCode,
            admissionId: adm!.id,
            studentId: student!.id,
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
            convertedAdmissionId: adm!.id,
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

        const admDto: AdmissionDto = {
          ...extractReconciledRegisterFields(adm),
          id: adm!.id,
          admissionNumber: adm!.admissionNumber,
          studentId: student!.id,
          studentCode: student!.studentCode,
          studentName: student!.fullName,
          studentMobile: student!.mobile,
          studentEmail: student!.email,
          sourceLeadId: lead.id,
          courseSlug: adm!.courseSlug,
          courseTitle: adm!.courseTitle,
          learningMode: adm!.learningMode,
          batchCode: adm!.batchCode,
          campusLocation: adm!.campusLocation,
          onlineFeeInr: adm!.onlineFeeInr,
          optionalClassroomOpted: adm!.optionalClassroomOpted,
          optionalClassroomFeeInr: adm!.optionalClassroomFeeInr,
          discountInr: adm!.discountInr,
          netPayableInr: adm!.netPayableInr,
          paymentSummaryNote: adm!.paymentSummaryNote,
          admissionStatus: adm!.admissionStatus,
          digitalAccessStatus: adm!.digitalAccessStatus,
          digitalAccessMonths: adm!.digitalAccessMonths,
          remarks: adm!.remarks,
          admittedAt: adm!.admittedAt.toISOString(),
          createdAt: adm!.createdAt.toISOString(),
          updatedAt: adm!.updatedAt.toISOString(),
          enrollment: {
            id: enr!.id,
            enrollmentCode: enr!.enrollmentCode,
            admissionId: enr!.admissionId,
            studentId: enr!.studentId,
            courseSlug: enr!.courseSlug,
            courseTitle: enr!.courseTitle,
            learningMode: enr!.learningMode,
            batchCode: enr!.batchCode,
            digitalAccessStatus: enr!.digitalAccessStatus,
            accessValidUntil: enr!.accessValidUntil ? enr!.accessValidUntil.toISOString() : null,
            createdAt: enr!.createdAt.toISOString(),
          },
        };

        if (onAudit) {
          await onAudit(admDto, mapLeadRow(updatedLead!, counselorMap), tx);
        }

        return adm!.id;
      });

      const admission = await hydrateAdmission(admissionId);
      const lead = await buildLeadDetail(input.leadId);
      return { admission: admission!, lead: lead! };
    },

    async listAdmissions(params) {
      const allRows = await db
        .select({ id: admissions.id })
        .from(admissions)
        .orderBy(desc(admissions.admittedAt));

      const hydrated: AdmissionDto[] = [];
      for (const r of allRows) {
        const dto = await hydrateAdmission(r.id);
        if (!dto) continue;
        if (params.status && dto.admissionStatus !== params.status) continue;
        if (
          params.digitalAccessStatus &&
          dto.digitalAccessStatus !== params.digitalAccessStatus
        ) {
          continue;
        }
        if (params.learningMode && dto.learningMode !== params.learningMode) continue;
        if (params.search && params.search.trim()) {
          const q = params.search.trim().toLowerCase();
          const match =
            dto.admissionNumber.toLowerCase().includes(q) ||
            dto.studentCode.toLowerCase().includes(q) ||
            dto.studentName.toLowerCase().includes(q) ||
            dto.courseTitle.toLowerCase().includes(q) ||
            (dto.batchCode ?? '').toLowerCase().includes(q);
          if (!match) continue;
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

        const nextOnlineFee =
          params.patch.onlineFeeInr !== undefined
            ? params.patch.onlineFeeInr
            : existing.onlineFeeInr;
        const nextClassroomOpted =
          params.patch.optionalClassroomOpted !== undefined
            ? params.patch.optionalClassroomOpted
            : existing.optionalClassroomOpted;
        const nextClassroomFee = nextClassroomOpted
          ? params.patch.optionalClassroomFeeInr !== undefined
            ? params.patch.optionalClassroomFeeInr
            : existing.optionalClassroomFeeInr
          : null;
        const nextDiscount =
          params.patch.discountInr !== undefined ? params.patch.discountInr : existing.discountInr;
        const nextNetPayable = computeNetPayable(
          nextOnlineFee,
          nextClassroomOpted,
          nextClassroomFee,
          nextDiscount
        );
        const nextDigitalMonths =
          params.patch.digitalAccessMonths !== undefined
            ? params.patch.digitalAccessMonths
            : existing.digitalAccessMonths;

        const normalizedOverallPct =
          params.patch.overallPercentage !== undefined
            ? params.patch.overallPercentage === null
              ? null
              : Math.round(params.patch.overallPercentage)
            : undefined;

        const {
          installmentsJson: patchInstallments,
          moduleExamRecordsJson: patchModuleRecords,
          documentsJson: patchDocuments,
          overallPercentage: _patchOverallPct,
          ...restPatch
        } = params.patch;

        await tx
          .update(admissions)
          .set({
            ...restPatch,
            ...(patchInstallments !== undefined
              ? { installmentsJson: [...patchInstallments] }
              : {}),
            ...(patchModuleRecords !== undefined
              ? { moduleExamRecordsJson: [...patchModuleRecords] }
              : {}),
            ...(patchDocuments !== undefined
              ? { documentsJson: [...patchDocuments] }
              : {}),
            ...(normalizedOverallPct !== undefined
              ? { overallPercentage: normalizedOverallPct }
              : {}),
            onlineFeeInr: nextOnlineFee,
            optionalClassroomOpted: nextClassroomOpted,
            optionalClassroomFeeInr: nextClassroomFee,
            discountInr: nextDiscount,
            netPayableInr: nextNetPayable,
            digitalAccessMonths: nextDigitalMonths,
            updatedAt: params.now,
          })
          .where(eq(admissions.id, params.admissionId));

        // Cross-sync shared student profile / register fields when edited from Admissions
        const profileSyncPatch: Record<string, unknown> = {};
        if (params.patch.registrationNo !== undefined) {
          profileSyncPatch.registrationNo = params.patch.registrationNo;
        }
        if (params.patch.rollNo !== undefined) profileSyncPatch.rollNo = params.patch.rollNo;
        if (params.patch.admissionDate !== undefined) {
          profileSyncPatch.admissionDate = params.patch.admissionDate;
        }
        if (params.patch.guardianName !== undefined) {
          profileSyncPatch.guardianName = params.patch.guardianName;
        }
        if (params.patch.guardianContact !== undefined) {
          profileSyncPatch.guardianMobile = params.patch.guardianContact;
        }
        if (params.patch.academicQualification !== undefined) {
          profileSyncPatch.academicQualification = params.patch.academicQualification;
        }
        if (params.patch.batchTiming !== undefined) {
          profileSyncPatch.batchTiming = params.patch.batchTiming;
        }
        if (params.patch.kitIssued !== undefined) {
          profileSyncPatch.kitIssued = params.patch.kitIssued;
        }
        if (params.patch.kitIssuedDate !== undefined) {
          profileSyncPatch.kitIssuedDate = params.patch.kitIssuedDate;
        }
        if (params.patch.studyMaterialIssued !== undefined) {
          profileSyncPatch.studyMaterialIssued = params.patch.studyMaterialIssued;
        }
        if (params.patch.studyMaterialIssuedDate !== undefined) {
          profileSyncPatch.studyMaterialIssuedDate = params.patch.studyMaterialIssuedDate;
        }
        if (params.patch.giftOffered !== undefined) {
          profileSyncPatch.giftOffered = params.patch.giftOffered;
        }
        if (params.patch.giftNotes !== undefined) {
          profileSyncPatch.giftNotes = params.patch.giftNotes;
        }
        if (params.patch.installmentsJson !== undefined) {
          profileSyncPatch.installmentsJson = params.patch.installmentsJson;
        }
        if (params.patch.moduleExamRecordsJson !== undefined) {
          profileSyncPatch.moduleExamRecordsJson = params.patch.moduleExamRecordsJson;
        }
        if (normalizedOverallPct !== undefined) {
          profileSyncPatch.overallPercentage = normalizedOverallPct;
        }
        if (params.patch.finalGrade !== undefined) {
          profileSyncPatch.finalGrade = params.patch.finalGrade;
        }
        if (params.patch.placementDetails !== undefined) {
          profileSyncPatch.placementDetails = params.patch.placementDetails;
        }
        if (params.patch.studentPhotoUrl !== undefined) {
          profileSyncPatch.studentPhotoUrl = params.patch.studentPhotoUrl;
        }
        if (params.patch.documentsJson !== undefined) {
          profileSyncPatch.documentsJson = params.patch.documentsJson;
        }
        if (Object.keys(profileSyncPatch).length > 0) {
          const [existingProfile] = await tx
            .select({ id: studentProfiles.id })
            .from(studentProfiles)
            .where(eq(studentProfiles.studentId, existing.studentId))
            .limit(1);
          if (existingProfile) {
            await tx
              .update(studentProfiles)
              .set({
                ...profileSyncPatch,
                updatedAt: params.now,
              })
              .where(eq(studentProfiles.id, existingProfile.id));
          }
          if (params.patch.academicQualification !== undefined) {
            await tx
              .update(students)
              .set({
                qualification: params.patch.academicQualification,
                updatedAt: params.now,
              })
              .where(eq(students.id, existing.studentId));
          }
        }

        if (
          params.patch.learningMode !== undefined ||
          params.patch.digitalAccessStatus ||
          params.patch.batchCode !== undefined ||
          params.patch.digitalAccessMonths !== undefined
        ) {
          const accessValidUntil =
            params.patch.digitalAccessMonths !== undefined
              ? nextDigitalMonths !== null
                ? new Date(
                    existing.admittedAt.getTime() + nextDigitalMonths * 30 * 24 * 60 * 60 * 1000
                  )
                : null
              : undefined;
          await tx
            .update(courseEnrollments)
            .set({
              ...(params.patch.learningMode !== undefined
                ? { learningMode: params.patch.learningMode }
                : {}),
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
          if (dto) await params.onAudit(dto, tx);
        }
      });

      const hydrated = await hydrateAdmission(params.admissionId);
      if (!hydrated) {
        throw new CrmRepositoryError(404, 'ADMISSION_NOT_FOUND', 'Admission record not found.');
      }
      return hydrated;
    },

    async enrollExistingStudent(input, onAudit) {
      const admissionId = await db.transaction(async (tx) => {
        const studentLookup = input.studentId.trim();
        const [student] = await tx
          .select()
          .from(students)
          .where(
            isUuidString(studentLookup)
              ? or(eq(students.id, studentLookup), ilike(students.studentCode, studentLookup))
              : ilike(students.studentCode, studentLookup)
          )
          .limit(1);

        if (!student) {
          throw new CrmRepositoryError(
            404,
            'STUDENT_NOT_FOUND',
            'Existing student profile was not found.'
          );
        }

        const courseLookup = input.courseId.trim();
        let [course] = await tx
          .select()
          .from(courses)
          .where(
            isUuidString(courseLookup)
              ? or(
                  eq(courses.id, courseLookup),
                  ilike(courses.courseCode, courseLookup),
                  ilike(courses.slug, courseLookup)
                )
              : or(ilike(courses.courseCode, courseLookup), ilike(courses.slug, courseLookup))
          )
          .limit(1);

        if (!course) {
          const [alias] = await tx
            .select({ courseId: courseSlugAliases.courseId })
            .from(courseSlugAliases)
            .where(ilike(courseSlugAliases.aliasSlug, courseLookup))
            .limit(1);
          if (alias) {
            const [aliasedCourse] = await tx
              .select()
              .from(courses)
              .where(eq(courses.id, alias.courseId))
              .limit(1);
            course = aliasedCourse;
          }
        }

        if (!course) {
          throw new CrmRepositoryError(
            404,
            'COURSE_NOT_FOUND',
            'Selected course was not found in the Central Course Master.'
          );
        }

        const existingAdmissions = await tx
          .select({
            id: admissions.id,
            courseId: admissions.courseId,
            courseSlug: admissions.courseSlug,
            admissionStatus: admissions.admissionStatus,
            digitalAccessStatus: admissions.digitalAccessStatus,
          })
          .from(admissions)
          .where(
            and(eq(admissions.studentId, student.id), ne(admissions.admissionStatus, 'CANCELLED'))
          );

        const targetSlugs = new Set(
          [course.slug, ...(course.legacySlugs ?? [])].map((s) => s.toLowerCase())
        );
        const alreadyEnrolled = existingAdmissions.some(
          (row) =>
            row.digitalAccessStatus !== 'REVOKED' &&
            ((row.courseId !== null && row.courseId === course.id) ||
              targetSlugs.has(row.courseSlug.toLowerCase()))
        );
        if (alreadyEnrolled) {
          throw new CrmRepositoryError(
            409,
            'ALREADY_ENROLLED_IN_COURSE',
            `${student.fullName} already holds an active enrollment for ${course.name}.`
          );
        }

        let selectedBatch: typeof academicBatches.$inferSelect | null = null;
        if (input.batchId && input.batchId.trim()) {
          const batchLookup = input.batchId.trim();
          const [batch] = await tx
            .select()
            .from(academicBatches)
            .where(
              isUuidString(batchLookup)
                ? or(
                    eq(academicBatches.id, batchLookup),
                    ilike(academicBatches.batchCode, batchLookup)
                  )
                : ilike(academicBatches.batchCode, batchLookup)
            )
            .limit(1);

          if (!batch) {
            throw new CrmRepositoryError(
              404,
              'BATCH_NOT_FOUND',
              'Selected training batch was not found.'
            );
          }
          if (batch.enrolledCount >= batch.maxCapacity) {
            throw new CrmRepositoryError(
              409,
              'BATCH_CAPACITY_FULL',
              `Batch ${batch.batchCode} has already reached maximum capacity.`
            );
          }
          const [existingBatchAssignment] = await tx
            .select({ id: batchStudentAssignments.id })
            .from(batchStudentAssignments)
            .where(
              and(
                eq(batchStudentAssignments.batchId, batch.id),
                eq(batchStudentAssignments.studentId, student.id),
                eq(batchStudentAssignments.status, 'ACTIVE')
              )
            )
            .limit(1);
          if (existingBatchAssignment) {
            throw new CrmRepositoryError(
              409,
              'ALREADY_ASSIGNED_TO_BATCH',
              `${student.fullName} is already actively assigned to batch ${batch.batchCode}.`
            );
          }
          selectedBatch = batch;
        }

        const admissionNumber = generateShortCode('EE-ADM', input.now);
        const enrollmentCode = generateShortCode('EE-ENR', input.now);
        const resolvedTitle = input.courseTitle ?? course.name;
        const netPayableInr = computeNetPayable(
          input.onlineFeeInr,
          input.optionalClassroomOpted,
          input.optionalClassroomFeeInr,
          input.discountInr
        );
        const accessValidUntil =
          input.digitalAccessMonths !== null
            ? new Date(
                input.now.getTime() + input.digitalAccessMonths * 30 * 24 * 60 * 60 * 1000
              )
            : null;

        const [adm] = await tx
          .insert(admissions)
          .values({
            admissionNumber,
            studentId: student.id,
            sourceLeadId: null,
            courseId: course.id,
            courseSlug: course.slug,
            courseTitle: resolvedTitle,
            learningMode: input.learningMode,
            batchCode: selectedBatch ? selectedBatch.batchCode : null,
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
            admissionDate: input.now.toISOString().slice(0, 10),
            academicQualification: student.qualification ?? null,
            admittedAt: input.now,
            createdAt: input.now,
            updatedAt: input.now,
          })
          .returning();

        const [enr] = await tx
          .insert(courseEnrollments)
          .values({
            enrollmentCode,
            admissionId: adm!.id,
            studentId: student.id,
            courseId: course.id,
            courseSlug: course.slug,
            courseTitle: resolvedTitle,
            learningMode: input.learningMode,
            batchCode: selectedBatch ? selectedBatch.batchCode : null,
            digitalAccessStatus: input.digitalAccessStatus,
            accessValidUntil,
            createdAt: input.now,
            updatedAt: input.now,
          })
          .returning();

        if (selectedBatch) {
          await tx.insert(batchStudentAssignments).values({
            batchId: selectedBatch.id,
            studentId: student.id,
            enrollmentId: enr!.id,
            assignedDate: input.now.toISOString().slice(0, 10),
            status: 'ACTIVE',
            transferNote: null,
            createdAt: input.now,
            updatedAt: input.now,
          });
          await tx
            .update(academicBatches)
            .set({
              enrolledCount: selectedBatch.enrolledCount + 1,
              updatedAt: input.now,
            })
            .where(eq(academicBatches.id, selectedBatch.id));
        }

        const admDto: AdmissionDto = {
          ...extractReconciledRegisterFields(adm),
          id: adm!.id,
          admissionNumber: adm!.admissionNumber,
          studentId: student.id,
          studentCode: student.studentCode,
          studentName: student.fullName,
          studentMobile: student.mobile,
          studentEmail: student.email,
          sourceLeadId: null,
          courseSlug: adm!.courseSlug,
          courseTitle: adm!.courseTitle,
          learningMode: adm!.learningMode,
          batchCode: adm!.batchCode,
          campusLocation: adm!.campusLocation,
          onlineFeeInr: adm!.onlineFeeInr,
          optionalClassroomOpted: adm!.optionalClassroomOpted,
          optionalClassroomFeeInr: adm!.optionalClassroomFeeInr,
          discountInr: adm!.discountInr,
          netPayableInr: adm!.netPayableInr,
          paymentSummaryNote: adm!.paymentSummaryNote,
          admissionStatus: adm!.admissionStatus,
          digitalAccessStatus: adm!.digitalAccessStatus,
          digitalAccessMonths: adm!.digitalAccessMonths,
          remarks: adm!.remarks,
          admittedAt: adm!.admittedAt.toISOString(),
          createdAt: adm!.createdAt.toISOString(),
          updatedAt: adm!.updatedAt.toISOString(),
          enrollment: {
            id: enr!.id,
            enrollmentCode: enr!.enrollmentCode,
            admissionId: enr!.admissionId,
            studentId: enr!.studentId,
            courseSlug: enr!.courseSlug,
            courseTitle: enr!.courseTitle,
            learningMode: enr!.learningMode,
            batchCode: enr!.batchCode,
            digitalAccessStatus: enr!.digitalAccessStatus,
            accessValidUntil: enr!.accessValidUntil ? enr!.accessValidUntil.toISOString() : null,
            createdAt: enr!.createdAt.toISOString(),
          },
        };

        if (onAudit) {
          await onAudit(admDto, tx);
        }

        return adm!.id;
      });

      const hydrated = await hydrateAdmission(admissionId);
      if (!hydrated) {
        throw new CrmRepositoryError(404, 'ADMISSION_NOT_FOUND', 'Admission record not found.');
      }
      return hydrated;
    },

    async submitPublicAdmissionApplication(input, onAudit) {
      const idempotencyMarker = input.idempotencyKey
        ? `[IDEM:${input.idempotencyKey}]`
        : null;

      if (idempotencyMarker) {
        const existingMatches = await db
          .select({ id: admissions.id })
          .from(admissions)
          .where(ilike(admissions.remarks, `%${idempotencyMarker}%`))
          .limit(1);
        if (existingMatches[0]) {
          const existingDto = await hydrateAdmission(existingMatches[0].id);
          if (existingDto) {
            return { admission: existingDto, deduplicated: true };
          }
        }
      }

      const admissionId = await db.transaction(async (tx) => {
        const studentCode = generateShortCode('EE-STU', input.now);
        const [student] = await tx
          .insert(students)
          .values({
            studentCode,
            fullName: input.studentName,
            mobile: input.mobile,
            email: input.email,
            dateOfBirth: input.dateOfBirth,
            cityOrArea: input.residentialAddress.slice(0, 140),
            qualification: input.academicQualification,
            sourceLeadId: null,
            createdAt: input.now,
            updatedAt: input.now,
          })
          .returning();

        const folderPath = buildPrivateStudentDocsFolderPath(studentCode, input.studentName);
        const docs: ReconciledStudentDocument[] = input.supportingDocuments.map((doc) => ({
          id: `doc-${randomUUID().slice(0, 12)}`,
          title: doc.title,
          documentType: doc.documentType,
          folderPath,
          url: doc.dataUrl,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          uploadedAt: input.now.toISOString(),
          privateOnly: true,
        }));

        const admissionDate = input.now.toISOString().slice(0, 10);
        const admissionNumber = generateShortCode('EE-ADM', input.now);
        const composedRemarks = [
          '[ONLINE_ADMISSION_FORM]',
          `Gender: ${input.gender}`,
          `Preferred Batch: ${input.preferredBatchTiming}`,
          input.remarks ? `Applicant Note: ${input.remarks}` : null,
          idempotencyMarker,
        ]
          .filter(Boolean)
          .join(' | ');

        const [adm] = await tx
          .insert(admissions)
          .values({
            admissionNumber,
            studentId: student!.id,
            sourceLeadId: null,
            courseSlug: input.courseSlug,
            courseTitle: input.courseTitle,
            learningMode: input.learningMode,
            batchCode: null,
            campusLocation: input.learningMode === 'Online' ? 'Online LMS' : 'Varanasi Campus',
            onlineFeeInr: null,
            optionalClassroomOpted: input.learningMode !== 'Online',
            optionalClassroomFeeInr: null,
            discountInr: 0,
            netPayableInr: null,
            paymentSummaryNote: 'Online Admission Application — Fee verification pending',
            admissionStatus: 'PROVISIONAL',
            digitalAccessStatus: 'PENDING_ACTIVATION',
            digitalAccessMonths: null,
            counselorUserId: null,
            remarks: composedRemarks,
            admissionDate,
            guardianName: input.guardianName,
            guardianContact: input.guardianContact,
            academicQualification: input.academicQualification,
            batchTiming: input.preferredBatchTiming,
            studentPhotoUrl: input.studentPhotoUrl,
            documentsJson: docs,
            admittedAt: input.now,
            createdAt: input.now,
            updatedAt: input.now,
          })
          .returning();

        const enrollmentCode = generateShortCode('EE-ENR', input.now);
        const [enr] = await tx
          .insert(courseEnrollments)
          .values({
            enrollmentCode,
            admissionId: adm!.id,
            studentId: student!.id,
            courseSlug: input.courseSlug,
            courseTitle: input.courseTitle,
            learningMode: input.learningMode,
            batchCode: null,
            digitalAccessStatus: 'PENDING_ACTIVATION',
            accessValidUntil: null,
            createdAt: input.now,
            updatedAt: input.now,
          })
          .returning();

        await tx.insert(studentProfiles).values({
          studentId: student!.id,
          guardianName: input.guardianName,
          guardianMobile: input.guardianContact,
          guardianRelation: 'Guardian',
          address: input.residentialAddress,
          status: 'ACTIVE',
          remarks: composedRemarks,
          admissionDate,
          academicQualification: input.academicQualification,
          batchTiming: input.preferredBatchTiming,
          studentPhotoUrl: input.studentPhotoUrl,
          documentsJson: docs,
          createdAt: input.now,
          updatedAt: input.now,
        });

        const admDto: AdmissionDto = {
          ...extractReconciledRegisterFields(adm),
          id: adm!.id,
          admissionNumber: adm!.admissionNumber,
          studentId: student!.id,
          studentCode: student!.studentCode,
          studentName: student!.fullName,
          studentMobile: student!.mobile,
          studentEmail: student!.email,
          studentDateOfBirth: input.dateOfBirth,
          studentGender: input.gender,
          studentAddress: input.residentialAddress,
          applicationSource: 'ONLINE_ADMISSION_FORM',
          sourceLeadId: null,
          courseSlug: adm!.courseSlug,
          courseTitle: adm!.courseTitle,
          learningMode: adm!.learningMode,
          batchCode: adm!.batchCode,
          campusLocation: adm!.campusLocation,
          onlineFeeInr: adm!.onlineFeeInr,
          optionalClassroomOpted: adm!.optionalClassroomOpted,
          optionalClassroomFeeInr: adm!.optionalClassroomFeeInr,
          discountInr: adm!.discountInr,
          netPayableInr: adm!.netPayableInr,
          paymentSummaryNote: adm!.paymentSummaryNote,
          admissionStatus: adm!.admissionStatus,
          digitalAccessStatus: adm!.digitalAccessStatus,
          digitalAccessMonths: adm!.digitalAccessMonths,
          remarks: adm!.remarks,
          admittedAt: adm!.admittedAt.toISOString(),
          createdAt: adm!.createdAt.toISOString(),
          updatedAt: adm!.updatedAt.toISOString(),
          enrollment: {
            id: enr!.id,
            enrollmentCode: enr!.enrollmentCode,
            admissionId: enr!.admissionId,
            studentId: enr!.studentId,
            courseSlug: enr!.courseSlug,
            courseTitle: enr!.courseTitle,
            learningMode: enr!.learningMode,
            batchCode: enr!.batchCode,
            digitalAccessStatus: enr!.digitalAccessStatus,
            accessValidUntil: null,
            createdAt: enr!.createdAt.toISOString(),
          },
        };

        if (onAudit) {
          await onAudit(admDto, tx);
        }

        return adm!.id;
      });

      const hydrated = await hydrateAdmission(admissionId);
      if (!hydrated) {
        throw new CrmRepositoryError(404, 'ADMISSION_NOT_FOUND', 'Admission record not found.');
      }
      return { admission: hydrated, deduplicated: false };
    },
  };
}

export interface InMemoryCourseSeed {
  readonly id: string;
  readonly courseCode: string;
  readonly slug: string;
  readonly name: string;
  readonly legacySlugs?: readonly string[];
}

export interface InMemoryBatchSeed {
  readonly id: string;
  readonly batchCode: string;
  readonly maxCapacity: number;
  enrolledCount: number;
}

/**
 * Deterministic In-Memory Repository used in automated backend unit/integration tests.
 */
export class InMemoryCrmRepository implements CrmAdmissionsRepository {
  readonly counselors: CrmCounselorDto[] = [];
  readonly leads = new Map<string, CrmLeadDto>();
  readonly idempotencyMap = new Map<string, string>();
  readonly followUps = new Map<string, CrmFollowUpDto[]>();
  readonly statusHistory = new Map<string, CrmStatusHistoryDto[]>();
  readonly admissionsMap = new Map<string, AdmissionDto>();
  readonly admissionIdempotencyMap = new Map<string, string>();
  readonly studentsMap = new Map<string, StudentDto>();
  readonly coursesMap = new Map<string, InMemoryCourseSeed>();
  readonly batchesMap = new Map<string, InMemoryBatchSeed>();

  constructor() {
    const defaultCourses: readonly InMemoryCourseSeed[] = [
      {
        id: '10000000-0000-4000-8000-000000000001',
        courseCode: 'EE-MASTER-01',
        slug: 'ai-powered-adca',
        name: 'AI Powered ADCA (Advanced Diploma in Computer Application)',
        legacySlugs: ['adca'],
      },
      {
        id: '10000000-0000-4000-8000-000000000002',
        courseCode: 'EE-MASTER-02',
        slug: 'ai-powered-adfa',
        name: 'AI Powered ADFA (Advanced Diploma in Financial Accounting)',
        legacySlugs: ['adfa'],
      },
      {
        id: '10000000-0000-4000-8000-000000000003',
        courseCode: 'EE-MASTER-03',
        slug: 'boc-basic-of-computer',
        name: 'AI Powered BOC (Basic of Computer)',
        legacySlugs: ['boc'],
      },
      {
        id: '10000000-0000-4000-8000-000000000004',
        courseCode: 'EE-MASTER-04',
        slug: 'cae-certified-accounting-executive',
        name: 'CAE (Certified Accounting Executive)',
        legacySlugs: ['cae'],
      },
      {
        id: '10000000-0000-4000-8000-000000000012',
        courseCode: 'EE-MASTER-12',
        slug: 'tallyprime-ultimate',
        name: 'AI Powered TallyPrime Ultimate',
        legacySlugs: ['tally-prime-ultimate'],
      },
    ];
    for (const c of defaultCourses) {
      this.coursesMap.set(c.id, c);
    }
  }

  seedCourse(course: InMemoryCourseSeed): void {
    this.coursesMap.set(course.id, course);
  }

  seedStudent(student: StudentDto): void {
    this.studentsMap.set(student.id, student);
  }

  seedBatch(batch: InMemoryBatchSeed): void {
    this.batchesMap.set(batch.id, { ...batch });
  }

  seedCounselor(counselor: CrmCounselorDto): void {
    this.counselors.push(counselor);
  }

  private getCounselorLabel(id: string | null): string | null {
    if (!id) return null;
    const found = this.counselors.find((c) => c.id === id);
    return found ? (found.displayName || found.email) : id;
  }

  async getDashboardKpis(actorUserId: string, now: Date): Promise<CrmDashboardKpisDto> {
    const all = Array.from(this.leads.values());
    const totalLeads = all.length;
    const convertedLeads = all.filter((l) => l.status === 'CONVERTED').length;
    const { pipelineCounts, temperatureCounts } = buildPipelineAndTemperatureCounts(all);
    return {
      totalLeads,
      newLeads: all.filter((l) => l.status === 'NEW').length,
      myLeads: all.filter((l) => l.assignedCounselorId === actorUserId).length,
      todayFollowUps: all.filter((l) => filterLeadByTab(l, 'today_followups', actorUserId, now))
        .length,
      overdueFollowUps: all.filter((l) => filterLeadByTab(l, 'overdue', actorUserId, now)).length,
      hotLeads: all.filter((l) => filterLeadByTab(l, 'hot_leads', actorUserId, now)).length,
      convertedLeads,
      conversionRatePercent:
        totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 1000) / 10 : 0,
      pipelineCounts,
      temperatureCounts,
    };
  }

  async listCounselors(): Promise<readonly CrmCounselorDto[]> {
    return [...this.counselors];
  }

  async listLeads(params: {
    readonly tab: 'all' | 'my_leads' | 'today_followups' | 'overdue' | 'hot_leads';
    readonly status?: CrmLeadStatus;
    readonly priority?: CrmLeadPriority;
    readonly temperature?: CrmLeadTemperature;
    readonly source?: CrmLeadSource;
    readonly assignedCounselorId?: string;
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
    readonly actorUserId: string;
    readonly now: Date;
  }): Promise<PaginatedCrmResult<CrmLeadDto>> {
    let items = Array.from(this.leads.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    items = items.filter((l) => filterLeadByTab(l, params.tab, params.actorUserId, params.now));
    if (params.status) items = items.filter((l) => l.status === params.status);
    if (params.priority) items = items.filter((l) => l.priority === params.priority);
    if (params.temperature) items = items.filter((l) => l.temperature === params.temperature);
    if (params.source) items = items.filter((l) => l.source === params.source);
    if (params.assignedCounselorId) {
      items = items.filter((l) => l.assignedCounselorId === params.assignedCounselorId);
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      items = items.filter(
        (l) =>
          l.fullName.toLowerCase().includes(q) ||
          l.mobile.includes(q) ||
          l.leadRef.toLowerCase().includes(q) ||
          (l.courseTitle ?? '').toLowerCase().includes(q)
      );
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

  async findPotentialDuplicates(params: {
    readonly mobile?: string | null;
    readonly email?: string | null;
    readonly fullName?: string | null;
    readonly excludeLeadId?: string | null;
  }): Promise<readonly CrmDuplicateMatchDto[]> {
    const ordered = Array.from(this.leads.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    return matchPotentialDuplicates(ordered, params);
  }

  async getLeadDetail(leadId: string): Promise<CrmLeadDetailDto | null> {
    const lead = this.leads.get(leadId);
    if (!lead) return null;
    return {
      ...lead,
      followUps: [...(this.followUps.get(leadId) ?? [])],
      statusHistory: [...(this.statusHistory.get(leadId) ?? [])],
    };
  }

  async createLead(
    input: CreateLeadInput,
    onAudit?: (lead: CrmLeadDto) => Promise<void>
  ): Promise<{ readonly lead: CrmLeadDto; readonly deduplicated: boolean }> {
    if (input.idempotencyKey && this.idempotencyMap.has(input.idempotencyKey)) {
      const existingId = this.idempotencyMap.get(input.idempotencyKey)!;
      const existing = this.leads.get(existingId);
      if (existing) return { lead: existing, deduplicated: true };
    }
    const id = randomUUID();
    const lead: CrmLeadDto = {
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
      temperature: input.temperature ?? deriveDefaultLeadTemperature(input.priority),
      assignedCounselorId: input.assignedCounselorId,
      assignedCounselorLabel: this.getCounselorLabel(input.assignedCounselorId),
      nextFollowUpAt: input.nextFollowUpAt ? input.nextFollowUpAt.toISOString() : null,
      nextAction: input.nextAction ?? null,
      lastContactedAt: null,
      message: input.message,
      remarks: input.remarks ?? null,
      closureReason: null,
      convertedAdmissionId: null,
      createdAt: input.now.toISOString(),
      updatedAt: input.now.toISOString(),
    };
    this.leads.set(id, lead);
    if (input.idempotencyKey) this.idempotencyMap.set(input.idempotencyKey, id);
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
    if (onAudit) await onAudit(lead);
    return { lead, deduplicated: false };
  }

  async updateLead(params: {
    readonly leadId: string;
    readonly patch: Partial<{
      readonly fullName: string;
      readonly mobile: string;
      readonly email: string | null;
      readonly cityOrArea: string | null;
      readonly qualification: string | null;
      readonly organizationName: string | null;
      readonly courseSlug: string | null;
      readonly courseTitle: string | null;
      readonly learningMode: string;
      readonly source: CrmLeadSource;
      readonly sourceDetail: string | null;
      readonly priority: CrmLeadPriority;
      readonly temperature: CrmLeadTemperature;
      readonly assignedCounselorId: string | null;
      readonly nextFollowUpAt: Date | null;
      readonly nextAction: string | null;
      readonly message: string | null;
      readonly remarks: string | null;
    }>;
    readonly now: Date;
    readonly onAudit?: (lead: CrmLeadDto) => Promise<void>;
  }): Promise<CrmLeadDto> {
    const existing = this.leads.get(params.leadId);
    if (!existing) throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
    const nextCounselorId =
      params.patch.assignedCounselorId !== undefined
        ? params.patch.assignedCounselorId
        : existing.assignedCounselorId;
    const updated: CrmLeadDto = {
      ...existing,
      fullName: params.patch.fullName ?? existing.fullName,
      mobile: params.patch.mobile ?? existing.mobile,
      email: params.patch.email !== undefined ? params.patch.email : existing.email,
      cityOrArea:
        params.patch.cityOrArea !== undefined ? params.patch.cityOrArea : existing.cityOrArea,
      qualification:
        params.patch.qualification !== undefined
          ? params.patch.qualification
          : existing.qualification,
      organizationName:
        params.patch.organizationName !== undefined
          ? params.patch.organizationName
          : existing.organizationName,
      courseSlug:
        params.patch.courseSlug !== undefined ? params.patch.courseSlug : existing.courseSlug,
      courseTitle:
        params.patch.courseTitle !== undefined ? params.patch.courseTitle : existing.courseTitle,
      learningMode: params.patch.learningMode ?? existing.learningMode,
      source: params.patch.source ?? existing.source,
      sourceDetail:
        params.patch.sourceDetail !== undefined
          ? params.patch.sourceDetail
          : existing.sourceDetail,
      priority: params.patch.priority ?? existing.priority,
      temperature: params.patch.temperature ?? existing.temperature,
      assignedCounselorId: nextCounselorId,
      assignedCounselorLabel: this.getCounselorLabel(nextCounselorId),
      nextFollowUpAt:
        params.patch.nextFollowUpAt !== undefined
          ? params.patch.nextFollowUpAt
            ? params.patch.nextFollowUpAt.toISOString()
            : null
          : existing.nextFollowUpAt,
      nextAction:
        params.patch.nextAction !== undefined ? params.patch.nextAction : existing.nextAction,
      message: params.patch.message !== undefined ? params.patch.message : existing.message,
      remarks: params.patch.remarks !== undefined ? params.patch.remarks : existing.remarks,
      updatedAt: params.now.toISOString(),
    };
    this.leads.set(params.leadId, updated);
    if (params.onAudit) await params.onAudit(updated);
    return updated;
  }

  async assignLead(params: {
    readonly leadId: string;
    readonly counselorUserId: string | null;
    readonly now: Date;
    readonly onAudit?: (lead: CrmLeadDto, prev: string | null) => Promise<void>;
  }): Promise<CrmLeadDto> {
    const existing = this.leads.get(params.leadId);
    if (!existing) throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
    const updated: CrmLeadDto = {
      ...existing,
      assignedCounselorId: params.counselorUserId,
      assignedCounselorLabel: this.getCounselorLabel(params.counselorUserId),
      updatedAt: params.now.toISOString(),
    };
    this.leads.set(params.leadId, updated);
    if (params.onAudit) await params.onAudit(updated, existing.assignedCounselorId);
    return updated;
  }

  async transitionLeadStatus(params: {
    readonly leadId: string;
    readonly nextStatus: CrmLeadStatus;
    readonly reason: string | null;
    readonly nextFollowUpAt: Date | null;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (lead: CrmLeadDto, prev: CrmLeadStatus) => Promise<void>;
  }): Promise<CrmLeadDetailDto> {
    const existing = this.leads.get(params.leadId);
    if (!existing) throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
    const updated: CrmLeadDto = {
      ...existing,
      status: params.nextStatus,
      closureReason:
        params.nextStatus === 'LOST' || params.nextStatus === 'NOT_INTERESTED'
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
    if (params.onAudit) await params.onAudit(updated, existing.status);
    return (await this.getLeadDetail(params.leadId))!;
  }

  async logFollowUp(params: {
    readonly leadId: string;
    readonly channel: CrmFollowUpChannel;
    readonly summary: string;
    readonly outcome: string | null;
    readonly nextFollowUpAt: Date | null;
    readonly nextAction?: string | null;
    readonly actorUserId: string;
    readonly now: Date;
    readonly onAudit?: (lead: CrmLeadDto, followUp: CrmFollowUpDto) => Promise<void>;
  }): Promise<{ readonly lead: CrmLeadDetailDto; readonly followUp: CrmFollowUpDto }> {
    const existing = this.leads.get(params.leadId);
    if (!existing) throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
    const followUp: CrmFollowUpDto = {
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
    const updated: CrmLeadDto = {
      ...existing,
      status: existing.status === 'NEW' ? 'CONTACTED' : existing.status,
      lastContactedAt: params.now.toISOString(),
      nextFollowUpAt: params.nextFollowUpAt
        ? params.nextFollowUpAt.toISOString()
        : existing.nextFollowUpAt,
      nextAction:
        params.nextAction !== undefined ? params.nextAction : existing.nextAction,
      updatedAt: params.now.toISOString(),
    };
    this.leads.set(params.leadId, updated);
    if (params.onAudit) await params.onAudit(updated, followUp);
    return { lead: (await this.getLeadDetail(params.leadId))!, followUp };
  }

  async convertLeadToAdmission(
    input: ConvertLeadToAdmissionInput,
    onAudit?: (admission: AdmissionDto, lead: CrmLeadDto) => Promise<void>
  ): Promise<{ readonly admission: AdmissionDto; readonly lead: CrmLeadDetailDto }> {
    const lead = this.leads.get(input.leadId);
    if (!lead) throw new CrmRepositoryError(404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
    if (lead.status === 'CONVERTED' && lead.convertedAdmissionId) {
      throw new CrmRepositoryError(
        409,
        'LEAD_ALREADY_CONVERTED',
        'This lead has already been converted to an admission.'
      );
    }

    const studentId = randomUUID();
    const studentCode = generateShortCode('EE-STU', input.now);
    const admissionId = randomUUID();
    const admissionNumber = generateShortCode('EE-ADM', input.now);
    const enrollmentCode = generateShortCode('EE-ENR', input.now);
    const netPayableInr = computeNetPayable(
      input.onlineFeeInr,
      input.optionalClassroomOpted,
      input.optionalClassroomFeeInr,
      input.discountInr
    );
    const accessValidUntil =
      input.digitalAccessMonths !== null
        ? new Date(input.now.getTime() + input.digitalAccessMonths * 30 * 24 * 60 * 60 * 1000).toISOString()
        : null;

    const admission: AdmissionDto = {
      ...DEFAULT_RECONCILED_REGISTER_FIELDS,
      admissionDate: input.now.toISOString().slice(0, 10),
      academicQualification: lead.qualification ?? null,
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
    this.studentsMap.set(studentId, {
      id: studentId,
      studentCode,
      fullName: lead.fullName,
      mobile: lead.mobile,
      email: lead.email,
      cityOrArea: lead.cityOrArea,
      qualification: lead.qualification,
      createdAt: input.now.toISOString(),
    });
    this.admissionsMap.set(admissionId, admission);

    const updatedLead: CrmLeadDto = {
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

    if (onAudit) await onAudit(admission, updatedLead);
    return { admission, lead: (await this.getLeadDetail(lead.id))! };
  }

  async listAdmissions(params: {
    readonly status?: AdmissionStatus;
    readonly digitalAccessStatus?: DigitalAccessStatus;
    readonly learningMode?: 'Online' | 'Classroom' | 'Hybrid';
    readonly search?: string;
    readonly page: number;
    readonly pageSize: number;
  }): Promise<PaginatedCrmResult<AdmissionDto>> {
    let items = Array.from(this.admissionsMap.values()).sort((a, b) =>
      b.admittedAt.localeCompare(a.admittedAt)
    );
    if (params.status) items = items.filter((a) => a.admissionStatus === params.status);
    if (params.digitalAccessStatus) {
      items = items.filter((a) => a.digitalAccessStatus === params.digitalAccessStatus);
    }
    if (params.learningMode) {
      items = items.filter((a) => a.learningMode === params.learningMode);
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      items = items.filter(
        (a) =>
          a.admissionNumber.toLowerCase().includes(q) ||
          a.studentCode.toLowerCase().includes(q) ||
          a.studentName.toLowerCase().includes(q) ||
          a.courseTitle.toLowerCase().includes(q) ||
          (a.batchCode ?? '').toLowerCase().includes(q)
      );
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

  async getAdmissionById(admissionId: string): Promise<AdmissionDto | null> {
    return this.admissionsMap.get(admissionId) ?? null;
  }

  async updateAdmission(params: {
    readonly admissionId: string;
    readonly patch: Partial<{
      readonly learningMode: 'Online' | 'Classroom' | 'Hybrid';
      readonly batchCode: string | null;
      readonly campusLocation: string | null;
      readonly onlineFeeInr: number | null;
      readonly optionalClassroomOpted: boolean;
      readonly optionalClassroomFeeInr: number | null;
      readonly discountInr: number;
      readonly digitalAccessMonths: number | null;
      readonly admissionStatus: AdmissionStatus;
      readonly digitalAccessStatus: DigitalAccessStatus;
      readonly paymentSummaryNote: string | null;
      readonly remarks: string | null;
    } & ReconciledRegisterFields>;
    readonly now: Date;
    readonly onAudit?: (admission: AdmissionDto) => Promise<void>;
  }): Promise<AdmissionDto> {
    const existing = this.admissionsMap.get(params.admissionId);
    if (!existing) {
      throw new CrmRepositoryError(404, 'ADMISSION_NOT_FOUND', 'Admission record not found.');
    }
    const nextOnlineFee =
      params.patch.onlineFeeInr !== undefined ? params.patch.onlineFeeInr : existing.onlineFeeInr;
    const nextClassroomOpted =
      params.patch.optionalClassroomOpted !== undefined
        ? params.patch.optionalClassroomOpted
        : existing.optionalClassroomOpted;
    const nextClassroomFee = nextClassroomOpted
      ? params.patch.optionalClassroomFeeInr !== undefined
        ? params.patch.optionalClassroomFeeInr
        : existing.optionalClassroomFeeInr
      : null;
    const nextDiscount =
      params.patch.discountInr !== undefined ? params.patch.discountInr : existing.discountInr;
    const nextNetPayable = computeNetPayable(
      nextOnlineFee,
      nextClassroomOpted,
      nextClassroomFee,
      nextDiscount
    );
    const nextDigitalMonths =
      params.patch.digitalAccessMonths !== undefined
        ? params.patch.digitalAccessMonths
        : existing.digitalAccessMonths;
    const nextAccessValidUntil =
      params.patch.digitalAccessMonths !== undefined
        ? nextDigitalMonths !== null
          ? new Date(
              new Date(existing.admittedAt).getTime() +
                nextDigitalMonths * 30 * 24 * 60 * 60 * 1000
            ).toISOString()
          : null
        : existing.enrollment?.accessValidUntil ?? null;
    const nextLearningMode = params.patch.learningMode ?? existing.learningMode;

    const updated: AdmissionDto = {
      ...existing,
      ...params.patch,
      learningMode: nextLearningMode,
      batchCode:
        params.patch.batchCode !== undefined ? params.patch.batchCode : existing.batchCode,
      campusLocation:
        params.patch.campusLocation !== undefined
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
      paymentSummaryNote:
        params.patch.paymentSummaryNote !== undefined
          ? params.patch.paymentSummaryNote
          : existing.paymentSummaryNote,
      remarks: params.patch.remarks !== undefined ? params.patch.remarks : existing.remarks,
      updatedAt: params.now.toISOString(),
      enrollment: existing.enrollment
        ? {
            ...existing.enrollment,
            learningMode: nextLearningMode,
            batchCode:
              params.patch.batchCode !== undefined
                ? params.patch.batchCode
                : existing.enrollment.batchCode,
            digitalAccessStatus:
              params.patch.digitalAccessStatus ?? existing.enrollment.digitalAccessStatus,
            accessValidUntil: nextAccessValidUntil,
          }
        : null,
    };
    this.admissionsMap.set(params.admissionId, updated);
    if (params.onAudit) await params.onAudit(updated);
    return updated;
  }

  async enrollExistingStudent(
    input: EnrollExistingStudentInput,
    onAudit?: (admission: AdmissionDto) => Promise<void>
  ): Promise<AdmissionDto> {
    const studentQuery = input.studentId.trim().toLowerCase();
    let student: StudentDto | undefined = Array.from(this.studentsMap.values()).find(
      (s) => s.id.toLowerCase() === studentQuery || s.studentCode.toLowerCase() === studentQuery
    );

    if (!student) {
      const existingAdm = Array.from(this.admissionsMap.values()).find(
        (a) =>
          a.studentId.toLowerCase() === studentQuery ||
          a.studentCode.toLowerCase() === studentQuery
      );
      if (existingAdm) {
        student = {
          id: existingAdm.studentId,
          studentCode: existingAdm.studentCode,
          fullName: existingAdm.studentName,
          mobile: existingAdm.studentMobile,
          email: existingAdm.studentEmail,
          cityOrArea: null,
          qualification: null,
          createdAt: existingAdm.createdAt,
        };
      }
    }

    if (!student) {
      throw new CrmRepositoryError(
        404,
        'STUDENT_NOT_FOUND',
        'Existing student profile was not found.'
      );
    }

    const courseQuery = input.courseId.trim().toLowerCase();
    const course = Array.from(this.coursesMap.values()).find(
      (c) =>
        c.id.toLowerCase() === courseQuery ||
        c.courseCode.toLowerCase() === courseQuery ||
        c.slug.toLowerCase() === courseQuery ||
        (c.legacySlugs ?? []).some((alias) => alias.toLowerCase() === courseQuery)
    );
    if (!course) {
      throw new CrmRepositoryError(
        404,
        'COURSE_NOT_FOUND',
        'Selected course was not found in the Central Course Master.'
      );
    }

    const targetSlugs = new Set(
      [course.slug, ...(course.legacySlugs ?? [])].map((s) => s.toLowerCase())
    );
    const duplicate = Array.from(this.admissionsMap.values()).some(
      (adm) =>
        adm.studentId === student.id &&
        adm.admissionStatus !== 'CANCELLED' &&
        adm.digitalAccessStatus !== 'REVOKED' &&
        targetSlugs.has(adm.courseSlug.toLowerCase())
    );
    if (duplicate) {
      throw new CrmRepositoryError(
        409,
        'ALREADY_ENROLLED_IN_COURSE',
        `${student.fullName} already holds an active enrollment for ${course.name}.`
      );
    }

    let selectedBatch: InMemoryBatchSeed | null = null;
    if (input.batchId && input.batchId.trim()) {
      const batchQuery = input.batchId.trim().toLowerCase();
      const batch = Array.from(this.batchesMap.values()).find(
        (b) => b.id.toLowerCase() === batchQuery || b.batchCode.toLowerCase() === batchQuery
      );
      if (!batch) {
        throw new CrmRepositoryError(
          404,
          'BATCH_NOT_FOUND',
          'Selected training batch was not found.'
        );
      }
      if (batch.enrolledCount >= batch.maxCapacity) {
        throw new CrmRepositoryError(
          409,
          'BATCH_CAPACITY_FULL',
          `Batch ${batch.batchCode} has already reached maximum capacity.`
        );
      }
      batch.enrolledCount += 1;
      selectedBatch = batch;
    }

    const admissionId = randomUUID();
    const admissionNumber = generateShortCode('EE-ADM', input.now);
    const enrollmentCode = generateShortCode('EE-ENR', input.now);
    const resolvedTitle = input.courseTitle ?? course.name;
    const netPayableInr = computeNetPayable(
      input.onlineFeeInr,
      input.optionalClassroomOpted,
      input.optionalClassroomFeeInr,
      input.discountInr
    );
    const accessValidUntil =
      input.digitalAccessMonths !== null
        ? new Date(
            input.now.getTime() + input.digitalAccessMonths * 30 * 24 * 60 * 60 * 1000
          ).toISOString()
        : null;

    const admission: AdmissionDto = {
      ...DEFAULT_RECONCILED_REGISTER_FIELDS,
      admissionDate: input.now.toISOString().slice(0, 10),
      academicQualification: student.qualification ?? null,
      id: admissionId,
      admissionNumber,
      studentId: student.id,
      studentCode: student.studentCode,
      studentName: student.fullName,
      studentMobile: student.mobile,
      studentEmail: student.email,
      sourceLeadId: null,
      courseSlug: course.slug,
      courseTitle: resolvedTitle,
      learningMode: input.learningMode,
      batchCode: selectedBatch ? selectedBatch.batchCode : null,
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
        studentId: student.id,
        courseSlug: course.slug,
        courseTitle: resolvedTitle,
        learningMode: input.learningMode,
        batchCode: selectedBatch ? selectedBatch.batchCode : null,
        digitalAccessStatus: input.digitalAccessStatus,
        accessValidUntil,
        createdAt: input.now.toISOString(),
      },
    };

    this.admissionsMap.set(admissionId, admission);
    if (onAudit) await onAudit(admission);
    return admission;
  }

  async submitPublicAdmissionApplication(
    input: SubmitPublicAdmissionInput,
    onAudit?: (admission: AdmissionDto) => Promise<void>
  ): Promise<{ readonly admission: AdmissionDto; readonly deduplicated: boolean }> {
    if (input.idempotencyKey) {
      const existingId = this.admissionIdempotencyMap.get(input.idempotencyKey);
      if (existingId) {
        const existing = this.admissionsMap.get(existingId);
        if (existing) {
          return { admission: existing, deduplicated: true };
        }
      }
    }

    const studentId = randomUUID();
    const studentCode = generateShortCode('EE-STU', input.now);
    const admissionId = randomUUID();
    const admissionNumber = generateShortCode('EE-ADM', input.now);
    const enrollmentCode = generateShortCode('EE-ENR', input.now);
    const folderPath = buildPrivateStudentDocsFolderPath(studentCode, input.studentName);
    const docs: ReconciledStudentDocument[] = input.supportingDocuments.map((doc) => ({
      id: `doc-${randomUUID().slice(0, 12)}`,
      title: doc.title,
      documentType: doc.documentType,
      folderPath,
      url: doc.dataUrl,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      uploadedAt: input.now.toISOString(),
      privateOnly: true,
    }));

    const composedRemarks = [
      '[ONLINE_ADMISSION_FORM]',
      `Gender: ${input.gender}`,
      `Preferred Batch: ${input.preferredBatchTiming}`,
      input.remarks ? `Applicant Note: ${input.remarks}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    const admission: AdmissionDto = {
      ...DEFAULT_RECONCILED_REGISTER_FIELDS,
      admissionDate: input.now.toISOString().slice(0, 10),
      guardianName: input.guardianName,
      guardianContact: input.guardianContact,
      academicQualification: input.academicQualification,
      batchTiming: input.preferredBatchTiming,
      studentPhotoUrl: input.studentPhotoUrl,
      documentsJson: docs,
      id: admissionId,
      admissionNumber,
      studentId,
      studentCode,
      studentName: input.studentName,
      studentMobile: input.mobile,
      studentEmail: input.email,
      studentDateOfBirth: input.dateOfBirth,
      studentGender: input.gender,
      studentAddress: input.residentialAddress,
      applicationSource: 'ONLINE_ADMISSION_FORM',
      sourceLeadId: null,
      courseSlug: input.courseSlug,
      courseTitle: input.courseTitle,
      learningMode: input.learningMode,
      batchCode: null,
      campusLocation: input.learningMode === 'Online' ? 'Online LMS' : 'Varanasi Campus',
      onlineFeeInr: null,
      optionalClassroomOpted: input.learningMode !== 'Online',
      optionalClassroomFeeInr: null,
      discountInr: 0,
      netPayableInr: null,
      paymentSummaryNote: 'Online Admission Application — Fee verification pending',
      admissionStatus: 'PROVISIONAL',
      digitalAccessStatus: 'PENDING_ACTIVATION',
      digitalAccessMonths: null,
      remarks: composedRemarks,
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
        batchCode: null,
        digitalAccessStatus: 'PENDING_ACTIVATION',
        accessValidUntil: null,
        createdAt: input.now.toISOString(),
      },
    };

    this.studentsMap.set(studentId, {
      id: studentId,
      studentCode,
      fullName: input.studentName,
      mobile: input.mobile,
      email: input.email,
      cityOrArea: input.residentialAddress.slice(0, 140),
      qualification: input.academicQualification,
      createdAt: input.now.toISOString(),
    });
    this.admissionsMap.set(admissionId, admission);
    if (input.idempotencyKey) {
      this.admissionIdempotencyMap.set(input.idempotencyKey, admissionId);
    }

    if (onAudit) await onAudit(admission);
    return { admission, deduplicated: false };
  }
}
